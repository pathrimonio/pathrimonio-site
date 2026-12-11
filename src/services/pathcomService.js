import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { normalizeRoleCode } from '../auth/permissionsConfig.js';
import {
  DEFAULT_PATHCOM_MODULE_FLAGS,
  filterVisibleSiteProjects,
  isPathcomStaffRole
} from '../lib/pathcom/rbacPolicy.js';
import {
  executePathcomTool,
  formatPathTimestamp,
  normalizeFormaliaCanvasSummary
} from '../lib/pathcom/toolExecutor.js';
import { runPathcomWorkspaceIntelligence } from '../lib/pathcom/intelligenceAnalyzer.js';
import { applyApprovedPayloadToState, markQueueItemReviewed } from '../lib/pathcom/approvalEffects.js';
import { runPathcomAgentTurn } from '../lib/pathcom/agentEngine.js';
import {
  buildChatTurnMessages,
  filterChatHistory,
  normalizeChatProjectId,
  pickDisplayedHistory,
  sanitizeClientHistory
} from '../lib/pathcom/chatHistory.js';
import { searchMemoriesInList, upsertMemoryInList } from '../lib/pathcom/memory.js';
import { filterDecisions, upsertDecisionInList } from '../lib/pathcom/risk/decisionStore.js';
import { assessChangeRisk, buildDecisionRecord, changeFromToolCall } from '../lib/pathcom/risk/changeRisk.js';
import { sumTurnUsage } from '../lib/pathcom/usage.js';
import { FLOWS_CHANGED_EVENT } from '../lib/pathcom/flowsTool.js';
import { WORKSPACE_CHANGED_EVENT, describeWorkspaceChanges } from '../lib/pathcom/workspaceChanges.js';
import { LOCAL_FLOWS_STORAGE_KEY } from '../lib/flows/flowModel.js';

const OFFLINE_ENGINE_NOTICE =
  'Modo sin servidor: respondí con reglas básicas porque la API de Pathcom no contestó. En local, detén y vuelve a ejecutar `npm run dev` para usar el modelo de IA, crear flujos y leer el código.';

function readLocalFlowsCache() {
  try {
    const cache = JSON.parse(localStorage.getItem(LOCAL_FLOWS_STORAGE_KEY) || '{}');
    return { flows: Array.isArray(cache.flows) ? cache.flows : [], rules: Array.isArray(cache.rules) ? cache.rules : [] };
  } catch {
    return { flows: [], rules: [] };
  }
}

function upsertLocalFlowsCache(listName, item) {
  const cache = readLocalFlowsCache();
  const list = cache[listName];
  cache[listName] = list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];
  try {
    localStorage.setItem(LOCAL_FLOWS_STORAGE_KEY, JSON.stringify(cache));
  } catch (_) {}
  return item;
}

const mergeById = (base = [], extra = []) => [...extra, ...base.filter((b) => !extra.some((e) => e.id === b.id))];

function removeLocalFlowFromCache(flow) {
  const cache = readLocalFlowsCache();
  cache.flows = cache.flows.filter((f) => f.id !== flow.id);
  try {
    localStorage.setItem(LOCAL_FLOWS_STORAGE_KEY, JSON.stringify(cache));
  } catch (_) {}
  return { deleted: true };
}

// Lo que Pathcom cambia en el servidor no llega solo a las vistas abiertas: se avisa a cada vista qué recargar.
function notifyWorkspaceChanged(turnResult, projectId) {
  if (typeof window === 'undefined') return;
  const changes = describeWorkspaceChanges(turnResult?.tool_executions, projectId);
  if (!changes.changed) return;
  window.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT, { detail: changes }));
  if (changes.entities.includes('flows') || changes.entities.includes('rules')) {
    changes.projectIds.forEach((id) => window.dispatchEvent(new CustomEvent(FLOWS_CHANGED_EVENT, { detail: { projectId: id } })));
  }
}

