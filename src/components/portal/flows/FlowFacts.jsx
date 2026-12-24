import React from 'react';
import { parseFlowText } from '../../../lib/flows/flowText';

const MAX_OPEN_ITEMS = 4;

function Values({ values }) {
  if (values.length === 1) return values[0];
  const list = (
    <ul className="flex list-disc flex-col gap-0.5 pl-4">
      {values.map((value) => (
        <li key={value}>{value}</li>
      ))}
    </ul>
  );
  if (values.length <= MAX_OPEN_ITEMS) return list;
  return (
    <details>
      <summary className="cursor-pointer font-semibold">Ver {values.length}</summary>
      <div className="mt-1.5">{list}</div>
    </details>
  );
}

/** Lista de datos que omite los vacíos: un «—» ocupa sitio y no informa. facts: [{ label, value }] */
export function Facts({ facts }) {
  const shown = facts.filter((fact) => fact && fact.value);
  if (shown.length === 0) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-ui sm:grid-cols-[9rem_1fr]">
      {shown.map(({ label, value }) => (
        <React.Fragment key={label}>
          <dt className="text-muted max-sm:-mb-1.5">{label}</dt>
          <dd className="min-w-0 break-words text-ink">{value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

export const textFacts = (text) => parseFlowText(text).fields.map(({ label, values }) => ({ label, value: <Values values={values} /> }));

export function PlainText({ text, className = '' }) {
  const { plain } = parseFlowText(text);
  if (plain.length === 0) return null;
  return <p className={`max-w-[75ch] whitespace-pre-line text-ui text-ink-2 ${className}`}>{plain.join('\n')}</p>;
}
