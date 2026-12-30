import React from 'react';
import { Equal, Minus, Pencil, Plus } from 'lucide-react';
import { groupByNoteKind } from '../../../lib/formalia/changeProposal';

export const CHANGE_STYLE = {
  added: { label: 'Nuevo', icon: Plus, className: 'text-ok border-ok/50' },
  changed: { label: 'Cambia', icon: Pencil, className: 'text-info border-info/50' },
  removed: { label: 'Se quita', icon: Minus, className: 'text-error border-error/50' },
  same: { label: 'Igual', icon: Equal, className: 'text-on-surface-variant border-outline-variant' }
};

export function ChangeBadge({ status }) {
  const { label, icon: Icon, className } = CHANGE_STYLE[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded-full border text-xs font-medium ${className}`}>
      <Icon size={11} aria-hidden="true" />
      {label}
    </span>
  );
}

const UNCHANGED_TONE = 'text-on-surface-variant';

function FieldValue({ value, other, tone }) {
  if (!Array.isArray(value)) return <span className={`whitespace-pre-line ${tone}`}>{value}</span>;
  const otherItems = Array.isArray(other) ? other : [other];
  return (
    <ul className="space-y-0.5">
      {value.map((item) => (
        <li key={item} className={`flex gap-1 ${otherItems.includes(item) ? UNCHANGED_TONE : tone}`}>
          <span aria-hidden="true">·</span>
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Fields({ fields, otherFields, changed, side, status, detailed }) {
  const visible = detailed || status !== 'changed' ? fields : fields.filter((f) => changed.includes(f.key));
  if (visible.length === 0) return null;
  return (
    <dl className="mt-1.5 space-y-1">
      {visible.map((f) => {
        const isChanged = status === 'changed' && changed.includes(f.key);
        const tone = isChanged ? (side === 'before' ? 'text-error line-through decoration-1' : 'text-ok font-medium') : UNCHANGED_TONE;
        return (
          <div key={f.key}>
            {f.label && <dt className="text-xs text-on-surface-variant opacity-80">{f.label}</dt>}
            <dd className="text-xs leading-snug break-words">
              <FieldValue value={f.value} other={otherFields.find((o) => o.key === f.key)?.value} tone={tone} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Cell({ item, row, side, detailed }) {
  const missing = side === 'before' ? 'No existe hoy' : 'Se elimina';
  if (!item) {
    return (
      <div className="min-w-0 rounded-md border border-dashed border-outline-variant p-2 text-xs text-on-surface-variant">{missing}</div>
    );
  }
  const border =
    row.status === 'same' || (row.status === 'changed' && side === 'before')
      ? 'border-outline-variant'
      : row.status === 'removed'
        ? 'border-error/50'
        : `border-dashed ${row.status === 'added' ? 'border-ok' : 'border-info'}`;
  return (
    <div className={`min-w-0 rounded-md border bg-surface-container-lowest p-2 ${border}`}>
      <p
        className={`text-xs font-semibold leading-snug break-words text-ink ${
          row.status === 'removed' || (side === 'before' && row.changed.includes('title')) ? 'line-through decoration-1' : ''
        }`}
      >
        {item.title}
      </p>
      <Fields fields={item.fields} otherFields={(side === 'before' ? row.after : row.before)?.fields || []} changed={row.changed} side={side} status={row.status} detailed={detailed} />
    </div>
  );
}

function Section({ title, rows, detailed }) {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-2" aria-label={title}>
      <h5 className="text-xs font-bold text-ink">{title}</h5>
      {rows.map((row) => (
        <div key={row.id} className="space-y-1">
          <ChangeBadge status={row.status} />
          <div className="grid grid-cols-2 gap-2">
            <Cell item={row.before} row={row} side="before" detailed={detailed} />
            <Cell item={row.after} row={row} side="after" detailed={detailed} />
          </div>
        </div>
      ))}
    </section>
  );
}

/** Una nota no tiene campos que contrastar: basta la lista, agrupada por tipo, con lo que entra y lo que sale. */
function Notes({ rows }) {
  return groupByNoteKind(rows, (row) => row.after || row.before).map(({ label: title, items }) => (
    <section key={title} className="space-y-1.5" aria-label={title}>
      <h5 className="text-xs font-bold text-ink">
        {title} <span className="font-mono font-medium text-on-surface-variant">{items.length}</span>
      </h5>
      <ul className="space-y-1">
        {items.map((item) => {
          const { icon: Icon, label, className } = CHANGE_STYLE[item.status];
          return (
            <li key={item.id} className="flex items-start gap-1.5 text-xs leading-snug text-ink">
              <Icon size={12} className={`mt-0.5 shrink-0 ${className}`} aria-label={label} />
              <span className={`min-w-0 break-words ${item.status === 'removed' ? 'line-through' : ''}`}>{(item.after || item.before).title}</span>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

const headerAsRow = (row) => {
  const side = (value) => (value === null ? null : { title: row.label, fields: [{ key: 'value', label: null, value }] });
  return { id: row.key, status: row.status, changed: row.status === 'changed' ? ['value'] : [], before: side(row.before), after: side(row.after) };
};

/** Dos columnas alineadas fila a fila: a la izquierda lo que hay hoy, a la derecha lo que quedaría. */
export default function ContrastTable({ diff, detailed = false, showSame = false, stepsTitle = 'Pasos' }) {
  const visible = (rows) => (showSame ? rows : rows.filter((row) => row.status !== 'same'));
  if (!diff.hasChanges && !showSame) {
    return <p className="text-xs text-on-surface-variant">Esta parte no cambia con la sugerencia.</p>;
  }
  const comparesColumns = showSame || diff.reordered || [...diff.header, ...diff.roles, ...diff.steps].some((row) => row.status !== 'same');
  return (
    <div className="space-y-4">
      {comparesColumns && (
        <div className="sticky top-0 z-10 grid grid-cols-2 gap-2 border-b border-outline-variant bg-surface py-1.5 text-xs font-bold text-ink">
          <span>Actual</span>
          <span>Propuesto</span>
        </div>
      )}
      <Section title="Datos generales" rows={visible(diff.header).map(headerAsRow)} detailed={detailed} />
      <Section title="Roles" rows={visible(diff.roles)} detailed={detailed} />
      <Section title={stepsTitle} rows={visible(diff.steps)} detailed={detailed} />
      {diff.reordered && <p className="text-xs text-info">También cambia el orden de los pasos.</p>}
      <Notes rows={visible(diff.notes)} />
      {!showSame && diff.counts.same > 0 && (
        <p className="text-xs text-on-surface-variant">
          {diff.counts.same === 1 ? '1 paso sigue igual.' : `${diff.counts.same} pasos siguen igual.`}
        </p>
      )}
    </div>
  );
}
