import React, { useMemo, useState } from 'react';
import SectionInfoPopover from '../SectionInfoPopover';
import { RiskLevelBadge } from '../../pathcom/risk/RiskAssessmentCard';
import AgentTaskComposer from './AgentTaskComposer';
import TaskQualityReview from './TaskQualityReview';
import useAgentTasks from './useAgentTasks';
import usePlans from '../plans/usePlans';
import useWorkVerification from '../verification/useWorkVerification';
import VerificationDetail, { DifferenceLink, VerificationNotice, VerifiedBadge } from '../verification/Verification';
import { findDifferences } from '../../../lib/verification/differences';
import { planVerification, taskVerification } from '../../../lib/verification/workStatus';
import { groupTasksByPlan } from '../../../lib/plans/planView';
import {
  AGENT_TARGETS,
  AGENT_TASK_PRIORITIES,
  AGENT_TASK_STATUSES,
  sortAgentTaskQueue,
  summarizeAgentTasks
} from '../../../lib/agentTasks/agentTaskModel';
import { buildApprovalPatch, buildChangeRequestPatch, countPendingReview, taskReviewState } from '../../../lib/agentTasks/qualityGates';
import { taskNarration, taskQueueNarration } from '../../../lib/agentTasks/taskNarration';
import NarrationBrief from '../narration/NarrationBrief';
import { recordSystemAudit } from '../../../services/platformService';
import Icon from '../../ui/Icon';

const STATUS_STYLES = {
  queued: 'bg-warn/10 border-warn/40 text-warn',
  in_progress: 'bg-info/10 border-info/40 text-info',
  done: 'bg-ok/10 border-ok/40 text-ok',
  failed: 'bg-error/10 border-error/40 text-error',
  cancelled: 'bg-surface-container border-outline-variant text-on-surface-variant'
};

const PRIORITY_STYLES = { urgent: 'text-error', high: 'text-warn', normal: 'text-on-surface-variant', low: 'text-on-surface-variant/70' };

const FILTERS = [
  { id: 'open', label: 'Abiertas' },
  { id: 'queued', label: 'En cola' },
  { id: 'in_progress', label: 'En curso' },
  { id: 'review', label: 'Por revisar' },
  { id: 'done', label: 'Completadas' },
  { id: 'closed_bad', label: 'Fallidas o canceladas' },
  { id: 'all', label: 'Todas' }
];

const matchesFilter = (task, filter) =>
  filter === 'all' ||
  (filter === 'review' && taskReviewState(task) === 'pending') ||
  (filter === 'open' && ['queued', 'in_progress'].includes(task.status)) ||
  (filter === 'closed_bad' && ['failed', 'cancelled'].includes(task.status)) ||
  task.status === filter;

const AGENT_PHRASE = 'Toma la siguiente tarea de PATHrimonio';

function formatDateTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

async function copyText(text, label, onNotify) {
  try {
    await navigator.clipboard.writeText(text);
    onNotify?.(`${label} copiado`);
  } catch {
    onNotify?.('No se pudo copiar al portapapeles');
  }
}

