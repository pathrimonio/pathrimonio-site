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
      remaining_requests: k.usage_today?.remaining_requests ?? k.daily_request_limit,
      rpm_limit: k.rpm_limit,
      rpm_current: k.usage_today?.rpm_current || 0,
      tpm_current: k.usage_today?.tpm_current || 0,
      rate_limited_count: k.usage_today?.rate_limited_count || 0,
      blocked_now: Boolean(k.limits?.blocked_now),
      last_block: k.limits?.last_block || null
    }));
  return {
    date: apiUsageSummary?.today_date || null,
    timezone: apiUsageSummary?.timezone || 'America/Lima',
    primary: keys[0] || null,
    keys,
    me: apiUsageSummary?.user_limits?.me || null,
    user_policy: apiUsageSummary?.user_limits?.policy || [],
    user_limits_enforced: Boolean(apiUsageSummary?.user_limits?.enforced)
  };
}

/** El tope que se aplica cuenta solo los mensajes a Pathcom, no los de otros módulos de IA. */
export function withChatQuota(usage, quota) {
  return {
    ...usage,
    me: {
      ...(usage.me || {}),
      turns: quota.turns,
      daily_limit: quota.limit,
      remaining_turns: quota.remaining,
      turn_pct: Math.min(100, Math.round((quota.turns / Math.max(1, quota.limit)) * 100)),
      over_limit: quota.user_exceeded
    },
    user_limits_enforced: true
  };
}

const CAP_WARNING_PCT = 80;

export function describeChatQuota(quota, { isStaff = false } = {}) {
  const portalOnly = 'Mientras tanto respondo solo con los datos del portal.';
  if (quota.user_exceeded) {
    return { blockedNotice: `Llegaste a tu tope de ${quota.limit} mensajes con IA por hoy; se renueva a medianoche (hora de Lima). ${portalOnly}`, warning: null };
  }
  if (quota.cap_exceeded) {
    return { blockedNotice: `Pathcom alcanzó el tope de uso de IA del día; se renueva a medianoche (hora de Lima). ${portalOnly}`, warning: null };
  }
  const warning = isStaff && quota.cap_pct >= CAP_WARNING_PCT ? `Pathcom ya usó ${quota.cap_pct}% del tope diario de tokens del portal.` : null;
  return { blockedNotice: null, warning };
}

export function formatTokenCount(value) {
  const n = Number(value) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1)}k`;
  return String(n);
}

export function formatLimaTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
  } catch {
    return '';
  }
}

/** "en 14 min", "en 3 h 20 min" o "ya" si el instante pasó. */
export function formatWaitUntil(iso, now = Date.now()) {
  const ms = new Date(iso).getTime() - now;
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return 'ya';
  const totalMin = Math.ceil(ms / 60_000);
  if (totalMin < 60) return `en ${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `en ${h} h ${m} min` : `en ${h} h`;
}

/** Tras recuperarse la clave, un modelo con la cuota diaria agotada sigue sin servir hasta su reinicio. */
export function describeRecoveredBlock(block, now = Date.now()) {
  if (!block) return '';
  const pending = block.resets_at && new Date(block.resets_at).getTime() > now;
  return pending
    ? `La clave sigue respondiendo con otros modelos; ${block.model} queda sin cuota hasta las ${formatLimaTime(block.resets_at)} (${formatWaitUntil(block.resets_at, now)}).`
    : 'La clave volvió a responder después del bloqueo.';
}

/** Texto del bloqueo vigente: qué cuota y cuándo se libera, en hora de Lima. */
export function describeBlockReset(block, now = Date.now()) {
  if (!block) return '';
  if (block.resets_at) return `Se libera ${formatWaitUntil(block.resets_at, now)} (${formatLimaTime(block.resets_at)} hora Lima)`;
  if (block.retry_after_s) return `El proveedor pide esperar ${block.retry_after_s} s`;
  return 'El proveedor no indicó cuándo se libera';
}

/**
 * Estado del medidor de la clave. El tope diario de tokens lo configuramos nosotros y no bloquea: pasarlo
 * no significa que la IA deje de responder. Solo un 429 vigente del proveedor la deja sin servicio.
 */
export function describeTokenMeter(key, now = Date.now()) {
  if (!key) return null;
  const used = Number(key.tokens_used) || 0;
  const cap = Number(key.daily_token_limit) || 0;
  const over = cap ? Math.max(0, used - cap) : 0;
  const usedPct = cap ? Math.round((used / cap) * 100) : 0;
  const pct = Math.min(100, usedPct);

  if (key.blocked_now) {
    return {
      state: 'blocked',
      used_pct: usedPct,
      label: 'Bloqueada',
      pct: 100,
      tone: 'blocked',
      title: `El proveedor bloqueó la clave (HTTP 429). ${key.last_block ? describeBlockReset(key.last_block, now) : ''}`.trim()
    };
  }
  if (over > 0) {
    return {
      state: 'over_cap',
      used_pct: usedPct,
      label: `+${formatTokenCount(over)} sobre tope`,
      pct: 100,
      tone: 'warning',
      over_tokens: over,
      title: `Tokens de API hoy: ${formatTokenCount(used)}, ${formatTokenCount(over)} por encima del tope configurado de ${formatTokenCount(cap)}. Es una referencia: la clave sigue respondiendo mientras el proveedor no la bloquee.`
    };
  }
  return {
    state: 'ok',
      used_pct: usedPct,
    label: `${formatTokenCount(Math.max(0, cap - used))} restan`,
    pct,
    tone: pct >= 90 ? 'blocked' : pct >= 70 ? 'warning' : 'ok',
    over_tokens: 0,
    title: `Tokens de API hoy: ${formatTokenCount(used)} de ${formatTokenCount(cap)} (tope configurado) · restan ${formatTokenCount(Math.max(0, cap - used))}`
  };
}
