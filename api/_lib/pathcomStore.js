import { createClient } from '@supabase/supabase-js';
import { normalizeRoleCode } from '../../src/auth/permissionsConfig.js';
import { DEFAULT_PATHCOM_MODULE_FLAGS, isPathcomStaffRole } from '../../src/lib/pathcom/rbacPolicy.js';
import { normalizeFormaliaCanvasSummary } from '../../src/lib/pathcom/toolExecutor.js';
import { applyApprovedPayloadToState, markQueueItemReviewed } from '../../src/lib/pathcom/approvalEffects.js';
import { CHAT_HISTORY_LIMIT, filterChatHistory, normalizeChatProjectId } from '../../src/lib/pathcom/chatHistory.js';
import { mergeActorRows } from './mergeActorRows.js';
import { flowFromRow, flowToRow, ruleFromRow, ruleToRow } from '../../src/lib/flows/flowRows.js';
import { MEMORY_SEARCH_LIMIT, searchMemoriesInList, upsertMemoryInList } from '../../src/lib/pathcom/memory.js';
import { filterDecisions, toDecisionRow, upsertDecisionInList } from '../../src/lib/pathcom/risk/decisionStore.js';
import { listAccessibleProjects, readProjectStatusSources } from './projectStatusSources.js';
import { getSession, listFormaliaSessionsArchive, saveSession } from './store.js';

function getSupabaseServerClient() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

const DEFAULT_SITE_PROJECTS = [
  {
    id: 'pathway',
    name: 'Pathway — Metas y Progreso Comunitario',
    client_partner_id: 'partner_pathrimonio',
    status: 'LIVE',
    public_summary: 'Aplicación móvil y web que ordena objetivos por pasos diarios e integra avances sincronizados hacia Pathrimonio.',
    draft_name: null,
    draft_status: null,
    draft_summary: null,
    cms_state: 'PUBLISHED',
    is_published: true,
    updated_at: '2026-11-28T01:00:00Z'
  },
  {
    id: 'core-hub',
    name: 'Core Hub PYME — Caja, Stock y Pedidos Offline-First',
    client_partner_id: 'partner_pyme_01',
    status: 'LIVE',
    public_summary: 'Sistema operativo por roles para comercios y distribuidoras con base local SQLite y $0 de implementación para socios.',
    draft_name: null,
    draft_status: null,
    draft_summary: null,
    cms_state: 'PUBLISHED',
    is_published: true,
    updated_at: '2026-11-28T01:00:00Z'
  },
  {
    id: 'formalia-studio',
    name: 'Formalia Studio & Pathcom Ops',
    client_partner_id: 'partner_pathrimonio',
    status: 'IN_PROGRESS',
    public_summary: 'Motor de mapeo de procesos por carriles conectado a historias SDD y registro cronológico verificable.',
    draft_name: null,
    draft_status: null,
    draft_summary: null,
    cms_state: 'PUBLISHED',
    is_published: true,
    updated_at: '2026-11-28T01:00:00Z'
  }
];

const DEFAULT_MARKET_PATHS = [
  {
    id: 'MP-2026-001',
    author_user_id: 'USR-SOFIA-OPS',
    author_name: 'Sofía Mendoza · Operaciones',
    author_email: 'sofia@pathrimonio.org',
    title: 'Implementación de Control de Caja y Cierre Diario sin Descuadres',
    category: 'Finanzas & Caja PYME',
    summary: 'Guía paso a paso validada en tienda real para separar apertura, arqueo ciego por turno y reporte automático a Gerencia.',
    steps_json: [
      {
        log_id: 'LOG-2026-8801',
        title: 'Inventario inicial de conceptos de ingreso y egreso',
        content: 'Estandarización de motivos de caja chica, transferencias Yape/Plin y ventas al contado.',
        recorded_at: '2026-11-26T14:10:00Z',
        client_timezone: 'America/Lima',
        duration_minutes: 35,
        progress_percent: 35,
        source: 'WEB'
      },
      {
        log_id: 'LOG-2026-8802',
        title: 'Configuración de rol Cajero con arqueo ciego',
        content: 'El rol Cajero registra el efectivo contado antes de ver el saldo esperado, reduciendo errores manuales.',
        recorded_at: '2026-11-27T16:45:00Z',
        client_timezone: 'America/Lima',
        duration_minutes: 50,
        progress_percent: 75,
        source: 'WEB'
      },
      {
        log_id: 'LOG-2026-8803',
        title: 'Validación en cierre real y sincronización de meta en Pathway',
        content: 'Primer cierre completo de fin de semana sin diferencias ni hojas paralelas.',
        recorded_at: '2026-11-28T01:15:00Z',
        client_timezone: 'America/Lima',
        duration_minutes: 30,
        progress_percent: 100,
        source: 'PATHWAY'
      }
    ],
    status: 'VALIDATED',
    is_patrimonio_validated: true,
    avg_rating: 4.85,
    validations_count: 2,
    total_duration_minutes: 115,
    published_at: '2026-11-28T01:20:00Z',
    created_at: '2026-11-28T01:18:00Z',
    updated_at: '2026-11-28T01:20:00Z'
  },
  {
    id: 'MP-2026-002',
    author_user_id: 'USR-CARLOS-LOG',
    author_name: 'Carlos Quispe · Logística',
    author_email: 'carlos@pathrimonio.org',
    title: 'Ruta de Despacho en Almacén con Guías por WhatsApp y Conteo Rápido',
    category: 'Almacén & Despacho',
    summary: 'Secuencia verificada en ruta de 3 sesiones para separar picking de despacho y confirmar entregas sin pérdida de stock.',
    steps_json: [
      {
        log_id: 'LOG-2026-8811',
        title: 'Etiquetado de zonas rápidas de almacén',
        content: 'Se agruparon los 40 SKUs de mayor rotación en pasillo A para reducir traslados.',
        recorded_at: '2026-11-27T15:05:00Z',
        client_timezone: 'America/Lima',
        duration_minutes: 40,
        progress_percent: 50,
        source: 'WEB'
      },
      {
        log_id: 'LOG-2026-8812',
        title: 'Checklist de salida para repartidor',
        content: 'Confirmación obligatoria de bultos antes de marcar el pedido En Ruta.',
        recorded_at: '2026-11-27T21:30:00Z',
        client_timezone: 'America/Lima',
        duration_minutes: 45,
        progress_percent: 90,
        source: 'WEB'
      }
    ],
    status: 'PEER_REVIEW',
    is_patrimonio_validated: false,
    avg_rating: 4.5,
    validations_count: 1,
    total_duration_minutes: 85,
    published_at: '2026-11-27T21:40:00Z',
    created_at: '2026-11-27T21:35:00Z',
    updated_at: '2026-11-27T21:40:00Z'
  }
];

const DEFAULT_PATH_LOGS = [
  {
    id: 'LOG-2026-8801',
    user_id: 'USR-SOFIA-OPS',
    user_email: 'sofia@pathrimonio.org',
    user_name: 'Sofía Mendoza · Operaciones',
    market_path_id: 'MP-2026-001',
    title: 'Inventario inicial de conceptos de ingreso y egreso',
    content: 'Estandarización de motivos de caja chica, transferencias Yape/Plin y ventas al contado.',
    recorded_at: '2026-11-26T14:10:00Z',
    client_timezone: 'America/Lima',
    duration_minutes: 35,
    progress_percent: 35,
    source: 'WEB',
    verified_timestamp: true
  },
  {
    id: 'LOG-2026-8802',
    user_id: 'USR-SOFIA-OPS',
    user_email: 'sofia@pathrimonio.org',
    user_name: 'Sofía Mendoza · Operaciones',
    market_path_id: 'MP-2026-001',
    title: 'Configuración de rol Cajero con arqueo ciego',
    content: 'El rol Cajero registra el efectivo contado antes de ver el saldo esperado, reduciendo errores manuales.',
    recorded_at: '2026-11-27T16:45:00Z',
    client_timezone: 'America/Lima',
    duration_minutes: 50,
    progress_percent: 75,
    source: 'WEB',
    verified_timestamp: true
  },
  {
    id: 'LOG-2026-8803',
    user_id: 'USR-SOFIA-OPS',
    user_email: 'sofia@pathrimonio.org',
    user_name: 'Sofía Mendoza · Operaciones',
    market_path_id: 'MP-2026-001',
    title: 'Validación en cierre real y sincronización de meta en Pathway',
    content: 'Primer cierre completo de fin de semana sin diferencias ni hojas paralelas.',
    recorded_at: '2026-11-28T01:15:00Z',
    client_timezone: 'America/Lima',
    duration_minutes: 30,
    progress_percent: 100,
    source: 'PATHWAY',
    verified_timestamp: true
  },
  {
    id: 'LOG-2026-8811',
    user_id: 'USR-CARLOS-LOG',
    user_email: 'carlos@pathrimonio.org',
    user_name: 'Carlos Quispe · Logística',
    market_path_id: 'MP-2026-002',
    title: 'Etiquetado de zonas rápidas de almacén',
    content: 'Se agruparon los 40 SKUs de mayor rotación en pasillo A para reducir traslados.',
    recorded_at: '2026-11-27T15:05:00Z',
    client_timezone: 'America/Lima',
    duration_minutes: 40,
    progress_percent: 50,
    source: 'WEB',
    verified_timestamp: true
  },
  {
    id: 'LOG-2026-8812',
    user_id: 'USR-CARLOS-LOG',
    user_email: 'carlos@pathrimonio.org',
    user_name: 'Carlos Quispe · Logística',
    market_path_id: 'MP-2026-002',
    title: 'Checklist de salida para repartidor',
    content: 'Confirmación obligatoria de bultos antes de marcar el pedido En Ruta.',
    recorded_at: '2026-11-27T21:30:00Z',
    client_timezone: 'America/Lima',
    duration_minutes: 45,
    progress_percent: 90,
    source: 'WEB',
    verified_timestamp: true
  }
];

