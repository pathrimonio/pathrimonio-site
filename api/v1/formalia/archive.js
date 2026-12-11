import {
  getSession,
  listFormaliaSessionsArchive,
  saveSession,
  saveArtifactVersion,
  updateFormaliaSessionWorkspace,
  deleteFormaliaSessionRecord
} from '../../_lib/store.js';
import { resolveServerActor } from '../../_lib/pathcomStore.js';
import { authorizeFormaliaArchive, ownerFieldsFor } from '../../../src/lib/formalia/archiveAccess.js';

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}');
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
  if (!['GET', 'PATCH', 'DELETE'].includes(req.method)) {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const actor = await resolveActorSafely(req);
  const body = req.method === 'GET' ? {} : parseBody(req);

  if (req.method === 'GET') {
    const access = authorizeFormaliaArchive({ method: 'GET', actor });
    if (!access.ok) return res.status(access.status).json({ error: access.error });
    // La identidad sale del token, nunca de la query: antes cualquiera podía pedir lienzos ajenos.
    let sessions = await listFormaliaSessionsArchive({
      userId: actor.userId,
      userEmail: actor.userEmail,
      mineOnly: access.scope === 'mine'
    });
    const workspaceId = req.query?.workspace_id || null;
    if (workspaceId) sessions = sessions.filter((s) => s.workspace_id === workspaceId);
    return res.status(200).json({ total: sessions.length, sessions });
  }

  const sessionId = req.method === 'DELETE'
    ? req.query?.session_id || body.session_id
    : body.session_id || body.session?.session_id || req.query?.session_id;
  if (!sessionId) return res.status(400).json({ error: 'session_id requerido' });

  if (!actor?.authenticated) {
    return res.status(401).json({ error: authorizeFormaliaArchive({ method: req.method, actor }).error });
  }
  const existing = await getSession(sessionId);
  const access = authorizeFormaliaArchive({ method: req.method, actor, session: existing });
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  if (req.method === 'DELETE') {
    await deleteFormaliaSessionRecord(sessionId);
    return res.status(200).json({ deleted: true, session_id: sessionId });
  }

  const owner = ownerFieldsFor(actor, body);
  if (body.session && typeof body.session === 'object') {
    const { user_id: _uid, user_email: _mail, user_name: _name, ...sessionFields } = body.session;
    const saved = await saveSession({
      ...sessionFields,
      session_id: sessionId,
      workspace_id: body.workspace_id ?? body.session.workspace_id,
      workspace_name: body.workspace_name ?? body.session.workspace_name,
      project_id: body.project_id !== undefined ? body.project_id : body.session.project_id,
      canvas_title: body.canvas_title ?? body.session.canvas_title,
      ...(existing && !Object.keys(owner).length
        ? { user_id: existing.user_id, user_email: existing.user_email, user_name: existing.user_name }
        : owner),
      saved_to_account: body.saved_to_account !== undefined ? Boolean(body.saved_to_account) : true
    });
    if (Array.isArray(body.session.generated_files) && body.session.generated_files.length > 0) {
      await Promise.all(
        body.session.generated_files.slice(0, 12).map((art) => saveArtifactVersion({ ...art, session_id: sessionId }).catch(() => null))
      );
    }
    return res.status(200).json({ session: saved });
  }

  const updated = await updateFormaliaSessionWorkspace(sessionId, {
    workspace_id: body.workspace_id,
    workspace_name: body.workspace_name,
    project_id: body.project_id,
    canvas_title: body.canvas_title,
    ...owner,
    saved_to_account: body.saved_to_account
  });
  if (!updated) return res.status(404).json({ error: 'Sesión no encontrada' });
  return res.status(200).json({ session: updated });
}
