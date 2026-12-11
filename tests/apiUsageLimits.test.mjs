import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMidnightIn, parseProviderRateLimit, describeRateLimit } from '../src/lib/pathcom/rateLimits.js';
import { summarizeKeyLimits, summarizeUsersUsage, dailyLimitForRole } from '../src/lib/apiUsage/usageBreakdown.js';
import { describeBlockReset, formatWaitUntil, summarizePathcomUsage } from '../src/lib/pathcom/usage.js';

const geminiDaily429 = {
  error: {
    code: 429,
    status: 'RESOURCE_EXHAUSTED',
    message: 'You exceeded your current quota. Please retry in 33.2s.',
    details: [
      {
        '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
        violations: [
          {
            quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
            quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier',
            quotaDimensions: { location: 'global', model: 'gemini-2.5-flash' },
            quotaValue: '250'
          }
        ]
      },
      { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '33s' }
    ]
  }
};

test('un 429 diario de Gemini dice qué cuota, de cuánto, en qué modelo y que se libera a medianoche del Pacífico', () => {
  const now = new Date('2026-12-05T20:00:00Z');
  const info = parseProviderRateLimit({ provider: 'gemini', status: 429, body: geminiDaily429, model: 'gemini-3-flash-preview', now });
  assert.equal(info.kind, 'requests_per_day');
  assert.equal(info.quota_value, 250);
  assert.equal(info.model, 'gemini-2.5-flash');
  assert.equal(info.retry_after_s, 33);
  // Medianoche del 6 de diciembre en Los Ángeles (PST, UTC-8) = 08:00 UTC.
  assert.equal(info.resets_at, '2026-12-06T08:00:00.000Z');
  assert.match(describeRateLimit(info), /peticiones por día agotada \(tope 250 en gemini-2\.5-flash\)/);
});

test('un 429 por minuto se libera según el retraso que pide el proveedor', () => {
  const now = new Date('2026-12-05T20:00:00Z');
  const body = {
    error: {
      code: 429,
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
          violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', quotaValue: '10' }]
        },
        { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }
      ]
    }
  };
  const info = parseProviderRateLimit({ provider: 'gemini', status: 429, body, model: 'gemini-2.5-flash', now });
  assert.equal(info.kind, 'requests_per_minute');
  assert.equal(info.resets_at, '2026-12-05T20:00:12.000Z');
  assert.equal(parseProviderRateLimit({ provider: 'gemini', status: 500, body: {}, now }), null);
});

test('la medianoche del Pacífico respeta el horario de verano', () => {
  assert.equal(nextMidnightIn('America/Los_Angeles', new Date('2026-07-01T12:00:00Z')).toISOString(), '2026-07-02T07:00:00.000Z');
});

const at = (iso) => new Date(iso).getTime();

test('la clave figura bloqueada solo mientras dura el 429 y sin respuestas correctas después', () => {
  const now = at('2026-12-05T20:00:30Z');
  const block = {
    model: 'gemini-2.5-flash',
    http_status: 429,
    success: false,
    created_at: '2026-12-05T20:00:10Z',
    rate_limit_info: { kind: 'requests_per_day', quota_value: 250, model: 'gemini-2.5-flash', resets_at: '2026-12-06T08:00:00Z' }
  };
  const ok = (iso, model = 'gemini-flash-lite-latest') => ({ model, http_status: 200, success: true, total_tokens: 1000, created_at: iso });

  const blocked = summarizeKeyLimits([ok('2026-12-05T20:00:00Z'), block], now);
  assert.equal(blocked.blocked_now, true);
  assert.equal(blocked.last_block.quota_value, 250);
  assert.equal(blocked.rpm_current, 2);
  assert.equal(blocked.tpm_current, 1000);
  const flash = blocked.models.find((m) => m.model === 'gemini-2.5-flash');
  assert.equal(flash.rate_limited, 1);
  assert.equal(flash.observed_quota.kind, 'requests_per_day');

  const recovered = summarizeKeyLimits([block, ok('2026-12-05T20:00:20Z')], now);
  assert.equal(recovered.blocked_now, false);
  assert.equal(recovered.rate_limited_count, 1);
});