const DEFAULT_PATH_VALIDATIONS = [
  {
    id: 'VAL-2026-01',
    market_path_id: 'MP-2026-001',
    validator_user_id: 'USR-CARLOS-LOG',
    validator_name: 'Carlos Quispe',
    validator_role: 'collaborator',
    score: 5,
    feedback: 'Orden muy claro; el arqueo ciego evitó diferencias en el primer turno.',
    validator_weight: 1.5,
    created_at: '2026-11-28T01:25:00Z'
  },
  {
    id: 'VAL-2026-02',
    market_path_id: 'MP-2026-001',
    validator_user_id: 'USR-SOCIO-DEMO',
    validator_name: 'Bodega San Martín (Socio)',
    validator_role: 'partner',
    score: 5,
    feedback: 'Lo aplicamos con dos cajeros por turno y redujimos el cierre a 10 minutos.',
    validator_weight: 1.5,
    created_at: '2026-11-28T01:40:00Z'
  },
  {
    id: 'VAL-2026-03',
    market_path_id: 'MP-2026-002',
    validator_user_id: 'USR-SOFIA-OPS',
    validator_name: 'Sofía Mendoza',
    validator_role: 'collaborator',
    score: 5,
    feedback: 'Buena separación de zonas A; falta detallar protocolo de devoluciones.',
    validator_weight: 1.5,
    created_at: '2026-11-27T22:00:00Z'
  }
];

/**
 * Crea un repositorio en memoria compatible con Postgres/Supabase
 * para tests deterministas y fallback offline de servidor.
 */
