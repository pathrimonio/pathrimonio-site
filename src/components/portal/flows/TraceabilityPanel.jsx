import React, { useMemo } from 'react';
import { traceabilityNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';
import { EmptyState } from '../../ui';

const VISIBLE_GAPS = 5;

function Metric({ label, value }) {
  const tone = value === null ? 'text-muted' : value >= 80 ? 'text-ok' : value >= 50 ? 'text-warn' : 'text-error';
  return (
    <div className="min-w-[9rem]">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className={`text-h2 tabular-nums ${tone}`}>
        {value === null ? <span title="Nada que medir todavía">—</span> : `${value}%`}
      </dd>
    </div>
  );
}

function Gap({ title, items, render }) {
  const list = (part) => (
    <ul className="flex flex-col gap-0.5">
      {part.map((item, i) => (
        <li key={i} className="break-words">{render(item)}</li>
      ))}
    </ul>
  );
  return (
    <section className="py-3 text-ui text-ink-2">
      <h4 className="font-semibold text-ink">
        {title} <span className="font-mono text-code font-medium text-warn">{items.length}</span>
      </h4>
      <div className="mt-1">{list(items.slice(0, VISIBLE_GAPS))}</div>
      {items.length > VISIBLE_GAPS && (
        <details className="mt-1">
          <summary className="cursor-pointer text-caption font-semibold text-ink-2 hover:text-ink">Ver {items.length - VISIBLE_GAPS} más</summary>
          <div className="mt-1">{list(items.slice(VISIBLE_GAPS))}</div>
        </details>
      )}
    </section>
  );
}

function FlowButton({ flow, onOpen, children }) {
  return (
    <button type="button" onClick={() => onOpen(flow)} className="text-left underline decoration-rule-strong underline-offset-4 hover:decoration-ink">
      {children}
    </button>
  );
}

const COLUMNS = [
  ['Historias', 'storyIds'],
  ['Pantallas', 'interfaceIds'],
  ['Tablas', 'dataModelIds'],
  ['Reglas', 'ruleIds'],
  ['Actores', 'actorIds']
];

export default function TraceabilityPanel({ analysis, labels, onOpenFlow }) {
  const { coverage, trace } = analysis;
  const narration = useMemo(() => traceabilityNarration(analysis, labels), [analysis, labels]);
  if (!analysis.hasData) {
    return <EmptyState title="Todavía no hay nada que conectar" description="Registra un proceso, un flujo de software o una regla." />;
  }

  const codeAndName = (item) => `${item.code} · ${item.name}`;
  const gaps = [
    { title: 'Flujos de software sin proceso', items: analysis.softwareWithoutBusiness, render: codeAndName },
    { title: 'Referencias a elementos borrados', items: analysis.brokenReferences, render: (r) => `${r.flowCode} · ${r.stepLabel} → ${r.refId}` },
    { title: 'Reglas sin aplicar', items: analysis.unusedRules, render: codeAndName },
    { title: 'Reglas sin historia', items: analysis.rulesWithoutStory, render: codeAndName },
    { title: 'Historias sin flujo', items: analysis.storiesWithoutFlow, render: (s) => labels.story(s.id) },
    { title: 'Actores que no participan', items: analysis.actorsWithoutFlow, render: (a) => a.name }
  ].filter((gap) => gap.items.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <NarrationBrief narration={narration} groupLabel="Narración de la trazabilidad" />

      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        <Metric label="Procesos con software" value={coverage.businessImplementedPct} />
        <Metric label="Historias en un flujo" value={coverage.storiesCoveragePct} />
        <Metric label="Reglas aplicadas" value={coverage.rulesUsagePct} />
        <Metric label="Flujos sin errores" value={coverage.structuralPct} />
      </dl>

      {trace.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-ui">
            <thead>
              <tr className="border-b border-rule-strong text-left text-caption font-bold text-muted">
                <th scope="col" className="py-2 pr-4">Proceso</th>
                <th scope="col" className="py-2 pr-4">Software</th>
                {COLUMNS.map(([label]) => (
                  <th key={label} scope="col" className="py-2 pl-4 text-right">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trace.map((row) => (
                <tr key={row.flow.id} className="border-b border-rule align-top">
                  <td className="min-w-[14rem] py-2.5 pr-4 text-ink">
                    <FlowButton flow={row.flow} onOpen={onOpenFlow}>
                      <span className="font-mono text-code">{row.flow.code}</span> {row.flow.name}
                    </FlowButton>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-code">
                    {row.implementations.length === 0 ? (
                      <span className="font-sans text-warn">Falta</span>
                    ) : (
                      <span className="flex flex-wrap gap-x-2">
                        {row.implementations.map((f) => (
                          <FlowButton key={f.id} flow={f} onOpen={onOpenFlow}>{f.code}</FlowButton>
                        ))}
                      </span>
                    )}
                  </td>
                  {COLUMNS.map(([label, key]) => (
                    <td key={label} className={`py-2.5 pl-4 text-right font-mono tabular-nums ${row[key].length ? 'text-ink' : 'text-muted'}`}>{row[key].length}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section aria-label="Por conectar">
        <h3 className="text-h3 text-ink">Por conectar</h3>
        {gaps.length === 0 ? (
          <p className="mt-1 text-ui text-ok">Todo está conectado.</p>
        ) : (
          <div className="mt-1 divide-y divide-rule">
            {gaps.map((gap) => (
              <Gap key={gap.title} {...gap} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
