import { buildNarration, joinNames, plural } from '../narration/script.js';
import { decisionsNeeded, statusSentence } from './status.js';

export function statusNarration(projects, projectLabel) {
  const total = (value) => projects.reduce((sum, project) => sum + value(project), 0);
  const count = (bucket) => total((project) => project.counts[bucket]);
  const blind = projects.filter((project) => project.unverifiable.length).map((project) => projectLabel(project.projectId));
  return buildNarration({
    heading: 'Estado del desarrollo',
    brief: [
      { id: 'published', label: 'Publicado', text: plural(count('published'), 'elemento', 'elementos') },
      { id: 'declared', label: 'Solo declarado', text: plural(count('declared'), 'elemento hecho sin prueba', 'elementos hechos sin prueba') },
      { id: 'decision', label: 'Por decidir', text: plural(total(decisionsNeeded), 'asunto', 'asuntos') },
      { id: 'blind', label: 'Sin comprobar', text: blind.length ? joinNames(blind, 3) : '' }
    ],
    full: projects.map(
      (project) =>
        `${projectLabel(project.projectId)}: ${statusSentence(project)}.${project.unverifiable.length ? ` ${project.unverifiable.join(' ')}` : ''}`
    )
  });
}
