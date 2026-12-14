import { runPathcomAgentTurn } from '../../src/lib/pathcom/agentEngine.js';
import {
  canReviewApprovalItem,
  filterVisibleSiteProjects,
  isPathcomStaffRole
} from '../../src/lib/pathcom/rbacPolicy.js';
import { executePathcomTool } from '../../src/lib/pathcom/toolExecutor.js';
import { validateInboxPayload } from '../../src/lib/projectInbox.js';
import {
  getServerPathcomRepo,
  getSupabaseServerClient,
  loadPathcomFeatureFlags,
  resolveServerActor
} from '../_lib/pathcomStore.js';
import { canReadArchifyProject, findArchifyEntry, listReadableArchifyEntries, readArchifyHtml, readArchifyManifest } from '../_lib/archifyFiles.js';
import { countApiUsageEventsToday, getApiUsageSummary, getClientIp, hashClientIp, recordApiUsageEvent } from '../_lib/store.js';
import { readAnthropicKey, readPositiveIntEnv } from '../../src/lib/ai/anthropicConfig.js';
import { handleMemoryTool } from '../../src/lib/pathcom/memoryTool.js';
import { assessToolCall, listDecisions, saveDecision } from '../../src/lib/pathcom/risk/riskGate.js';
import { buildDecisionRecord } from '../../src/lib/pathcom/risk/changeRisk.js';
import { sumTurnUsage, summarizePathcomUsage } from '../../src/lib/pathcom/usage.js';
import { createLocalRepoReader, isLocalRepoAccessAllowed } from '../_lib/localRepoFiles.js';
import { hasDocsDir, listRepoDocs, readRepoDoc } from '../_lib/repoDocs.js';
import { buildChatTurnMessages, normalizeChatProjectId, pickTurnHistory, sanitizeClientHistory } from '../../src/lib/pathcom/chatHistory.js';

function resolveRouteAction(req) {
  if (req.query?.action) return String(req.query.action);
  const cleanUrl = String(req.url || '').split('?')[0];
  if (cleanUrl.endsWith('/chat')) return 'chat';
  if (cleanUrl.endsWith('/approvals')) return 'approvals';
  if (cleanUrl.endsWith('/projects')) return 'site_projects';
  if (cleanUrl.endsWith('/pathway-sync')) return 'pathway_sync';
  if (cleanUrl.endsWith('/history')) return 'history';
  if (cleanUrl.endsWith('/memory')) return 'memory';
  if (cleanUrl.endsWith('/usage')) return 'usage';
  if (cleanUrl.endsWith('/docs')) return 'docs';
  if (cleanUrl.endsWith('/decisions')) return 'decisions';
  if (/\/timeline$/.test(cleanUrl)) return 'timeline';
  if (/\/logs$/.test(cleanUrl)) return 'logs';
  if (/\/validate$/.test(cleanUrl)) return 'validate';
  if (/\/market\/paths$/.test(cleanUrl)) return 'market_list';
  if (/\/project-inbox$/.test(cleanUrl)) return 'project_inbox';
  if (/\/intelligence$/.test(cleanUrl)) return 'intelligence';
  if (/\/archify$/.test(cleanUrl)) return 'archify';
  return 'market_list';
}

