import { buildNarration, joinNames, plural } from '../narration/script.js';

export function differencesNarration(result, projectLabel) {
  const open = result.items.filter((item) => !item.review);
  const reviews = result.items.length - open.length;
  const loose = result.unplanned.reduce((sum, group) => sum + group.changes.length, 0);
  const unanchored = (result.gaps || []).reduce((sum, group) => sum + group.items.length, 0);
  const blind = result.unverifiable.map((entry) => projectLabel(entry.projectId));

  return buildNarration({
    heading: 'Diferencias entre lo declarado y lo comprobado',
    brief: [
      {
        id: 'open',
        label: 'Por resolver',
        text: open.length ? plural(open.length, 'diferencia', 'diferencias') : blind.length ? 'Ninguna en lo que se pudo comprobar' : 'Ninguna'
      },
      { id: 'review', label: 'Por revisar', text: reviews ? plural(reviews, 'entrega', 'entregas') : '' },
      { id: 'loose', label: 'Sin plan', text: loose ? plural(loose, 'cambio fusionado', 'cambios fusionados') : '' },
      { id: 'gaps', label: 'Sin prueba', text: unanchored ? plural(unanchored, 'elemento hecho sin ancla', 'elementos hechos sin ancla') : '' },
      { id: 'blind', label: 'No se pudo comprobar', text: joinNames(blind, 3) }
    ],
    full: [
      ...open.map((item) => `${item.title}. ${item.sentence}`),
      ...result.items.filter((item) => item.review).map((item) => `${item.title}. ${item.sentence}`),
      ...result.unplanned.map((group) => `${group.repository}: ${plural(group.changes.length, 'cambio sin plan', 'cambios sin plan')}`),
      ...result.unverifiable.map((entry) => `${projectLabel(entry.projectId)}: ${entry.reason}`)
    ]
  });
}
