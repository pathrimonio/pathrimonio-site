import React, { useMemo } from 'react';
import { groupByNoteKind, processView } from '../../../lib/formalia/changeProposal';

const SUMMARY_KEYS = new Set(['description', 'business_rules', 'exceptions', 'systems', 'data_fields', 'duration', 'system_action']);
const asText = (value) => (Array.isArray(value) ? value.join(' · ') : value);

function Item({ title, fields }) {
  return (
    <li className="rounded-lg border border-outline-variant bg-surface-container p-3">
      <p className="text-[13px] font-semibold text-ink break-words">{title}</p>
      {fields.length > 0 && (
        <dl className="mt-1 space-y-0.5">
          {fields.map((f) => (
            <div key={f.key} className="text-xs leading-snug text-on-surface-variant">
              <dt className="inline font-semibold">{f.label}: </dt>
              <dd className="inline break-words">{asText(f.value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

/** Todo lo que se registró de la conversación y no cabe en las cajas del diagrama. */
export default function ProcessDetailList({ graph }) {
  const { header, steps, notes } = useMemo(() => processView(graph), [graph]);
  const context = header.filter((f) => ['objective', 'trigger_event', 'expected_outcome'].includes(f.key));
  const detailed = steps
    .map((s) => ({ ...s, fields: s.fields.filter((f) => SUMMARY_KEYS.has(f.key)) }))
    .filter((s) => s.fields.length > 0);
  if (context.length + detailed.length + notes.length === 0) return null;

  return (
    <section className="space-y-2" aria-label="Detalles registrados">
      <h4 className="text-sm font-semibold text-ink">Detalles registrados</h4>
      <ul className="space-y-2">
        {context.length > 0 && <Item title="Del proceso" fields={context} />}
        {detailed.map((s) => (
          <Item key={s.id} title={s.title} fields={s.fields} />
        ))}
        {groupByNoteKind(notes).map(({ label, items }) => (
          <li key={label} className="rounded-lg border border-outline-variant bg-surface-container p-3">
            <p className="text-[13px] font-semibold text-ink">
              {label} <span className="font-mono text-xs font-medium text-on-surface-variant">{items.length}</span>
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-snug text-on-surface-variant">
              {items.map((n) => (
                <li key={n.id} className="break-words">{n.title}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
