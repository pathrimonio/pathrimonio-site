import React, { useState } from 'react';
import NarrationBrief from '../narration/NarrationBrief';
import { STATUS_BUCKETS, ITEM_TYPE_LABELS, decisionsNeeded } from '../../../lib/verification/status';
import { statusNarration } from '../../../lib/verification/statusNarration';
import { DIFFERENCE_KINDS } from '../../../lib/verification/differences';
import { quietButton } from './DifferenceActions';

const PAGE = 20;
const FIGURES = [
  ['published', STATUS_BUCKETS.published],
  ['code', STATUS_BUCKETS.code],
  ['declared', STATUS_BUCKETS.declared],
  ['decision', 'Necesita una decisión'],
  ['blind', STATUS_BUCKETS.blind],
  ['pending', STATUS_BUCKETS.pending]
];

/** La cifra de cada botón es el largo de la lista que abre. */
function entriesOf(project, figure) {
  if (figure !== 'decision') {
    return project.items
      .filter((item) => item.bucket === figure)
      .map((item) => ({ key: `${item.type}-${item.id}`, kind: ITEM_TYPE_LABELS[item.type], title: item.title, detail: item.reason }));
  }
  return [
    ...project.differences.map((difference) => ({
      key: difference.key,
      kind: DIFFERENCE_KINDS[difference.kind],
      title: difference.title,
      detail: difference.sentence
    })),
    ...project.unplanned.flatMap((group) =>
      group.changes.map((change) => ({ key: `change-${change.id}`, kind: DIFFERENCE_KINDS.unplanned_merge, title: change.text, detail: group.repository }))
    )
  ];
}

function ProjectStatus({ project, name }) {
  const [open, setOpen] = useState(null);
  const [shown, setShown] = useState(PAGE);
  const entries = open ? entriesOf(project, open) : [];
  const listId = `status-${project.projectId}`;

  return (
    <li className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 flex flex-col gap-2 min-w-0">
      <h3 className="text-xs font-space font-semibold text-ink break-words">{name}</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {FIGURES.map(([figure, label]) => {
          const count = figure === 'decision' ? decisionsNeeded(project) : project.counts[figure];
          return (
            <button
              key={figure}
              type="button"
              aria-expanded={open === figure}
              aria-controls={open === figure ? listId : undefined}
              disabled={!count}
              onClick={() => {
                setOpen(open === figure ? null : figure);
                setShown(PAGE);
              }}
              className={`min-h-[44px] rounded border px-2 py-1.5 flex flex-col items-start text-left min-w-0 disabled:opacity-60 ${
                open === figure ? 'border-primary' : 'border-outline-variant'
              }`}
            >
              <span className={`text-base font-space font-bold ${figure === 'decision' && count ? 'text-warn' : 'text-ink'}`}>{count}</span>
              <span className="text-xs font-inter text-on-surface-variant">{label}</span>
            </button>
          );
        })}
      </div>
      {project.reviews.length > 0 && (
        <p className="text-xs font-inter text-on-surface-variant">
          {project.reviews.length === 1 ? '1 entrega espera revisión.' : `${project.reviews.length} entregas esperan revisión.`}
        </p>
      )}
      {project.unverifiable.length > 0 && <p className="text-xs font-inter text-warn break-words">{project.unverifiable.join(' ')}</p>}
      {open && (
        <ul id={listId} aria-label={`${FIGURES.find(([figure]) => figure === open)[1]} de ${name}`} className="flex flex-col gap-1.5">
          {entries.slice(0, shown).map((entry) => (
            <li key={entry.key} className="border-t border-outline-variant pt-1.5 text-xs font-inter min-w-0 break-words">
              <span className="text-on-surface-variant">{entry.kind} · </span>
              <span className="text-ink">{entry.title}</span>
              <span className="block text-on-surface-variant">{entry.detail}</span>
            </li>
          ))}
          {entries.length > shown && (
            <li>
              <button type="button" onClick={() => setShown(shown + PAGE)} className={quietButton}>
                Mostrar más ({entries.length - shown})
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export default function DevelopmentStatus({ projects, projectLabel }) {
  if (!projects.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <NarrationBrief title="Estado del desarrollo" narration={statusNarration(projects, projectLabel)} groupLabel="Narración del estado del desarrollo" />
      <ul aria-label="Estado por proyecto" className="flex flex-col gap-3">
        {projects.map((project) => (
          <ProjectStatus key={project.projectId} project={project} name={projectLabel(project.projectId)} />
        ))}
      </ul>
    </div>
  );
}
