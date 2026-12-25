import fs from 'node:fs';

export const AI_PROVIDER = 'VERTEX_AI';
export const DEFAULT_VERTEX_AI_PROJECT_ID = 'taxora-518306';
export const DEFAULT_VERTEX_AI_LOCATION = 'global';
export const DEFAULT_VERTEX_AI_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_GEMINI_MODEL = DEFAULT_VERTEX_AI_MODEL;

export const VERTEX_AI_RATE_CARDS = {
  'gemini-3.1-flash-lite': {
    modelId: 'gemini-3.1-flash-lite',
    displayName: 'Gemini 3.1 Flash-Lite (Vertex AI)',
    provider: 'VERTEX_AI',
    pricingVersion: '2026-Q4-VERTEX',
    effectiveDate: '2026-12-01',
    source: 'https://cloud.google.com/vertex-ai/generative-ai/pricing',
    inputRateUsdPerMillion: 0.25,
    outputRateUsdPerMillion: 1.5,
    cachedInputRateUsdPerMillion: 0.025,
    regionalInputRateUsdPerMillion: 0.275,
    regionalOutputRateUsdPerMillion: 1.65,
    regionalCachedInputRateUsdPerMillion: 0.0275,
  },
  'gemini-2.5-flash': {
    modelId: 'gemini-2.5-flash',
    displayName: 'Gemini 2.5 Flash (Vertex AI)',
    provider: 'VERTEX_AI',
    pricingVersion: '2026-Q4-VERTEX',
    effectiveDate: '2026-01-01',
    source: 'https://cloud.google.com/vertex-ai/generative-ai/pricing',
    inputRateUsdPerMillion: 0.3,
    outputRateUsdPerMillion: 2.5,
    cachedInputRateUsdPerMillion: 0.03,
  },
  'gemini-3.5-flash-lite': {
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite (Legacy)',
    provider: 'VERTEX_AI',
    pricingVersion: '2026-Q4',
    effectiveDate: '2026-12-01',
    source: 'https://cloud.google.com/vertex-ai/generative-ai/pricing',
    inputRateUsdPerMillion: 0.3,
    outputRateUsdPerMillion: 2.5,
    cachedInputRateUsdPerMillion: 0.03,
  },
};

// Preserve existing export name for backward compatibility
export const GEMINI_RATE_CARDS = VERTEX_AI_RATE_CARDS;

