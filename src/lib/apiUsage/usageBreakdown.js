import { ANON_IP_DAILY_AI_LIMIT, getAiDailyLimitForRole } from '../formalia/blueprintSchema.js';
import { describeRateLimit } from '../pathcom/rateLimits.js';

const MINUTE_MS = 60_000;
// Tras un 429 sin datos de reinicio, la clave se considera bloqueada este tiempo antes de darla por recuperada.
const BLOCK_GRACE_MS = 15 * MINUTE_MS;

export const USER_ROLE_LIMITS = [
  { role: 'guest', label: 'Visitante', daily_limit: ANON_IP_DAILY_AI_LIMIT, scope: 'por IP' },
  { role: 'user', label: 'Usuario', daily_limit: getAiDailyLimitForRole('user', true), scope: 'por cuenta' },
  { role: 'partner', label: 'Socio / Cliente', daily_limit: getAiDailyLimitForRole('partner', true), scope: 'por cuenta' },
  { role: 'collaborator', label: 'Colaborador', daily_limit: getAiDailyLimitForRole('collaborator', true), scope: 'por cuenta' },
  { role: 'admin', label: 'Administrador', daily_limit: getAiDailyLimitForRole('admin', true), scope: 'por cuenta' }
];

export function dailyLimitForRole(role) {
  return (USER_ROLE_LIMITS.find((r) => r.role === role) || USER_ROLE_LIMITS[1]).daily_limit;
}

const ts = (log) => new Date(log.created_at).getTime() || 0;
const newestFirst = (logs) => [...logs].sort((a, b) => ts(b) - ts(a));
const tokensOf = (log) => Number(log.total_tokens) || 0;

function describeBlock(log) {
  const info = log.rate_limit_info && log.rate_limit_info.kind ? log.rate_limit_info : null;
  return {
    at: log.created_at,
    model: log.model || info?.model,
    kind: info?.kind || 'unknown',
    quota_value: info?.quota_value || null,
    retry_after_s: info?.retry_after_s || null,
    resets_at: info?.resets_at || null,
    message: info ? describeRateLimit(info) : log.error_message || 'El proveedor rechazó la petición por cuota (HTTP 429).'
  };
}

/**
 * Detalle de límites de una clave a partir de sus llamadas de hoy: ritmo del último minuto, desglose por
 * modelo, el último bloqueo 429 y si sigue vigente o la clave ya volvió a responder.
 */
export function summarizeKeyLimits(keyTodayLogs = [], now = Date.now()) {
  const logs = newestFirst(keyTodayLogs);
  const lastMinute = logs.filter((l) => ts(l) >= now - MINUTE_MS);
  const blocks = logs.filter((l) => l.http_status === 429);
  const lastBlock = blocks[0] ? describeBlock(blocks[0]) : null;
  const succeededSinceBlock = lastBlock ? logs.some((l) => l.success && ts(l) > ts(blocks[0])) : false;
  const blockUntil = lastBlock
    ? lastBlock.resets_at
      ? new Date(lastBlock.resets_at).getTime()
      : ts(blocks[0]) + BLOCK_GRACE_MS
    : 0;

  const models = new Map();
  for (const l of logs) {
    const m = models.get(l.model) || {
      model: l.model,
      requests: 0,
      tokens: 0,
      errors: 0,
      rate_limited: 0,
      rpm_current: 0,
      tpm_current: 0,
      observed_quota: null
    };
    m.requests += 1;
    m.tokens += tokensOf(l);
    if (!l.success) m.errors += 1;
    if (l.http_status === 429) {
      m.rate_limited += 1;
      if (!m.observed_quota && l.rate_limit_info?.kind) m.observed_quota = describeBlock(l);
    }
    if (ts(l) >= now - MINUTE_MS) {
      m.rpm_current += 1;
      m.tpm_current += tokensOf(l);
    }
    models.set(l.model, m);
  }

  return {
    rpm_current: lastMinute.length,
    tpm_current: lastMinute.reduce((acc, l) => acc + tokensOf(l), 0),
    rate_limited_count: blocks.length,
    last_block: lastBlock,
    blocked_now: Boolean(lastBlock) && !succeededSinceBlock && blockUntil > now,
    models: [...models.values()].sort((a, b) => b.requests - a.requests)
  };
}

function userKey(log) {
  if (log.user_id) return `id:${log.user_id}`;
  if (log.user_email) return `mail:${String(log.user_email).toLowerCase()}`;
  if (log.ip_hash) return `ip:${log.ip_hash}`;
  return null;
}

/**
 * Consumo de hoy por usuario frente al tope diario de turnos de su rol. Un turno es un mensaje al chat;
 * puede gastar varias llamadas al proveedor (herramientas, reintentos con otro modelo).
 */
export function summarizeUsersUsage(todayLogs = []) {
  const users = new Map();
  for (const l of newestFirst(todayLogs)) {
    const key = userKey(l);
    if (!key) continue;
    const role = l.user_role || (l.user_id || l.user_email ? 'user' : 'guest');
    const u = users.get(key) || {
      user_key: key,
      user_id: l.user_id || null,
      user_email: l.user_email || null,
      label: l.user_email || (l.ip_hash ? `Visitante · ${String(l.ip_hash).slice(0, 6)}` : 'Usuario'),
      role,
      turnIds: new Set(),
      requests: 0,
      prompt_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
      rate_limited: 0,
      modules: new Set(),
      last_used_at: l.created_at
    };
    u.turnIds.add(l.turn_id || l.id);
    u.requests += 1;
    u.prompt_tokens += Number(l.prompt_tokens) || 0;
    u.output_tokens += Number(l.output_tokens) || 0;
    u.total_tokens += tokensOf(l);
    if (l.http_status === 429) u.rate_limited += 1;
    if (l.source_module) u.modules.add(l.source_module);
    users.set(key, u);
  }

  return [...users.values()]
    .map(({ turnIds, modules, ...u }) => {
      const dailyLimit = dailyLimitForRole(u.role);
      const turns = turnIds.size;
      return {
        ...u,
        turns,
        modules: [...modules],
        daily_limit: dailyLimit,
        remaining_turns: Math.max(0, dailyLimit - turns),
        turn_pct: Math.min(100, Math.round((turns / Math.max(1, dailyLimit)) * 100)),
        over_limit: turns > dailyLimit
      };
    })
    .sort((a, b) => b.total_tokens - a.total_tokens);
}
