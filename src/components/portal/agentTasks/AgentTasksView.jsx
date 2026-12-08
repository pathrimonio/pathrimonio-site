import React, { useMemo, useState } from 'react';
import SectionInfoPopover from '../SectionInfoPopover';
import { RiskLevelBadge } from '../../pathcom/risk/RiskAssessmentCard';
import AgentTaskComposer from './AgentTaskComposer';
import useAgentTasks from './useAgentTasks';
import {
  AGENT_TARGETS,
  AGENT_TASK_PRIORITIES,
  AGENT_TASK_STATUSES,
  sortAgentTaskQueue,
  summarizeAgentTasks
} from '../../../lib/agentTasks/agentTaskModel';

const STATUS_STYLES = {
  queued: 'bg-amber-500/10 border-amber-500/40 text-amber-300',
  in_progress: 'bg-sky-500/10 border-sky-500/40 text-sky-300',
  done: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300',
  failed: 'bg-rose-500/10 border-rose-500/40 text-rose-300',
  cancelled: 'bg-surface-container border-outline-variant text-on-surface-variant'
};

const PRIORITY_STYLES = { urgent: 'text-rose-300', high: 'text-amber-300', normal: 'text-on-surface-variant', low: 'text-on-surface-variant/70' };

const FILTERS = [
  { id: 'open', label: 'Abiertas' },
  { id: 'queued', label: 'En cola' },
  { id: 'in_progress', label: 'En curso' },
  { id: 'done', label: 'Completadas' },
  { id: 'closed_bad', label: 'Fallidas o canceladas' },
  { id: 'all', label: 'Todas' }
];

