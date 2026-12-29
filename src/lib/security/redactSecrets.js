const REDACTED = '[REDACTADO]';
const SECRET_VALUE_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, REDACTED],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, REDACTED],
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,}\b/g, REDACTED],
  [/\bsb_secret_[A-Za-z0-9_-]{12,}/g, REDACTED],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{30,}\b/g, REDACTED],
  // Formato nuevo de las claves de Google AI Studio.
  [/\bAQ\.[A-Za-z0-9_-]{20,}/g, REDACTED],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, REDACTED],
  [/\bsbp_[A-Za-z0-9]{30,}\b/g, REDACTED],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}\b/g, REDACTED],
  // `_key` y no `key` a secas: `primaryKey: 'id_cliente'` es modelado de datos, no un secreto.
  [/([A-Za-z0-9_]*(?:api_?key|secret|password|passwd|token|service_?role|_key)\s*[:=]\s*)(['"`])[^'"`\s]{8,}\2/gi, `$1$2${REDACTED}$2`]
];

export function redactSecrets(text) {
  return SECRET_VALUE_PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), String(text ?? ''));
}