const LOCAL_PATHCOM_STATE_KEY = 'pathcom_workspace_state_v1';
// Tope para no agotar la cuota de localStorage (~5 MB) compartida con el resto del portal.
const LOCAL_CHAT_MESSAGES_CAP = 400;
const LOCAL_DECISIONS_CAP = 200;

const SEED_SITE_PROJECTS = [
  {
    id: 'pathway',
    name: 'Pathway — Metas y Progreso Comunitario',
    client_partner_id: 'partner_pathrimonio',
    status: 'LIVE',
    public_summary:
      'Aplicación móvil y web que ordena objetivos por pasos diarios e integra avances sincronizados hacia Pathrimonio.',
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
    public_summary:
      'Sistema operativo por roles para comercios y distribuidoras con base local SQLite y $0 de implementación para socios.',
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
    public_summary:
      'Motor de mapeo de procesos por carriles conectado a historias SDD y registro cronológico verificable.',
    draft_name: null,
    draft_status: null,
    draft_summary: null,
    cms_state: 'PUBLISHED',
    is_published: true,
    updated_at: '2026-11-28T01:00:00Z'
  }
];

const SEED_MARKET_PATHS = [
  {
    id: 'MP-2026-001',
    author_user_id: 'USR-SOFIA-OPS',
    author_name: 'Sofía Mendoza · Operaciones',
    author_email: 'sofia@pathrimonio.org',
    title: 'Implementación de Control de Caja y Cierre Diario sin Descuadres',
    category: 'Finanzas & Caja PYME',
    summary:
      'Guía paso a paso validada en tienda real para separar apertura, arqueo ciego por turno y reporte automático a Gerencia.',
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
    summary:
      'Secuencia verificada en ruta de 3 sesiones para separar picking de despacho y confirmar entregas sin pérdida de stock.',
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

const SEED_PATH_LOGS = [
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

export function detectBrowserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Lima';
  } catch (_) {
    return 'America/Lima';
  }
}

export function buildClientActor(currentUser) {
  if (!currentUser) {
    return {
      authenticated: false,
      roleCode: 'guest',
      userId: null,
      userEmail: null,
      userName: 'Visitante',
      timezone: detectBrowserTimezone()
    };
  }
  return {
    authenticated: true,
    roleCode: normalizeRoleCode(currentUser.role || 'Usuario Registrado'),
    userId: currentUser.id || currentUser.email,
    userEmail: currentUser.email || null,
    userName: currentUser.name || currentUser.email || 'Integrante',
    timezone: detectBrowserTimezone()
  };
}

function readLocalState() {
  const defaults = {
    logs: [...SEED_PATH_LOGS],
    marketPaths: [...SEED_MARKET_PATHS],
    validations: [],
    siteProjects: [...SEED_SITE_PROJECTS],
    queue: [],
    messages: [],
    memories: [],
    decisions: []
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(LOCAL_PATHCOM_STATE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      logs: Array.isArray(parsed.logs) && parsed.logs.length ? parsed.logs : defaults.logs,
      marketPaths: Array.isArray(parsed.marketPaths) && parsed.marketPaths.length ? parsed.marketPaths : defaults.marketPaths,
      validations: Array.isArray(parsed.validations) ? parsed.validations : [],
      siteProjects: Array.isArray(parsed.siteProjects) && parsed.siteProjects.length ? parsed.siteProjects : defaults.siteProjects,
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : []
    };
  } catch {
    return defaults;
  }
}

function writeLocalState(next) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_PATHCOM_STATE_KEY, JSON.stringify(next));
  } catch (_) {}
}