export function createMemoryPathcomRepo(seed = {}) {
  const logs = [...(seed.logs || DEFAULT_PATH_LOGS)];
  const marketPaths = [...(seed.marketPaths || DEFAULT_MARKET_PATHS)];
  const validations = [...(seed.validations || DEFAULT_PATH_VALIDATIONS)];
  const siteProjects = [...(seed.siteProjects || DEFAULT_SITE_PROJECTS)];
  const queue = [...(seed.queue || [])];
  const chatHistory = [...(seed.chatHistory || [])];
  let memories = [...(seed.memories || [])];
  let changeDecisions = [...(seed.changeDecisions || [])];
  const formaliaSessions = [...(seed.formaliaSessions || [])];
  const inboxItems = [...(seed.inboxItems || [])];
  const portalProjects = [...(seed.portalProjects || [])];
  const portalActors = [...(seed.portalActors || [])];
  const portalStories = [...(seed.portalStories || [])];
  const portalInterfaces = [...(seed.portalInterfaces || [])];
  const portalDataModels = [...(seed.portalDataModels || [])];
  const portalBusinessFlows = [...(seed.portalBusinessFlows || [])];
  const portalBusinessRules = [...(seed.portalBusinessRules || [])];

  return {
    async createPathLog(row) {
      logs.unshift(row);
      return row;
    },
    async listPathLogs({ userId = null, marketPathId = null, publicOnly = false, order = 'desc' } = {}) {
      let filtered = [...logs];
      if (userId) filtered = filtered.filter((l) => l.user_id === userId);
      if (marketPathId) filtered = filtered.filter((l) => l.market_path_id === marketPathId);
      if (publicOnly && !marketPathId) {
        filtered = filtered.filter((l) => Boolean(l.market_path_id));
      }
      filtered.sort((a, b) => {
        const diff = new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime();
        return order === 'asc' ? diff : -diff;
      });
      return filtered;
    },
    async linkLogsToMarketPath(logIds = [], marketPathId) {
      const set = new Set(logIds);
      for (const l of logs) {
        if (set.has(l.id)) l.market_path_id = marketPathId;
      }
    },
    async listMarketPaths({ category = null, includeDraftsForUserId = null } = {}) {
      return marketPaths
        .filter((m) => {
          if (includeDraftsForUserId === '__ALL__') return true;
          if (m.status === 'PEER_REVIEW' || m.status === 'VALIDATED') return true;
          return Boolean(includeDraftsForUserId && m.author_user_id === includeDraftsForUserId);
        })
        .filter((m) => (!category || category === 'Todas' ? true : m.category === category))
        .sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime());
    },
    async getMarketPathById(id) {
      return marketPaths.find((m) => m.id === id) || null;
    },
    async saveMarketPath(item) {
      const idx = marketPaths.findIndex((m) => m.id === item.id);
      if (idx >= 0) {
        marketPaths[idx] = { ...marketPaths[idx], ...item };
        return marketPaths[idx];
      }
      marketPaths.unshift(item);
      return item;
    },
    async listPathValidations(marketPathId) {
      return validations.filter((v) => v.market_path_id === marketPathId);
    },
    async savePathValidation(val) {
      const idx = validations.findIndex(
        (v) => v.market_path_id === val.market_path_id && v.validator_user_id === val.validator_user_id
      );
      if (idx >= 0) {
        validations[idx] = { ...validations[idx], ...val };
        return validations[idx];
      }
      validations.unshift(val);
      return val;
    },
    async recomputeMarketPathRating(marketPathId) {
      const target = marketPaths.find((m) => m.id === marketPathId);
      if (!target) return null;
      const list = validations.filter((v) => v.market_path_id === marketPathId);
      const totalWeight = list.reduce((acc, v) => acc + (Number(v.validator_weight) || 1), 0);
      const weightedSum = list.reduce(
        (acc, v) => acc + Number(v.score) * (Number(v.validator_weight) || 1),
        0
      );
      target.validations_count = list.length;
      target.avg_rating = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : 0;
      if (list.length >= 2 && target.avg_rating >= 4.0 && target.status === 'PEER_REVIEW') {
        target.status = 'VALIDATED';
      }
      target.updated_at = new Date().toISOString();
      return target;
    },
    async listSiteProjects() {
      return [...siteProjects];
    },
    async saveSiteProjectDraft({ id, draft_name, draft_status, draft_summary }) {
      const idx = siteProjects.findIndex((p) => p.id === id);
      if (idx >= 0) {
        const cur = siteProjects[idx];
        siteProjects[idx] = {
          ...cur,
          draft_name: draft_name ?? cur.draft_name ?? cur.name,
          draft_status: draft_status ?? cur.draft_status ?? cur.status,
          draft_summary: draft_summary ?? cur.draft_summary ?? cur.public_summary,
          cms_state: 'DRAFT',
          updated_at: new Date().toISOString()
        };
        return siteProjects[idx];
      }
      const created = {
        id,
        name: draft_name || id,
        client_partner_id: null,
        status: 'DISCOVERY',
        public_summary: '',
        draft_name: draft_name || id,
        draft_status: draft_status || 'DISCOVERY',
        draft_summary: draft_summary || '',
        cms_state: 'DRAFT',
        is_published: false,
        updated_at: new Date().toISOString()
      };
      siteProjects.unshift(created);
      return created;
    },
    async enqueueAction(item) {
      queue.unshift(item);
      return item;
    },
    async listActionQueue({ status = null } = {}) {
      return queue.filter((q) => (!status ? true : q.status === status));
    },
    async resolveActionQueueItem({ id, decision, reviewerEmail, reviewNote }) {
      const item = queue.find((q) => q.id === id);
      if (!item) return null;
      markQueueItemReviewed(item, { decision, reviewerEmail, reviewNote });

      if (decision === 'APPROVED') {
        const payload = item.payload_json || {};
        const handled = applyApprovedPayloadToState(payload, { siteProjects, marketPaths });
        if (!handled && payload.kind === 'deprecate_data_models' && Array.isArray(payload.data_model_ids)) {
          for (const fix of payload.fk_repoints || []) {
            await this.applyDataModelAttributeFix({ ...fix, fixType: 'set_foreign_key' });
          }
          await this.deprecateDataModels({ dataModelIds: payload.data_model_ids });
        }
      }
      return item;
    },
    async listProjectStories({ projectId }) {
      return portalStories.filter((s) => (s.project_id ?? s.projectId) === projectId).map((s) => ({ ...s, criteria: [...(s.criteria || [])] }));
    },
    async createProjectStories({ projectId, stories, author }) {
      const ids = nextStoryIds(portalStories.map((s) => s.id), stories.length);
      storyRowsFromDrafts({ ids, projectId, stories, author }).forEach((row, i) => portalStories.push({ ...row, criteria: stories[i].criteria }));
      return { ids };
    },
    async saveFormaliaCanvasGraph({ sessionId, processGraph }) {
      const target = formaliaSessions.find((s) => s.session_id === sessionId);
      if (!target) return null;
      target.process_graph = structuredClone(processGraph);
      target.updated_at = new Date().toISOString();
      return structuredClone(target.process_graph);
    },
    async listFormaliaSessionsSummary({ mineOnly = false, userId = null, userEmail = null } = {}) {
      const cleanEmail = userEmail ? String(userEmail).trim().toLowerCase() : null;
      return formaliaSessions
        .map((s) => normalizeFormaliaCanvasSummary(s, { includePlantUml: true, includeGraph: true }))
        .filter((s) => {
          if (!mineOnly) return true;
          if (userId && s.user_id && s.user_id === userId) return true;
          if (cleanEmail && s.owner_email && String(s.owner_email).trim().toLowerCase() === cleanEmail) return true;
          return false;
        });
    },
    async fetchPathwayMilestones({ userId }) {
      return [
        {
          external_ref_id: `PW-${userId || 'PARTNER'}-01`,
          title: 'Pathway · Meta semanal de cierre operativo completada',
          content: 'Hito sincronizado desde Pathway App tras completar 5 días consecutivos de avance.',
          recorded_at: '2026-11-27T19:42:00Z',
          client_timezone: 'America/Lima',
          duration_minutes: 40,
          progress_percent: 80
        }
      ];
    },
    async saveChatMessage(msg) {
      chatHistory.push(msg);
      return msg;
    },
    async listChatMessages(userId, { projectId = null } = {}) {
      return filterChatHistory(chatHistory, { userId, projectId });
    },
    async saveMemory(memory) {
      const result = upsertMemoryInList(memories, memory);
      memories = result.list;
      return { memory: result.memory, updated: result.updated };
    },
    async listMemories({ userId, projectId = null, query = '', type = null, limit } = {}) {
      return searchMemoriesInList(memories, { userId, projectId, query, type, limit });
    },
    async forgetMemory({ userId, id }) {
      const before = memories.length;
      memories = memories.filter((m) => !(m.id === id && m.user_id === userId));
      return memories.length < before;
    },
    async saveChangeDecision(decision) {
      changeDecisions = upsertDecisionInList(changeDecisions, decision);
      return changeDecisions.find((d) => d.id === decision.id);
    },
    async getChangeDecision(id) {
      return changeDecisions.find((d) => d.id === id) || null;
    },
    async listChangeDecisions(query = {}) {
      return filterDecisions(changeDecisions, query);
    },
    async listProjectInboxItems({ projectId = null, type = null, status = null } = {}) {
      let filtered = [...inboxItems];
      if (projectId && projectId !== 'all') {
        filtered = filtered.filter((item) => item.project_id === projectId);
      }
      if (type && type !== 'all') {
        filtered = filtered.filter((item) => item.type === type);
      }
      if (status && status !== 'all') {
        filtered = filtered.filter((item) => item.status === status);
      }
      filtered.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
      return filtered;
    },
    async createProjectInboxItem(item) {
      const nowIso = new Date().toISOString();
      const row = {
        ...item,
        created_at: item.created_at || nowIso,
        updated_at: item.updated_at || nowIso
      };
      inboxItems.unshift(row);
      return row;
    },
    async updateProjectInboxItem(id, patch = {}) {
      const idx = inboxItems.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      inboxItems[idx] = {
        ...inboxItems[idx],
        ...patch,
        updated_at: new Date().toISOString()
      };
      return inboxItems[idx];
    },
    async upvoteProjectInboxItem(id) {
      const idx = inboxItems.findIndex((item) => item.id === id);
      if (idx === -1) return null;
      inboxItems[idx] = {
        ...inboxItems[idx],
        upvotes: Number(inboxItems[idx].upvotes || 0) + 1,
        updated_at: new Date().toISOString()
      };
      return inboxItems[idx];
    },
    async deleteProjectInboxItem(id) {
      const idx = inboxItems.findIndex((item) => item.id === id);
      if (idx === -1) return false;
      inboxItems.splice(idx, 1);
      return true;
    },
    async listPortalWorkspaceSnapshot({ projectId = 'all', actor = null } = {}) {
      const isStaff = isPathcomStaffRole(actor?.roleCode);
      const cleanEmail = actor?.userEmail ? String(actor.userEmail).trim().toLowerCase() : '';
      const allowedProjects = isStaff
        ? portalProjects
        : portalProjects.filter(
            (p) =>
              (cleanEmail && String(p.owner_email || '').toLowerCase() === cleanEmail) ||
              (cleanEmail && String(p.client || '').toLowerCase() === cleanEmail) ||
              (Array.isArray(p.memberIds) && actor?.userId && p.memberIds.includes(actor.userId)) ||
              (projectId !== 'all' && String(p.id) === String(projectId) && p.owner_user_id === actor?.userId)
          );

      const allowedIds = new Set(allowedProjects.map((p) => String(p.id)));
      const inScope = (row) => {
        const pid = String(row.projectId ?? row.project_id ?? '');
        if (!isStaff && allowedIds.size > 0 && !allowedIds.has(pid)) return false;
        if (!isStaff && allowedIds.size === 0 && portalProjects.length > 0) return false;
        if (projectId && projectId !== 'all') return pid === String(projectId);
        return true;
      };

      const formaliaList = await this.listFormaliaSessionsSummary({
        mineOnly: !isStaff,
        userId: actor?.userId || null,
        userEmail: actor?.userEmail || null
      });

      return {
        projects:
          projectId && projectId !== 'all'
            ? allowedProjects.filter((p) => String(p.id) === String(projectId))
            : allowedProjects,
        actors: portalActors.filter(inScope),
        stories: portalStories.filter(inScope),
        interfaces: portalInterfaces.filter(inScope),
        dataModels: portalDataModels.filter(inScope),
        businessFlows: portalBusinessFlows.filter(inScope),
        businessRules: portalBusinessRules.filter(inScope),
        formaliaSessions: formaliaList,
        pathLogs: await this.listPathLogs({
          userId: isStaff ? null : actor?.userId || null,
          order: 'desc'
        }),
        marketPaths: await this.listMarketPaths({
          includeDraftsForUserId: isStaff ? '__ALL__' : actor?.userId || null
        }),
        inboxItems: inboxItems.filter(inScope)
      };
    },
    async upsertBusinessFlow(flow) {
      const idx = portalBusinessFlows.findIndex((f) => f.id === flow.id);
      if (idx >= 0) portalBusinessFlows[idx] = flow;
      else portalBusinessFlows.push(flow);
      return flow;
    },
    async deleteBusinessFlow(flow) {
      const idx = portalBusinessFlows.findIndex((f) => f.id === flow.id);
      if (idx >= 0) portalBusinessFlows.splice(idx, 1);
      return { deleted: idx >= 0 };
    },
    async upsertBusinessRule(rule) {
      const idx = portalBusinessRules.findIndex((r) => r.id === rule.id);
      if (idx >= 0) portalBusinessRules[idx] = rule;
      else portalBusinessRules.push(rule);
      return rule;
    },
    async mergeActorRecords({ projectId, keepId, removeIds, patch = {} }) {
      const removed = new Set(removeIds);
      const swap = (id) => (removed.has(String(id)) ? keepId : id);
      portalBusinessFlows.forEach((f, i) => {
        if (String(f.projectId) !== String(projectId)) return;
        portalBusinessFlows[i] = { ...f, ownerActorId: swap(f.ownerActorId), steps: (f.steps || []).map((s) => ({ ...s, actorId: swap(s.actorId) })) };
      });
      for (let i = portalActors.length - 1; i >= 0; i--) {
        const a = portalActors[i];
        if (removed.has(String(a.id))) portalActors.splice(i, 1);
        else if (String(a.id) === String(keepId)) portalActors[i] = { ...a, ...patch };
        else if (a.softwareRoleIds?.some((id) => removed.has(String(id)))) portalActors[i] = { ...a, softwareRoleIds: [...new Set(a.softwareRoleIds.map(swap))] };
      }
      return { kept_id: keepId, removed_ids: [...removed] };
    },
    async upsertActorRecord(actorPayload) {
      const idx = portalActors.findIndex((a) => a.id === actorPayload.id);
      const saved = {
        ...actorPayload,
        permissionLevel: actorPayload.permissionLevel || actorPayload.permission_level || 'Operación Estándar',
        systemAreas: actorPayload.systemAreas || actorPayload.system_areas || [],
        avatarIcon: actorPayload.avatarIcon || 'person',
        color: actorPayload.color || 'cyan',
        status: actorPayload.status || 'Activo'
      };
      if (idx >= 0) portalActors[idx] = { ...portalActors[idx], ...saved };
      else portalActors.push(saved);
      return saved;
    },
    async bindInterfaceDataUsage(binding) {
      const iface = portalInterfaces.find((i) => String(i.id) === String(binding.interfaceId));
      if (iface) {
        const current = Array.isArray(iface.dataUsage) ? iface.dataUsage : [];
        const exists = current.some(
          (u) =>
            String(u.tableName || u.table_name).toLowerCase() === String(binding.tableName).toLowerCase() &&
            String(u.attribute || u.attribute_name).toLowerCase() === String(binding.attribute).toLowerCase()
        );
        if (!exists) {
          iface.dataUsage = [
            ...current,
            {
              key: `${binding.dataModelId || binding.tableName}:${binding.attributeId || binding.attribute}`,
              tableId: binding.dataModelId || null,
              tableName: binding.tableName,
              tableLabel: binding.tableLabel || binding.tableName,
              schema: binding.schema || 'public',
              attribute: binding.attribute,
              type: binding.type || 'TEXT',
              isPrimary: Boolean(binding.isPrimary),
              foreignKey: binding.foreignKey || null
            }
          ];
        }
      }
      return { ...binding, interfaceTitle: iface?.title || binding.interfaceId };
    },
    async deprecateDataModels({ dataModelIds = [] } = {}) {
      const ids = new Set(dataModelIds.map(String));
      const touched = [];
      for (const model of portalDataModels) {
        if (!ids.has(String(model.id))) continue;
        model.status = 'Obsoleto';
        touched.push({ id: model.id, tableName: model.tableName || model.table_name });
      }
      return touched;
    },

    async applyDataModelAttributeFix(fix) {
      const model = portalDataModels.find((m) => String(m.id) === String(fix.dataModelId));
      if (model) {
        const attrs = Array.isArray(model.attributes) ? model.attributes : [];
        model.attributes = attrs.map((a) => {
          if (String(a.name).toLowerCase() !== String(fix.attribute).toLowerCase() && String(a.id) !== String(fix.attribute)) {
            return a;
          }
          if (fix.fixType === 'set_primary_key') return { ...a, isPrimary: true, isNullable: false };
          return { ...a, foreignKey: fix.foreignKey || a.foreignKey };
        });
      }
      return model || { id: fix.dataModelId, tableName: fix.dataModelId };
    }
  };
}

