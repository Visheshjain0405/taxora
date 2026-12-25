import { Client } from '../models/Client.js';

const STOP_WORDS = new Set([
  'mr',
  'mrs',
  'ms',
  'shri',
  'smt',
  'dr',
  'ca',
  'm/s',
  'ms.',
  'pvt',
  'private',
  'ltd',
  'limited',
  'llp',
  'and',
  'co',
  'company',
  'associates',
  'enterprises',
]);

function normalizeEntityName(raw) {
  if (!raw) return '';
  return String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok && !STOP_WORDS.has(tok))
    .join(' ')
    .trim();
}

function tokenSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;

  if (a.includes(b) || b.includes(a)) {
    const shorter = Math.min(a.length, b.length);
    const longer = Math.max(a.length, b.length);
    return Number((0.75 + 0.2 * (shorter / longer)).toFixed(3));
  }

  const tokensA = new Set(a.split(' ').filter(Boolean));
  const tokensB = new Set(b.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) overlap += 1;
  }
  if (overlap === 0) return 0;

  const union = new Set([...tokensA, ...tokensB]).size;
  return Number((overlap / union).toFixed(3));
}

export async function matchClientForFirm({
  firmId,
  extractedClientName,
  maskedIdentifier = null,
}) {
  const normalizedExtracted = normalizeEntityName(extractedClientName);
  if (!normalizedExtracted) {
    return {
      matchStatus: 'UNMATCHED',
      suggestedClientId: null,
      suggestedClientCode: '',
      suggestedClientName: '',
      confidence: 0,
      reason: 'No client name was clearly identifiable in the document.',
      alternatives: [],
    };
  }

  // Strictly scope client search to the authenticated firm only
  const firmClients = await Client.find({
    firmId,
    isDeleted: false,
    status: 'ACTIVE',
  })
    .select('_id clientId fullName companyName panLast4')
    .lean();

  if (firmClients.length === 0) {
    return {
      matchStatus: 'UNMATCHED',
      suggestedClientId: null,
      suggestedClientCode: '',
      suggestedClientName: '',
      confidence: 0,
      reason: 'No active clients found in this firm.',
      alternatives: [],
    };
  }

  const last4Hint = maskedIdentifier ? String(maskedIdentifier).slice(-4).toUpperCase() : '';

  const scored = [];
  for (const client of firmClients) {
    const normFull = normalizeEntityName(client.fullName);
    const normCompany = normalizeEntityName(client.companyName);

    const scoreFull = tokenSimilarity(normalizedExtracted, normFull);
    const scoreCompany = tokenSimilarity(normalizedExtracted, normCompany);
    let score = Math.max(scoreFull, scoreCompany);
    let reason =
      scoreCompany > scoreFull
        ? 'Matched against company name'
        : 'Matched against client full name';

    if (last4Hint && client.panLast4 && client.panLast4.toUpperCase() === last4Hint && score > 0) {
      score = Math.min(1, Number((score + 0.12).toFixed(3)));
      reason += ' + masked identifier suffix';
    }

    if (score >= 0.35) {
      scored.push({
        clientId: client._id,
        clientCode: client.clientId || '',
        fullName: client.fullName || '',
        companyName: client.companyName || '',
        confidence: score,
        reason,
      });
    }
  }

  scored.sort((a, b) => b.confidence - a.confidence);

  if (scored.length === 0) {
    return {
      matchStatus: 'UNMATCHED',
      suggestedClientId: null,
      suggestedClientCode: '',
      suggestedClientName: '',
      confidence: 0,
      reason: 'No matching client found in your firm.',
      alternatives: [],
    };
  }

  const top = scored[0];
  const matchStatus = top.confidence >= 0.72 ? 'MATCHED' : 'LOW_CONFIDENCE';

  return {
    matchStatus,
    suggestedClientId: top.clientId,
    suggestedClientCode: top.clientCode,
    suggestedClientName: top.fullName,
    confidence: top.confidence,
    reason: top.reason,
    alternatives: scored.slice(1, 4),
  };
}
