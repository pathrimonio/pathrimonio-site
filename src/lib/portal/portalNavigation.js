export const NAV_GROUPS = [
  { id: 'work', label: 'Trabajo', items: ['pathcom', 'plans', 'agentTasks', 'differences', 'activity', 'complaints'] },
  { id: 'spec', label: 'Especificación', items: ['flows', 'stories', 'interfaces', 'actors', 'dataModel', 'formalia'] },
  { id: 'code', label: 'Código', items: ['files', 'architecture'] },
  { id: 'clients', label: 'Comercial', items: ['implementationStatus', 'presalesReview', 'partnerPanel'], collapsible: true },
  { id: 'admin', label: 'Administración', items: ['projectsManager', 'settings'], collapsible: true }
];

// Vistas retiradas del menú: los enlaces guardados (#portal?tab=...) y las sesiones abiertas
// caen en la vista que hoy cubre lo mismo en vez de quedar en blanco.
export const RETIRED_TABS = {
  backlog: { tab: 'stories', storyView: 'backlog' },
  sprints: { tab: 'stories', storyView: 'backlog' },
  docs: { tab: 'architecture', architectureView: 'docs' },
  inbox: { tab: 'activity', activityView: 'inbox' }
};

export const resolveRetiredTab = (tabId) => RETIRED_TABS[tabId] || null;

const STORY_VIEW_STORAGE_KEY = 'pathrimonio_story_view_v1';
export const STORY_VIEWS = ['cards', 'compact', 'backlog'];

export function readStoryView() {
  try {
    const saved = localStorage.getItem(STORY_VIEW_STORAGE_KEY);
    return STORY_VIEWS.includes(saved) ? saved : 'cards';
  } catch {
    return 'cards';
  }
}

export function rememberStoryView(view) {
  if (!STORY_VIEWS.includes(view)) return;
  try {
    localStorage.setItem(STORY_VIEW_STORAGE_KEY, view);
  } catch {
    // Sin almacenamiento (modo privado) la vista vuelve a tarjetas en la próxima visita.
  }
}

/** Reparte las entradas permitidas en sus bloques, sin bloques vacíos; lo que no tenga bloque va al final. */
export function groupNavItems(items, groups = NAV_GROUPS) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const placed = new Set();
  const result = [];
  for (const group of groups) {
    const groupItems = group.items.map((id) => byId.get(id)).filter(Boolean);
    groupItems.forEach((item) => placed.add(item.id));
    if (groupItems.length) result.push({ ...group, items: groupItems });
  }
  const leftovers = items.filter((item) => !placed.has(item.id));
  if (leftovers.length) result.push({ id: 'other', label: 'Otros', items: leftovers });
  return result;
}

const OPEN_NAV_GROUPS_STORAGE_KEY = 'pathrimonio_nav_groups_v1';

export function readOpenNavGroups() {
  try {
    const parsed = JSON.parse(localStorage.getItem(OPEN_NAV_GROUPS_STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function rememberOpenNavGroups(openGroups) {
  try {
    localStorage.setItem(OPEN_NAV_GROUPS_STORAGE_KEY, JSON.stringify(openGroups));
  } catch {
    // Sin almacenamiento los bloques plegables vuelven a cerrarse en la próxima visita.
  }
}

export const STORY_PRIORITY_COLUMNS = ['Bloqueante', 'Alta', 'Media', 'Baja'];

/** Columnas del backlog: historias reales agrupadas por prioridad, con las pendientes de DoD primero. */
export function buildBacklogColumns(stories = []) {
  const pendingCriteria = (story) => (story.criteria || []).filter((c) => !c.checked).length;
  const byPendingThenId = (a, b) => pendingCriteria(b) - pendingCriteria(a) || String(a.id).localeCompare(String(b.id));
  const columns = STORY_PRIORITY_COLUMNS.map((priority) => ({
    priority,
    stories: stories.filter((s) => s.priority === priority).sort(byPendingThenId)
  }));
  const unprioritized = stories.filter((s) => !STORY_PRIORITY_COLUMNS.includes(s.priority)).sort(byPendingThenId);
  if (unprioritized.length) columns.push({ priority: 'Sin prioridad', stories: unprioritized });
  return columns;
}

// Preventa y Estado & Diffs solo muestran solicitudes que nacen en Formalia: con Formalia en pausa
// y sin solicitudes previas son pantallas vacías.
export const FORMALIA_DEPENDENT_TABS = ['implementationStatus', 'presalesReview'];

export function dropDormantTabs(items, { formaliaEnabled = true, implementationRequestCount = 0 } = {}) {
  if (formaliaEnabled || implementationRequestCount > 0) return items;
  return items.filter((item) => !FORMALIA_DEPENDENT_TABS.includes(item.id));
}

const ARCHITECTURE_VIEW_KEY = 'pathrimonio_architecture_view_once';

// Pestaña con la que debe abrir Arquitectura la próxima vez (p. ej. un enlace viejo a Docs). Se usa una sola vez.
export function rememberArchitectureView(view) {
  try {
    sessionStorage.setItem(ARCHITECTURE_VIEW_KEY, view);
  } catch {
    // Sin almacenamiento Arquitectura abre en su pestaña por defecto.
  }
}

export function consumeArchitectureView() {
  try {
    const view = sessionStorage.getItem(ARCHITECTURE_VIEW_KEY);
    sessionStorage.removeItem(ARCHITECTURE_VIEW_KEY);
    return view || null;
  } catch {
    return null;
  }
}
