// Lo que necesita developmentStatus fuera del portal. Solo lee.
import { loadRepositoryData } from './loadFacts.js';
import { loadElements, loadWorkItems } from './loadWork.js';

// El motivo del nivel nombra a quien aprobó; a un agente no se le entregan nombres ni correos.
const anonymous = (task) =>
  task.result_details?.review
    ? { ...task, result_details: { ...task.result_details, review: { ...task.result_details.review, by: null } } }
    : task;

export async function loadStatusInputs(client, projectId) {
  const data = await loadRepositoryData(client, { projectId, justificationsViaFunction: true });
  const [{ tasks, plans }, elements] = await Promise.all([
    loadWorkItems(client, { projectId }),
    data.status === 'ready' && !data.anchorsAvailable ? null : loadElements(client, { projectId })
  ]);
  return { tasks: tasks.map(anonymous), plans, elements, data };
}
