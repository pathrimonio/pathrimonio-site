import React, { useMemo, useState } from 'react';
import {
  Users,
  Layers,
  Eye,
  Database,
  BarChart3,
  RefreshCw,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Plus,
  Wrench,
  TrendingUp,
  Lock
} from 'lucide-react';
import {
  ViewerWorkspaceCard,
  TeamStaffingPanel,
  ConsolidationGroupsPanel,
  RoleDataExposurePanel,
  SuggestedIndexesPanel,
  RedundantTablesPanel,
  RoleDashboardGapsPanel
} from './PathcomWorkspaceInsights';

const SUBTABS = [
  { id: 'bi', label: 'Inteligencia de Negocios', icon: BarChart3 },
  { id: 'roles', label: 'Roles & Actores', icon: Users },
  { id: 'views', label: 'Redundancias en Vistas', icon: Layers },
  { id: 'data_visibility', label: 'Datos en Interfaces', icon: Eye },
  { id: 'data_model', label: 'Modelado de Datos', icon: Database }
];

const SEVERITY_BADGE = {
  alta: 'bg-red-500/15 text-red-400 border-red-500/35',
  media: 'bg-amber-500/15 text-amber-400 border-amber-500/35'
};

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
  onRequireAuth
}) {
  const [activePillar, setActivePillar] = useState('bi');
  const [busyActionId, setBusyActionId] = useState(null);
  const [dataCatFilter, setDataCatFilter] = useState('todos');
  const [customTargetByFieldId, setCustomTargetByFieldId] = useState({});

  const isStaff = ['collaborator', 'admin'].includes(actor?.roleCode);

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
    priorityActions
  } = report;

  const filteredUnexposed = (dataVisibility.unexposedImportantFields || []).filter(
    (f) => dataCatFilter === 'todos' || f.category === dataCatFilter
  );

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
      {/* Barra de alcance y acciones globales */}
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

      {/* Tarjetas de puntaje por pilar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
      </div>

      {/* Selector de sub-pilar */}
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

      {/* 1. INTELIGENCIA DE NEGOCIOS */}
      {activePillar === 'bi' && (
        <div className="flex flex-col gap-6">
          <ViewerWorkspaceCard workspace={report.viewerWorkspace} onNavigatePortalTab={onNavigatePortalTab} />

          {/* Hoja de ruta priorizada */}
          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                <TrendingUp size={15} className="text-[var(--accent-text)]" />
                <span>Prioridades de Alto Impacto ({priorityActions.length})</span>
              </h3>
            </div>

            {priorityActions.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={15} />
                <span>Sin alertas críticas abiertas en este alcance. Tu arquitectura SDD está equilibrada.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {priorityActions.map((act) => (
                  <div
                    key={act.id}
                    className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                            SEVERITY_BADGE[act.severity] || SEVERITY_BADGE.media
                          }`}
                        >
                          Prioridad {act.severity}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">{act.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {act.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePillar(act.targetTab)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline self-start cursor-pointer"
                    >
                      <span>Revisar hallazgos</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pulso operativo KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Equipo y roles</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.staffedRolesPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                roles con responsable · {businessIntelligence.kpis.teamSize} miembro(s)
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Historias completadas</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.storiesCompletionPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.storiesCompleted} de {businessIntelligence.kpis.storiesTotal}
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Interfaces aprobadas</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.interfacesApprovalPct}%
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.interfacesApproved} de {businessIntelligence.kpis.interfacesTotal} · {businessIntelligence.kpis.analyticalInterfacesCount} analíticas
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Automatización Formalia</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.formaliaManualBottlenecks}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                cuellos manuales en {businessIntelligence.kpis.formaliaTotalSteps} pasos ({businessIntelligence.kpis.automationOpportunityPct}%)
              </span>
            </div>
            <div className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <span className="text-[11px] font-mono text-[var(--text-muted)] block">Operación & Comunidad</span>
              <span className="text-xl font-bold font-mono text-[var(--text-primary)]">
                {businessIntelligence.kpis.totalMinutesLogged} min
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                {businessIntelligence.kpis.validatedMarketCount} rutas Market · {businessIntelligence.kpis.openBugsCount} bugs abiertos
              </span>
            </div>
          </div>

          <RoleDashboardGapsPanel
            gaps={businessIntelligence.roleDashboardGaps || []}
            onNavigatePortalTab={onNavigatePortalTab}
          />

          {/* KPIs derivables desde el esquema de datos */}
          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  KPIs de Inteligencia de Negocios derivables del Modelo de Datos
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Indicadores calculables con tus tablas registradas; verifica cuáles ya se muestran en paneles UI y cuáles conviene agregar.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('interfaces')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Ir a Interfaces →
                </button>
              )}
            </div>

            {businessIntelligence.recommendedBiMetrics.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Registra tablas con estados, fechas o métricas numéricas en Modelado de Datos para generar recomendaciones BI.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {businessIntelligence.recommendedBiMetrics.slice(0, 12).map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                          {m.dimensionType}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            m.coveredInUi
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {m.coveredInUi ? 'Visible en UI BI' : 'Sin vista BI dedicada'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{m.kpiTitle}</p>
                      <code className="text-[11px] font-mono text-[var(--text-muted)] block mt-0.5 truncate">
                        {m.formula}
                      </code>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. ROLES Y ACTORES */}
      {activePillar === 'roles' && (
        <div className="flex flex-col gap-5">
          <TeamStaffingPanel
            staffing={rolesGovernance.teamStaffing}
            teamMembers={teamMembers}
            onAssignMember={onAssignMember}
            onNavigatePortalTab={onNavigatePortalTab}
          />

          {/* Roles usados sin ficha formal */}
          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Roles referenciados en Interfaces/Historias sin ficha en Actores ({rolesGovernance.ghostRoles.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Formaliza cada rol para definir su nivel de acceso, áreas del sistema y responsable asignado.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('actors')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Actores & Roles →
                </button>
              )}
            </div>

            {rolesGovernance.ghostRoles.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>No hay roles huérfanos sin ficha formal.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rolesGovernance.ghostRoles.map((g) => (
                  <div
                    key={g.key}
                    className="p-3.5 rounded-[10px] border border-amber-500/35 bg-[var(--bg-page)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {g.roleName}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {g.usedInInterfaces.length} interfaz(es) · {g.usedInStories.length} historia(s) · Proyecto: {g.projectId}
                      </p>
                      {g.suggestedActor.systemAreas.length > 0 && (
                        <p className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5 truncate">
                          Áreas: {g.suggestedActor.systemAreas.join(', ')}
                        </p>
                      )}
                    </div>
                    {onRegisterMissingActor && (
                      <button
                        type="button"
                        disabled={busyActionId === g.key}
                        onClick={() => runAction(g.key, () => onRegisterMissingActor(g))}
                        className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Plus size={12} />
                        <span>{busyActionId === g.key ? 'Creando...' : 'Crear ficha'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Solapamientos + Actores sin asignación */}
          {(rolesGovernance.overlappingRoles.length > 0 || rolesGovernance.orphanActors.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Actores sin vistas ni historias ({rolesGovernance.orphanActors.length})
                </h4>
                {rolesGovernance.orphanActors.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Todos los actores participan en al menos 1 flujo.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {rolesGovernance.orphanActors.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[var(--text-primary)]">{a.name}</span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">{a.projectId}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Posible solapamiento de roles ({rolesGovernance.overlappingRoles.length})
                </h4>
                {rolesGovernance.overlappingRoles.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Sin solapamientos detectados.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {rolesGovernance.overlappingRoles.slice(0, 6).map((ov, i) => (
                      <li key={i} className="p-2 rounded bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {ov.actorA.name} ↔ {ov.actorB.name}
                        </span>
                        <span className="block text-[11px] text-[var(--text-secondary)]">{ov.reason}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Matriz de cobertura */}
          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
              Matriz de Cobertura de Actores ({rolesGovernance.actors.length})
            </h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Rol / Actor</th>
                  <th className="py-2 px-3">Proyecto</th>
                  <th className="py-2 px-3">Permiso</th>
                  <th className="py-2 px-3 text-center">Vistas</th>
                  <th className="py-2 px-3 text-center">HUs</th>
                  <th className="py-2 pl-3">Áreas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rolesGovernance.actors.slice(0, 20).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">{a.name}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)]">{a.projectId}</td>
                    <td className="py-2.5 px-3 text-[var(--text-secondary)]">{a.permissionLevel || 'Sin definir'}</td>
                    <td className="py-2.5 px-3 text-center font-mono">{a.interfaceCount}</td>
                    <td className="py-2.5 px-3 text-center font-mono">{a.storyCount}</td>
                    <td className="py-2.5 pl-3 text-[11px] text-[var(--text-muted)]">
                      {a.systemAreas.slice(0, 3).join(', ') || 'Sin áreas'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. REDUNDANCIAS EN VISTAS */}
      {activePillar === 'views' && (
        <div className="flex flex-col gap-5">
          <ConsolidationGroupsPanel groups={viewRedundancies.consolidationGroups || []} />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Vistas / Interfaces con Redundancia Detectada ({viewRedundancies.redundantPairs.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Detecta pantallas que repiten tablas de datos, objetivos o flujos para el mismo rol dentro de un proyecto.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('interfaces')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Interfaces de Software →
                </button>
              )}
            </div>

            {viewRedundancies.redundantPairs.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>No se detectaron pares de pantallas redundantes en este proyecto.</span>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {viewRedundancies.redundantPairs.slice(0, 12).map((pair) => (
                  <div
                    key={pair.id}
                    className="p-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col gap-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase ${
                            SEVERITY_BADGE[pair.severity] || SEVERITY_BADGE.media
                          }`}
                        >
                          {pair.similarityPct}% similitud · {pair.severity}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          Proyecto: {pair.projectId}
                        </span>
                      </div>

                      {onAskPathcom && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskPathcom(
                              `Analiza cómo unificar las vistas "${pair.viewA.title}" (${pair.viewA.id}) y "${pair.viewB.title}" (${pair.viewB.id}) del proyecto ${pair.projectId}`
                            )
                          }
                          className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          Proponer consolidación con Pathcom →
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {pair.viewA.number} · {pair.viewA.module}
                        </span>
                        <p className="font-bold text-[var(--text-primary)]">{pair.viewA.title}</p>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Roles: {pair.viewA.roles.join(', ') || 'Sin roles'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {pair.viewB.number} · {pair.viewB.module}
                        </span>
                        <p className="font-bold text-[var(--text-primary)]">{pair.viewB.title}</p>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Roles: {pair.viewB.roles.join(', ') || 'Sin roles'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">Recomendación:</strong> {pair.recommendation}
                    </p>

                    {pair.sharedFields.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {pair.sharedFields.map((f) => (
                          <span
                            key={f}
                            className="px-2 py-0.5 rounded bg-[var(--bg-subtle)] font-mono text-[10px] text-[var(--text-secondary)]"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {(viewRedundancies.viewsWithoutRoles.length > 0 || viewRedundancies.viewsWithoutObjective.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Vistas sin roles asignados ({viewRedundancies.viewsWithoutRoles.length})
                </h4>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {viewRedundancies.viewsWithoutRoles.slice(0, 8).map((v) => (
                    <li key={v.id} className="truncate">• {v.title} ({v.projectId})</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                  Vistas sin objetivo definido ({viewRedundancies.viewsWithoutObjective.length})
                </h4>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {viewRedundancies.viewsWithoutObjective.slice(0, 8).map((v) => (
                    <li key={v.id} className="truncate">• {v.title} ({v.projectId})</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. DATOS IMPORTANTES EN INTERFACES */}
      {activePillar === 'data_visibility' && (
        <div className="flex flex-col gap-5">
          <RoleDataExposurePanel exposure={dataVisibility.roleDataExposure || []} />

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Datos Registrados Importantes que no se muestran en Interfaces ({dataVisibility.unexposedCount})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Campos clave de negocio (estados, métricas, fechas SLA, contactos o obligatorios) sin mapeo en <code className="font-mono">interface_data_usage</code>.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['todos', 'estado', 'metrica', 'trazabilidad', 'negocio', 'obligatorio'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDataCatFilter(cat)}
                    className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono capitalize cursor-pointer ${
                      dataCatFilter === cat
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] font-bold'
                        : 'bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredUnexposed.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>Todos los campos relevantes filtrados ya están vinculados a sus interfaces.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredUnexposed.slice(0, 18).map((field) => {
                  const projectIfaces = interfacesByProject.get(String(field.projectId)) || effectiveInterfaces;
                  const targetInterfaceId =
                    customTargetByFieldId[field.id] || field.suggestedInterface?.id || projectIfaces[0]?.id || '';

                  return (
                    <div
                      key={field.id}
                      className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <code className="text-xs font-mono font-bold text-[var(--accent-text)]">
                            {field.tableName}.{field.attribute}
                          </code>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                            {field.dataType}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
                            {field.category}
                          </span>
                          {field.mentionedInTextOnly && (
                            <span className="font-mono text-[10px] text-sky-400">
                              mencionado en texto pero sin mapear
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {field.importanceReason} · Tabla: {field.tableLabel} ({field.projectId})
                        </p>
                      </div>

                      {onBindDataToInterface && projectIfaces.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={targetInterfaceId}
                            onChange={(e) =>
                              setCustomTargetByFieldId((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            className="rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] max-w-[230px]"
                          >
                            {projectIfaces.map((iface) => (
                              <option key={iface.id} value={iface.id}>
                                {iface.title}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={!targetInterfaceId || busyActionId === field.id}
                            onClick={() =>
                              runAction(field.id, () =>
                                onBindDataToInterface({ ...field, targetInterfaceId })
                              )
                            }
                            className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Link2 size={12} />
                            <span>{busyActionId === field.id ? 'Vinculando...' : 'Mostrar en interfaz'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {dataVisibility.interfacesWithoutDataUsage.length > 0 && (
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Interfaces sin ningún dato registrado mapeado ({dataVisibility.interfacesWithoutDataUsage.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                {dataVisibility.interfacesWithoutDataUsage.slice(0, 9).map((v) => (
                  <div key={v.id} className="p-2.5 rounded bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                    <span className="font-semibold text-[var(--text-primary)] block truncate">{v.title}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {v.module} · {v.projectId}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. MODELADO DE DATOS */}
      {activePillar === 'data_model' && (
        <div className="flex flex-col gap-5">
          <RedundantTablesPanel
            findings={dataModelHealth.redundantTables || []}
            analyticalCount={dataModelHealth.analyticalTablesCount || 0}
            onDeprecate={onDeprecateRedundantTable ? (f) => runAction(f.id, () => onDeprecateRedundantTable(f)) : null}
          />

          {/* FKs inferibles *_id */}
          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Claves Foráneas Inferidas sin Relación Explícita ({dataModelHealth.inferredMissingForeignKeys.length})
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Columnas <code className="font-mono">*_id</code> que coinciden con tablas del mismo proyecto pero no aparecen conectadas en la pizarra relacional.
                </p>
              </div>
              {onNavigatePortalTab && (
                <button
                  type="button"
                  onClick={() => onNavigatePortalTab('dataModel')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Abrir Pizarra Relacional →
                </button>
              )}
            </div>

            {dataModelHealth.inferredMissingForeignKeys.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={14} />
                <span>Todas las columnas *_id detectables ya tienen relación FK explícita.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dataModelHealth.inferredMissingForeignKeys.slice(0, 12).map((fk) => (
                  <div
                    key={fk.id}
                    className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <code className="text-xs font-mono font-bold text-[var(--text-primary)] block truncate">
                        {fk.tableName}.{fk.attribute}
                      </code>
                      <span className="text-[11px] font-mono text-cyan-400">
                        → {fk.suggestedForeignKey}
                      </span>
                    </div>

                    {isStaff && onApplyDataModelFix && (
                      <button
                        type="button"
                        disabled={busyActionId === fk.id}
                        onClick={() =>
                          runAction(fk.id, () =>
                            onApplyDataModelFix({
                              dataModelId: fk.dataModelId,
                              attribute: fk.attribute,
                              fixType: 'set_foreign_key',
                              foreignKey: fk.suggestedForeignKey
                            })
                          )
                        }
                        className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Wrench size={12} />
                        <span>{busyActionId === fk.id ? 'Aplicando...' : 'Vincular FK'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Sin PK */}
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2 flex items-center gap-1.5">
                <AlertTriangle size={13} className="text-amber-400" />
                <span>Tablas sin Clave Primaria ({dataModelHealth.tablesWithoutPrimaryKey.length})</span>
              </h4>
              {dataModelHealth.tablesWithoutPrimaryKey.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Todas las tablas definen PK.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dataModelHealth.tablesWithoutPrimaryKey.slice(0, 6).map((t) => (
                    <li key={t.dataModelId} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[var(--text-primary)] truncate">{t.tableName}</span>
                      {isStaff && onApplyDataModelFix && t.suggestedPkAttribute && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`pk-${t.dataModelId}`, () =>
                              onApplyDataModelFix({
                                dataModelId: t.dataModelId,
                                attribute: t.suggestedPkAttribute,
                                fixType: 'set_primary_key'
                              })
                            )
                          }
                          className="text-[10px] font-bold text-[var(--accent-text)] hover:underline cursor-pointer shrink-0"
                        >
                          Marcar {t.suggestedPkAttribute} PK
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Tablas aisladas */}
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Tablas aisladas ({dataModelHealth.isolatedTables.length})
              </h4>
              {dataModelHealth.isolatedTables.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Todas las tablas participan en relaciones o UI.</p>
              ) : (
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {dataModelHealth.isolatedTables.slice(0, 8).map((t) => (
                    <li key={t.dataModelId} className="truncate font-mono">
                      • {t.tableName} ({t.projectId})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Sin trazabilidad / normalización */}
            <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <h4 className="text-xs font-bold text-[var(--text-primary)] mb-2">
                Higiene & Normalización ({dataModelHealth.missingAuditColumns.length} sin fechas)
              </h4>
              <p className="text-[11px] text-[var(--text-secondary)] mb-2">
                Tablas sin columnas de auditoría <code className="font-mono">created_at/updated_at</code> o con atributos repetidos.
              </p>
              {dataModelHealth.repeatedColumnsCandidates.slice(0, 4).map((c, idx) => (
                <div key={idx} className="text-[11px] text-[var(--text-muted)] truncate">
                  • Columna <code className="font-mono text-[var(--text-primary)]">{c.column}</code> repetida en {c.tableCount} tablas
                </div>
              ))}
            </div>
          </div>
          <SuggestedIndexesPanel indexes={dataModelHealth.suggestedIndexes || []} onNotify={onNotify} />
        </div>
      )}
    </div>
  );
}
