import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { loadRepositoryData } from '../lib/verification/loadFacts';
import { loadElements, loadWorkItems } from '../lib/verification/loadWork';
import { findDifferences, countDifferences, DIFFERENCE_KINDS } from '../lib/verification/differences';
import { recordSystemAudit } from './platformService';

const client = () => (isSupabaseConfigured ? supabase : null);

export async function loadDifferenceInputs(projectId = 'all') {
  const data = await loadRepositoryData(client(), { projectId });
  if (data.status !== 'ready') return { data, tasks: [], plans: [] };
  const [work, elements] = await Promise.all([
    loadWorkItems(client(), { projectId }),
    data.anchorsAvailable ? loadElements(client(), { projectId }) : null
  ]);
  return { ...work, elements, data };
}

export async function fetchDifferenceCount(projectId = 'all') {
  return countDifferences(findDifferences(await loadDifferenceInputs(projectId)));
}

const audit = (actor, projectId, actionType, summary, metadata) =>
  recordSystemAudit({
    actorEmail: actor?.email,
    actorRole: actor?.role,
    actionType,
    targetId: projectId,
    summary,
    metadata: { project_id: projectId, ...metadata }
  });

const VERBS = { accepted: 'Aceptó', corrected: 'Corrigió', justified: 'Justificó' };

export async function resolveDifference(difference, payload, actor) {
  const { data, error } = await client().rpc('resolve_status_difference', payload);
  if (error) throw new Error(error.message || 'No se pudo guardar la decisión.');
  await audit(
    actor,
    difference.projectId,
    `status_difference_${payload.p_action}`,
    `${VERBS[payload.p_action]} la diferencia «${DIFFERENCE_KINDS[difference.kind]}» de ${difference.title}.`,
    { item_type: difference.itemType, item_id: difference.itemId, decision_id: data?.id ?? null }
  );
  return data;
}

export const auditManualLink = (actor, projectId, taskId, eventId) =>
  audit(actor, projectId, 'status_difference_linked', `Enlazó a mano un cambio sin plan con la tarea ${taskId}.`, {
    task_id: taskId,
    event_id: eventId
  });
