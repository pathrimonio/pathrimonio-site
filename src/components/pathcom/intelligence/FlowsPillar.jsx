import React from 'react';
import { CheckCircle2 } from 'lucide-react';

function CoverageTile({ label, value, hint }) {
  const tone = value >= 80 ? 'text-emerald-400' : value >= 50 ? 'text-amber-400' : 'text-red-400';
  return (
    <div className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)]" title={hint}>
      <div className="text-[11px] font-mono text-[var(--text-secondary)]">{label}</div>
      <div className={`text-xl font-bold font-mono tabular-nums ${tone}`}>{value}%</div>
    </div>
  );
}

function GapSection({ title, items, render, empty }) {
  return (
    <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-[var(--text-primary)]">{title}</h4>
        <span className={`font-mono text-[11px] font-bold ${items.length ? 'text-amber-400' : 'text-emerald-400'}`}>{items.length}</span>
      </div>
      {items.length === 0 ? (
        <span className="text-[11px] text-[var(--text-muted)]">{empty}</span>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.slice(0, 8).map((item, i) => (
            <li key={i} className="text-[11px] text-[var(--text-secondary)] truncate">
              {render(item)}
            </li>
          ))}
          {items.length > 8 && <li className="text-[11px] text-[var(--text-muted)]">y {items.length - 8} más…</li>}
        </ul>
      )}
    </div>
  );
}

export default function FlowsPillar({ flowsGovernance, onAskPathcom, onNavigatePortalTab }) {
  const openFlows = onNavigatePortalTab && (
    <button
      type="button"
      onClick={() => onNavigatePortalTab('flows')}
      className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
    >
      Abrir Procesos & Flujos →
    </button>
  );

  if (!flowsGovernance?.hasData) {
    return (
      <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Procesos y reglas de negocio</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Este proyecto aún no tiene procesos de negocio, flujos de software ni reglas registrados. Sin ellos no se puede
          verificar que el software implemente cómo opera realmente el negocio.
        </p>
        <div className="flex flex-wrap gap-3">
          {openFlows}
          {onAskPathcom && (
            <button
              type="button"
              onClick={() => onAskPathcom('¿Qué procesos de negocio debería modelar primero en este proyecto según sus historias y actores?')}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Preguntar a Pathcom qué modelar primero
            </button>
          )}
        </div>
      </div>
    );
  }

  const { coverage, counts } = flowsGovernance;
  const structural = flowsGovernance.flowsWithIssues.filter((f) => f.highCount > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Procesos, flujos y reglas · salud {flowsGovernance.flowsHealthScore}%
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {counts.businessFlows} procesos de negocio · {counts.softwareFlows} flujos de software · {counts.rules} reglas vigentes ·{' '}
              {counts.steps} pasos ({counts.decisions} decisiones)
            </p>
          </div>
          {openFlows}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <CoverageTile label="Procesos implementados" value={coverage.businessImplementedPct} hint="Procesos con flujo de software" />
          <CoverageTile label="Historias cubiertas" value={coverage.storiesCoveragePct} hint="Historias enlazadas a un flujo" />
          <CoverageTile label="Reglas aplicadas" value={coverage.rulesUsagePct} hint="Reglas usadas en algún paso" />
          <CoverageTile label="Flujos consistentes" value={coverage.structuralPct} hint="Sin errores graves de estructura" />
        </div>
        {structural.length === 0 && flowsGovernance.brokenReferences.length === 0 && (
          <div className="p-3 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 size={14} />
            <span>Todos los flujos tienen inicio, fin, decisiones completas y referencias válidas.</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <GapSection
          title="Flujos con errores de estructura"
          items={structural}
          empty="Sin errores graves."
          render={(f) => `${f.flow.code} · ${f.issues.find((i) => i.severity === 'alta')?.message}`}
        />
        <GapSection
          title="Referencias rotas"
          items={flowsGovernance.brokenReferences}
          empty="Ningún paso apunta a elementos borrados."
          render={(r) => `${r.flowCode} · ${r.stepLabel} → ${r.refType} ${r.refId}`}
        />
        <GapSection
          title="Procesos sin flujo de software"
          items={flowsGovernance.businessWithoutSoftware}
          empty="Todos los procesos están implementados."
          render={(f) => `${f.code} · ${f.name}`}
        />
        <GapSection
          title="Pasos de software sin pantalla ni tabla"
          items={flowsGovernance.softwareStepsWithoutBinding}
          empty="Cada paso de software indica dónde ocurre."
          render={(s) => `${s.flowCode} · ${s.stepLabel}`}
        />
        <GapSection
          title="Reglas que ningún paso aplica"
          items={flowsGovernance.unusedRules}
          empty="Todas las reglas vigentes se aplican."
          render={(r) => `${r.code} · ${r.name}`}
        />
        <GapSection
          title="Historias fuera de cualquier flujo"
          items={flowsGovernance.storiesWithoutFlow}
          empty="Todas las historias están cubiertas."
          render={(s) => `${s.id} · ${s.action || s.role || ''}`}
        />
        <GapSection
          title="Actores que no participan en ningún flujo"
          items={flowsGovernance.actorsWithoutFlow}
          empty="Todos los actores participan."
          render={(a) => a.name}
        />
        <GapSection
          title="Reglas sin historia de origen"
          items={flowsGovernance.rulesWithoutStory}
          empty="Todas las reglas tienen historia."
          render={(r) => `${r.code} · ${r.name}`}
        />
      </div>
    </div>
  );
}
