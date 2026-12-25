import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { AI_PROVIDER, getVertexAiConfig } from '../config/gemini.js';
import { DOCUMENT_CATEGORIES } from '../models/Document.js';
import { enqueueVertexAiRequest } from './vertexAiQueueService.js';

const SUPPORTED_AI_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

const MAX_INLINE_DOCUMENT_BYTES = 20 * 1024 * 1024;
const YEAR_FORMAT_REGEX = /^\d{4}-\d{2}$/;
const FULL_PAN_REGEX = /\b([A-Z]{5}[0-9]{4}[A-Z])\b/gi;
const FULL_AADHAAR_REGEX = /\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g;

let cachedVertexClient = null;
let cachedVertexClientKey = '';

export function resetVertexAiClientCache() {
  cachedVertexClient = null;
  cachedVertexClientKey = '';
}

function getVertexAiClient({ apiKey }) {
  const keyHash = crypto.createHash('sha256').update(String(apiKey || '')).digest('hex');

  if (!cachedVertexClient || cachedVertexClientKey !== keyHash) {
    cachedVertexClient = new GoogleGenAI({
      vertexai: true,
      apiKey,
    });
    cachedVertexClientKey = keyHash;
  }

  return cachedVertexClient;
}

function maskSensitiveIds(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str) return null;
  return str
    .replace(FULL_PAN_REGEX, (_m, pan) => `XXXXXX${pan.slice(-4).toUpperCase()}`)
    .replace(FULL_AADHAAR_REGEX, (_m, _a, _b, last4) => `XXXX-XXXX-${last4}`);
}

function clampConfidence(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Number(Math.max(0, Math.min(1, num)).toFixed(3));
}

export function validateAndSanitizeGeminiOutput(rawOutput) {
  if (!rawOutput || typeof rawOutput !== 'object' || Array.isArray(rawOutput)) {
    const err = new Error('Vertex AI Gemini returned malformed structured output.');
    err.statusCode = 502;
    err.errorCategory = 'MALFORMED_OUTPUT';
    throw err;
  }

  const rawCategory =
    typeof rawOutput.category === 'string' ? rawOutput.category.trim().toUpperCase() : null;
  const category = rawCategory && DOCUMENT_CATEGORIES.includes(rawCategory) ? rawCategory : null;

  const rawFy =
    typeof rawOutput.financialYear === 'string' ? rawOutput.financialYear.trim() : null;
  const financialYear = rawFy && YEAR_FORMAT_REGEX.test(rawFy) ? rawFy : null;

  const rawAy =
    typeof rawOutput.assessmentYear === 'string' ? rawOutput.assessmentYear.trim() : null;
  const assessmentYear = rawAy && YEAR_FORMAT_REGEX.test(rawAy) ? rawAy : null;

  const extractedClientName = maskSensitiveIds(rawOutput.extractedClientName);
  const documentType = maskSensitiveIds(rawOutput.documentType);
  const title = maskSensitiveIds(rawOutput.title);
  const documentDate = maskSensitiveIds(rawOutput.documentDate);
  const referenceNote = maskSensitiveIds(rawOutput.referenceNote);
  const maskedIdentifier = maskSensitiveIds(rawOutput.maskedIdentifier);
  const explanation = maskSensitiveIds(rawOutput.explanation);

  return {
    documentType: documentType ? documentType.slice(0, 120) : null,
    title: title ? title.slice(0, 180) : null,
    category,
    extractedClientName: extractedClientName ? extractedClientName.slice(0, 180) : null,
    financialYear,
    assessmentYear,
    documentDate: documentDate ? documentDate.slice(0, 40) : null,
    referenceNote: referenceNote ? referenceNote.slice(0, 300) : null,
    maskedIdentifier: maskedIdentifier ? maskedIdentifier.slice(0, 32) : null,
    classificationConfidence: clampConfidence(rawOutput.classificationConfidence),
    explanation: explanation ? explanation.slice(0, 500) : null,
  };
}

