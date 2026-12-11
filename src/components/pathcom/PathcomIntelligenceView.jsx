import React, { useMemo, useState } from 'react';
import {
  Users,
  Layers,
  Eye,
  Database,
  BarChart3,
  RefreshCw,
  Sparkles,
  Lock,
  Workflow,
  ShieldAlert
} from 'lucide-react';
import BusinessIntelligencePillar from './intelligence/BusinessIntelligencePillar';
import RolesPillar from './intelligence/RolesPillar';
import ViewsPillar from './intelligence/ViewsPillar';
import DataVisibilityPillar from './intelligence/DataVisibilityPillar';
import DataModelPillar from './intelligence/DataModelPillar';
import FlowsPillar from './intelligence/FlowsPillar';
import RisksPillar from './intelligence/RisksPillar';
import { isPathcomStaffRole } from '../../lib/pathcom/rbacPolicy';

const SUBTABS = [
  { id: 'bi', label: 'Inteligencia de Negocios', icon: BarChart3 },
  { id: 'roles', label: 'Roles & Actores', icon: Users },
  { id: 'views', label: 'Redundancias en Vistas', icon: Layers },
  { id: 'data_visibility', label: 'Datos en Interfaces', icon: Eye },
  { id: 'data_model', label: 'Modelado de Datos', icon: Database },
  { id: 'flows', label: 'Procesos & Reglas', icon: Workflow },
  { id: 'risks', label: 'Riesgos & Decisiones', icon: ShieldAlert }
];


function ScoreCard({ label, value, suffix = '%', hint, icon: Icon, active, onClick }) {
  const num = Number(value || 0);
  const tone =
    num >= 80
      ? 'text-emerald-400'
      : num >= 55
        ? 'text-amber-400'
        : 'text-red-400';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`p-4 rounded-[12px] border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
        active
          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 w-full">
        <span className="text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
          {label}
        </span>
        <Icon size={15} className="text-[var(--accent-text)] shrink-0" />
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-bold font-mono tabular-nums ${tone}`}>
          {num}
          {suffix}
        </span>
      </div>
      <span className="text-[11px] text-[var(--text-muted)] leading-snug line-clamp-2">
        {hint}
      </span>
    </button>
  );
}