function parseBoundedInt(raw, fallback, min, max) {
  const parsed = parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function getVertexAiAuthStatus() {
  const apiKey = (process.env.VERTEX_AI_API_KEY || '').trim();
  const projectId = (
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.VERTEX_AI_PROJECT_ID ||
    ''
  ).trim();
  const location = (
    process.env.GOOGLE_CLOUD_LOCATION ||
    process.env.VERTEX_AI_LOCATION ||
    DEFAULT_VERTEX_AI_LOCATION
  ).trim();
  const model = (
    process.env.VERTEX_AI_MODEL ||
    process.env.GEMINI_MODEL ||
    DEFAULT_VERTEX_AI_MODEL
  ).trim();

  const configured = Boolean(apiKey && projectId && location && model);

  return {
    provider: AI_PROVIDER,
    projectId,
    location,
    model,
    authMode: 'VERTEX_AI_API_KEY',
    apiKeyConfigured: Boolean(apiKey),
    configured,
  };
}

export function getVertexAiConfig() {
  const auth = getVertexAiAuthStatus();
  const apiKey = (process.env.VERTEX_AI_API_KEY || '').trim();

  const maxConcurrency = parseBoundedInt(
    process.env.VERTEX_AI_MAX_CONCURRENCY ?? process.env.GEMINI_MAX_CONCURRENCY,
    1,
    1,
    5
  );
  const requestsPerMinute = parseBoundedInt(
    process.env.VERTEX_AI_REQUESTS_PER_MINUTE,
    10,
    1,
    120
  );
  const maxRetries = parseBoundedInt(
    process.env.VERTEX_AI_MAX_RETRIES,
    3,
    0,
    6
  );
  const maxOutputTokens = parseBoundedInt(
    process.env.VERTEX_AI_MAX_OUTPUT_TOKENS ?? process.env.GEMINI_MAX_OUTPUT_TOKENS,
    1024,
    128,
    8192
  );
  const maxJobDocuments = parseBoundedInt(
    process.env.VERTEX_AI_MAX_JOB_DOCUMENTS ?? process.env.GEMINI_MAX_JOB_DOCUMENTS,
    500,
    1,
    500
  );

  const rawRate = parseFloat(
    process.env.VERTEX_AI_USD_TO_INR_RATE || process.env.GEMINI_USD_TO_INR_RATE || '85'
  );
  const usdToInrRate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 85;

  const rawMaxCostInr = parseFloat(
    process.env.VERTEX_AI_MAX_ESTIMATED_COST_INR || process.env.GEMINI_MAX_ESTIMATED_COST_INR || ''
  );
  const maxEstimatedCostInr =
    Number.isFinite(rawMaxCostInr) && rawMaxCostInr > 0 ? rawMaxCostInr : null;

  return {
    provider: AI_PROVIDER,
    apiKey,
    projectId: auth.projectId,
    location: auth.location,
    model: auth.model,
    authMode: auth.authMode,
    apiKeyConfigured: auth.apiKeyConfigured,
    configured: auth.configured,
    maxConcurrency,
    requestsPerMinute,
    maxRetries,
    maxOutputTokens,
    maxJobDocuments,
    usdToInrRate,
    maxEstimatedCostInr,
  };
}

// Preserve existing export name for backward compatibility
export const getGeminiConfig = getVertexAiConfig;

export function getRateCardForModel(modelId) {
  const key = String(modelId || DEFAULT_VERTEX_AI_MODEL).trim();
  return VERTEX_AI_RATE_CARDS[key] || null;
}

export function calculateEstimatedCost({
  modelId,
  location = 'global',
  inputTokens,
  outputTokens,
  cachedTokens = 0,
  usdToInrRate = getVertexAiConfig().usdToInrRate,
  rateCardOverride = null,
}) {
  const rateCard = rateCardOverride || getRateCardForModel(modelId);
  if (
    !rateCard ||
    inputTokens === null ||
    inputTokens === undefined ||
    outputTokens === null ||
    outputTokens === undefined
  ) {
    return {
      costAvailable: false,
      estimatedCostUsd: null,
      estimatedCostInr: null,
      exchangeRateUsdToInr: usdToInrRate,
      pricingVersion: rateCard?.pricingVersion || null,
      pricingEffectiveDate: rateCard?.effectiveDate || null,
    };
  }

  const isGlobal = String(location || 'global').trim().toLowerCase() === 'global';
  const inputRate =
    !isGlobal && typeof rateCard.regionalInputRateUsdPerMillion === 'number'
      ? rateCard.regionalInputRateUsdPerMillion
      : rateCard.inputRateUsdPerMillion;
  const outputRate =
    !isGlobal && typeof rateCard.regionalOutputRateUsdPerMillion === 'number'
      ? rateCard.regionalOutputRateUsdPerMillion
      : rateCard.outputRateUsdPerMillion;
  const cachedRate =
    !isGlobal && typeof rateCard.regionalCachedInputRateUsdPerMillion === 'number'
      ? rateCard.regionalCachedInputRateUsdPerMillion
      : rateCard.cachedInputRateUsdPerMillion || 0;

  const safeInput = Math.max(0, Number(inputTokens) || 0);
  const safeOutput = Math.max(0, Number(outputTokens) || 0);
  const safeCached = Math.max(0, Number(cachedTokens) || 0);

  const nonCachedInput = Math.max(0, safeInput - safeCached);
  const inputUsd = (nonCachedInput * inputRate) / 1_000_000;
  const cachedUsd = (safeCached * cachedRate) / 1_000_000;
  const outputUsd = (safeOutput * outputRate) / 1_000_000;

  const estimatedCostUsd = Number((inputUsd + cachedUsd + outputUsd).toFixed(8));
  const estimatedCostInr = Number((estimatedCostUsd * usdToInrRate).toFixed(6));

  return {
    costAvailable: true,
    estimatedCostUsd,
    estimatedCostInr,
    exchangeRateUsdToInr: usdToInrRate,
    pricingVersion: rateCard.pricingVersion,
    pricingEffectiveDate: rateCard.effectiveDate,
  };
}