function ConnectPanel({ projectId, onNotify }) {
  const projectPhrase = projectId && projectId !== 'all' ? `${AGENT_PHRASE} del proyecto ${projectId}` : AGENT_PHRASE;
  const steps = [
    ['1', 'Configura el MCP pathrimonio-files en Claude Code (mcp/mcp_config.example.json). Desde la v1.4 trae list_agent_tasks, claim_agent_task y complete_agent_task.'],
    ['2', 'Abre Claude Code en el repositorio del proyecto y pídele la tarea con la frase de abajo.'],
    ['3', 'El agente la toma (queda "En curso"), trabaja con su modo de permisos habitual y la cierra con evidencia de cada puerta de calidad.'],
    ['4', 'Queda «Por revisar»: una persona la aprueba o pide cambios, y con cambios vuelve a la cola con tu nota en el prompt.']
  ];
  return (
    <div className="bg-surface-container border border-info/30 rounded-lg p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <Icon name="terminal" className="text-[18px] text-info" />
        <span className="font-space text-xs font-semibold text-ink">Conectar Claude Code a esta cola</span>
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map(([n, text]) => (
          <li key={n} className="flex gap-2 text-xs font-inter text-on-surface-variant">
            <span className="w-4 h-4 shrink-0 rounded-full bg-info/15 text-info text-xs font-mono flex items-center justify-center">{n}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-xs font-mono text-info bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5">{projectPhrase}</code>
        <button
          type="button"
          onClick={() => copyText(projectPhrase, 'Frase', onNotify)}
          className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-space text-info hover:text-ink"
        >
          Copiar frase
        </button>
      </div>
      <p className="text-xs font-inter text-on-surface-variant/80">
        Tu PC solo lee la cola: el sitio nunca ejecuta comandos en tu máquina. Solo Admin y Colaboradores pueden despachar tareas.
      </p>
    </div>
  );
}

function PlanGroup({ group, verification, onOpenPlan, children }) {
  const [open, setOpen] = useState(true);
  const { planId, title, tasks, statusLabel, notice, done, total } = group;
  const listId = `tasks-${planId || 'no-plan'}`;
  const blocked = notice?.blocked && tasks.some((task) => task.status === 'queued');
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-outline-variant pb-2">
        <h2 className="min-w-0 flex-1 basis-60">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={listId} className="w-full flex items-start gap-2 text-left">
            <Icon name={open ? 'expand_more' : 'chevron_right'} className="text-[18px] text-on-surface-variant mt-0.5 shrink-0" />
            <span className="min-w-0 flex flex-col gap-0.5">
              <span className="font-space text-sm font-semibold text-ink break-words">{title}</span>
              <span className="text-xs font-inter text-on-surface-variant">
                {planId
                  ? [statusLabel && `Declarado: plan ${statusLabel.toLowerCase()}`, `${done} de ${total} completadas`].filter(Boolean).join(' · ')
                  : `${tasks.length} ${tasks.length === 1 ? 'tarea' : 'tareas'}`}
              </span>
              {verification && (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-inter text-on-surface-variant">
                  <VerifiedBadge verification={verification} />
                  <span>{verification.summary}</span>
                </span>
              )}
            </span>
          </button>
        </h2>
        {planId && onOpenPlan && (
          <button type="button" onClick={() => onOpenPlan(planId)} aria-label={`Abrir el plan ${title}`} className="ml-[26px] sm:ml-0 py-1 text-xs font-space text-primary hover:underline">
            Abrir plan
          </button>
        )}
      </div>
      {blocked && <p className="text-xs font-inter text-warn">{notice.message}</p>}
      <ul id={listId} hidden={!open} className={open ? 'flex flex-col gap-2' : undefined}>
        {children}
      </ul>
    </section>
  );
}

function TaskRow({ task, projectLabel, planBlocked, verification, repositoryData, difference, onOpenDifference, onLink, onUnlink, onCancel, onRequeue, onReview, onNotify }) {
  const [open, setOpen] = useState(false);
  const files = task.result_files || [];
  const reviewState = taskReviewState(task);
  return (
    <li className="bg-surface-container-low border border-outline-variant rounded-lg">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full p-3 flex items-start gap-2.5 text-left">
        <Icon name={open ? 'expand_more' : 'chevron_right'} className="text-[16px] text-on-surface-variant mt-0.5" />
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-1.5 py-0.5 rounded border text-xs font-mono uppercase ${STATUS_STYLES[task.status] || ''}`}>
              Declarado: {AGENT_TASK_STATUSES[task.status] || task.status}
            </span>
            <VerifiedBadge verification={verification} />
            {reviewState && (
              <span
                className={`px-1.5 py-0.5 rounded border text-xs font-mono uppercase ${
                  reviewState === 'approved' ? 'bg-ok/10 border-ok/40 text-ok' : 'bg-warn/10 border-warn/40 text-warn'
                }`}
              >
                {reviewState === 'approved' ? 'Aprobada' : 'Por revisar'}
              </span>
            )}
            {task.risk_level && <RiskLevelBadge level={task.risk_level} score={task.risk_score} />}
            {planBlocked && task.status === 'queued' && (
              <span className="px-1.5 py-0.5 rounded border text-xs font-mono uppercase bg-warn/10 border-warn/40 text-warn">Plan sin aprobar</span>
            )}
            <span className="font-space text-xs font-semibold text-ink truncate max-w-full">{task.title}</span>
          </div>
          <span className="text-xs font-mono text-on-surface-variant">
            {task.id} · {projectLabel} ·{' '}
            <span className={PRIORITY_STYLES[task.priority] || ''}>{AGENT_TASK_PRIORITIES[task.priority] || task.priority}</span> ·{' '}
            {AGENT_TARGETS[task.target_agent] || task.target_agent} · {task.created_by_name || 'Equipo'} · {formatDateTime(task.created_at)}
            {task.claimed_by ? ` · tomada por ${task.claimed_by}` : ''}
          </span>
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 sm:pl-9 flex flex-col gap-2.5">
          <NarrationBrief narration={taskNarration(task, verification)} groupLabel="Narración de la tarea" />
          <VerificationDetail
            declared={AGENT_TASK_STATUSES[task.status] || task.status}
            verification={verification}
            task={task}
            data={repositoryData}
            onLink={onLink}
            onUnlink={onUnlink}
          />
          <DifferenceLink difference={difference} onOpen={onOpenDifference} />
          {task.result_summary && (
            <div className={`rounded border p-2.5 ${task.status === 'failed' ? 'border-error/30 bg-error/5' : 'border-ok/30 bg-ok/5'}`}>
              <p className="text-xs font-inter text-ink">
                <span className="font-semibold">Resultado ({formatDateTime(task.completed_at)}):</span> {task.result_summary}
              </p>
              {files.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1">
                  {files.map((f) => (
                    <li key={f} className="px-1.5 py-0.5 rounded bg-surface-container-lowest border border-outline-variant text-xs font-mono text-on-surface-variant">
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <TaskQualityReview task={task} onReview={onReview} />
          {task.risk_summary && <p className="text-xs font-inter text-on-surface-variant">Riesgo: {task.risk_summary}</p>}
          <pre className="text-xs font-mono text-ink bg-surface-container-lowest border border-outline-variant rounded p-2.5 max-h-64 overflow-auto whitespace-pre-wrap">
            {task.prompt}
          </pre>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => copyText(task.prompt, 'Prompt', onNotify)}
              className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-space text-primary hover:text-ink"
            >
              Copiar prompt
            </button>
            {task.status === 'queued' && onCancel && (
              <button
                type="button"
                onClick={() => onCancel(task)}
                className="px-2.5 py-1 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-error"
              >
                Cancelar tarea
              </button>
            )}
            {['failed', 'cancelled'].includes(task.status) && onRequeue && (
              <button
                type="button"
                onClick={() => onRequeue(task)}
                className="px-2.5 py-1 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-warn"
              >
                Volver a encolar
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export default function AgentTasksView({
  activeProject,
  activeProjectId,
  projects = [],
  workspace = {},
  currentUser,
  canDispatch = false,
  onOpenPlan,
  onOpenDifference,
  onNotify
}) {
  const scopeId = activeProjectId || 'all';
  const { tasks, loading, error, source, create, cancel, requeue, review } = useAgentTasks(scopeId);
  // Los planes los lee solo el equipo (RLS); sin permiso la cola se ve igual, sin el enlace al plan.
  const { plans } = usePlans(scopeId, { enabled: canDispatch });
  const { data: repositoryData, link, unlink } = useWorkVerification(scopeId, { enabled: canDispatch });
  const [filter, setFilter] = useState('open');
  const [composerOpen, setComposerOpen] = useState(false);
  const [showConnect, setShowConnect] = useState(false);

  const stats = useMemo(() => summarizeAgentTasks(tasks), [tasks]);
  const visible = useMemo(() => sortAgentTaskQueue(tasks.filter((t) => matchesFilter(t, filter))), [tasks, filter]);
  const groups = useMemo(() => groupTasksByPlan(visible, tasks, plans), [visible, tasks, plans]);
  const verifications = useMemo(
    () => new Map(tasks.map((task) => [task.id, taskVerification(task, repositoryData)])),
    [tasks, repositoryData]
  );
  const planVerifications = useMemo(
    () => new Map(plans.map((plan) => [plan.id, planVerification(plan, tasks, repositoryData)])),
    [plans, tasks, repositoryData]
  );
  const differences = useMemo(
    () =>
      new Map(
        (findDifferences({ tasks, plans, data: repositoryData })?.items || []).map((item) => [`${item.itemType}:${item.itemId}`, item])
      ),
    [tasks, plans, repositoryData]
  );
  const projectLabel = (id) => {
    const p = projects.find((x) => String(x.id) === String(id));
    return p?.shortName || p?.name || id;
  };

  const guard = (fn, successMessage) => async (...args) => {
    try {
      const result = await fn(...args);
      if (successMessage) onNotify?.(successMessage(result));
      return result || true;
    } catch (err) {
      onNotify?.(err.message, 7000);
      return null;
    }
  };

  const handleCreate = guard(create, (t) => `Tarea ${t.id} en cola para ${AGENT_TARGETS[t.target_agent] || t.target_agent}`);
  const handleCancel = guard((task) => cancel(task.id), (t) => `Tarea ${t.id} cancelada`);
  const handleRequeue = guard((task) => requeue(task.id), (t) => `Tarea ${t.id} de vuelta en la cola`);

  const handleReview = async (task, verdict, note) => {
    const build = verdict === 'approved' ? buildApprovalPatch : buildChangeRequestPatch;
    const saved = await review(task, build(task, { note, reviewer: currentUser || {} }));
    const summary = verdict === 'approved' ? `Aprobó ${task.id} · ${task.title}.` : `Pidió cambios en ${task.id} · ${task.title}: ${note.trim()}`;
    recordSystemAudit({
      actorEmail: currentUser?.email,
      actorRole: currentUser?.role,
      actionType: verdict === 'approved' ? 'agent_task_approved' : 'agent_task_changes_requested',
      targetId: task.project_id,
      summary,
      metadata: { project_id: task.project_id, task_id: task.id }
    });
    onNotify?.(verdict === 'approved' ? `Tarea ${task.id} aprobada` : `Tarea ${task.id} de vuelta en la cola con tu nota`);
    return saved;
  };

  const kpis = [
    ['En cola', stats.queued, 'text-warn'],
    ['En curso', stats.in_progress, 'text-info'],
    ['Por revisar', countPendingReview(tasks), 'text-warn'],
    ['Completadas', stats.done, 'text-ok'],
    ['Fallidas', stats.failed, 'text-error'],
    ['Total', stats.total, 'text-ink']
  ];

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
        <div className="w-full flex flex-col gap-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-x-3.5 min-w-0">
              <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
                <Icon name="smart_toy" className="text-[22px]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="text-h2 text-ink truncate">
                    Tareas para Agentes · {scopeId === 'all' ? 'Todos los Proyectos' : activeProject?.shortName || activeProject?.name || scopeId}
                  </h1>
                  <SectionInfoPopover
                    title="Tareas para Agentes"
                    description="Despacha instrucciones con contexto SDD (historias, interfaces, tablas, procesos y reglas) a tus agentes de desarrollo. Cada tarea lleva su riesgo evaluado; los agentes la toman desde el MCP pathrimonio-files, la cierran con evidencia de calidad y una persona la aprueba."
                  />
                  {source === 'local' && (
                    <span className="px-2 py-0.5 rounded bg-warn/10 border border-warn/40 text-warn font-space text-xs">
                      Modo local: sin Supabase, los agentes no ven esta cola
                    </span>
                  )}
                </div>
                <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                  Del plan al código: escribe la tarea aquí y tu agente en Claude Code la ejecuta en el repositorio.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowConnect((v) => !v)}
                aria-expanded={showConnect}
                className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-on-surface flex items-center gap-1.5"
              >
                <Icon name="terminal" className="text-[16px] text-info" />
                Conectar Claude Code
              </button>
              {canDispatch && (
                <button
                  type="button"
                  onClick={() => setComposerOpen((v) => !v)}
                  className="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Icon name={composerOpen ? 'close' : 'add_task'} className="text-[17px]" />
                  {composerOpen ? 'Cerrar formulario' : 'Nueva tarea'}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
            {kpis.map(([label, value, tone]) => (
              <div key={label} className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
                <span className={`text-xs font-mono uppercase tracking-wider ${tone}`}>{label}</span>
                <div className={`text-lg font-space font-bold ${tone}`}>{value}</div>
              </div>
            ))}
          </div>

          {showConnect && <ConnectPanel projectId={scopeId} onNotify={onNotify} />}
        </div>
      </section>

      <div className="w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5 flex flex-col gap-4">
        {composerOpen && canDispatch && (
          <AgentTaskComposer
            projects={projects}
            defaultProjectId={scopeId}
            workspace={workspace}
            currentUser={currentUser}
            onCreate={handleCreate}
            onClose={() => setComposerOpen(false)}
          />
        )}

        {error && (
          <div role="alert" className="rounded border border-error/40 bg-error/5 px-3 py-2 text-xs font-inter text-error">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`px-2.5 py-1 rounded border font-space text-xs ${
                filter === f.id ? 'bg-primary/15 border-primary/50 text-primary font-semibold' : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <VerificationNotice data={repositoryData} />

        {loading && tasks.length === 0 ? (
          <p className="text-xs font-inter text-on-surface-variant">Cargando la cola…</p>
        ) : visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-outline-variant p-6 text-center flex flex-col items-center gap-2">
            <Icon name="inventory_2" className="text-[28px] text-on-surface-variant" />
            <p className="text-xs font-inter text-on-surface-variant">
              {tasks.length === 0
                ? canDispatch
                  ? 'Aún no hay tareas. Crea la primera con «Nueva tarea» y pídesela a tu agente.'
                  : 'Aún no hay tareas despachadas.'
                : 'No hay tareas con este filtro.'}
            </p>
          </div>
        ) : (
          <>
            <NarrationBrief narration={taskQueueNarration(tasks, visible, projectLabel, groups, (task) => verifications.get(task.id))} groupLabel="Narración de la cola" fullLabel="Narrar tareas" />
            <div className="flex flex-col gap-6">
              {groups.map((group) => (
                <PlanGroup key={group.planId || 'no-plan'} group={group} verification={planVerifications.get(group.planId)} onOpenPlan={onOpenPlan}>
                  {group.tasks.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      projectLabel={projectLabel(task.project_id)}
                      planBlocked={Boolean(group.notice?.blocked)}
                      verification={verifications.get(task.id)}
                      repositoryData={repositoryData}
                      difference={differences.get(`task:${task.id}`)}
                      onOpenDifference={onOpenDifference}
                      onLink={canDispatch ? link : null}
                      onUnlink={canDispatch ? unlink : null}
                      onCancel={canDispatch ? handleCancel : null}
                      onRequeue={canDispatch ? handleRequeue : null}
                      onReview={canDispatch ? handleReview : null}
                      onNotify={onNotify}
                    />
                  ))}
                </PlanGroup>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