function createLocalBrowserRepo() {
  const state = readLocalState();
  const persist = () => writeLocalState(state);

  return {
    async createPathLog(row) {
      state.logs.unshift(row);
      persist();
      return row;
    },
    async listPathLogs({ userId = null, marketPathId = null, publicOnly = false, order = 'desc' } = {}) {
      let list = [...state.logs];
      if (userId) list = list.filter((l) => l.user_id === userId);
      if (marketPathId) list = list.filter((l) => l.market_path_id === marketPathId);
      if (publicOnly && !marketPathId) list = list.filter((l) => Boolean(l.market_path_id));
      list.sort((a, b) => {
        const diff = new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime();
        return order === 'asc' ? diff : -diff;
      });
      return list;
    },
    async linkLogsToMarketPath(logIds = [], marketPathId) {
      const set = new Set(logIds);
      for (const l of state.logs) {
        if (set.has(l.id)) l.market_path_id = marketPathId;
      }
      persist();
    },
    async listMarketPaths({ category = null, includeDraftsForUserId = null } = {}) {
      return state.marketPaths
        .filter((m) => {
          if (includeDraftsForUserId === '__ALL__') return true;
          if (m.status === 'PEER_REVIEW' || m.status === 'VALIDATED') return true;
          return Boolean(includeDraftsForUserId && m.author_user_id === includeDraftsForUserId);
        })
        .filter((m) => (!category || category === 'Todas' ? true : m.category === category));
    },
    async getMarketPathById(id) {
      return state.marketPaths.find((m) => m.id === id) || null;
    },
    async saveMarketPath(item) {
      const idx = state.marketPaths.findIndex((m) => m.id === item.id);
      if (idx >= 0) state.marketPaths[idx] = { ...state.marketPaths[idx], ...item };
      else state.marketPaths.unshift(item);
      persist();
      return item;
    },
    async listPathValidations(marketPathId) {
      return state.validations.filter((v) => v.market_path_id === marketPathId);
    },
    async savePathValidation(val) {
      const idx = state.validations.findIndex(
        (v) => v.market_path_id === val.market_path_id && v.validator_user_id === val.validator_user_id
      );
      if (idx >= 0) state.validations[idx] = { ...state.validations[idx], ...val };
      else state.validations.unshift(val);
      persist();
      return val;
    },
    async recomputeMarketPathRating(marketPathId) {
      const target = state.marketPaths.find((m) => m.id === marketPathId);
      if (!target) return null;
      const list = state.validations.filter((v) => v.market_path_id === marketPathId);
      const totalWeight = list.reduce((acc, v) => acc + (Number(v.validator_weight) || 1), 0);
      const weightedSum = list.reduce((acc, v) => acc + Number(v.score) * (Number(v.validator_weight) || 1), 0);
      if (list.length > 0) {
        target.validations_count = list.length;
        target.avg_rating = Number((weightedSum / totalWeight).toFixed(2));
      }
      persist();
      return target;
    },
    async listSiteProjects() {
      return [...state.siteProjects];
    },
    async saveSiteProjectDraft({ id, draft_name, draft_status, draft_summary }) {
      const idx = state.siteProjects.findIndex((p) => p.id === id);
      if (idx >= 0) {
        const cur = state.siteProjects[idx];
        state.siteProjects[idx] = {
          ...cur,
          draft_name: draft_name ?? cur.draft_name ?? cur.name,
          draft_status: draft_status ?? cur.draft_status ?? cur.status,
          draft_summary: draft_summary ?? cur.draft_summary ?? cur.public_summary,
          cms_state: 'DRAFT',
          updated_at: new Date().toISOString()
        };
        persist();
        return state.siteProjects[idx];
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
      state.siteProjects.unshift(created);
      persist();
      return created;
    },
    async enqueueAction(item) {
      state.queue.unshift(item);
      persist();
      return item;
    },
    async listActionQueue({ status = null } = {}) {
      return state.queue.filter((q) => (!status ? true : q.status === status));
    },
    async resolveActionQueueItem({ id, decision, reviewerEmail, reviewNote }) {
      const item = state.queue.find((q) => q.id === id);
      if (!item) return null;
      markQueueItemReviewed(item, { decision, reviewerEmail, reviewNote });
      if (decision === 'APPROVED') {
        applyApprovedPayloadToState(item.payload_json || {}, {
          siteProjects: state.siteProjects,
          marketPaths: state.marketPaths
        });
      }
      persist();
      return item;
    },
    async saveFormaliaCanvasGraph({ sessionId, processGraph }) {
      if (typeof localStorage === 'undefined') return null;
      const list = JSON.parse(localStorage.getItem('pathrimonio_formalia_archive_v1') || '[]');
      const target = Array.isArray(list) ? list.find((s) => s?.session_id === sessionId) : null;
      if (!target) return null;
      target.process_graph = processGraph;
      target.updated_at = new Date().toISOString();
      localStorage.setItem('pathrimonio_formalia_archive_v1', JSON.stringify(list));
      const reread = JSON.parse(localStorage.getItem('pathrimonio_formalia_archive_v1') || '[]');
      return reread.find((s) => s?.session_id === sessionId)?.process_graph || null;
    },
    async listFormaliaSessionsSummary({ mineOnly = false, userId = null, userEmail = null } = {}) {
      if (typeof localStorage === 'undefined') return [];
      try {
        const raw = localStorage.getItem('pathrimonio_formalia_archive_v1');
        const list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) return [];
        const cleanEmail = userEmail ? String(userEmail).trim().toLowerCase() : null;
        return list
          .map((s) => normalizeFormaliaCanvasSummary(s, { includePlantUml: true, includeGraph: true }))
          .filter((s) => {
            if (!mineOnly) return true;
            if (userId && s.user_id && s.user_id === userId) return true;
            if (cleanEmail && s.owner_email && String(s.owner_email).trim().toLowerCase() === cleanEmail) return true;
            return false;
          });
      } catch (_) {
        return [];
      }
    },
    async fetchPathwayMilestones({ userId }) {
      return [
        {
          external_ref_id: `PW-${userId || 'PARTNER'}-01`,
          title: 'Pathway · Meta semanal de cierre operativo completada',
          content: 'Hito sincronizado desde Pathway App tras completar 5 días consecutivos de avance.',
          recorded_at: '2026-11-27T19:42:00Z',
          client_timezone: detectBrowserTimezone(),
          duration_minutes: 40,
          progress_percent: 80
        }
      ];
    },
    async saveChatMessage(msg) {
      state.messages = [...state.messages, msg].slice(-LOCAL_CHAT_MESSAGES_CAP);
      persist();
      return msg;
    },
    async listChatMessages(userId, { projectId = null } = {}) {
      return filterChatHistory(state.messages, { userId, projectId });
    },
    async saveMemory(memory) {
      const result = upsertMemoryInList(state.memories, memory);
      state.memories = result.list;
      persist();
      return { memory: result.memory, updated: result.updated };
    },
    async listMemories({ userId, projectId = null, query = '', type = null, limit } = {}) {
      return searchMemoriesInList(state.memories, { userId, projectId, query, type, limit });
    },
    async forgetMemory({ userId, id }) {
      const target = state.memories.find((m) => m.id === id && m.user_id === userId && !m.deleted_at);
      if (!target) return false;
      state.memories = state.memories.filter((m) => m.id !== id);
      persist();
      return true;
    },
    async saveChangeDecision(decision) {
      state.decisions = upsertDecisionInList(state.decisions, decision).slice(0, LOCAL_DECISIONS_CAP);
      persist();
      return state.decisions.find((d) => d.id === decision.id) || decision;
    },
    async getChangeDecision(id) {
      return state.decisions.find((d) => d.id === id) || null;
    },
    async listChangeDecisions(query = {}) {
      return filterDecisions(state.decisions, query);
    }
  };
}

