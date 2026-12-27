import React, { useMemo } from 'react';
import NarrationControls from '../narration/NarrationControls';
import { flowBrief, flowBriefText, flowNarrationText } from '../../../lib/flows/flowNarration';

export default function FlowBrief({ flow, maps }) {
  const lines = useMemo(() => flowBrief(flow, maps), [flow, maps]);
  const briefText = useMemo(() => flowBriefText(flow, maps), [flow, maps]);
  const fullText = useMemo(() => flowNarrationText(flow, maps), [flow, maps]);

  return (
    <section aria-labelledby={`brief-${flow.id}`} className="rounded-lg border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`brief-${flow.id}`} className="font-space text-sm font-semibold text-ink">
          En breve
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <NarrationControls
            groupLabel="Narración del proceso"
            contentKey={`${flow.id}\n${fullText}`}
            scripts={[
              { id: 'brief', label: 'Narrar resumen', getText: () => briefText },
              { id: 'full', label: 'Narrar completo', getText: () => fullText }
            ]}
          />
        </div>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-xs">
        {lines.map((line) => (
          <React.Fragment key={line.id}>
            <dt className="text-on-surface-variant max-sm:mt-1">{line.label}</dt>
            <dd className="text-ink break-words">{line.text}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}