export function extractUsageMetadata(response) {
  const meta = response?.usageMetadata;
  if (
    !meta ||
    typeof meta.promptTokenCount !== 'number' ||
    typeof meta.candidatesTokenCount !== 'number'
  ) {
    return {
      usageAvailable: false,
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      cachedTokens: null,
      thinkingTokens: null,
    };
  }

  const inputTokens = Math.max(0, meta.promptTokenCount);
  const outputTokens = Math.max(0, meta.candidatesTokenCount);
  const totalTokens =
    typeof meta.totalTokenCount === 'number'
      ? Math.max(0, meta.totalTokenCount)
      : inputTokens + outputTokens;
  const cachedTokens =
    typeof meta.cachedContentTokenCount === 'number' ? Math.max(0, meta.cachedContentTokenCount) : 0;
  const thinkingTokens =
    typeof meta.thoughtsTokenCount === 'number' ? Math.max(0, meta.thoughtsTokenCount) : 0;

  return {
    usageAvailable: true,
    inputTokens,
    outputTokens,
    totalTokens,
    cachedTokens,
    thinkingTokens,
  };
}

function extractRetryDelayMs(error) {
  const headerVal =
    error?.headers?.['retry-after'] ||
    error?.response?.headers?.['retry-after'] ||
    error?.retryAfter;
  if (headerVal !== undefined && headerVal !== null) {
    const seconds = Number(headerVal);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 30_000);
    }
  }

  const details = error?.details || error?.error?.details;
  if (Array.isArray(details)) {
    for (const item of details) {
      if (item?.retryDelay) {
        const match = String(item.retryDelay).match(/^([\d.]+)s$/i);
        if (match) {
          const ms = Number(match[1]) * 1000;
          if (Number.isFinite(ms) && ms > 0) return Math.min(ms, 30_000);
        }
      }
    }
  }

  return null;
}

export function classifyVertexAiError(error) {
  if (error?.errorCategory) {
    return {
      category: error.errorCategory,
      statusCode: error.statusCode || 502,
      retryable: Boolean(error.retryable),
    };
  }

  const status = Number(error?.status || error?.statusCode || error?.code);
  const msg = String(error?.message || '').toLowerCase();

  if (status === 400 || msg.includes('invalid_argument') || msg.includes('bad request')) {
    return { category: 'INVALID_REQUEST', statusCode: 400, retryable: false };
  }
  if (
    status === 401 ||
    status === 403 ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('api key') ||
    msg.includes('api_key_invalid') ||
    msg.includes('could not load the default credentials') ||
    msg.includes('unauthorized')
  ) {
    return { category: 'AUTH_ERROR', statusCode: status === 401 ? 401 : 403, retryable: false };
  }
  if (
    status === 404 ||
    msg.includes('not_found') ||
    msg.includes('was not found') ||
    msg.includes('is not available') ||
    msg.includes('unsupported model')
  ) {
    return { category: 'MODEL_UNAVAILABLE', statusCode: 404, retryable: false };
  }
  if (status === 429 || msg.includes('rate limit') || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return { category: 'RATE_LIMIT', statusCode: 429, retryable: true };
  }
  if (
    error?.name === 'AbortError' ||
    msg.includes('timeout') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset') ||
    msg.includes('enotfound') ||
    msg.includes('eai_again') ||
    msg.includes('network')
  ) {
    return { category: 'TIMEOUT', statusCode: 504, retryable: true };
  }
  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('unavailable') ||
    msg.includes('internal error')
  ) {
    return { category: 'SERVICE_UNAVAILABLE', statusCode: status || 503, retryable: true };
  }
  if (msg.includes('json') || msg.includes('malformed')) {
    return { category: 'MALFORMED_OUTPUT', statusCode: 502, retryable: false };
  }

  return { category: 'PROVIDER_ERROR', statusCode: 502, retryable: false };
}

