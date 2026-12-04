// Mismo orden que la cadena de proveedores de agentEngine: la primera clave conectada es la que responde a Pathcom.
const PATHCOM_KEY_ORDER = ['server_gemini', 'server_openai', 'server_deepseek'];

export function sumTurnUsage(attemptLogs = []) {
  const logs = Array.isArray(attemptLogs) ? attemptLogs : [];
  const totals = logs.reduce(
    (acc, log) => ({
      prompt_tokens: acc.prompt_tokens + (Number(log.prompt_tokens) || 0),
      output_tokens: acc.output_tokens + (Number(log.output_tokens) || 0),
      total_tokens:
        acc.total_tokens +
        (Number(log.total_tokens) || (Number(log.prompt_tokens) || 0) + (Number(log.output_tokens) || 0))
    }),
    { prompt_tokens: 0, output_tokens: 0, total_tokens: 0 }
  );
  const answered = [...logs].reverse().find((log) => log.success);
  return {
    ...totals,
    calls: logs.length,
    provider: answered?.provider || null,
    model: answered?.model || null
  };
}

// Solo se exponen contadores y límites: nunca huellas de clave ni nombres de variables de entorno.
export function summarizePathcomUsage(apiUsageSummary) {
  const keys = (apiUsageSummary?.keys || [])
    .filter((k) => k.connected && k.scope === 'server' && PATHCOM_KEY_ORDER.includes(k.key_id))
    .sort((a, b) => PATHCOM_KEY_ORDER.indexOf(a.key_id) - PATHCOM_KEY_ORDER.indexOf(b.key_id))
    .map((k) => ({
      key_id: k.key_id,
      provider: k.provider,
      label: k.label,
      tier: k.tier,
      health_status: k.health_status,
      daily_token_limit: k.daily_token_limit,
      tokens_used: k.usage_today?.total_tokens || 0,
      prompt_tokens: k.usage_today?.prompt_tokens || 0,
      output_tokens: k.usage_today?.output_tokens || 0,
      remaining_tokens: k.usage_today?.remaining_tokens ?? k.daily_token_limit,
      token_pct: k.usage_today?.token_pct || 0,
      daily_request_limit: k.daily_request_limit,
      requests: k.usage_today?.requests || 0,
      remaining_requests: k.usage_today?.remaining_requests ?? k.daily_request_limit
    }));
  return {
    date: apiUsageSummary?.today_date || null,
    timezone: apiUsageSummary?.timezone || 'America/Lima',
    primary: keys[0] || null,
    keys
  };
}

export function formatTokenCount(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}k`;
  return String(n);
}