test('el consumo por usuario cuenta mensajes (no llamadas) contra el tope de su rol', () => {
  const logs = [
    { id: '1', user_id: 'U1', user_email: 'ana@x.pe', user_role: 'partner', turn_id: 't1', total_tokens: 500, created_at: '2026-12-05T10:00:00Z' },
    { id: '2', user_id: 'U1', user_email: 'ana@x.pe', user_role: 'partner', turn_id: 't1', total_tokens: 700, http_status: 429, created_at: '2026-12-05T10:00:01Z' },
    { id: '3', user_id: 'U1', user_email: 'ana@x.pe', user_role: 'partner', turn_id: 't2', total_tokens: 300, created_at: '2026-12-05T11:00:00Z' },
    { id: '4', ip_hash: 'abcdef123', user_role: 'guest', turn_id: 't3', total_tokens: 100, created_at: '2026-12-05T12:00:00Z' },
    { id: '5', total_tokens: 900, created_at: '2026-12-05T12:00:00Z' }
  ];
  const [ana, guest] = summarizeUsersUsage(logs);
  assert.equal(ana.turns, 2);
  assert.equal(ana.requests, 3);
  assert.equal(ana.total_tokens, 1500);
  assert.equal(ana.rate_limited, 1);
  assert.equal(ana.daily_limit, dailyLimitForRole('partner'));
  assert.equal(guest.role, 'guest');
  assert.match(guest.label, /^Visitante · abcdef/);
  assert.equal(summarizeUsersUsage(logs).length, 2);
});

test('el resumen para el chat incluye tu cuota y el bloqueo vigente con su reinicio', () => {
  const usage = summarizePathcomUsage({
    today_date: '2026-12-05',
    keys: [
      {
        key_id: 'server_gemini',
        scope: 'server',
        connected: true,
        rpm_limit: 15,
        usage_today: { rpm_current: 3, rate_limited_count: 2 },
        limits: { blocked_now: true, last_block: { message: 'x', resets_at: '2026-12-06T08:00:00Z' } }
      }
    ],
    user_limits: { enforced: false, policy: [], me: { turns: 4, daily_limit: 45 } }
  });
  assert.equal(usage.primary.blocked_now, true);
  assert.equal(usage.primary.rate_limited_count, 2);
  assert.equal(usage.me.turns, 4);
  assert.equal(formatWaitUntil('2026-12-06T08:00:00Z', at('2026-12-06T06:40:00Z')), 'en 1 h 20 min');
  assert.match(describeBlockReset(usage.primary.last_block, at('2026-12-06T07:50:00Z')), /^Se libera en 10 min \(03:00 hora Lima\)$/);
});

test('pasar el tope configurado no se muestra como "0 restan": la clave sigue respondiendo', async () => {
  const { describeTokenMeter } = await import('../src/lib/pathcom/usage.js');
  const over = describeTokenMeter({ tokens_used: 306_000, daily_token_limit: 250_000, blocked_now: false });
  assert.equal(over.state, 'over_cap');
  assert.equal(over.label, '+56.0k sobre tope');
  assert.equal(over.tone, 'warning');
  assert.equal(over.used_pct, 122);
  assert.match(over.title, /sigue respondiendo/);

  const ok = describeTokenMeter({ tokens_used: 50_000, daily_token_limit: 250_000 });
  assert.equal(ok.label, '200k restan');
  assert.equal(ok.pct, 20);

  const blocked = describeTokenMeter({ tokens_used: 1_000, daily_token_limit: 250_000, blocked_now: true, last_block: { resets_at: '2026-12-06T08:00:00Z' } }, at('2026-12-06T07:50:00Z'));
  assert.equal(blocked.label, 'Bloqueada');
  assert.match(blocked.title, /Se libera en 10 min/);
});