function computeBackoffWithJitter(attemptIndex, retryDelayMs, baseBackoffMs = 500) {
  if (retryDelayMs && retryDelayMs > 0) {
    const jitter = Math.floor(Math.random() * 250);
    return retryDelayMs + jitter;
  }
  const exp = baseBackoffMs * 2 ** attemptIndex;
  const jitter = Math.floor(Math.random() * Math.max(50, Math.floor(exp * 0.3)));
  return Math.min(exp + jitter, 20_000);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    documentType: {
      type: Type.STRING,
      nullable: true,
      description: 'Human-readable document type such as ITR-V Acknowledgement, Form 16, GSTR-3B, Balance Sheet, or null.',
    },
    title: {
      type: Type.STRING,
      nullable: true,
      description: 'Concise suggested document title (without sensitive IDs), or null.',
    },
    category: {
      type: Type.STRING,
      nullable: true,
      description: `One of: ${DOCUMENT_CATEGORIES.join(', ')} or null if uncertain.`,
    },
    extractedClientName: {
      type: Type.STRING,
      nullable: true,
      description: 'Full name or business/firm name of the taxpayer/client on the document, or null.',
    },
    financialYear: {
      type: Type.STRING,
      nullable: true,
      description: 'Indian Financial Year in YYYY-YY format (e.g. 2025-26), or null if uncertain.',
    },
    assessmentYear: {
      type: Type.STRING,
      nullable: true,
      description: 'Indian Assessment Year in YYYY-YY format (e.g. 2026-27), or null if uncertain.',
    },
    documentDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Document issue/filing date (YYYY-MM-DD) if clearly visible, else null.',
    },
    referenceNote: {
      type: Type.STRING,
      nullable: true,
      description: 'Short non-sensitive reference note (never include full PAN or Aadhaar).',
    },
    maskedIdentifier: {
      type: Type.STRING,
      nullable: true,
      description: 'Only last 4 characters masked like XXXXXX1234 if helpful for matching, else null.',
    },
    classificationConfidence: {
      type: Type.NUMBER,
      description: 'Confidence score between 0.0 and 1.0.',
    },
    explanation: {
      type: Type.STRING,
      nullable: true,
      description: 'Brief 1-sentence explanation for the category and field suggestions.',
    },
  },
  required: ['category', 'classificationConfidence'],
};

async function invokeVertexModelWithRetries({
  aiClient,
  modelId,
  contents,
  maxOutputTokens,
  timeoutMs,
  maxRetries,
  retryBaseMs,
}) {
  let lastError = null;
  let retriesUsed = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await aiClient.models.generateContent({
        model: modelId,
        contents,
        config: {
          temperature: 0.1,
          maxOutputTokens,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          abortSignal: controller.signal,
        },
      });
      clearTimeout(timer);
      return { response, retryCount: retriesUsed };
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      const classified = classifyVertexAiError(error);

      if (!classified.retryable || attempt >= maxRetries) {
        const wrapped = new Error(
          classified.category === 'MODEL_UNAVAILABLE'
            ? `Vertex AI model '${modelId}' is unavailable in the configured location. Please update the Super Admin AI model configuration.`
            : error?.message || 'Vertex AI Gemini processing failed.'
        );
        wrapped.statusCode = classified.statusCode;
        wrapped.errorCategory = classified.category;
        wrapped.retryCount = retriesUsed;
        throw wrapped;
      }

      retriesUsed += 1;
      const retryDelayMs = extractRetryDelayMs(error);
      const waitMs = computeBackoffWithJitter(attempt, retryDelayMs, retryBaseMs);
      await sleep(waitMs);
    }
  }

  throw lastError;
}

