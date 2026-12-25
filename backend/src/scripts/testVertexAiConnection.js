import dotenv from 'dotenv';
import {
  calculateEstimatedCost,
  getVertexAiAuthStatus,
  getVertexAiConfig,
} from '../config/gemini.js';
import { testVertexAiTextPrompt } from '../services/geminiService.js';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

function getVertexEndpoint(location) {
  const loc = String(location || 'global').trim().toLowerCase();
  return loc === 'global'
    ? 'https://aiplatform.googleapis.com'
    : `https://${loc}-aiplatform.googleapis.com`;
}

function diagnoseVertexError(err) {
  const status = err?.statusCode || null;
  const msg = String(err?.message || '').toLowerCase();
  const baseCategory = err?.errorCategory || 'PROVIDER_ERROR';

  if (msg.includes('api keys are not supported')) {
    return {
      httpStatus: status || 401,
      classification: 'UNSUPPORTED_KEY_TYPE',
      hint: 'This key is not accepted for this Vertex AI endpoint. Use an API key bound to service account taxora-vertex-ai@taxora-518306.iam.gserviceaccount.com (with roles/aiplatform.user, or roles/aiplatform.expressUser if using Express Mode).',
    };
  }
  if (status === 403 || msg.includes('permission_denied') || msg.includes('iam')) {
    return {
      httpStatus: status || 403,
      classification: 'MISSING_IAM_PERMISSION',
      hint: 'Verify taxora-vertex-ai@taxora-518306.iam.gserviceaccount.com has roles/aiplatform.user (and roles/aiplatform.expressUser if required by key type) on project taxora-518306.',
    };
  }
  if (msg.includes('has not been used in project') || msg.includes('is disabled')) {
    return {
      httpStatus: status || 403,
      classification: 'API_DISABLED',
      hint: 'Enable aiplatform.googleapis.com in Google Cloud project taxora-518306.',
    };
  }
  if (status === 404 || baseCategory === 'MODEL_UNAVAILABLE') {
    return {
      httpStatus: status || 404,
      classification: 'MODEL_UNAVAILABLE',
      hint: 'Verify the configured VERTEX_AI_MODEL and GOOGLE_CLOUD_LOCATION (recommended: gemini-3.1-flash-lite with global).',
    };
  }
  if (status === 429 || baseCategory === 'RATE_LIMIT') {
    return {
      httpStatus: status || 429,
      classification: 'RATE_LIMIT',
      hint: 'Vertex AI quota exhausted. Reduce VERTEX_AI_REQUESTS_PER_MINUTE or wait before retrying.',
    };
  }

  return {
    httpStatus: status,
    classification: baseCategory,
    hint: 'Check Google Cloud Console API key restrictions and Vertex AI API configuration.',
  };
}

async function runConnectionTest() {
  const authStatus = getVertexAiAuthStatus();
  const cfg = getVertexAiConfig();
  const endpoint = getVertexEndpoint(authStatus.location);

  console.log('--- Taxora Vertex AI Local Connection Diagnostics ---');
  console.log('Provider:', authStatus.provider);
  console.log('Authentication Method:', authStatus.authMode);
  console.log('API Key Status:', authStatus.apiKeyConfigured ? 'PRESENT (redacted)' : 'MISSING');
  console.log('Project ID:', authStatus.projectId || '(not set)');
  console.log('Location:', authStatus.location || '(not set)');
  console.log('Model ID:', authStatus.model || '(not set)');
  console.log('Vertex AI Endpoint:', endpoint);

  if (!authStatus.configured) {
    console.log('\nStatus: NOT_CONFIGURED');
    console.log('Reason: VERTEX_AI_API_KEY is missing in backend/.env.');
    console.log('Next Steps (Google Cloud Console):');
    console.log('  1. Open APIs & Services -> Credentials in project taxora-518306.');
    console.log('  2. Create a Vertex AI / Authorization API key bound to taxora-vertex-ai@taxora-518306.iam.gserviceaccount.com.');
    console.log('  3. Ensure roles/aiplatform.user (and roles/aiplatform.expressUser if using Express Mode) is assigned.');
    console.log('  4. Paste the key into VERTEX_AI_API_KEY= in backend/.env and re-run this script.');
    process.exitCode = 0;
    return;
  }

  const result = await testVertexAiTextPrompt({
    prompt: 'Reply with the single word OK.',
    projectId: cfg.projectId,
    location: cfg.location,
    modelId: cfg.model,
  });

  const cost = result.usage.usageAvailable
    ? calculateEstimatedCost({
        modelId: result.modelId,
        location: result.location,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        cachedTokens: result.usage.cachedTokens || 0,
        usdToInrRate: cfg.usdToInrRate,
      })
    : { costAvailable: false, estimatedCostUsd: null, estimatedCostInr: null };

  console.log('\nStatus: CONNECTED');
  console.log('Live Response:', result.text);
  console.log('Model ID:', result.modelId);
  console.log('Token Usage:', result.usage);
  console.log('Estimated Cost (Not Actual GCP Billing):', {
    costAvailable: cost.costAvailable,
    estimatedCostUsd: cost.estimatedCostUsd,
    estimatedCostInr: cost.estimatedCostInr,
  });
}

runConnectionTest().catch((err) => {
  const diag = diagnoseVertexError(err);
  console.error('\nVertex AI Connection Test Failed:', {
    httpStatus: diag.httpStatus,
    classification: diag.classification,
    hint: diag.hint,
    message: String(err?.message || 'Unknown error').replace(/AIza[0-9A-Za-z_-]+|AQ\.[0-9A-Za-z_-]+/g, '[REDACTED]'),
  });
  process.exitCode = 1;
});
