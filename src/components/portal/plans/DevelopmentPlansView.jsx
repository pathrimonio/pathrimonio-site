import React, { useEffect, useMemo, useState } from 'react';
import SectionInfoPopover from '../SectionInfoPopover';
import PlanDetail, { PLAN_STATUS_STYLES } from './PlanDetail';
import PlanEditor from './PlanEditor';
import usePlans from './usePlans';
import useAgentTasks from '../agentTasks/useAgentTasks';
import useWorkVerification from '../verification/useWorkVerification';
import { VerificationNotice, VerifiedBadge } from '../verification/Verification';
import { planVerification, taskVerification } from '../../../lib/verification/workStatus';
import { findDifferences } from '../../../lib/verification/differences';
import { PLAN_STATUSES, makePlanId } from '../../../lib/plans/planModel';
import { PLAN_FILTERS, matchesPlanFilter, planMissingSummary, sortPlans, summarizePlans } from '../../../lib/plans/planView';
import { buildPlanTaskRecords } from '../../../lib/plans/planTasks';
import { recordSystemAudit } from '../../../services/platformService';
import Icon from '../../ui/Icon';

const formatDate = (iso) => {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
};

function PlanRow({ plan, projectLabel, taskCount, verification, selected, onOpen }) {
  const summary = planMissingSummary(plan);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(plan.id)}
        aria-current={selected ? 'true' : undefined}
        className={`w-full text-left p-3 rounded-lg border flex flex-col gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
          selected ? 'bg-primary/5 border-primary/50' : 'bg-surface-container-low border-outline-variant hover:border-primary/30'
        }`}
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className={`px-1.5 py-0.5 rounded border text-xs font-mono uppercase ${PLAN_STATUS_STYLES[plan.status] || ''}`}>
            Declarado: {PLAN_STATUSES[plan.status] || plan.status}
          </span>
          <VerifiedBadge verification={verification} />
          <span className="font-space text-xs font-semibold text-ink break-words">{plan.title}</span>
        </span>
        <span className="text-xs font-mono text-on-surface-variant break-words">
          {plan.id} · {projectLabel} · v{plan.version} · {plan.created_by_name || 'Equipo'} · {formatDate(plan.updated_at)}
          {taskCount ? ` · ${taskCount} ${taskCount === 1 ? 'tarea' : 'tareas'}` : ''}
        </span>
        {!['done', 'cancelled'].includes(plan.status) && (
          <span className={`text-xs font-inter ${summary === 'Completo' ? 'text-ok' : 'text-warn'}`}>{summary}</span>
        )}
      </button>
    </li>
  );
}