async function getAuthHeaders() {
  const headers = {
    'Content-Type': 'application/json',
    'x-client-timezone': detectBrowserTimezone()
  };
  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch (_) {}
  }
  return headers;
}

async function apiFetchJson(url, options = {}) {
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) }
  });
  // Sin funciones serverless (vite dev) el SPA responde 200 con index.html: tratarlo como API caída activa el modo local.
  if (res.ok && !String(res.headers.get('content-type') || '').includes('application/json')) {
    throw new Error('La API de Pathcom no está disponible.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

export async function fetchPublishedSiteProjects() {
  try {
    const data = await apiFetchJson('/api/v1/pathcom/projects', { method: 'GET' });
    return Array.isArray(data.projects) ? data.projects : [];
  } catch {
    return filterVisibleSiteProjects(readLocalState().siteProjects, { roleCode: 'guest' });
  }
}

function chatHistoryUrl(projectId) {
  const scopeId = normalizeChatProjectId(projectId);
  return scopeId ? `/api/v1/pathcom/history?project_id=${encodeURIComponent(scopeId)}` : '/api/v1/pathcom/history';
}

export async function fetchPathcomChatHistory(currentUser, projectId = null) {
  const actor = buildClientActor(currentUser);
  const localMessages = await createLocalBrowserRepo().listChatMessages(actor.userId, { projectId });
  try {
    const data = await apiFetchJson(chatHistoryUrl(projectId), { method: 'GET' });
    return pickDisplayedHistory({ serverMessages: data.messages || [], localMessages });
  } catch {
    return localMessages;
  }
}

export async function fetchPathcomMemories(currentUser, projectId = null, { query = '' } = {}) {
  const actor = buildClientActor(currentUser);
  if (!actor.userId) return { memories: [], source: 'none' };
  const scopeId = normalizeChatProjectId(projectId);
  const params = new URLSearchParams();
  if (scopeId) params.set('project_id', scopeId);
  if (query) params.set('q', query);
  try {
    const data = await apiFetchJson(`/api/v1/pathcom/memory${params.size ? `?${params}` : ''}`, { method: 'GET' });
    return { memories: data.memories || [], source: 'api' };
  } catch {
    const memories = await createLocalBrowserRepo().listMemories({ userId: actor.userId, projectId: scopeId, query, limit: 30 });
    return { memories, source: 'local' };
  }
}

export async function forgetPathcomMemory(currentUser, memoryId) {
  const actor = buildClientActor(currentUser);
  try {
    await apiFetchJson(`/api/v1/pathcom/memory?id=${encodeURIComponent(memoryId)}`, { method: 'DELETE' });
    return true;
  } catch (err) {
    if (err?.status === 404) return false;
    return createLocalBrowserRepo().forgetMemory({ userId: actor.userId, id: memoryId });
  }
}

// Sin API (desarrollo local) no hay telemetría de claves del servidor: se devuelve null y la UI lo indica.
/** Documentos de docs/ del repositorio del sitio (solo equipo). Devuelve { docs } o { error, status }. */
export async function fetchRepoDocs() {
  try {
    const res = await apiFetchJson('/api/v1/pathcom/docs', { method: 'GET' });
    return { docs: res.docs || [], docsDirPresent: res.docs_dir_present !== false };
  } catch (err) {
    return { docs: [], error: err?.message || 'No se pudo leer docs/.', status: err?.status || null };
  }
}

export async function fetchRepoDoc(path) {
  try {
    const res = await apiFetchJson(`/api/v1/pathcom/docs?path=${encodeURIComponent(path)}`, { method: 'GET' });
    return { doc: res.doc || null };
  } catch (err) {
    return { doc: null, error: err?.message || 'No se pudo abrir el documento.', status: err?.status || null };
  }
}

export async function fetchPathcomUsage() {
  try {
    return await apiFetchJson('/api/v1/pathcom/usage', { method: 'GET' });
  } catch {
    return null;
  }
}

export async function fetchPathcomBootstrap(currentUser, { projectId = null } = {}) {
  const actor = buildClientActor(currentUser);
  const localRepo = createLocalBrowserRepo();

  try {
    const [marketRes, projRes, histRes, timelineRes] = await Promise.all([
      apiFetchJson('/api/v1/market/paths', { method: 'GET' }),
      apiFetchJson('/api/v1/pathcom/projects', { method: 'GET' }),
      apiFetchJson(chatHistoryUrl(projectId), { method: 'GET' }),
      apiFetchJson(`/api/v1/paths/${encodeURIComponent(actor.userId || 'all')}/timeline`, { method: 'GET' })
    ]);

    let approvals = [];
    if (isPathcomStaffRole(actor.roleCode)) {
      try {
        const appRes = await apiFetchJson('/api/v1/pathcom/approvals', { method: 'GET' });
        approvals = appRes.approvals || [];
      } catch (_) {}
    }

    return {
      actor,
      marketPaths: marketRes.paths || [],
      siteProjects: projRes.projects || [],
      featureFlags: projRes.feature_flags || DEFAULT_PATHCOM_MODULE_FLAGS,
      messages: pickDisplayedHistory({
        serverMessages: histRes.messages || [],
        localMessages: await localRepo.listChatMessages(actor.userId, { projectId })
      }),
      logs: timelineRes.logs || [],
      approvals,
      source: 'api'
    };
  } catch {
    const logs = await localRepo.listPathLogs({
      userId: actor.userId || null,
      publicOnly: !actor.authenticated,
      order: 'desc'
    });
    return {
      actor,
      marketPaths: await localRepo.listMarketPaths({ includeDraftsForUserId: actor.userId }),
      siteProjects: filterVisibleSiteProjects(await localRepo.listSiteProjects(), actor),
      featureFlags: DEFAULT_PATHCOM_MODULE_FLAGS,
      messages: await localRepo.listChatMessages(actor.userId, { projectId }),
      logs,
      approvals: isPathcomStaffRole(actor.roleCode) ? await localRepo.listActionQueue() : [],
      source: 'local_fallback'
    };
  }
}

/** Solo los avances con hora de la ruta del usuario, sin el resto del arranque de Pathcom. */
export async function fetchPathLogs(currentUser) {
  const actor = buildClientActor(currentUser);
  try {
    const res = await apiFetchJson(`/api/v1/paths/${encodeURIComponent(actor.userId || 'all')}/timeline`, { method: 'GET' });
    return { actor, logs: res.logs || [] };
  } catch {
    const logs = await createLocalBrowserRepo().listPathLogs({
      userId: actor.userId || null,
      publicOnly: !actor.authenticated,
      order: 'desc'
    });
    return { actor, logs };
  }
}

export async function sendPathcomChat(message, currentUser, options = {}) {
  const actor = buildClientActor(currentUser);
  const clientTimezone = detectBrowserTimezone();
  const projectId = options?.projectId || null;
  const contextProject = projectId
    ? { id: projectId, name: options?.projectName || null, memberRole: options?.projectRole || null }
    : null;
  const clientHistory = sanitizeClientHistory(options?.history);
  const mirrorTurnLocally = async (turnResult) => {
    if (!actor.userId) return;
    const localRepo = createLocalBrowserRepo();
    for (const msg of buildChatTurnMessages({ actor, projectId, message, turnResult })) {
      await localRepo.saveChatMessage(msg);
    }
  };
  try {
    const res = await apiFetchJson('/api/v1/pathcom/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        client_timezone: clientTimezone,
        ...(clientHistory.length ? { history: clientHistory } : {}),
        ...(projectId ? { project_id: projectId } : {}),
        ...(contextProject?.name ? { project_name: contextProject.name } : {}),
        ...(contextProject?.memberRole ? { project_role: contextProject.memberRole } : {})
      })
    });
    // Copia en el navegador: si el servidor no pudo guardar el turno, el historial sigue visible al recargar.
    await mirrorTurnLocally(res);
    notifyWorkspaceChanged(res, projectId);
    return res;
  } catch (err) {
    if (err?.status === 400 || err?.status === 403 || err?.status === 429) throw err;
    const localRepo = createLocalBrowserRepo();
    if (options?.workspaceData) {
      // Sin servidor, lo que Pathcom guarda vive en el caché del navegador que también lee Procesos & Flujos.
      localRepo.listPortalWorkspaceSnapshot = async () => {
        const cache = readLocalFlowsCache();
        return {
          ...options.workspaceData,
          businessFlows: mergeById(options.workspaceData.businessFlows, cache.flows),
          businessRules: mergeById(options.workspaceData.businessRules, cache.rules)
        };
      };
    }
    localRepo.upsertBusinessFlow = async (flow) => upsertLocalFlowsCache('flows', flow);
    localRepo.upsertBusinessRule = async (rule) => upsertLocalFlowsCache('rules', rule);
    localRepo.deleteBusinessFlow = async (flow) => removeLocalFlowFromCache(flow);
    const res = await runPathcomAgentTurn({
      message,
      actor,
      repo: localRepo,
      featureFlags: DEFAULT_PATHCOM_MODULE_FLAGS,
      clientTimezone,
      history: clientHistory.length ? clientHistory : await localRepo.listChatMessages(actor.userId, { projectId }),
      contextProjectId: projectId,
      contextProject
    });
    const offlineRes = res.engine_source === 'deterministic_tool_router'
      ? { ...res, reply_text: `${res.reply_text || ''}\n\n${OFFLINE_ENGINE_NOTICE}`.trim() }
      : res;
    await mirrorTurnLocally(offlineRes);
    notifyWorkspaceChanged(offlineRes, projectId);
    return { actor, ...offlineRes, usage: sumTurnUsage(res.attempt_logs) };
  }
}