const matchesFilter = (task, filter) =>
  filter === 'all' ||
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
    ['3', 'El agente la toma (queda "En curso"), trabaja con su modo de permisos habitual y la cierra con resumen y archivos: aquí lo ves al instante.']
  ];
  return (
    <div className="bg-surface-container border border-cyan-500/30 rounded-lg p-3.5 flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <span className="material-symbols-outlined text-[18px] text-cyan-400">terminal</span>
        <span className="font-space text-xs font-semibold text-white">Conectar Claude Code a esta cola</span>
      </div>
      <ol className="flex flex-col gap-1.5">
        {steps.map(([n, text]) => (
          <li key={n} className="flex gap-2 text-[11px] font-inter text-on-surface-variant">
            <span className="w-4 h-4 shrink-0 rounded-full bg-cyan-500/15 text-cyan-300 text-[10px] font-mono flex items-center justify-center">{n}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-2 flex-wrap">
        <code className="text-[11px] font-mono text-cyan-200 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5">{projectPhrase}</code>
        <button
          type="button"
          onClick={() => copyText(projectPhrase, 'Frase', onNotify)}
          className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-[11px] font-space text-cyan-300 hover:text-white"
        >
          Copiar frase
        </button>
      </div>
      <p className="text-[10px] font-inter text-on-surface-variant/80">
        Tu PC solo lee la cola: el sitio nunca ejecuta comandos en tu máquina. Solo Admin y Colaboradores pueden despachar tareas.
      </p>
    </div>
  );
}

function TaskRow({ task, projectLabel, onCancel, onRequeue, onNotify }) {
  const [open, setOpen] = useState(false);
  const files = task.result_files || [];
  return (
    <li className="bg-surface-container-low border border-outline-variant rounded-lg">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="w-full p-3 flex items-start gap-2.5 text-left">
        <span className="material-symbols-outlined text-[16px] text-on-surface-variant mt-0.5">{open ? 'expand_more' : 'chevron_right'}</span>
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${STATUS_STYLES[task.status] || ''}`}>
              {AGENT_TASK_STATUSES[task.status] || task.status}
            </span>
            {task.risk_level && <RiskLevelBadge level={task.risk_level} score={task.risk_score} />}
            <span className="font-space text-xs font-semibold text-white truncate">{task.title}</span>
          </div>
          <span className="text-[10px] font-mono text-on-surface-variant">
            {task.id} · {projectLabel} ·{' '}
            <span className={PRIORITY_STYLES[task.priority] || ''}>{AGENT_TASK_PRIORITIES[task.priority] || task.priority}</span> ·{' '}
            {AGENT_TARGETS[task.target_agent] || task.target_agent} · {task.created_by_name || 'Equipo'} · {formatDateTime(task.created_at)}
            {task.claimed_by ? ` · tomada por ${task.claimed_by}` : ''}
          </span>
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 pl-9 flex flex-col gap-2.5">
          {task.result_summary && (
            <div className={`rounded border p-2.5 ${task.status === 'failed' ? 'border-rose-500/30 bg-rose-500/5' : 'border-emerald-500/30 bg-emerald-500/5'}`}>
              <p className="text-[11px] font-inter text-white">
                <span className="font-semibold">Resultado ({formatDateTime(task.completed_at)}):</span> {task.result_summary}
              </p>
              {files.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1">
                  {files.map((f) => (
                    <li key={f} className="px-1.5 py-0.5 rounded bg-surface-container-lowest border border-outline-variant text-[10px] font-mono text-on-surface-variant">
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {task.risk_summary && <p className="text-[11px] font-inter text-on-surface-variant">Riesgo: {task.risk_summary}</p>}
          <pre className="text-[11px] font-mono text-slate-300 bg-surface-container-lowest border border-outline-variant rounded p-2.5 max-h-64 overflow-auto whitespace-pre-wrap">
            {task.prompt}
          </pre>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => copyText(task.prompt, 'Prompt', onNotify)}
              className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-[11px] font-space text-primary hover:text-white"
            >
              Copiar prompt
            </button>
            {task.status === 'queued' && onCancel && (
              <button
                type="button"
                onClick={() => onCancel(task)}
                className="px-2.5 py-1 rounded border border-outline-variant text-[11px] font-space text-on-surface-variant hover:text-rose-300"
              >
                Cancelar tarea
              </button>
            )}
            {['failed', 'cancelled'].includes(task.status) && onRequeue && (
              <button
                type="button"
                onClick={() => onRequeue(task)}
                className="px-2.5 py-1 rounded border border-outline-variant text-[11px] font-space text-on-surface-variant hover:text-amber-300"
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

export default function AgentTasksView({ activeProject, activeProjectId, projects = [], workspace = {}, currentUser, canDispatch = false, onNotify }) {
  const scopeId = activeProjectId || 'all';
  const { tasks, loading, error, source, create, cancel, requeue } = useAgentTasks(scopeId);
  const [filter, setFilter] = useState('open');
  const [composerOpen, setComposerOpen] = useState(false);
  const [showConnect, setShowConnect] = useState(false);

  const stats = useMemo(() => summarizeAgentTasks(tasks), [tasks]);
  const visible = useMemo(() => sortAgentTaskQueue(tasks.filter((t) => matchesFilter(t, filter))), [tasks, filter]);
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

  const kpis = [
    ['En cola', stats.queued, 'text-amber-300'],
    ['En curso', stats.in_progress, 'text-sky-300'],
    ['Completadas', stats.done, 'text-emerald-300'],
    ['Fallidas', stats.failed, 'text-rose-300'],
    ['Total', stats.total, 'text-white']
  ];

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
        <div className="w-full flex flex-col gap-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-x-3.5 min-w-0">
              <div className="w-10 h-10 rounded bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0">
                <span className="material-symbols-outlined text-[22px]">smart_toy</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="font-space text-base sm:text-lg text-white font-semibold tracking-tight truncate">
                    Tareas para Agentes · {scopeId === 'all' ? 'Todos los Proyectos' : activeProject?.shortName || activeProject?.name || scopeId}
                  </h1>
                  <SectionInfoPopover
                    title="Tareas para Agentes"
                    description="Despacha instrucciones con contexto SDD (historias, interfaces, tablas, procesos y reglas) a tus agentes de desarrollo. Cada tarea lleva su riesgo evaluado; los agentes la toman desde el MCP pathrimonio-files y la cierran con su resultado."
                  />
                  {source === 'local' && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/40 text-amber-300 font-space text-[10px]">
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
                <span className="material-symbols-outlined text-[16px] text-cyan-400">terminal</span>
                Conectar Claude Code
              </button>
              {canDispatch && (
                <button
                  type="button"
                  onClick={() => setComposerOpen((v) => !v)}
                  className="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-surface-container-lowest font-space text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <span className="material-symbols-outlined text-[17px]">{composerOpen ? 'close' : 'add_task'}</span>
                  {composerOpen ? 'Cerrar formulario' : 'Nueva tarea'}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {kpis.map(([label, value, tone]) => (
              <div key={label} className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
                <span className={`text-[10px] font-mono uppercase tracking-wider ${tone}`}>{label}</span>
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
          <div role="alert" className="rounded border border-rose-500/40 bg-rose-500/5 px-3 py-2 text-xs font-inter text-rose-200">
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
              className={`px-2.5 py-1 rounded border font-space text-[11px] ${
                filter === f.id ? 'bg-primary/15 border-primary/50 text-primary font-semibold' : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading && tasks.length === 0 ? (
          <p className="text-xs font-inter text-on-surface-variant">Cargando la cola…</p>
        ) : visible.length === 0 ? (
          <div className="rounded-lg border border-dashed border-outline-variant p-6 text-center flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[28px] text-on-surface-variant">inventory_2</span>
            <p className="text-xs font-inter text-on-surface-variant">
              {tasks.length === 0
                ? canDispatch
                  ? 'Aún no hay tareas. Crea la primera con «Nueva tarea» y pídesela a tu agente.'
                  : 'Aún no hay tareas despachadas.'
                : 'No hay tareas con este filtro.'}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {visible.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                projectLabel={projectLabel(task.project_id)}
                onCancel={canDispatch ? handleCancel : null}
                onRequeue={canDispatch ? handleRequeue : null}
                onNotify={onNotify}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
