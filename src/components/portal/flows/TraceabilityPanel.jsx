import React, { useMemo } from 'react';
import { traceabilityNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';

function Metric({ label, value, hint }) {
  const tone = value >= 80 ? 'text-ok' : value >= 50 ? 'text-warn' : 'text-error';
  return (
    <div className="p-3 rounded-xl border border-outline-variant bg-surface-container-low" title={hint}>
      <div className="font-space text-xs uppercase tracking-wider text-on-surface-variant">{label}</div>
      <div className={`font-space text-xl font-bold ${tone}`}>{value}%</div>
    </div>
  );
}

function GapList({ title, items, render, empty }) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-space text-xs text-ink font-semibold">{title}</span>
        <span className={`font-mono text-xs ${items.length ? 'text-warn' : 'text-ok'}`}>{items.length}</span>
      </div>
      {items.length === 0 ? (
        <span className="text-xs text-on-surface-variant">{empty}</span>
      ) : (
        <ul className="flex flex-col gap-1 max-h-44 overflow-y-auto">
          {items.slice(0, 30).map((item, i) => (
            <li key={i} className="text-xs text-on-surface-variant truncate">
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function TraceabilityPanel({ analysis, labels, onOpenFlow }) {
  const { coverage, trace } = analysis;
  const narration = useMemo(() => traceabilityNarration(analysis, labels), [analysis, labels]);
  return (
    <div className="flex flex-col gap-4">
      {analysis.hasData && <NarrationBrief narration={narration} groupLabel="Narración de la trazabilidad" />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Metric label="Procesos implementados" value={coverage.businessImplementedPct} hint="Procesos de negocio con al menos un flujo de software que los implementa" />
        <Metric label="Historias cubiertas" value={coverage.storiesCoveragePct} hint="Historias de usuario enlazadas a algún flujo" />
        <Metric label="Reglas aplicadas" value={coverage.rulesUsagePct} hint="Reglas vigentes usadas en al menos un paso" />
        <Metric label="Flujos consistentes" value={coverage.structuralPct} hint="Flujos sin errores graves de estructura" />
      </div>

      <div className="rounded-2xl border border-outline-variant overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-surface-container-high text-on-surface-variant font-space text-xs uppercase tracking-wider">
            <tr>
              <th className="text-left px-3 py-2">Proceso de negocio</th>
              <th className="text-left px-3 py-2">Implementado por</th>
              <th className="text-right px-3 py-2">Historias</th>
              <th className="text-right px-3 py-2">Interfaces</th>
              <th className="text-right px-3 py-2">Tablas</th>
              <th className="text-right px-3 py-2">Reglas</th>
              <th className="text-right px-3 py-2">Actores</th>
            </tr>
          </thead>
          <tbody>
            {trace.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-on-surface-variant">
                  Registra procesos de negocio para ver su trazabilidad hasta el software.
                </td>
              </tr>
            ) : (
              trace.map((row) => (
                <tr key={row.flow.id} className="border-t border-outline-variant">
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => onOpenFlow(row.flow)} className="text-left hover:text-primary cursor-pointer">
                      <span className="font-mono text-primary mr-1.5">{row.flow.code}</span>
                      <span className="text-ink">{row.flow.name}</span>
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    {row.implementations.length === 0 ? (
                      <span className="text-warn">Sin flujo de software</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {row.implementations.map((f) => (
                          <button key={f.id} type="button" onClick={() => onOpenFlow(f)} className="px-1.5 py-0.5 rounded bg-line-magenta/10 border border-line-magenta/30 text-line-magenta hover:brightness-125 cursor-pointer">
                            {f.code}
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  {[row.storyIds, row.interfaceIds, row.dataModelIds, row.ruleIds, row.actorIds].map((list, i) => (
                    <td key={i} className={`px-3 py-2 text-right font-mono ${list.length ? 'text-ink' : 'text-on-surface-variant/60'}`}>
                      {list.length}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        <GapList title="Historias sin flujo" items={analysis.storiesWithoutFlow} empty="Todas las historias están en algún flujo." render={(s) => labels.story(s.id)} />
        <GapList title="Reglas sin aplicar" items={analysis.unusedRules} empty="Todas las reglas vigentes se usan." render={(r) => `${r.code} · ${r.name}`} />
        <GapList title="Reglas sin historia" items={analysis.rulesWithoutStory} empty="Todas las reglas tienen origen en una historia." render={(r) => `${r.code} · ${r.name}`} />
        <GapList title="Actores sin participación" items={analysis.actorsWithoutFlow} empty="Todos los actores participan en algún flujo." render={(a) => a.name} />
        <GapList
          title="Flujos de software sin proceso"
          items={analysis.softwareWithoutBusiness}
          empty="Todo flujo de software implementa un proceso."
          render={(f) => `${f.code} · ${f.name}`}
        />
        <GapList
          title="Referencias rotas"
          items={analysis.brokenReferences}
          empty="Sin referencias a elementos borrados."
          render={(r) => `${r.flowCode} · ${r.stepLabel} → ${r.refType} ${r.refId}`}
        />
      </div>
    </div>
  );
}