export default function DevelopmentPlansView({
  activeProject,
  activeProjectId,
  projects = [],
  workspace = {},
  currentUser,
  isStaff = false,
  isAdmin = false,
  focusPlanId = null,
  onFocusHandled,
  onOpenTasks,
  onOpenDifference,
  onNotify
}) {
  const scopeId = activeProjectId || 'all';
  const { plans, loading, error, source, create, update } = usePlans(scopeId, { enabled: isStaff });
  const { tasks, createForPlan } = useAgentTasks(scopeId);
  const { data: repositoryData } = useWorkVerification(scopeId, { enabled: isStaff });
  const [filter, setFilter] = useState('open');
  const [projectFilter, setProjectFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!focusPlanId) return;
    setSelectedId(focusPlanId);
    setCreating(false);
    setFilter('all');
    onFocusHandled?.();
  }, [focusPlanId, onFocusHandled]);

  const projectLabel = (id) => {
    const p = projects.find((x) => String(x.id) === String(id));
    return p?.shortName || p?.name || id;
  };

  const stats = useMemo(() => summarizePlans(plans), [plans]);
  const visible = useMemo(
    () => sortPlans(plans.filter((p) => matchesPlanFilter(p, filter) && (projectFilter === 'all' || p.project_id === projectFilter))),
    [plans, filter, projectFilter]
  );
  const projectsWithPlans = useMemo(() => [...new Set(plans.map((p) => p.project_id))], [plans]);
  const selected = plans.find((p) => p.id === selectedId) || null;
  const tasksByPlan = useMemo(() => {
    const map = new Map();
    const oldestFirst = [...tasks].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
    for (const task of oldestFirst) if (task.plan_id) map.set(task.plan_id, [...(map.get(task.plan_id) || []), task]);
    return map;
  }, [tasks]);

  const verifications = useMemo(
    () => new Map(plans.map((plan) => [plan.id, planVerification(plan, tasks, repositoryData)])),
    [plans, tasks, repositoryData]
  );
  const selectedTaskVerifications = useMemo(
    () => new Map((tasksByPlan.get(selectedId) || []).map((task) => [task.id, taskVerification(task, repositoryData)])),
    [tasksByPlan, selectedId, repositoryData]
  );

  const selectedDifference = useMemo(
    () =>
      findDifferences({ tasks, plans, data: repositoryData })?.items.find((item) => item.itemType === 'plan' && item.itemId === selectedId),
    [tasks, plans, repositoryData, selectedId]
  );

  const actor = { name: currentUser?.name || currentUser?.email, isAdmin };

  const audit = (plan, actionType, summary) =>
    recordSystemAudit({
      actorEmail: currentUser?.email,
      actorRole: currentUser?.role,
      actionType,
      targetId: plan.project_id,
      summary,
      metadata: { project_id: plan.project_id, plan_id: plan.id }
    });

  const handleCreate = async (draft) => {
    const record = {
      id: makePlanId(),
      project_id: draft.projectId,
      title: draft.title,
      content: draft.content,
      status: 'draft',
      created_by_name: currentUser?.name || currentUser?.email || null
    };
    const saved = await create(record);
    if (saved) {
      onNotify?.(`Plan ${saved.id} creado como borrador`);
      setCreating(false);
      setSelectedId(saved.id);
      setFilter('open');
    }
    return saved;
  };

  const handleSave = async (plan, draft) => {
    const base = draft.baseUpdatedAt ? { ...plan, updated_at: draft.baseUpdatedAt } : plan;
    const saved = await update(base, { title: draft.title, content: draft.content }, actor);
    if (saved) {
      onNotify?.(
        saved.status === 'in_review' && ['approved', 'in_progress'].includes(plan.status)
          ? `Plan ${saved.id} guardado como versión ${saved.version}: vuelve a revisión`
          : `Plan ${saved.id} guardado`
      );
    }
    return saved;
  };

  const handleTransition = async (plan, status, message) => {
    const saved = await update(plan, { status }, actor);
    if (saved) onNotify?.(message);
    return saved;
  };

  const handleCreateTasks = async (plan) => {
    const records = buildPlanTaskRecords(plan, {
      project: projects.find((p) => String(p.id) === String(plan.project_id)),
      workspace,
      actor: currentUser || {}
    });
    const created = await createForPlan(plan.id, records);
    if (created.length) {
      const label = created.length === 1 ? '1 tarea' : `${created.length} tareas`;
      audit(plan, 'development_plan_tasks_created', `Creó ${label} para agentes desde ${plan.id} · ${plan.title}.`);
    }
    return created;
  };

  const notifyApproval = async (plan) => {
    try {
      const created = await handleCreateTasks(plan);
      onNotify?.(
        created.length
          ? `Plan ${plan.id} aprobado: ${created.length === 1 ? 'su tarea ya está' : `sus ${created.length} tareas ya están`} en la cola`
          : `Plan ${plan.id} aprobado: conserva las tareas que ya tenía. Revisa si esta versión necesita otras`,
        7000
      );
    } catch (err) {
      onNotify?.(`Plan ${plan.id} aprobado, pero sus tareas no se crearon: ${err.message} Usa «Crear tareas» en el plan para reintentar.`, 10000);
    }
  };

  const handleDecide = async (plan, verdict, note) => {
    const patch = verdict === 'approved' ? { status: 'approved' } : { status: 'draft', review_note: note };
    const saved = await update(plan, patch, actor);
    if (!saved) return saved;
    if (verdict === 'approved') {
      audit(plan, 'development_plan_approved', `Aprobó ${plan.id} v${saved.approved_version || plan.version} · ${plan.title}.`);
      await notifyApproval(saved);
    } else {
      audit(plan, 'development_plan_returned', `Devolvió ${plan.id} · ${plan.title}: ${note}`);
      onNotify?.(`Plan ${plan.id} devuelto con tu nota`);
    }
    return saved;
  };

  const kpis = [
    ['En revisión', stats.in_review, 'text-warn'],
    ['Borradores', stats.draft, 'text-on-surface-variant'],
    ['Aprobados', stats.approved, 'text-ok'],
    ['En curso', stats.in_progress, 'text-info'],
    ['Terminados', stats.done, 'text-ok'],
    ['Total', stats.total, 'text-ink']
  ];

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
        <div className="w-full flex flex-col gap-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-x-3.5 min-w-0">
              <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
                <Icon name="checklist" className="text-[22px]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="text-h2 text-ink break-words">
                    Planes · {scopeId === 'all' ? 'Todos los Proyectos' : activeProject?.shortName || activeProject?.name || scopeId}
                  </h1>
                  <SectionInfoPopover
                    title="Planes de desarrollo"
                    description="Antes de programar, cada cambio tiene un plan con once puntos: problema, resultado, alcance, contexto, criterios, decisión técnica, riesgos, datos y seguridad, pruebas, publicación y preguntas abiertas. El equipo lo prepara y una persona administradora lo aprueba aquí; al aprobarlo se crean sus tareas para agentes, una por cada fase del alcance."
                  />
                  {source === 'local' && (
                    <span className="px-2 py-0.5 rounded bg-warn/10 border border-warn/40 text-warn font-space text-xs">
                      Modo local: sin Supabase, los planes solo viven en este navegador
                    </span>
                  )}
                </div>
                <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                  Nada se programa sin un plan completo y aprobado por una persona.
                </p>
              </div>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  setCreating((v) => !v);
                  setSelectedId(null);
                }}
                className="min-h-[44px] sm:min-h-0 px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <Icon name={creating ? 'close' : 'add'} className="text-[17px]" />
                {creating ? 'Cerrar el plan nuevo' : 'Nuevo plan'}
              </button>
            )}
          </div>

          {isStaff && (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
              {kpis.map(([label, value, tone]) => (
                <div key={label} className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
                  <span className={`text-xs font-mono uppercase tracking-wider ${tone}`}>{label}</span>
                  <div className={`text-lg font-space font-bold ${tone}`}>{value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5 flex flex-col gap-4">
        {!isStaff ? (
          <p className="text-xs font-inter text-on-surface-variant">Los planes de desarrollo solo los ve el equipo de Pathrimonio.</p>
        ) : (
          <>
            {error && (
              <div role="alert" className="rounded border border-error/40 bg-error/5 px-3 py-2 text-xs font-inter text-error">
                {error}
              </div>
            )}

            <VerificationNotice data={repositoryData} />

            {creating && (
              <section className="bg-surface-container-lowest border border-primary/35 rounded-lg p-3 sm:p-4 flex flex-col gap-3">
                <h2 className="font-space text-sm font-semibold text-ink">Nuevo plan</h2>
                <PlanEditor projects={projects} defaultProjectId={scopeId} workspace={workspace} onSave={handleCreate} onClose={() => setCreating(false)} />
              </section>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {PLAN_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={`min-h-[44px] sm:min-h-0 px-2.5 py-1 rounded border font-space text-xs ${
                    filter === f.id
                      ? 'bg-primary/15 border-primary/50 text-primary font-semibold'
                      : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {scopeId === 'all' && projectsWithPlans.length > 1 && (
                <label className="ml-auto flex items-center gap-1.5 text-xs font-space text-on-surface-variant">
                  Proyecto
                  <select
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-xs font-inter text-ink"
                  >
                    <option value="all">Todos</option>
                    {projectsWithPlans.map((id) => (
                      <option key={id} value={id}>
                        {projectLabel(id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,22rem)_1fr] gap-4 items-start">
              {loading && plans.length === 0 ? (
                <p className="text-xs font-inter text-on-surface-variant">Cargando los planes…</p>
              ) : visible.length === 0 ? (
                <div className="rounded-lg border border-dashed border-outline-variant p-6 text-center flex flex-col items-center gap-2">
                  <Icon name="checklist" className="text-[28px] text-on-surface-variant" />
                  <p className="text-xs font-inter text-on-surface-variant">
                    {plans.length === 0 ? 'Aún no hay planes. Crea el primero con «Nuevo plan».' : 'No hay planes con este filtro.'}
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Planes">
                  {visible.map((plan) => (
                    <PlanRow
                      key={plan.id}
                      plan={plan}
                      projectLabel={projectLabel(plan.project_id)}
                      taskCount={(tasksByPlan.get(plan.id) || []).length}
                      verification={verifications.get(plan.id)}
                      selected={plan.id === selectedId}
                      onOpen={(id) => {
                        setSelectedId(id);
                        setCreating(false);
                      }}
                    />
                  ))}
                </ul>
              )}

              {selected ? (
                <PlanDetail
                  key={selected.id}
                  plan={selected}
                  projectLabel={projectLabel(selected.project_id)}
                  projects={projects}
                  workspace={workspace}
                  tasks={tasksByPlan.get(selected.id) || []}
                  verification={verifications.get(selected.id)}
                  taskVerifications={selectedTaskVerifications}
                  difference={selectedDifference}
                  onOpenDifference={onOpenDifference}
                  isStaff={isStaff}
                  isAdmin={isAdmin}
                  actor={actor}
                  onSave={handleSave}
                  onTransition={handleTransition}
                  onDecide={handleDecide}
                  onCreateTasks={handleCreateTasks}
                  onOpenTasks={onOpenTasks}
                  onClose={() => setSelectedId(null)}
                />
              ) : selectedId && !loading ? (
                <p role="status" className="text-xs font-inter text-on-surface-variant">
                  No encuentro el plan {selectedId} en este proyecto. Elige «Todos los Proyectos» o revisa que siga existiendo.
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