export default function PathcomIntelligenceView({
  report,
  loading = false,
  actor,
  projects = [],
  interfaces = [],
  teamMembers = [],
  selectedProjectId = 'all',
  onProjectChange,
  onRefresh,
  onAskPathcom,
  onNavigatePortalTab,
  onRegisterMissingActor,
  onBindDataToInterface,
  onApplyDataModelFix,
  onAssignMember,
  onDeprecateRedundantTable,
  onNotify,
  onRequireAuth,
  decisions = [],
  decisionsLoading = false,
  onRefreshDecisions
}) {
  const [activePillar, setActivePillar] = useState('bi');
  const [busyActionId, setBusyActionId] = useState(null);

  const isStaff = isPathcomStaffRole(actor?.roleCode);

  const effectiveInterfaces =
    Array.isArray(interfaces) && interfaces.length > 0
      ? interfaces
      : (report?.availableInterfaces || []);

  const interfacesByProject = useMemo(() => {
    const map = new Map();
    for (const iface of effectiveInterfaces) {
      const pid = String(iface.projectId || iface.project_id || '');
      if (!map.has(pid)) map.set(pid, []);
      map.get(pid).push(iface);
    }
    return map;
  }, [effectiveInterfaces]);

  if (!actor?.authenticated) {
    return (
      <div className="p-8 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
        <Lock size={22} className="text-[var(--accent-text)]" />
        <h3 className="text-base font-bold text-[var(--text-primary)]">
          Inteligencia Operativa y Gobernanza SDD
        </h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-[54ch]">
          Inicia sesión para auditar roles, redundancias entre interfaces, cobertura de datos en pantallas, salud del modelado relacional y KPIs de negocio.
        </p>
        {onRequireAuth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="btn-accent px-4 py-2 text-xs font-bold cursor-pointer mt-1"
          >
            Iniciar sesión en el Portal
          </button>
        )}
      </div>
    );
  }

  if (loading && !report) {
    return (
      <div className="p-10 text-center text-xs font-mono text-[var(--text-secondary)]">
        Analizando arquitectura, roles, vistas, datos e indicadores de negocio...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="p-8 rounded-[12px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-secondary)]">
        No se encontraron entidades cargadas para analizar en este alcance.
      </div>
    );
  }

  const {
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    businessIntelligence,
    priorityActions,
    flowsGovernance = null
  } = report;

  const runAction = async (id, fn) => {
    setBusyActionId(id);
    try {
      await fn();
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="p-4 sm:p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)]">
              Diagnóstico Integral SDD + BI
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {report.counts.actors} roles · {report.counts.interfaces} vistas · {report.counts.dataModels} tablas · {report.counts.stories} HUs
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            Alcance analizado: {report.scopeLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!onProjectChange && (
            <span className="text-[11px] text-[var(--text-muted)] max-w-[30ch]">
              Cambia el alcance desde el selector «Proyecto Activo» del portal.
            </span>
          )}
          {projects.length > 0 && onProjectChange && (
            <select
              aria-label="Seleccionar proyecto a auditar"
              value={selectedProjectId}
              onChange={(e) => onProjectChange(e.target.value)}
              className="rounded-[8px] bg-[var(--bg-page)] border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)] font-medium"
            >
              {isStaff && <option value="all">Todos los Proyectos ({projects.length})</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortName || p.name}
                </option>
              ))}
            </select>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-page)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Recalcular</span>
            </button>
          )}

          {onAskPathcom && (
            <button
              type="button"
              onClick={() =>
                onAskPathcom(
                  `Analiza roles, redundancias en vistas, datos sin mostrar en interfaces, modelado de datos e inteligencia de negocios${selectedProjectId !== 'all' ? ` para proyecto ${selectedProjectId}` : ''}`
                )
              }
              className="btn-accent inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Sparkles size={13} />
              <span>Consultar en Pathcom</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <ScoreCard
          label="Inteligencia de Negocios"
          value={businessIntelligence.globalScore}
          suffix="/100"
          hint={`${businessIntelligence.recommendedBiMetrics.length} KPIs detectados · ${businessIntelligence.uncoveredBiMetricsCount} sin panel`}
          icon={BarChart3}
          active={activePillar === 'bi'}
          onClick={() => setActivePillar('bi')}
        />
        <ScoreCard
          label="Roles & Actores"
          value={rolesGovernance.rolesHealthScore}
          hint={`${rolesGovernance.ghostRoles.length} sin ficha · ${rolesGovernance.orphanActors.length} sin asignar`}
          icon={Users}
          active={activePillar === 'roles'}
          onClick={() => setActivePillar('roles')}
        />
        <ScoreCard
          label="Eficiencia en Vistas"
          value={viewRedundancies.viewsEfficiencyScore}
          hint={`${viewRedundancies.redundantPairs.length} redundancias · ${viewRedundancies.viewsWithoutRoles.length} sin rol`}
          icon={Layers}
          active={activePillar === 'views'}
          onClick={() => setActivePillar('views')}
        />
        <ScoreCard
          label="Datos → Interfaces"
          value={dataVisibility.dataCoveragePct}
          hint={`${dataVisibility.unexposedCount} atributos clave ocultos en UI`}
          icon={Eye}
          active={activePillar === 'data_visibility'}
          onClick={() => setActivePillar('data_visibility')}
        />
        <ScoreCard
          label="Modelado de Datos"
          value={dataModelHealth.schemaHealthScore}
          hint={`${dataModelHealth.inferredMissingForeignKeys.length} FKs por vincular · ${dataModelHealth.isolatedTables.length} aisladas`}
          icon={Database}
          active={activePillar === 'data_model'}
          onClick={() => setActivePillar('data_model')}
        />
        <ScoreCard
          label="Procesos & Reglas"
          value={flowsGovernance?.hasData ? flowsGovernance.flowsHealthScore : 0}
          hint={
            flowsGovernance?.hasData
              ? `${flowsGovernance.businessWithoutSoftware.length} procesos sin software · ${flowsGovernance.unusedRules.length} reglas sin aplicar`
              : 'Sin procesos ni reglas modelados'
          }
          icon={Workflow}
          active={activePillar === 'flows'}
          onClick={() => setActivePillar('flows')}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {SUBTABS.map((t) => {
          const Icon = t.icon;
          const active = activePillar === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActivePillar(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon size={13} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {activePillar === 'bi' && (
        <BusinessIntelligencePillar
          businessIntelligence={businessIntelligence}
          priorityActions={priorityActions}
          report={report}
          setActivePillar={setActivePillar}
          onNavigatePortalTab={onNavigatePortalTab}
        />
      )}

      {activePillar === 'roles' && (
        <RolesPillar
          rolesGovernance={rolesGovernance}
          busyActionId={busyActionId}
          runAction={runAction}
          teamMembers={teamMembers}
          onNavigatePortalTab={onNavigatePortalTab}
          onRegisterMissingActor={onRegisterMissingActor}
          onAssignMember={onAssignMember}
        />
      )}

      {activePillar === 'views' && (
        <ViewsPillar
          viewRedundancies={viewRedundancies}
          onAskPathcom={onAskPathcom}
          onNavigatePortalTab={onNavigatePortalTab}
        />
      )}

      {activePillar === 'data_visibility' && (
        <DataVisibilityPillar
          dataVisibility={dataVisibility}
          busyActionId={busyActionId}
          runAction={runAction}
          interfacesByProject={interfacesByProject}
          effectiveInterfaces={effectiveInterfaces}
          onBindDataToInterface={onBindDataToInterface}
        />
      )}

      {activePillar === 'flows' && (
        <FlowsPillar flowsGovernance={flowsGovernance} onAskPathcom={onAskPathcom} onNavigatePortalTab={onNavigatePortalTab} />
      )}

      {activePillar === 'risks' && (
        <RisksPillar decisions={decisions} loading={decisionsLoading} onRefresh={onRefreshDecisions} onAskPathcom={onAskPathcom} />
      )}

      {activePillar === 'data_model' && (
        <DataModelPillar
          dataModelHealth={dataModelHealth}
          busyActionId={busyActionId}
          runAction={runAction}
          isStaff={isStaff}
          onNavigatePortalTab={onNavigatePortalTab}
          onApplyDataModelFix={onApplyDataModelFix}
          onDeprecateRedundantTable={onDeprecateRedundantTable}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
