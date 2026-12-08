import {
  getApiUsageSummary,
  probeConnectedServerKeys,
  recordApiUsageEvent,
  updateApiKeyQuotaLimit
} from '../../_lib/store.js';
import { resolveServerActor } from '../../_lib/pathcomStore.js';
import { authorizeApiUsageRequest, sanitizeClientUsageEvent } from '../../../src/lib/apiUsage/adminAccess.js';

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

async function resolveActorSafely(req) {
  try {
    return await resolveServerActor(req);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = req.method === 'GET' ? {} : parseBody(req);
  const actor = await resolveActorSafely(req);
  const access = authorizeApiUsageRequest({ method: req.method, action: body.action || null, actor });
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  // Quien llega aquí con GET, probe o PATCH ya es staff: el resumen incluye el detalle por usuario.
  const staffSummary = (days) => getApiUsageSummary({ days, includeUsers: true });

  if (req.method === 'GET') {
    try {
      const days = Math.min(30, Math.max(1, Number(req.query?.days) || 7));
      return res.status(200).json(await staffSummary(days));
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Error consultando consumo de API.' });
    }
  }

  if (req.method === 'POST' && body.action === 'probe') {
    try {
      const probes = await probeConnectedServerKeys();
      return res.status(200).json({ ok: true, probes, summary: await staffSummary(7) });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'No se pudo verificar las claves conectadas.' });
    }
  }

  if (req.method === 'POST' && body.action === 'record_event') {
    if (!body.event) return res.status(400).json({ error: 'Falta el evento de consumo.' });
    try {
      const saved = await recordApiUsageEvent(sanitizeClientUsageEvent(body.event, actor));
      return res.status(201).json({ ok: true, event: { id: saved?.id || null } });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Error registrando evento de API.' });
    }
  }

  if (req.method === 'PATCH') {
    if (!body.key_id) {
      return res.status(400).json({ error: 'key_id es obligatorio.' });
    }
    try {
      const updated = await updateApiKeyQuotaLimit({ ...body, updated_by: actor.userEmail || actor.userName || 'Admin' });
      return res.status(200).json({ ok: true, quota: updated, summary: await staffSummary(7) });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Error actualizando límite de cuota.' });
    }
  }

  return res.status(400).json({ error: 'Acción POST no soportada.' });
}