const fallbackMemoryRepo = createMemoryPathcomRepo();

/**
 * Resuelve la identidad RBAC real del solicitante desde Bearer JWT de Supabase.
 * Nunca confía en roles enviados en el cuerpo si existe sesión o sin token válido.
 */
export async function resolveServerActor(req) {
  const sb = getSupabaseServerClient();
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const timezone =
    req.headers?.['x-client-timezone'] ||
    req.body?.client_timezone ||
    req.query?.timezone ||
    'America/Lima';

  if (!sb || !token) {
    return {
      authenticated: false,
      roleCode: 'guest',
      userId: null,
      userEmail: null,
      userName: 'Visitante',
      timezone
    };
  }

  try {
    const { data, error } = await sb.auth.getUser(token);
    const authUser = data?.user;
    if (error || !authUser?.email) {
      return {
        authenticated: false,
        roleCode: 'guest',
        userId: null,
        userEmail: null,
        userName: 'Visitante',
        timezone
      };
    }

    const cleanEmail = String(authUser.email).trim().toLowerCase();
    const { data: portalRow } = await sb
      .from('portal_users')
      .select('id, email, name, role')
      .ilike('email', cleanEmail)
      .maybeSingle();

    // El rol sale de portal_users; los metadatos de la cuenta los puede editar el propio usuario.
    const rawRole = portalRow?.role || 'Usuario Registrado';
    return {
      authenticated: true,
      roleCode: normalizeRoleCode(rawRole),
      userId: portalRow?.id || authUser.id,
      userEmail: cleanEmail,
      userName: portalRow?.name || authUser.user_metadata?.name || cleanEmail.split('@')[0],
      timezone
    };
  } catch (_) {
    return {
      authenticated: false,
      roleCode: 'guest',
      userId: null,
      userEmail: null,
      userName: 'Visitante',
      timezone
    };
  }
}

export async function loadPathcomFeatureFlags() {
  const sb = getSupabaseServerClient();
  if (!sb) return { ...DEFAULT_PATHCOM_MODULE_FLAGS };
  try {
    const { data } = await sb
      .from('platform_settings')
      .select('value')
      .eq('key', 'pathcom_modules')
      .maybeSingle();
    return { ...DEFAULT_PATHCOM_MODULE_FLAGS, ...(data?.value || {}) };
  } catch (_) {
    return { ...DEFAULT_PATHCOM_MODULE_FLAGS };
  }
}

/**
 * Repositorio productivo Supabase con respaldo transparente a memoria
 * en caso las tablas aún no existan en un entorno de desarrollo.
 */
function getSupabaseUserClient(accessToken) {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key || !accessToken) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
}

// 42703 al filtrar y PGRST204 al insertar: la migración que agrega la columna aún no se aplicó.
// Fuera del equipo técnico solo se edita el modelo de proyectos propios o donde se es miembro.

const STORY_ID_PATTERN = /^US-(\d+)$/;
// Los IDs de historias son US-<n> globales en la tabla: el siguiente parte del mayor número existente.
export function nextStoryIds(existingIds = [], count = 1) {
  const max = existingIds.reduce((m, id) => {
    const n = Number(String(id).match(STORY_ID_PATTERN)?.[1]);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return Array.from({ length: count }, (_, i) => `US-${max + 1 + i}`);
}

const storyFromRow = (row) => ({
  id: row.id,
  project_id: row.project_id,
  module: row.module,
  priority: row.priority,
  status: row.status,
  role: row.role,
  action: row.action,
  benefit: row.benefit,
  criteria: (row.story_criteria || []).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((c) => c.text)
});

const storyRowsFromDrafts = ({ ids, projectId, stories, author }) =>
  stories.map((s, i) => ({
    id: ids[i],
    project_id: projectId,
    module: s.module,
    priority: s.priority,
    status: 'Pendiente',
    role: s.role,
    action: s.action,
    benefit: s.benefit || null,
    attachments_count: 0,
    author,
    created_at_label: 'Hoy'
  }));

const criteriaRowsFromDrafts = ({ ids, stories }) =>
  stories.flatMap((s, i) => s.criteria.map((text, position) => ({ story_id: ids[i], id: String(position + 1), text, checked: false, position })));

// Mismas reglas que can_edit_project en la base: este cliente usa service_role y RLS no lo frena.
const PROJECT_EDIT_ROLES = new Set(['owner', 'editor', 'developer']);

async function isProjectEditor(sb, actor, projectId) {
  if (!projectId || !actor?.userId) return false;
  const [{ data: member, error: memberError }, { data: proj, error: projError }] = await Promise.all([
    sb.from('project_members').select('role').eq('project_id', projectId).eq('user_id', actor.userId).maybeSingle(),
    sb.from('projects').select('owner_email, owner_user_id').eq('id', projectId).maybeSingle()
  ]);
  if (memberError || projError) return false;
  if (PROJECT_EDIT_ROLES.has(member?.role)) return true;
  const email = String(actor?.userEmail || '').trim().toLowerCase();
  return Boolean(
    (email && String(proj?.owner_email || '').trim().toLowerCase() === email)
    || (proj?.owner_user_id && proj.owner_user_id === actor.userId)
  );
}

async function canEditProjectModel(sb, actor, projectId) {
  if (isPathcomStaffRole(actor?.roleCode) || !actor?.userId) return true;
  try {
    return await isProjectEditor(sb, actor, projectId);
  } catch {
    return false;
  }
}

async function upsertProjectModelRow(sb, { table, row, actor, fallback, label }) {
  if (!(await canEditProjectModel(sb, actor, row.project_id))) {
    return { rbac_denied: true, error: `Solo puedes editar ${label} en proyectos donde eres dueño, editor o desarrollador.` };
  }
  const saved = await fallback();
  const { error } = await sb.from(table).upsert(row, { onConflict: 'id' });
  if (error) throw new Error(`No se pudo guardar en ${table}: ${error.message}`);
  return saved;
}

function isMissingColumnError(error, column) {
  if (!error) return false;
  return (error.code === '42703' || error.code === 'PGRST204') && String(error.message || '').includes(column);
}

const quotePostgrestValue = (value) => `"${String(value).replace(/["\\]/g, (c) => `\\${c}`)}"`;

function buildMemoryTsQuery(query) {
  const terms = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9áéíóúüñ]+/)
    .filter((t) => t.length > 2)
    .slice(0, 8);
  return terms.join(' | ');
}

const MEMORY_COLUMNS =
  'id, user_id, project_id, scope, type, title, content, topic_key, pinned, revision_count, source, created_at, updated_at, deleted_at';