export async function analyzeDocumentWithVertexAi({
  buffer,
  contentType,
  fileName,
  projectId = null,
  location = null,
  modelId = null,
  maxOutputTokens = null,
  maxRetries = null,
  retryBaseMs = 500,
  timeoutMs = 45000,
  clientOverride = null,
  bypassQueue = false,
}) {
  if (!SUPPORTED_AI_MIME_TYPES.has(contentType)) {
    const err = new Error(`Unsupported file content type for AI analysis: ${contentType}`);
    err.statusCode = 400;
    err.errorCategory = 'UNSUPPORTED_MEDIA_TYPE';
    throw err;
  }

  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error('Document buffer is empty.');
    err.statusCode = 400;
    err.errorCategory = 'EMPTY_DOCUMENT';
    throw err;
  }

  if (buffer.length > MAX_INLINE_DOCUMENT_BYTES) {
    const err = new Error('Document exceeds maximum AI inline size limit of 20 MB.');
    err.statusCode = 400;
    err.errorCategory = 'INVALID_REQUEST';
    throw err;
  }

  const cfg = getVertexAiConfig();
  const activeProjectId = projectId || cfg.projectId;
  const activeLocation = location || cfg.location;
  const activeModel = modelId || cfg.model;
  const activeMaxTokens = maxOutputTokens || cfg.maxOutputTokens;
  const activeMaxRetries =
    maxRetries !== null && maxRetries !== undefined ? Number(maxRetries) : cfg.maxRetries;

  if (!clientOverride) {
    if (!cfg.apiKey) {
      const err = new Error('VERTEX_AI_API_KEY is not configured on the server.');
      err.statusCode = 503;
      err.errorCategory = 'NOT_CONFIGURED';
      throw err;
    }
    if (!activeProjectId || !activeLocation || !activeModel) {
      const err = new Error(
        'Vertex AI is not configured. Set GOOGLE_CLOUD_PROJECT, GOOGLE_CLOUD_LOCATION, and VERTEX_AI_MODEL.'
      );
      err.statusCode = 503;
      err.errorCategory = 'NOT_CONFIGURED';
      throw err;
    }
  }

  const aiClient =
    clientOverride ||
    getVertexAiClient({
      apiKey: cfg.apiKey,
    });

  const prompt = [
    'You are an assistant for an Indian Chartered Accountant (CA) practice.',
    'Analyze the attached financial/tax document and extract structured classification metadata.',
    `Allowed categories: ${DOCUMENT_CATEGORIES.join(', ')}.`,
    'Rules:',
    '1. Do NOT invent or guess missing fields; return null if a field is not clearly present.',
    '2. Never output full PAN numbers or full Aadhaar numbers. Only return masked last-4 if needed.',
    '3. Return strictly valid JSON matching the schema.',
    `Original filename hint (do not trust blindly): ${String(fileName || '').slice(0, 120)}`,
  ].join('\n');

  const contents = [
    {
      role: 'user',
      parts: [
        { text: prompt },
        {
          inlineData: {
            mimeType: contentType,
            data: buffer.toString('base64'),
          },
        },
      ],
    },
  ];

  const execute = () =>
    invokeVertexModelWithRetries({
      aiClient,
      modelId: activeModel,
      contents,
      maxOutputTokens: activeMaxTokens,
      timeoutMs,
      maxRetries: activeMaxRetries,
      retryBaseMs,
    });

  const { response, retryCount } = bypassQueue
    ? await execute()
    : await enqueueVertexAiRequest({
        maxConcurrency: cfg.maxConcurrency,
        requestsPerMinute: cfg.requestsPerMinute,
        task: execute,
      });

  const rawText = typeof response?.text === 'string' ? response.text : '';
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const parseErr = new Error('Vertex AI Gemini returned invalid JSON output.');
    parseErr.statusCode = 502;
    parseErr.errorCategory = 'MALFORMED_OUTPUT';
    parseErr.retryCount = retryCount;
    throw parseErr;
  }

  const extracted = validateAndSanitizeGeminiOutput(parsed);
  const usage = extractUsageMetadata(response);

  return {
    provider: AI_PROVIDER,
    projectId: activeProjectId || '',
    location: activeLocation || 'global',
    modelId: activeModel,
    extracted,
    usage,
    retryCount,
  };
}

// Preserve existing export name for backward compatibility
export const analyzeDocumentWithGemini = analyzeDocumentWithVertexAi;

export async function testVertexAiTextPrompt({
  prompt = 'Reply with the single word OK.',
  projectId = null,
  location = null,
  modelId = null,
  maxOutputTokens = 64,
  timeoutMs = 20000,
  clientOverride = null,
} = {}) {
  const cfg = getVertexAiConfig();
  const activeProjectId = projectId || cfg.projectId;
  const activeLocation = location || cfg.location;
  const activeModel = modelId || cfg.model;

  if (!clientOverride && !cfg.apiKey) {
    const err = new Error('VERTEX_AI_API_KEY is not configured on the server.');
    err.statusCode = 503;
    err.errorCategory = 'NOT_CONFIGURED';
    throw err;
  }

  const aiClient = clientOverride || getVertexAiClient({ apiKey: cfg.apiKey });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await aiClient.models.generateContent({
      model: activeModel,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        temperature: 0,
        maxOutputTokens,
        abortSignal: controller.signal,
      },
    });
    return {
      provider: AI_PROVIDER,
      projectId: activeProjectId,
      location: activeLocation,
      modelId: activeModel,
      text: typeof response?.text === 'string' ? response.text.trim() : '',
      usage: extractUsageMetadata(response),
    };
  } catch (error) {
    const classified = classifyVertexAiError(error);
    const wrapped = new Error(error?.message || 'Vertex AI test prompt failed.');
    wrapped.statusCode = classified.statusCode;
    wrapped.errorCategory = classified.category;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}
