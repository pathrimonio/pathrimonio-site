import { buildNarration, clean, joinNames, plural } from '../narration/script.js';

const STATUS_WORDS = { 'Aprobado por PO': 'aprobada', Approved: 'aprobada', 'Under Review': 'en revisión', Draft: 'borrador' };
const PRIORITIES = ['Bloqueante', 'Alta', 'Media', 'Baja'];

const criteriaOf = (story) => (Array.isArray(story.criteria) ? story.criteria : []).filter((item) => clean(item?.text));
const statusOf = (story) => STATUS_WORDS[story.status] || clean(story.status).toLowerCase();
const isApproved = (story) => statusOf(story) === 'aprobada';
const pendingOf = (story) => criteriaOf(story).filter((item) => !item.checked);

function storyLines(story) {
  const criteria = criteriaOf(story);
  return [
    `Historia ${story.id}${clean(story.module) ? `, módulo ${clean(story.module)}` : ''}`,
    `Prioridad ${clean(story.priority).toLowerCase() || 'sin definir'}, ${statusOf(story) || 'sin estado'}`,
    `Como ${clean(story.role) || 'rol sin definir'}, quiero ${clean(story.action) || 'acción sin definir'}`,
    clean(story.benefit) && `Para que ${clean(story.benefit)}`,
    criteria.length ? 'Criterios de aceptación' : 'No tiene criterios de aceptación',
    ...criteria.map((item) => `${clean(item.text).replace(/[.]$/, '')}: ${item.checked ? 'verificado' : 'pendiente'}`)
  ];
}

export const storyNarrationText = (story) => storyLines(story).filter(Boolean).join('\n');

/** Lee las historias que se ven, en el orden de la pantalla. */
export function storiesNarration(stories) {
  const byPriority = PRIORITIES.map((priority) => [stories.filter((s) => s.priority === priority).length, priority.toLowerCase()])
    .filter(([count]) => count > 0)
    .map(([count, priority]) => `${count} de prioridad ${priority}`);
  const approved = stories.filter(isApproved);
  const unproven = stories.filter((s) => pendingOf(s).length);
  const withoutCriteria = stories.filter((s) => !criteriaOf(s).length);
  const blocking = stories.filter((s) => s.priority === 'Bloqueante' && (!isApproved(s) || pendingOf(s).length));
  return buildNarration({
    heading: 'Historias de usuario',
    brief: [
      { id: 'total', label: 'En pantalla', text: `${plural(stories.length, 'historia', 'historias')}${byPriority.length ? `: ${joinNames(byPriority)}` : ''}` },
      { id: 'approved', label: 'Aprobadas', text: `${approved.length} de ${stories.length}` },
      { id: 'blocking', label: 'Bloqueantes', text: joinNames(blocking.map((s) => clean(s.action) || s.id), 2) },
      { id: 'criteria', label: 'Por verificar', text: unproven.length ? `${plural(unproven.length, 'historia', 'historias')} con criterios pendientes` : 'Ningún criterio pendiente' },
      withoutCriteria.length > 0 && { id: 'missing', label: 'Sin criterios', text: joinNames(withoutCriteria.map((s) => s.id), 5) }
    ],
    full: stories.flatMap(storyLines)
  });
}
