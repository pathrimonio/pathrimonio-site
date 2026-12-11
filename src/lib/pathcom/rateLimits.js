// Gemini informa en el 429 qué cuota se agotó (google.rpc.QuotaFailure) y cuánto esperar (RetryInfo).
// Sus cuotas diarias se reinician a medianoche del Pacífico, no a medianoche de Lima.
const GEMINI_DAILY_RESET_TZ = 'America/Los_Angeles';

const QUOTA_KINDS = [
  [/PerDay/i, 'requests_per_day'],
  [/InputTokens.*PerMinute|TokensPerMinute/i, 'tokens_per_minute'],
  [/PerMinute/i, 'requests_per_minute']
];

export const RATE_LIMIT_KIND_LABELS = {
  requests_per_day: 'peticiones por día',
  requests_per_minute: 'peticiones por minuto',
  tokens_per_minute: 'tokens por minuto',
  insufficient_quota: 'saldo o facturación',
  unknown: 'cuota del proveedor'
};

function parseSeconds(value) {
  const match = String(value ?? '').match(/^([\d.]+)\s*(ms|s|m)?$/);
  if (!match) return null;
  const n = Number(match[1]);
  if (match[2] === 'ms') return Math.ceil(n / 1000);
  if (match[2] === 'm') return Math.ceil(n * 60);
  return Math.ceil(n);
}

function zonedOffsetMinutes(date, timeZone) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName')?.value || 'GMT';
  const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
}

/** Instante UTC de la próxima medianoche en la zona indicada. */
export function nextMidnightIn(timeZone, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now)
      .map((p) => [p.type, p.value])
  );
  const guess = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + 1));
  return new Date(guess.getTime() - zonedOffsetMinutes(guess, timeZone) * 60_000);
}

function readHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  return headers[name] ?? null;
}

export function readOpenAiRateHeaders(headers) {
  const info = {
    limit_requests: readHeader(headers, 'x-ratelimit-limit-requests'),
    remaining_requests: readHeader(headers, 'x-ratelimit-remaining-requests'),
    reset_requests: readHeader(headers, 'x-ratelimit-reset-requests'),
    limit_tokens: readHeader(headers, 'x-ratelimit-limit-tokens'),
    remaining_tokens: readHeader(headers, 'x-ratelimit-remaining-tokens'),
    reset_tokens: readHeader(headers, 'x-ratelimit-reset-tokens')
  };
  return Object.values(info).some(Boolean) ? info : null;
}

/**
 * Resume un rechazo por cuota del proveedor en datos que el portal puede explicar: qué límite, de cuánto,
 * en qué modelo y cuándo se libera. Devuelve null si la respuesta no fue un rechazo por cuota.
 */
export function parseProviderRateLimit({ provider, status, body = null, headers = null, model = null, now = new Date() }) {
  const error = body?.error || {};
  const isQuotaStatus = status === 429 || (provider === 'deepseek' && status === 402) || error.status === 'RESOURCE_EXHAUSTED';
  if (!isQuotaStatus) return null;

  const details = Array.isArray(error.details) ? error.details : [];
  const violation = details.find((d) => String(d['@type'] || '').endsWith('QuotaFailure'))?.violations?.[0] || null;
  const retryInfo = details.find((d) => String(d['@type'] || '').endsWith('RetryInfo'));
  const quotaId = violation?.quotaId || error.code || null;
  let kind = QUOTA_KINDS.find(([pattern]) => pattern.test(String(quotaId || '')))?.[1] || 'unknown';
  if (error.code === 'insufficient_quota' || (provider === 'deepseek' && status === 402)) kind = 'insufficient_quota';

  const openAi = provider === 'gemini' ? null : readOpenAiRateHeaders(headers);
  const retryInMessage = String(error.message || '').match(/retry in ([\d.]+)s/i);
  const retryAfter =
    parseSeconds(retryInfo?.retryDelay) ??
    parseSeconds(readHeader(headers, 'retry-after')) ??
    parseSeconds(openAi?.reset_requests) ??
    (retryInMessage ? Math.ceil(Number(retryInMessage[1])) : null);

  let resetsAt = null;
  if (kind === 'requests_per_day' && provider === 'gemini') resetsAt = nextMidnightIn(GEMINI_DAILY_RESET_TZ, now);
  else if (retryAfter) resetsAt = new Date(now.getTime() + retryAfter * 1000);
  else if (kind === 'requests_per_minute' || kind === 'tokens_per_minute') resetsAt = new Date(now.getTime() + 60_000);

  const quotaValue = Number(violation?.quotaValue) || Number(openAi?.limit_requests) || null;
  return {
    kind,
    quota_id: quotaId ? String(quotaId).slice(0, 120) : null,
    quota_value: quotaValue,
    model: violation?.quotaDimensions?.model || model || null,
    retry_after_s: retryAfter,
    resets_at: resetsAt ? resetsAt.toISOString() : null,
    ...(openAi ? { headers: openAi } : {})
  };
}

/** "Cuota de peticiones por día agotada (250 en gemini-2.5-flash)". */
export function describeRateLimit(info) {
  if (!info) return '';
  const label = RATE_LIMIT_KIND_LABELS[info.kind] || RATE_LIMIT_KIND_LABELS.unknown;
  const detail = [info.quota_value ? `tope ${info.quota_value}` : null, info.model ? `en ${info.model}` : null].filter(Boolean).join(' ');
  return `Cuota de ${label} agotada${detail ? ` (${detail})` : ''}`;
}