export function getServerPathcomRepo({ accessToken = null } = {}) {
  const sb = getSupabaseServerClient();
  if (!sb) return fallbackMemoryRepo;
  // Sin service role la RLS de historial y memoria solo deja pasar al dueño autenticado con su propio JWT.
  const ownerSb = process.env.SUPABASE_SERVICE_ROLE_KEY ? sb : getSupabaseUserClient(accessToken) || sb;

  return {
    async createPathLog(row) {
      await fallbackMemoryRepo.createPathLog(row);
      try {
        const { data, error } = await sb.from('path_logs').insert(row).select('*').single();
        if (!error && data) return data;
      } catch (_) {}
      return row;
    },

    async listPathLogs({ userId = null, marketPathId = null, publicOnly = false, order = 'desc' } = {}) {
      try {
        let q = sb.from('path_logs').select('*').order('recorded_at', { ascending: order === 'asc' });
        if (userId) q = q.eq('user_id', userId);
        if (marketPathId) q = q.eq('market_path_id', marketPathId);
        if (publicOnly && !marketPathId) q = q.not('market_path_id', 'is', null);
        const { data, error } = await q.limit(100);
        if (!error && Array.isArray(data)) return data;
      } catch (_) {}
      return fallbackMemoryRepo.listPathLogs({ userId, marketPathId, publicOnly, order });
    },

    async linkLogsToMarketPath(logIds = [], marketPathId) {
      await fallbackMemoryRepo.linkLogsToMarketPath(logIds, marketPathId);
      if (!logIds.length) return;
      try {
        await sb.from('path_logs').update({ market_path_id: marketPathId }).in('id', logIds);
      } catch (_) {}
    },

    async listMarketPaths({ category = null, includeDraftsForUserId = null } = {}) {
      try {
        let q = sb.from('market_paths').select('*').order('updated_at', { ascending: false });
        if (category && category !== 'Todas') q = q.eq('category', category);
        const { data, error } = await q.limit(60);
        if (!error && Array.isArray(data)) {
          return data.filter((m) => {
            if (includeDraftsForUserId === '__ALL__') return true;
            if (m.status === 'PEER_REVIEW' || m.status === 'VALIDATED') return true;
            return Boolean(includeDraftsForUserId && m.author_user_id === includeDraftsForUserId);
          });
        }
      } catch (_) {}
      return fallbackMemoryRepo.listMarketPaths({ category, includeDraftsForUserId });
    },

    async getMarketPathById(id) {
      try {
        const { data, error } = await sb.from('market_paths').select('*').eq('id', id).maybeSingle();
        if (!error && data) return data;
      } catch (_) {}
      return fallbackMemoryRepo.getMarketPathById(id);
    },

    async saveMarketPath(item) {
      await fallbackMemoryRepo.saveMarketPath(item);
      try {
        const { data, error } = await sb.from('market_paths').upsert(item, { onConflict: 'id' }).select('*').single();
        if (!error && data) return data;
      } catch (_) {}
      return item;
    },

    async listPathValidations(marketPathId) {
      try {
        const { data, error } = await sb
          .from('path_validations')
          .select('*')
          .eq('market_path_id', marketPathId)
          .order('created_at', { ascending: false });
        if (!error && Array.isArray(data)) return data;
      } catch (_) {}
      return fallbackMemoryRepo.listPathValidations(marketPathId);
    },

    async savePathValidation(val) {
      await fallbackMemoryRepo.savePathValidation(val);
      try {
        const { data, error } = await sb
          .from('path_validations')
          .upsert(val, { onConflict: 'market_path_id,validator_user_id' })
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (_) {}
      return val;
    },

    async recomputeMarketPathRating(marketPathId) {
      try {
        const { data: list, error } = await sb
          .from('path_validations')
          .select('*')
          .eq('market_path_id', marketPathId);
        const { data: target } = await sb
          .from('market_paths')
          .select('*')
          .eq('id', marketPathId)
          .maybeSingle();

        if (!error && Array.isArray(list) && target) {
          const totalWeight = list.reduce((acc, v) => acc + (Number(v.validator_weight) || 1), 0);
          const weightedSum = list.reduce(
            (acc, v) => acc + Number(v.score) * (Number(v.validator_weight) || 1),
            0
          );
          const avgRating = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : 0;
          const nextStatus =
            list.length >= 2 && avgRating >= 4.0 && target.status === 'PEER_REVIEW'
              ? 'VALIDATED'
              : target.status;

          const { data: updated } = await sb
            .from('market_paths')
            .update({
              avg_rating: avgRating,
              validations_count: list.length,
              status: nextStatus,
              updated_at: new Date().toISOString()
            })
            .eq('id', marketPathId)
            .select('*')
            .single();
          if (updated) return updated;
        }
      } catch (_) {}
      return fallbackMemoryRepo.recomputeMarketPathRating(marketPathId);
    },

    async listSiteProjects() {
      try {
        const { data, error } = await sb
          .from('site_projects')
          .select('*')
          .order('updated_at', { ascending: false });
        if (!error && Array.isArray(data) && data.length > 0) return data;
      } catch (_) {}
      return fallbackMemoryRepo.listSiteProjects();
    },

    async saveSiteProjectDraft({ id, draft_name, draft_status, draft_summary }) {
      const memResult = await fallbackMemoryRepo.saveSiteProjectDraft({ id, draft_name, draft_status, draft_summary });
      try {
        const { data: existing } = await sb.from('site_projects').select('*').eq('id', id).maybeSingle();
        const row = existing
          ? {
              ...existing,
              draft_name: draft_name ?? existing.draft_name ?? existing.name,
              draft_status: draft_status ?? existing.draft_status ?? existing.status,
              draft_summary: draft_summary ?? existing.draft_summary ?? existing.public_summary,
              cms_state: 'DRAFT',
              updated_at: new Date().toISOString()
            }
          : {
              id,
              name: draft_name || id,
              status: 'DISCOVERY',
              public_summary: '',
              draft_name: draft_name || id,
              draft_status: draft_status || 'DISCOVERY',
              draft_summary: draft_summary || '',
              cms_state: 'DRAFT',
              is_published: false,
              updated_at: new Date().toISOString()
            };
        const { data, error } = await sb
          .from('site_projects')
          .upsert(row, { onConflict: 'id' })
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (_) {}
      return memResult;
    },

    async enqueueAction(item) {
      await fallbackMemoryRepo.enqueueAction(item);
      try {
        const { data, error } = await sb
          .from('pathcom_action_queue')
          .insert(item)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (_) {}
      return item;
    },

    async listActionQueue({ status = null } = {}) {
      try {
        let q = sb.from('pathcom_action_queue').select('*').order('created_at', { ascending: false });
        if (status) q = q.eq('status', status);
        const { data, error } = await q.limit(50);
        if (!error && Array.isArray(data)) return data;
      } catch (_) {}
      return fallbackMemoryRepo.listActionQueue({ status });
    },

    async getActionQueueItem(id) {
      try {
        const { data, error } = await sb.from('pathcom_action_queue').select('*').eq('id', id).maybeSingle();
        if (!error && data) return data;
      } catch (_) {}
      const list = await fallbackMemoryRepo.listActionQueue();
      return list.find((q) => q.id === id) || null;
    },

    async resolveActionQueueItem({ id, decision, reviewerEmail, reviewNote }) {
      const memResult = await fallbackMemoryRepo.resolveActionQueueItem({
        id,
        decision,
        reviewerEmail,
        reviewNote
      });
      try {
        const { data: item } = await sb.from('pathcom_action_queue').select('*').eq('id', id).maybeSingle();
        if (!item) return memResult;
        const { data: updatedQueue } = await sb
          .from('pathcom_action_queue')
          .update({
            status: decision,
            reviewed_by: reviewerEmail,
            review_note: reviewNote || '',
            reviewed_at: new Date().toISOString()
          })
          .eq('id', id)
          .select('*')
          .single();

        if (decision === 'APPROVED') {
          const payload = item.payload_json || {};
          if (payload.kind === 'publish_site_project' && payload.project_id) {
            await sb
              .from('site_projects')
              .update({
                name: payload.proposed_live?.name,
                status: payload.proposed_live?.status || 'LIVE',
                public_summary: payload.proposed_live?.public_summary || '',
                draft_name: null,
                draft_status: null,
                draft_summary: null,
                cms_state: 'PUBLISHED',
                is_published: true,
                updated_at: new Date().toISOString()
              })
              .eq('id', payload.project_id);
          } else if (payload.kind === 'certify_market_path' && payload.market_path_id) {
            await sb
              .from('market_paths')
              .update({
                status: 'VALIDATED',
                is_patrimonio_validated: true,
                published_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              })
              .eq('id', payload.market_path_id);
          } else if (payload.kind === 'deprecate_data_models' && Array.isArray(payload.data_model_ids)) {
            for (const fix of payload.fk_repoints || []) {
              await this.applyDataModelAttributeFix({ ...fix, fixType: 'set_foreign_key' });
            }
            await this.deprecateDataModels({ projectId: payload.project_id, dataModelIds: payload.data_model_ids });
          }
        }
        return updatedQueue || memResult;
      } catch (_) {}
      return memResult;
    },

    async listProjectStories({ projectId }) {
      const { data, error } = await sb.from('stories').select('*, story_criteria(*)').eq('project_id', projectId).order('id');
      if (error) throw new Error(`No se pudieron leer las historias: ${error.message}`);
      return (data || []).map(storyFromRow);
    },

    async createProjectStories({ projectId, stories, author }, actor) {
      if (!(await canEditProjectModel(ownerSb, actor, projectId))) {
        return { rbac_denied: true, error: 'Solo puedes registrar historias en proyectos donde eres miembro o propietario.' };
      }
      const { data: idRows, error: idError } = await sb.from('stories').select('id').like('id', 'US-%');
      if (idError) throw new Error(`No se pudo calcular el ID de las historias: ${idError.message}`);
      const ids = nextStoryIds((idRows || []).map((r) => r.id), stories.length);
      const { error } = await ownerSb.from('stories').insert(storyRowsFromDrafts({ ids, projectId, stories, author }));
      if (error) throw new Error(`No se pudieron guardar las historias: ${error.message}`);
      const criteria = criteriaRowsFromDrafts({ ids, stories });
      if (criteria.length) {
        const { error: critError } = await ownerSb.from('story_criteria').insert(criteria);
        if (critError) throw new Error(`Historias guardadas sin criterios de aceptación: ${critError.message}`);
      }
      return { ids };
    },

    // Devuelve el grafo releído de la base: quien llama verifica con él que el cambio quedó guardado.
    async saveFormaliaCanvasGraph({ sessionId, processGraph }) {
      const record = await getSession(sessionId);
      if (record) await saveSession({ ...record, process_graph: processGraph });
      const now = new Date().toISOString();
      // Los lienzos de cuenta también viven en canvases, y el listado prefiere esa copia si es más completa.
      await sb.from('canvases').update({ process_graph_json: processGraph, updated_at: now }).eq('id', sessionId);
      await sb.from('canvases').update({ process_graph_json: processGraph, updated_at: now }).eq('session_id', sessionId);

      const reread = await getSession(sessionId);
      if (reread?.process_graph) return reread.process_graph;
      const { data } = await sb.from('canvases').select('process_graph_json').or(`id.eq.${quotePostgrestValue(sessionId)},session_id.eq.${quotePostgrestValue(sessionId)}`).limit(1);
      return data?.[0]?.process_graph_json || null;
    },

    async listFormaliaSessionsSummary({ mineOnly = false, userId = null, userEmail = null } = {}) {
      const cleanEmail = userEmail ? String(userEmail).trim().toLowerCase() : null;
      const sessions = await listFormaliaSessionsArchive({
        mineOnly: Boolean(mineOnly),
        userId: userId || null,
        userEmail: cleanEmail
      });

      const mergedById = new Map();
      (sessions || []).forEach((s) => {
        if (!s?.session_id) return;
        mergedById.set(s.session_id, normalizeFormaliaCanvasSummary(s, { includePlantUml: true, includeGraph: true }));
      });

      try {
        const [{ data: canvasRows }, { data: wsRows }] = await Promise.all([
          sb
            .from('canvases')
            .select('id, workspace_id, session_id, title, process_graph_json, updated_at')
            .order('updated_at', { ascending: false })
            .limit(80),
          sb
            .from('workspaces')
            .select('id, owner_user_id, owner_email, name, industry, project_id')
            .limit(80)
        ]);
        const wsById = new Map((wsRows || []).map((w) => [w.id, w]));

        for (const c of canvasRows || []) {
          const sid = c.session_id || c.id;
          if (!sid) continue;
          const ws = wsById.get(c.workspace_id);
          const norm = normalizeFormaliaCanvasSummary(
            {
              session_id: sid,
              canvas_title: c.title,
              workspace_id: c.workspace_id,
              workspace_name: ws?.name || 'Sin espacio',
              project_id: ws?.project_id ?? null,
              industry: ws?.industry || null,
              user_id: ws?.owner_user_id || null,
              user_email: ws?.owner_email || null,
              saved_to_account: true,
              process_graph_json: c.process_graph_json || {},
              updated_at: c.updated_at
            },
            { includePlantUml: true, includeGraph: true }
          );

          if (mineOnly) {
            const ownsById = userId && norm.user_id && norm.user_id === userId;
            const ownsByEmail = cleanEmail && norm.owner_email && String(norm.owner_email).trim().toLowerCase() === cleanEmail;
            if (!ownsById && !ownsByEmail) continue;
          }

          const existing = mergedById.get(sid);
          if (!existing || norm.complexity_score > existing.complexity_score) {
            mergedById.set(sid, existing ? { ...existing, ...norm } : norm);
          }
        }
      } catch (_) {}

      return Array.from(mergedById.values());
    },

    async fetchPathwayMilestones({ userId, userEmail }) {
      try {
        const { data: completedStories, error } = await sb
          .from('stories')
          .select('id, module, action, benefit, status, updated_at')
          .eq('project_id', 'pathway')
          .eq('status', 'Completado')
          .limit(5);
        if (!error && Array.isArray(completedStories) && completedStories.length > 0) {
          return completedStories.map((st) => ({
            external_ref_id: `PW-STORY-${st.id}`,
            title: `Pathway · ${st.module || 'Meta'}: ${st.action?.slice(0, 80) || st.id}`,
            content: st.benefit || 'Hito sincronizado desde Pathway App.',
            recorded_at: st.updated_at || new Date().toISOString(),
            client_timezone: 'America/Lima',
            duration_minutes: 35,
            progress_percent: 100
          }));
        }
      } catch (_) {}
      return fallbackMemoryRepo.fetchPathwayMilestones({ userId, userEmail });
    },

    async saveChatMessage(msg) {
      await fallbackMemoryRepo.saveChatMessage(msg);
      if (!msg.user_id) return msg;
      try {
        let { error } = await ownerSb.from('pathcom_chat_messages').insert(msg);
        if (isMissingColumnError(error, 'project_id')) {
          const { project_id: _scope, ...legacyRow } = msg;
          ({ error } = await ownerSb.from('pathcom_chat_messages').insert(legacyRow));
        }
        if (error) {
          console.warn('[pathcom] historial no persistido:', error.code, error.message);
          return { ...msg, persisted: false };
        }
        return { ...msg, persisted: true };
      } catch (err) {
        console.warn('[pathcom] historial no persistido:', err?.message);
        return { ...msg, persisted: false };
      }
    },

    async listChatMessages(userId, { projectId = null } = {}) {
      if (!userId) return [];
      const scopeId = normalizeChatProjectId(projectId);
      const runQuery = (scoped) => {
        let query = ownerSb.from('pathcom_chat_messages').select('*').eq('user_id', userId);
        if (scoped) query = scopeId ? query.eq('project_id', scopeId) : query.is('project_id', null);
        return query.order('created_at', { ascending: false }).limit(CHAT_HISTORY_LIMIT);
      };
      try {
        let { data, error } = await runQuery(true);
        if (isMissingColumnError(error, 'project_id')) ({ data, error } = await runQuery(false));
        if (error) console.warn('[pathcom] historial no leído:', error.code, error.message);
        else if (Array.isArray(data) && data.length > 0) return data.reverse();
      } catch (err) {
        console.warn('[pathcom] historial no leído:', err?.message);
      }
      return fallbackMemoryRepo.listChatMessages(userId, { projectId: scopeId });
    },

    async saveMemory(memory) {
      try {
        if (memory.topic_key) {
          let finder = ownerSb
            .from('pathcom_memories')
            .select(MEMORY_COLUMNS)
            .eq('user_id', memory.user_id)
            .eq('topic_key', memory.topic_key)
            .is('deleted_at', null);
          finder = memory.project_id ? finder.eq('project_id', memory.project_id) : finder.is('project_id', null);
          const { data: existing, error: findError } = await finder.maybeSingle();
          if (!findError && existing) {
            const patch = {
              type: memory.type,
              title: memory.title,
              content: memory.content,
              scope: memory.scope,
              pinned: memory.pinned || existing.pinned,
              revision_count: (existing.revision_count || 1) + 1
            };
            const { data, error } = await ownerSb
              .from('pathcom_memories')
              .update(patch)
              .eq('id', existing.id)
              .select(MEMORY_COLUMNS)
              .single();
            if (!error && data) return { memory: data, updated: true };
          }
        }
        const { data, error } = await ownerSb.from('pathcom_memories').insert(memory).select(MEMORY_COLUMNS).single();
        if (!error && data) return { memory: data, updated: false };
        console.warn('[pathcom] memoria no persistida:', error?.code, error?.message);
      } catch (err) {
        console.warn('[pathcom] memoria no persistida:', err?.message);
      }
      return fallbackMemoryRepo.saveMemory(memory);
    },

    async listMemories({ userId, projectId = null, query = '', type = null, limit = MEMORY_SEARCH_LIMIT } = {}) {
      if (!userId) return [];
      const scopeId = normalizeChatProjectId(projectId);
      try {
        let request = ownerSb.from('pathcom_memories').select(MEMORY_COLUMNS).eq('user_id', userId).is('deleted_at', null);
        request = scopeId
          ? request.or(`scope.eq.personal,project_id.eq.${quotePostgrestValue(scopeId)}`)
          : request.or('scope.eq.personal,project_id.is.null');
        if (type) request = request.eq('type', type);
        const tsQuery = buildMemoryTsQuery(query);
        if (tsQuery) request = request.textSearch('search', tsQuery, { config: 'spanish' });
        const { data, error } = await request
          .order('pinned', { ascending: false })
          .order('updated_at', { ascending: false })
          .limit(limit);
        if (!error && Array.isArray(data)) return data;
        console.warn('[pathcom] memoria no leída:', error?.code, error?.message);
      } catch (err) {
        console.warn('[pathcom] memoria no leída:', err?.message);
      }
      return fallbackMemoryRepo.listMemories({ userId, projectId: scopeId, query, type, limit });
    },

    async forgetMemory({ userId, id }) {
      const removedLocally = await fallbackMemoryRepo.forgetMemory({ userId, id });
      try {
        const { data, error } = await ownerSb
          .from('pathcom_memories')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', id)
          .eq('user_id', userId)
          .select('id');
        if (!error) return Array.isArray(data) && data.length > 0;
      } catch (_) {}
      return removedLocally;
    },

    async saveChangeDecision(decision) {
      const local = await fallbackMemoryRepo.saveChangeDecision(decision);
      try {
        const { error } = await ownerSb.from('pathcom_change_decisions').upsert(toDecisionRow(local), { onConflict: 'id' });
        if (error) console.warn('[pathcom] decisión no persistida:', error.code, error.message);
      } catch (err) {
        console.warn('[pathcom] decisión no persistida:', err?.message);
      }
      return local;
    },

    async getChangeDecision(id) {
      try {
        const { data, error } = await ownerSb.from('pathcom_change_decisions').select('*').eq('id', id).maybeSingle();
        if (!error && data) return data;
      } catch (_) {}
      return fallbackMemoryRepo.getChangeDecision(id);
    },

    async listChangeDecisions({ userId = null, projectId = null, status = null, limit = 50, includeAllUsers = false } = {}) {
      try {
        let query = ownerSb.from('pathcom_change_decisions').select('*').order('created_at', { ascending: false }).limit(Math.min(limit, 200));
        if (userId && !includeAllUsers) query = query.eq('user_id', userId);
        if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
        if (status) query = query.eq('status', status);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) return data;
        if (error) console.warn('[pathcom] bitácora de decisiones no leída:', error.code, error.message);
      } catch (_) {}
      return fallbackMemoryRepo.listChangeDecisions({ userId, projectId, status, limit, includeAllUsers });
    },

    async listProjectInboxItems({ projectId = null, type = null, status = null } = {}) {
      try {
        let query = sb
          .from('project_inbox_items')
          .select('*')
          .order('created_at', { ascending: false });
        if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
        if (type && type !== 'all') query = query.eq('type', type);
        if (status && status !== 'all') query = query.eq('status', status);
        const { data, error } = await query;
        if (!error && Array.isArray(data)) return data;
      } catch (_) {}
      return fallbackMemoryRepo.listProjectInboxItems({ projectId, type, status });
    },

    async createProjectInboxItem(item) {
      const savedMem = await fallbackMemoryRepo.createProjectInboxItem(item);
      try {
        const { data, error } = await sb
          .from('project_inbox_items')
          .insert(savedMem)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (_) {}
      return savedMem;
    },

    async updateProjectInboxItem(id, patch = {}) {
      await fallbackMemoryRepo.updateProjectInboxItem(id, patch);
      try {
        const nextPatch = { ...patch, updated_at: new Date().toISOString() };
        const { data, error } = await sb
          .from('project_inbox_items')
          .update(nextPatch)
          .eq('id', id)
          .select('*')
          .single();
        if (!error && data) return data;
      } catch (_) {}
      return fallbackMemoryRepo.updateProjectInboxItem(id, patch);
    },

    async upvoteProjectInboxItem(id) {
      try {
        const { data: current } = await sb
          .from('project_inbox_items')
          .select('upvotes')
          .eq('id', id)
          .maybeSingle();
        if (current) {
          const { data, error } = await sb
            .from('project_inbox_items')
            .update({
              upvotes: Number(current.upvotes || 0) + 1,
              updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .select('*')
            .single();
          if (!error && data) return data;
        }
      } catch (_) {}
      return fallbackMemoryRepo.upvoteProjectInboxItem(id);
    },

    async deleteProjectInboxItem(id) {
      await fallbackMemoryRepo.deleteProjectInboxItem(id);
      try {
        const { error } = await sb.from('project_inbox_items').delete().eq('id', id);
        if (!error) return true;
      } catch (_) {}
      return true;
    },

    async listProjectStatusSources({ projectId = 'all', actor = null } = {}) {
      return readProjectStatusSources(sb, { projectId, actor });
    },

    async listPortalWorkspaceSnapshot({ projectId = 'all', actor = null } = {}) {
      const isStaff = isPathcomStaffRole(actor?.roleCode);

      try {
        const { projects: accessibleProjects, memberships } = await listAccessibleProjects(sb, actor);

        const targetProjectIds =
          projectId && projectId !== 'all'
            ? accessibleProjects.filter((p) => String(p.id) === String(projectId)).map((p) => String(p.id))
            : accessibleProjects.map((p) => String(p.id));

        if (!isStaff && targetProjectIds.length === 0) {
          return fallbackMemoryRepo.listPortalWorkspaceSnapshot({ projectId, actor });
        }

        const applyProjectFilter = (query) => {
          if (projectId && projectId !== 'all') return query.eq('project_id', projectId);
          if (!isStaff && targetProjectIds.length > 0) return query.in('project_id', targetProjectIds);
          return query;
        };

        const [actorsRes, storiesRes, ifacesRes, modelsRes] = await Promise.all([
          applyProjectFilter(sb.from('actors').select('*')),
          applyProjectFilter(sb.from('stories').select('id, project_id, module, priority, status, role, action, benefit')),
          applyProjectFilter(
            sb
              .from('interfaces')
              .select('id, project_id, number, title, full_name, module, status, platform, objective, content, rules, linked_story_id, interface_roles(*), interface_data_usage(*)')
          ),
          applyProjectFilter(
            sb
              .from('data_models')
              .select('id, project_id, table_name, name, module, storage_target, status, description, linked_story_id, linked_interface_id, data_model_attributes(*)')
          )
        ]);

        const mappedInterfaces = (ifacesRes.data || []).map((row) => ({
          id: row.id,
          projectId: row.project_id,
          number: row.number,
          title: row.title,
          fullName: row.full_name,
          module: row.module,
          status: row.status,
          platform: row.platform,
          fields: {
            objetivo: row.objective,
            contenido: row.content,
            reglas: row.rules
          },
          roles: (row.interface_roles || [])
            .slice()
            .sort((a, b) => (a.position || 0) - (b.position || 0))
            .map((r) => r.role_name),
          linkedStory: row.linked_story_id,
          dataUsage: (row.interface_data_usage || [])
            .slice()
            .sort((a, b) => (a.position || 0) - (b.position || 0))
            .map((u) => ({
              key: `${u.data_model_id || u.table_name}:${u.attribute_id || u.attribute_name}`,
              tableId: u.data_model_id,
              tableName: u.table_name,
              tableLabel: u.table_label,
              schema: u.schema_name,
              attribute: u.attribute_name,
              type: u.data_type,
              isPrimary: Boolean(u.is_primary),
              foreignKey: u.foreign_key
            }))
        }));

        const mappedModels = (modelsRes.data || []).map((row) => ({
          id: row.id,
          projectId: row.project_id,
          tableName: row.table_name,
          name: row.name,
          module: row.module,
          storageTarget: row.storage_target,
          status: row.status,
          description: row.description,
          linkedStory: row.linked_story_id,
          linkedInterface: row.linked_interface_id,
          attributes: (row.data_model_attributes || [])
            .slice()
            .sort((a, b) => (a.position || 0) - (b.position || 0))
            .map((a) => ({
              id: a.id,
              name: a.name,
              type: a.data_type,
              isPrimary: Boolean(a.is_primary),
              isNullable: Boolean(a.is_nullable),
              isUnique: Boolean(a.is_unique),
              foreignKey: a.foreign_key,
              description: a.description
            }))
        }));

        let teamMembers = [];
        if (targetProjectIds.length > 0) {
          try {
            const { data: memberRows } = await sb
              .from('project_members')
              .select('project_id, user_id, role')
              .in('project_id', targetProjectIds);
            const userIds = Array.from(new Set((memberRows || []).map((m) => m.user_id)));
            const { data: userRows } = userIds.length
              ? await sb.from('portal_users').select('id, email, name').in('id', userIds)
              : { data: [] };
            const usersById = new Map((userRows || []).map((u) => [u.id, u]));
            teamMembers = (memberRows || [])
              .filter((m) => usersById.has(m.user_id))
              .map((m) => ({
                id: m.user_id,
                email: usersById.get(m.user_id).email,
                name: usersById.get(m.user_id).name,
                projectRole: m.role || '',
                projectId: m.project_id
              }));
          } catch (_) {}
        }
        const viewerMembership = memberships.find(
          (m) => projectId && projectId !== 'all' && String(m.project_id) === String(projectId)
        );
        const viewer = actor?.userEmail
          ? {
              email: actor.userEmail,
              name: actor.userName || actor.userEmail,
              globalRole: actor.roleCode,
              projectRole: viewerMembership?.role || null
            }
          : null;

        // Sin la migración business_flows Supabase responde con error: el análisis sigue sin flujos.
        const [flowsRes, rulesRes] = await Promise.all([
          applyProjectFilter(sb.from('business_flows').select('*')),
          applyProjectFilter(sb.from('business_rules').select('*'))
        ]);

        const [formaliaSessions, pathLogs, marketPaths, inboxItems] = await Promise.all([
          this.listFormaliaSessionsSummary({
            mineOnly: !isStaff,
            userId: actor?.userId || null,
            userEmail: actor?.userEmail || null
          }),
          this.listPathLogs({ userId: isStaff ? null : actor?.userId || null, order: 'desc' }),
          this.listMarketPaths({ includeDraftsForUserId: isStaff ? '__ALL__' : actor?.userId || null }),
          this.listProjectInboxItems({ projectId: projectId || 'all' })
        ]);

        return {
          projects:
            projectId && projectId !== 'all'
              ? accessibleProjects.filter((p) => String(p.id) === String(projectId))
              : accessibleProjects,
          actors: (actorsRes.data || []).map((a) => ({
            id: a.id,
            projectId: a.project_id,
            name: a.name,
            category: a.category,
            avatarIcon: a.avatar_icon,
            color: a.color,
            description: a.description,
            permissionLevel: a.permission_level,
            systemAreas: a.system_areas || [],
            assignedWorker: a.assigned_worker,
            assignedWorkerName: a.assigned_worker_name,
            status: a.status,
            kind: a.kind === 'software_role' ? 'software_role' : 'business',
            usesSystem: a.uses_system !== false,
            softwareRoleIds: a.software_role_ids || [],
            roleKey: a.role_key || null
          })),
          stories: (storiesRes.data || []).map((s) => ({
            id: s.id,
            projectId: s.project_id,
            module: s.module,
            priority: s.priority,
            status: s.status,
            role: s.role,
            action: s.action,
            benefit: s.benefit
          })),
          interfaces: mappedInterfaces,
          dataModels: mappedModels,
          businessFlows: (flowsRes.data || []).map(flowFromRow),
          businessRules: (rulesRes.data || []).map(ruleFromRow),
          formaliaSessions,
          pathLogs,
          marketPaths,
          inboxItems,
          teamMembers,
          viewer
        };
      } catch (_) {}
      return fallbackMemoryRepo.listPortalWorkspaceSnapshot({ projectId, actor });
    },

    async upsertBusinessFlow(flow, actor) {
      return upsertProjectModelRow(ownerSb, {
        table: 'business_flows',
        row: flowToRow(flow),
        actor,
        label: 'procesos y flujos',
        fallback: () => fallbackMemoryRepo.upsertBusinessFlow(flow)
      });
    },

    async deleteBusinessFlow(flow, actor) {
      if (!(await canEditProjectModel(ownerSb, actor, flow.projectId))) {
        return { rbac_denied: true, error: 'Solo puedes eliminar procesos y flujos en proyectos donde eres miembro o propietario.' };
      }
      await fallbackMemoryRepo.deleteBusinessFlow(flow);
      // Con RLS, un borrado sin permiso no da error: afecta 0 filas. Sin esta comprobación se informaría un éxito falso.
      const { data, error } = await ownerSb.from('business_flows').delete().eq('id', flow.id).select('id');
      if (error) throw new Error(`No se pudo eliminar de business_flows: ${error.message}`);
      if (!data?.length) throw new Error('La base de datos no eliminó el proceso (sin permiso o ya no existía). No se aplicó ningún cambio.');
      return { deleted: true };
    },

    async upsertBusinessRule(rule, actor) {
      return upsertProjectModelRow(ownerSb, {
        table: 'business_rules',
        row: ruleToRow(rule),
        actor,
        label: 'reglas de negocio',
        fallback: () => fallbackMemoryRepo.upsertBusinessRule(rule)
      });
    },

    async upsertActorRecord(actorPayload, actor) {
      const isStaff = isPathcomStaffRole(actor?.roleCode);
      if (!isStaff && actor?.userId && !(await canEditProjectModel(sb, actor, actorPayload.projectId))) {
        return { rbac_denied: true, error: 'Solo puedes gestionar roles en proyectos donde eres dueño, editor o desarrollador.' };
      }

      const memSaved = await fallbackMemoryRepo.upsertActorRecord(actorPayload);
      const row = {
        id: actorPayload.id,
        project_id: actorPayload.projectId,
        name: actorPayload.name,
        category: actorPayload.category || 'Operativo',
        avatar_icon: actorPayload.avatarIcon || 'badge',
        color: actorPayload.color || 'cyan',
        description: actorPayload.description || '',
        permission_level: actorPayload.permissionLevel || 'Operación Estándar',
        system_areas: Array.isArray(actorPayload.systemAreas) ? actorPayload.systemAreas : [],
        status: actorPayload.status || 'Activo'
      };
      const kindRow = actorPayload.kind === 'software_role' ? { ...row, kind: 'software_role' } : row;
      let { data, error } = await sb.from('actors').upsert(kindRow, { onConflict: 'id' }).select('*').single();
      // Sin la migración actor_kinds la columna no existe: se guarda igual, como actor del negocio.
      if (error && kindRow !== row && isMissingColumnError(error, 'kind')) {
        ({ data, error } = await sb.from('actors').upsert(row, { onConflict: 'id' }).select('*').single());
      }
      if (error) throw new Error(`No se pudo guardar en actors: ${error.message}`);
      return { ...memSaved, id: data.id, projectId: data.project_id, name: data.name };
    },

    async mergeActorRecords({ projectId, keepId, removeIds, patch = {} }, actor) {
      if (!(await canEditProjectModel(ownerSb, actor, projectId))) {
        return { rbac_denied: true, error: 'Solo puedes unificar roles en proyectos donde eres dueño, editor o desarrollador.' };
      }
      await mergeActorRows(ownerSb, { projectId, keepId, removeIds, patch });
      await fallbackMemoryRepo.mergeActorRecords({ projectId, keepId, removeIds, patch });
      return { kept_id: keepId, removed_ids: removeIds };
    },

    async bindInterfaceDataUsage(binding, actor) {
      const memBound = await fallbackMemoryRepo.bindInterfaceDataUsage(binding);
      try {
        const { data: iface } = await sb
          .from('interfaces')
          .select('id, project_id, title')
          .eq('id', binding.interfaceId)
          .maybeSingle();

        if (iface) {
          const isStaff = isPathcomStaffRole(actor?.roleCode);
          if (!isStaff && actor?.userId) {
            if (!(await canEditProjectModel(sb, actor, iface.project_id))) {
              return { rbac_denied: true, error: 'No tienes acceso de edición sobre esta interfaz.' };
            }
          }

          const { data: existingRows } = await sb
            .from('interface_data_usage')
            .select('position')
            .eq('interface_id', iface.id);
          const nextPos = Array.isArray(existingRows) ? existingRows.length : 0;

          await sb.from('interface_data_usage').upsert(
            {
              interface_id: iface.id,
              data_model_id: binding.dataModelId || null,
              attribute_id: binding.attributeId || binding.attribute,
              schema_name: binding.schema || 'public',
              table_name: binding.tableName,
              table_label: binding.tableLabel || binding.tableName,
              attribute_name: binding.attribute,
              data_type: binding.type || 'TEXT',
              is_primary: Boolean(binding.isPrimary),
              foreign_key: binding.foreignKey || null,
              position: nextPos
            },
            { onConflict: 'interface_id,schema_name,table_name,attribute_name' }
          );
          return { ...memBound, interfaceTitle: iface.title };
        }
      } catch (_) {}
      return memBound;
    },

    async deprecateDataModels({ projectId = 'all', dataModelIds = [] } = {}) {
      await fallbackMemoryRepo.deprecateDataModels({ dataModelIds });
      if (!dataModelIds.length) return [];
      try {
        let query = sb.from('data_models').update({ status: 'Obsoleto' }).in('id', dataModelIds);
        if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
        const { data, error } = await query.select('id, table_name');
        if (!error) return (data || []).map((m) => ({ id: m.id, tableName: m.table_name }));
      } catch (_) {}
      return [];
    },

    async applyDataModelAttributeFix(fix) {
      const memRes = await fallbackMemoryRepo.applyDataModelAttributeFix(fix);
      try {
        const { data: model } = await sb
          .from('data_models')
          .select('id, table_name')
          .eq('id', fix.dataModelId)
          .maybeSingle();
        if (model) {
          const patch =
            fix.fixType === 'set_primary_key'
              ? { is_primary: true, is_nullable: false }
              : { foreign_key: fix.foreignKey };
          await sb
            .from('data_model_attributes')
            .update(patch)
            .eq('data_model_id', fix.dataModelId)
            .eq('name', fix.attribute);
          return { ...memRes, tableName: model.table_name };
        }
      } catch (_) {}
      return memRes;
    }
  };
}