export async function createManualPathLog(payload, currentUser) {
  const actor = buildClientActor(currentUser);
  const clientTimezone = detectBrowserTimezone();
  try {
    return await apiFetchJson('/api/v1/paths/logs', {
      method: 'POST',
      body: JSON.stringify({ ...payload, client_timezone: clientTimezone })
    });
  } catch (err) {
    if (err?.status === 400 || err?.status === 403) throw err;
    const localRepo = createLocalBrowserRepo();
    const res = await executePathcomTool({
      actor,
      toolName: 'path_log_tool',
      operation: 'create_log',
      args: { ...payload, client_timezone: clientTimezone },
      repo: localRepo
    });
    if (!res.ok) throw new Error(res.error);
    return res.data.log;
  }
}

export async function validateMarketPath(marketPathId, { score, feedback }, currentUser) {
  const actor = buildClientActor(currentUser);
  try {
    return await apiFetchJson(`/api/v1/market/paths/${encodeURIComponent(marketPathId)}/validate`, {
      method: 'POST',
      body: JSON.stringify({ score, feedback })
    });
  } catch (err) {
    if (err?.status === 400 || err?.status === 403) throw err;
    const localRepo = createLocalBrowserRepo();
    const res = await executePathcomTool({
      actor,
      toolName: 'market_curator_tool',
      operation: 'record_validation',
      args: { market_path_id: marketPathId, score, feedback },
      repo: localRepo
    });
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
}

export async function syncPathwayLogs(currentUser) {
  const actor = buildClientActor(currentUser);
  try {
    return await apiFetchJson('/api/v1/pathcom/pathway-sync', {
      method: 'POST',
      body: JSON.stringify({ client_timezone: detectBrowserTimezone() })
    });
  } catch (err) {
    if (err?.status === 400 || err?.status === 403) throw err;
    const localRepo = createLocalBrowserRepo();
    const res = await executePathcomTool({
      actor,
      toolName: 'pathway_bridge_tool',
      operation: 'import_pathway_logs',
      args: { client_timezone: detectBrowserTimezone() },
      repo: localRepo
    });
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
}

export async function submitSiteProjectCms(payload, currentUser) {
  const actor = buildClientActor(currentUser);
  try {
    return await apiFetchJson('/api/v1/pathcom/projects', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  } catch (err) {
    if (err?.status === 400 || err?.status === 403) throw err;
    const localRepo = createLocalBrowserRepo();
    const op = payload.request_publish ? 'request_publish' : 'create_section_draft';
    const res = await executePathcomTool({
      actor,
      toolName: 'site_cms_tool',
      operation: op,
      args: payload,
      repo: localRepo
    });
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
}

export async function resolvePathcomApproval({ id, status, review_note = '' }, currentUser) {
  const actor = buildClientActor(currentUser);
  try {
    return await apiFetchJson('/api/v1/pathcom/approvals', {
      method: 'PATCH',
      body: JSON.stringify({ id, status, review_note })
    });
  } catch (err) {
    if (err?.status === 400 || err?.status === 403 || err?.status === 404) throw err;
    const localRepo = createLocalBrowserRepo();
    const resolved = await localRepo.resolveActionQueueItem({
      id,
      decision: status,
      reviewerEmail: actor.userEmail || actor.userName,
      reviewNote: review_note
    });
    return {
      approval: resolved,
      site_projects: filterVisibleSiteProjects(await localRepo.listSiteProjects(), actor)
    };
  }
}

export async function fetchPathcomIntelligence(currentUser, { projectId = 'all', focus = 'all', workspaceData = null } = {}) {
  const actor = buildClientActor(currentUser);
  if (!actor.authenticated) {
    const err = new Error('Inicia sesión para consultar el diagnóstico SDD y de Inteligencia de Negocios.');
    err.status = 403;
    throw err;
  }

  if (workspaceData && Array.isArray(workspaceData.interfaces) && Array.isArray(workspaceData.dataModels)) {
    return {
      focus,
      report: runPathcomWorkspaceIntelligence({
        projectId,
        ...workspaceData
      }),
      source: 'workspace_live'
    };
  }

  const params = new URLSearchParams({ project_id: projectId, focus });
  return apiFetchJson(`/api/v1/pathcom/intelligence?${params.toString()}`, { method: 'GET' });
}

export async function applyPathcomIntelligenceAction(payload, currentUser) {
  const res = await apiFetchJson('/api/v1/pathcom/intelligence', {
    method: 'POST',
    body: JSON.stringify(payload || {})
  });
  if (!res?.pending_confirmation) {
    notifyWorkspaceChanged(
      { tool_executions: [{ ok: true, tool_name: 'sdd_intelligence_tool', operation: payload?.operation, data: res }] },
      payload?.project_id || null
    );
  }
  return res;
}

/** Riesgo de una acción de Inteligencia (registrar rol, vincular dato, FK/PK, retirar tabla) antes de aplicarla. */
export function assessPathcomIntelligenceAction(payload = {}, workspaceData = null) {
  const { operation, ...args } = payload;
  const change = changeFromToolCall('sdd_intelligence_tool', operation, args);
  return change ? assessChangeRisk({ change, workspace: workspaceData || {} }) : null;
}

export async function fetchPathcomDecisions(currentUser, projectId = null, { status = null } = {}) {
  const actor = buildClientActor(currentUser);
  if (!actor.userId) return { decisions: [], source: 'none' };
  const scopeId = normalizeChatProjectId(projectId);
  const params = new URLSearchParams();
  if (scopeId) params.set('project_id', scopeId);
  if (status) params.set('status', status);
  try {
    const data = await apiFetchJson(`/api/v1/pathcom/decisions${params.size ? `?${params}` : ''}`, { method: 'GET' });
    return { decisions: data.decisions || [], source: 'api' };
  } catch {
    const decisions = await createLocalBrowserRepo().listChangeDecisions({ userId: actor.userId, projectId: scopeId, status });
    return { decisions, source: 'local' };
  }
}

export async function recordPathcomDecision(currentUser, { payload = {}, status = 'executed', resultSummary = null, assessment = null }) {
  const actor = buildClientActor(currentUser);
  if (!actor.userId) return null;
  const { operation, ...args } = payload;
  try {
    const data = await apiFetchJson('/api/v1/pathcom/decisions', {
      method: 'POST',
      body: JSON.stringify({ operation, args, status, result_summary: resultSummary, project_id: args.project_id || null })
    });
    return data.decision;
  } catch {
    if (!assessment) return null;
    return createLocalBrowserRepo().saveChangeDecision(
      buildDecisionRecord({
        id: `DEC-${Date.now().toString(36).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`,
        actor,
        assessment,
        toolName: 'sdd_intelligence_tool',
        operation,
        args,
        status,
        source: 'intelligence_ui',
        resultSummary
      })
    );
  }
}

export { formatPathTimestamp, DEFAULT_PATHCOM_MODULE_FLAGS, runPathcomWorkspaceIntelligence };
