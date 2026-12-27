import React, { useId } from 'react';
import NarrationControls from './NarrationControls';

/** Resumen visible con sus dos lecturas. `narration` sale de buildNarration. */
export default function NarrationBrief({ narration, groupLabel, fullLabel = 'Narrar completo', title = 'En breve' }) {
  const headingId = useId();
  const { lines, briefText, fullText } = narration;
  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="font-space text-sm font-semibold text-ink">
          {title}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <NarrationControls
            groupLabel={groupLabel}
            contentKey={`${briefText}\n${fullText}`}
            scripts={[
              { id: 'brief', label: 'Narrar resumen', getText: () => briefText },
              { id: 'full', label: fullLabel, getText: () => fullText }
            ]}
          />
        </div>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        {lines.map((line) => (
          <React.Fragment key={line.id}>
            <dt className="text-on-surface-variant max-sm:mt-1">{line.label}</dt>
            <dd className="text-ink break-words min-w-0">{line.text}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}