function parseJsonBody(req) {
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

// Claude es de pago: por defecto solo responde a quien inició sesión y con un tope diario de llamadas para
// todo el portal. Al pasar el tope, Pathcom sigue con Gemini o con el router determinista.
export async function isAnthropicAllowedForTurn(actor) {
  if (!readAnthropicKey()) return false;
  if (!actor?.authenticated && process.env.PATHCOM_ANTHROPIC_GUESTS !== '1') return false;
  const limit = readPositiveIntEnv('ANTHROPIC_DAILY_CALL_LIMIT', 300);
  if (limit === 0) return false;
  try {
    return (await countApiUsageEventsToday({ provider: 'anthropic' })) < limit;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  const action = resolveRouteAction(req);
  const body = parseJsonBody(req);
  const actor = await resolveServerActor(req);
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const baseRepo = getServerPathcomRepo({
    accessToken: authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
  });
  // Se deriva por prototipo: el repo en memoria es compartido entre peticiones y no debe quedar con lectura local.
  const repo = isLocalRepoAccessAllowed(req) ? Object.assign(Object.create(baseRepo), { localRepos: createLocalRepoReader() }) : baseRepo;
  const featureFlags = await loadPathcomFeatureFlags();

  // 1. POST /api/v1/pathcom/chat
  if (action === 'chat') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const message = String(body.message || '').trim();
    if (!message) {
      return res.status(400).json({ error: 'El mensaje para Pathcom no puede estar vacío.' });
    }

    const clientTimezone = body.client_timezone || actor.timezone || 'America/Lima';
    const rawProjectId = String(body.project_id ?? '').trim();
    const chatProjectId = normalizeChatProjectId(rawProjectId);
    const contextProjectId = rawProjectId === 'all' ? 'all' : chatProjectId;
    const clientHistory = sanitizeClientHistory(body.history);
    const history = pickTurnHistory({
      clientHistory,
      storedHistory: actor.userId && !clientHistory.length ? await repo.listChatMessages(actor.userId, { projectId: chatProjectId }) : []
    });

    const turnResult = await runPathcomAgentTurn({
      message,
      actor,
      repo,
      featureFlags,
      clientTimezone,
      history,
      contextProjectId,
      anthropicAllowed: await isAnthropicAllowedForTurn(actor),
      contextProject: contextProjectId
        ? {
            id: String(contextProjectId),
            name: body.project_name ? String(body.project_name).slice(0, 120) : null,
            memberRole: body.project_role ? String(body.project_role).slice(0, 80) : null
          }
        : null
    });

    if (Array.isArray(turnResult.attempt_logs)) {
      const attribution = {
        user_id: actor.userId || null,
        user_email: actor.userEmail || null,
        user_role: actor.roleCode || 'guest',
        ip_hash: actor.userId ? null : hashClientIp(getClientIp(req)),
        turn_id: `turn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      };
      await Promise.all(turnResult.attempt_logs.map((ev) => recordApiUsageEvent({ ...ev, ...attribution }).catch(() => null)));
    }

    let historyPersisted = null;
    if (actor.userId) {
      historyPersisted = true;
      for (const msg of buildChatTurnMessages({ actor, projectId: chatProjectId, message, turnResult })) {
        const saved = await repo.saveChatMessage(msg);
        if (saved?.persisted === false) historyPersisted = false;
      }
    }

    return res.status(200).json({
      actor: {
        authenticated: actor.authenticated,
        role_code: actor.roleCode,
        user_id: actor.userId,
        user_name: actor.userName
      },
      reply_text: turnResult.reply_text,
      tool_executions: turnResult.tool_executions,
      rbac_denied: Boolean(turnResult.rbac_denied),
      engine_source: turnResult.engine_source,
      usage: sumTurnUsage(turnResult.attempt_logs),
      history_persisted: historyPersisted
    });
  }

  // 2. GET /api/v1/paths/:userId/timeline
  if (action === 'timeline') {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const cleanUrl = String(req.url || '').split('?')[0];
    const urlUserMatch = cleanUrl.match(/\/paths\/([^/]+)\/timeline/);
    const requestedUserId = req.query?.userId || urlUserMatch?.[1] || null;
    const marketPathId = req.query?.market_path_id || null;

    const normalizedTargetUser =
      requestedUserId === 'me'
        ? actor.userId
        : requestedUserId === 'all'
          ? null
          : requestedUserId;

    const result = await executePathcomTool({
      actor,
      toolName: 'path_log_tool',
      operation: 'list_timeline',
      args: {
        user_id: normalizedTargetUser,
        market_path_id: marketPathId,
        order: req.query?.order === 'asc' ? 'asc' : 'desc'
      },
      repo,
      featureFlags
    });

    if (!result.ok) {
      return res.status(result.rbac_denied ? 403 : 400).json(result);
    }
    return res.status(200).json({
      user_id: requestedUserId === 'me' ? actor.userId : requestedUserId,
      logs: result.data.logs,
      total: result.data.total
    });
  }

  // 3. POST /api/v1/paths/logs
  if (action === 'logs') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const result = await executePathcomTool({
      actor,
      toolName: 'path_log_tool',
      operation: 'create_log',
      args: {
        title: body.title,
        content: body.content,
        duration_minutes: body.duration_minutes,
        progress_percent: body.progress_percent,
        market_path_id: body.market_path_id || null,
        client_timezone: body.client_timezone || actor.timezone
      },
      repo,
      featureFlags
    });

    if (!result.ok) {
      return res.status(result.rbac_denied ? 403 : 400).json(result);
    }
    return res.status(201).json(result.data.log);
  }

  // 4. GET /api/v1/market/paths
  if (action === 'market_list') {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const result = await executePathcomTool({
      actor,
      toolName: 'market_curator_tool',
      operation: 'list_market',
      args: { category: req.query?.category || null },
      repo,
      featureFlags
    });
    if (!result.ok) return res.status(403).json(result);
    return res.status(200).json({ paths: result.data.paths });
  }

  // 5. POST /api/v1/market/paths/:id/validate
  if (action === 'validate') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const cleanUrl = String(req.url || '').split('?')[0];
    const urlPathMatch = cleanUrl.match(/\/market\/paths\/([^/]+)\/validate/);
    const marketPathId = req.query?.id || urlPathMatch?.[1] || body.market_path_id;

    const result = await executePathcomTool({
      actor,
      toolName: 'market_curator_tool',
      operation: 'record_validation',
      args: {
        market_path_id: marketPathId,
        score: body.score,
        feedback: body.feedback
      },
      repo,
      featureFlags
    });

    if (!result.ok) {
      return res.status(result.rbac_denied ? 403 : 400).json(result);
    }
    return res.status(200).json(result.data);
  }

  // 6. GET / PATCH /api/v1/pathcom/approvals
  if (action === 'approvals') {
    if (req.method === 'GET') {
      const check = canReviewApprovalItem({ roleCode: actor.roleCode, actionType: 'read' });
      if (!check.allowed) {
        return res.status(403).json({ error: check.reason, code: 'RBAC_FORBIDDEN' });
      }
      const items = await repo.listActionQueue({ status: req.query?.status || null });
      return res.status(200).json({ approvals: items });
    }

    if (req.method === 'PATCH') {
      const itemId = body.id || req.query?.id;
      const decision = String(body.status || body.decision || '').toUpperCase();
      if (!itemId || !['APPROVED', 'REJECTED'].includes(decision)) {
        return res.status(400).json({ error: 'Se requiere id y status (APPROVED o REJECTED).' });
      }
      const targetItem = repo.getActionQueueItem
        ? await repo.getActionQueueItem(itemId)
        : (await repo.listActionQueue()).find((q) => q.id === itemId);

      const check = canReviewApprovalItem({
        roleCode: actor.roleCode,
        actionType: 'resolve',
        item: targetItem
      });
      if (!check.allowed) {
        return res.status(403).json({ error: check.reason, code: 'RBAC_FORBIDDEN' });
      }
      if (!targetItem) {
        return res.status(404).json({ error: 'Solicitud en cola no encontrada.' });
      }

      const resolved = await repo.resolveActionQueueItem({
        id: itemId,
        decision,
        reviewerEmail: actor.userEmail || actor.userName,
        reviewNote: body.review_note || ''
      });
      const updatedProjects = filterVisibleSiteProjects(await repo.listSiteProjects(), actor);
      return res.status(200).json({ approval: resolved, site_projects: updatedProjects });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 7. GET /api/v1/pathcom/projects (y POST para crear borrador o solicitar aprobación CMS)
  if (action === 'site_projects') {
    if (req.method === 'GET') {
      const all = await repo.listSiteProjects();
      return res.status(200).json({
        projects: filterVisibleSiteProjects(all, actor),
        feature_flags: featureFlags
      });
    }
    if (req.method === 'POST') {
      const op = body.request_publish ? 'request_publish' : 'create_section_draft';
      const result = await executePathcomTool({
        actor,
        toolName: 'site_cms_tool',
        operation: op,
        args: body,
        repo,
        featureFlags
      });
      if (!result.ok) {
        return res.status(result.rbac_denied ? 403 : 400).json(result);
      }
      return res.status(200).json(result.data);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 8. POST /api/v1/pathcom/pathway-sync
  if (action === 'pathway_sync') {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    const result = await executePathcomTool({
      actor,
      toolName: 'pathway_bridge_tool',
      operation: 'import_pathway_logs',
      args: { client_timezone: body.client_timezone || actor.timezone },
      repo,
      featureFlags
    });
    if (!result.ok) {
      return res.status(result.rbac_denied ? 403 : 400).json(result);
    }
    return res.status(200).json(result.data);
  }

  // GET /api/v1/pathcom/memory?project_id=&q=  ·  DELETE /api/v1/pathcom/memory?id=
  if (action === 'memory') {
    if (!actor.userId) return res.status(401).json({ error: 'Inicia sesión para ver la memoria de Pathcom.' });
    const projectId = normalizeChatProjectId(req.query?.project_id);
    if (req.method === 'GET') {
      const result = await handleMemoryTool({
        actor,
        operation: req.query?.q ? 'search_memory' : 'list_memories',
        args: { project_id: projectId, query: req.query?.q || '', limit: 30 },
        repo
      });
      return res.status(result.ok ? 200 : 400).json({ project_id: projectId, memories: result.data?.memories || [], error: result.error });
    }
    if (req.method === 'DELETE') {
      const result = await handleMemoryTool({ actor, operation: 'forget_memory', args: { memory_id: req.query?.id }, repo });
      return res.status(result.ok ? 200 : 404).json(result);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // GET/POST /api/v1/pathcom/decisions — bitácora de decisiones y riesgos de cambios
  if (action === 'decisions') {
    if (!actor.userId) return res.status(401).json({ error: 'Inicia sesión para ver la bitácora de decisiones.' });
    const projectId = normalizeChatProjectId(req.query?.project_id ?? body.project_id);
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      const decisions = await listDecisions(repo, {
        userId: actor.userId,
        projectId,
        status: req.query?.status || null,
        limit: Number(req.query?.limit) || 50,
        includeAllUsers: isPathcomStaffRole(actor.roleCode)
      });
      return res.status(200).json({ project_id: projectId, decisions });
    }
    if (req.method === 'POST') {
      // Acciones aplicadas desde los botones de Inteligencia: el riesgo se recalcula aquí, no se confía en el cliente.
      const operation = String(body.operation || '');
      const status = ['executed', 'failed', 'cancelled'].includes(body.status) ? body.status : 'executed';
      const args = body.args && typeof body.args === 'object' ? body.args : {};
      const assessment = await assessToolCall({ repo, actor, toolName: 'sdd_intelligence_tool', operation, args });
      if (!assessment) return res.status(400).json({ error: 'La operación no corresponde a un cambio del software.' });
      const decision = await saveDecision(
        repo,
        buildDecisionRecord({
          id: `DEC-${Date.now().toString(36).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
          actor,
          assessment,
          toolName: 'sdd_intelligence_tool',
          operation,
          args,
          status,
          source: 'intelligence_ui',
          resultSummary: body.result_summary ? String(body.result_summary).slice(0, 500) : null
        })
      );
      return res.status(200).json({ decision });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // GET /api/v1/pathcom/docs[?path=docs/x.md]: documentos reales de docs/ de este repositorio.
  // Son diseño interno: solo para el equipo, nunca en el bundle público.
  if (action === 'docs') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    if (!actor.authenticated) return res.status(401).json({ error: 'Inicia sesión para ver la documentación.' });
    if (!isPathcomStaffRole(actor.roleCode)) {
      return res.status(403).json({ error: 'La documentación interna es solo para colaboradores y administradores.', code: 'RBAC_FORBIDDEN' });
    }
    res.setHeader('Cache-Control', 'no-store');
    const root = process.cwd();
    const requested = req.query?.path;
    if (!requested) {
      return res.status(200).json({ project_id: 'pathrimonio-site', docs_dir_present: hasDocsDir(root), docs: listRepoDocs(root) });
    }
    const doc = readRepoDoc(root, requested);
    if (!doc) return res.status(404).json({ error: 'Ese documento no está en docs/.' });
    return res.status(200).json({ project_id: 'pathrimonio-site', doc });
  }

  // GET /api/v1/pathcom/archify[?project_id=x&slug=y]: diagramas de arquitectura empaquetados en private/archify.
  // Ya no son públicos: lista y HTML solo para quien inició sesión y puede leer el proyecto.
  if (action === 'archify') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    res.setHeader('Cache-Control', 'no-store');
    if (!actor.authenticated) return res.status(401).json({ error: 'Inicia sesión para ver los diagramas de arquitectura.', code: 'AUTH_REQUIRED' });
    const sb = getSupabaseServerClient();
    const projectId = req.query?.project_id ? String(req.query.project_id) : null;
    const slug = req.query?.slug ? String(req.query.slug) : null;
    if (!projectId || !slug) {
      return res.status(200).json({ artifacts: await listReadableArchifyEntries(actor, sb) });
    }
    if (!(await canReadArchifyProject(actor, projectId, sb))) {
      return res.status(403).json({ error: 'No tienes acceso a la arquitectura de este proyecto.', code: 'RBAC_FORBIDDEN' });
    }
    const entry = findArchifyEntry(readArchifyManifest(), projectId, slug);
    const html = entry ? readArchifyHtml(entry) : null;
    if (!html) return res.status(404).json({ error: 'Ese diagrama no está disponible.' });
    return res.status(200).json({ project_id: projectId, slug, html_content: html });
  }

  // GET /api/v1/pathcom/usage
  if (action === 'usage') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    if (!actor.authenticated) return res.status(401).json({ error: 'Inicia sesión para ver el consumo de tokens.' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.status(200).json(summarizePathcomUsage(await getApiUsageSummary({ days: 1, me: actor })));
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'No se pudo calcular el consumo.' });
    }
  }

  // 9. GET /api/v1/pathcom/history
  if (action === 'history') {
    const projectId = normalizeChatProjectId(req.query?.project_id);
    const messages = actor.userId ? await repo.listChatMessages(actor.userId, { projectId }) : [];
    return res.status(200).json({
      project_id: projectId,
      actor: {
        authenticated: actor.authenticated,
        role_code: actor.roleCode,
        user_id: actor.userId,
        user_name: actor.userName
      },
      messages,
      feature_flags: featureFlags
    });
  }

  // 10. GET/POST/PATCH/DELETE /api/v1/project-inbox
  if (action === 'project_inbox') {
    if (req.method === 'GET') {
      const projectId = req.query?.project_id || 'all';
      const type = req.query?.type || 'all';
      const status = req.query?.status || 'all';
      const items = await repo.listProjectInboxItems({ projectId, type, status });
      const canSeeContacts = actor.roleCode === 'admin' || actor.roleCode === 'collaborator';
      if (canSeeContacts) return res.status(200).json({ items });
      // Fuera del equipo, el buzón público no muestra datos de contacto de terceros.
      const ownEmail = actor.authenticated ? String(actor.userEmail || '').trim().toLowerCase() : '';
      const publicItems = (items || []).map((item) => {
        const isOwn = ownEmail && String(item.reporter_email || '').trim().toLowerCase() === ownEmail;
        return isOwn ? item : { ...item, reporter_email: null, reporter_user_id: null };
      });
      return res.status(200).json({ items: publicItems });
    }

    if (req.method === 'POST') {
      const validation = validateInboxPayload({
        ...body,
        reporter_user_id: actor.authenticated ? actor.userId : (body.reporter_user_id || null),
        reporter_name: body.reporter_name || (actor.authenticated ? actor.userName : ''),
        reporter_email: body.reporter_email || (actor.authenticated ? actor.userEmail : ''),
        reporter_role: body.reporter_role || (actor.authenticated ? actor.roleCode : 'external_user')
      });
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }
      const isStaffAuthor = actor.roleCode === 'admin' || actor.roleCode === 'collaborator';
      const newItem = isStaffAuthor
        ? validation.value
        : {
            // Un registro nuevo de fuera del equipo nace abierto y sin respuesta ni votos.
            ...validation.value,
            status: 'open',
            staff_response: null,
            reviewed_by: null,
            reviewed_at: null,
            upvotes: 0
          };
      const created = await repo.createProjectInboxItem(newItem);
      return res.status(201).json({ status: 'ok', item: created });
    }

    if (req.method === 'PATCH') {
      const itemId = String(body.id || req.query?.id || '').trim();
      if (!itemId) {
        return res.status(400).json({ error: 'Falta el id del registro del buzón.' });
      }
      if (body.action === 'upvote') {
        const updated = await repo.upvoteProjectInboxItem(itemId);
        if (!updated) return res.status(404).json({ error: 'Registro no encontrado.' });
        const voterIsStaff = actor.roleCode === 'admin' || actor.roleCode === 'collaborator';
        return res.status(200).json({
          status: 'ok',
          item: voterIsStaff ? updated : { ...updated, reporter_email: null, reporter_user_id: null }
        });
      }
      const isStaff = actor.roleCode === 'admin' || actor.roleCode === 'collaborator';
      if (!isStaff) {
        return res.status(403).json({ error: 'Solo colaboradores o administradores pueden gestionar el estado del buzón.' });
      }
      const patch = {};
      if (body.status) patch.status = String(body.status).trim();
      if (body.staff_response !== undefined) {
        patch.staff_response = body.staff_response ? String(body.staff_response).trim() : null;
      }
      patch.reviewed_by = actor.userName || actor.userEmail || 'Staff Pathrimonio';
      patch.reviewed_at = new Date().toISOString();
      const updated = await repo.updateProjectInboxItem(itemId, patch);
      if (!updated) return res.status(404).json({ error: 'Registro no encontrado.' });
      return res.status(200).json({ status: 'ok', item: updated });
    }

    if (req.method === 'DELETE') {
      const isStaff = actor.roleCode === 'admin' || actor.roleCode === 'collaborator';
      if (!isStaff) {
        return res.status(403).json({ error: 'Solo colaboradores o administradores pueden eliminar ítems del buzón.' });
      }
      const itemId = String(req.query?.id || body.id || '').trim();
      if (!itemId) {
        return res.status(400).json({ error: 'Falta el id del registro.' });
      }
      await repo.deleteProjectInboxItem(itemId);
      return res.status(200).json({ status: 'ok', deleted: itemId });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 11. GET / POST /api/v1/pathcom/intelligence
  if (action === 'intelligence') {
    if (req.method === 'GET') {
      const result = await executePathcomTool({
        actor,
        toolName: 'sdd_intelligence_tool',
        operation: 'analyze_workspace_intelligence',
        args: {
          project_id: req.query?.project_id || 'all',
          focus: req.query?.focus || 'all'
        },
        repo,
        featureFlags
      });
      if (!result.ok) {
        return res.status(result.rbac_denied ? 403 : 400).json(result);
      }
      return res.status(200).json(result.data);
    }

    if (req.method === 'POST') {
      const op = String(body.operation || 'register_missing_actor');
      const allowedOps = new Set(['register_missing_actor', 'bind_data_to_interface', 'apply_data_model_fix', 'cleanup_redundant_tables']);
      if (!allowedOps.has(op)) {
        return res.status(400).json({ error: 'Operación de inteligencia SDD no soportada.' });
      }
      // El botón de Inteligencia ya mostró los riesgos y el usuario confirmó en la interfaz.
      const uiConfirmed = body.risk_confirmed === true;
      const { risk_confirmed: _confirmed, ...args } = body;
      const result = await executePathcomTool({
        actor,
        toolName: 'sdd_intelligence_tool',
        operation: op,
        args,
        repo,
        featureFlags,
        riskSource: 'intelligence_ui',
        confirmedDecision: uiConfirmed ? { id: `DEC-${Date.now().toString(36).toUpperCase()}UI` } : null
      });
      if (!result.ok) {
        return res.status(result.rbac_denied ? 403 : 400).json(result);
      }
      return res.status(200).json({ ok: true, summary: result.summary, pending_confirmation: Boolean(result.pending_confirmation), ...result.data });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  return res.status(404).json({ error: 'Acción de Pathcom no encontrada.' });
}
