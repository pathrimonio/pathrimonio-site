import { excludeSubprocessCanvases } from './subprocessLinks.js';

/** Un lienzo recién abierto al que nadie le contó nada todavía. */
export function isEmptyCanvas(session) {
  const graph = session?.process_graph || {};
  return (
    (graph.steps || []).length === 0 &&
    (graph.actors || []).length === 0 &&
    (session?.turns_count || 0) === 0 &&
    !(session?.messages || []).some((m) => m.role === 'user')
  );
}

const updatedAt = (session) => new Date(session.updated_at || session.created_at || 0).getTime() || 0;

/** El lienzo con el que se abre un proyecto: el último con pasos; uno vacío solo si no hay otro. */
export function pickProjectCanvas(sessions = [], projectId) {
  const own = sessions.filter((s) => s?.session_id && String(s.project_id || '') === String(projectId || ''));
  const newestFirst = excludeSubprocessCanvases(own, sessions).sort((a, b) => updatedAt(b) - updatedAt(a));
  return (
    newestFirst.find((s) => (s.process_graph?.steps || []).length > 0) ||
    newestFirst.find((s) => !isEmptyCanvas(s)) ||
    newestFirst[0] ||
    null
  );
}
