import React, { useEffect, useMemo, useState } from 'react';
import PlanEditor from './PlanEditor';
import PlanNarration from './PlanNarration';
import VerificationDetail, { DifferenceLink, VerifiedBadge } from '../verification/Verification';
import { describeEntity, CONTEXT_KINDS, AGENT_TASK_STATUSES } from '../../../lib/agentTasks/agentTaskModel';
import { PLAN_CONTEXT_KEYS, PLAN_POINTS, PLAN_STATUSES, missingPlanPoints } from '../../../lib/plans/planModel';
import {
  VERSION_EVENTS,
  normalizePlanContent,
  planActions,
  planIsEditable,
  planTaskProgress,
  validateReturnNote
} from '../../../lib/plans/planView';
import { activePlanTasks, canCreatePlanTasks, previewPlanTasks } from '../../../lib/plans/planTasks';
import {
  addDevelopmentPlanComment,
  listDevelopmentPlanComments,
  listDevelopmentPlanVersions,
  subscribeDevelopmentPlanComments
} from '../../../services/developmentPlanService';
import Icon from '../../ui/Icon';

export const PLAN_STATUS_STYLES = {
  draft: 'bg-surface-container border-outline-variant text-on-surface-variant',
  in_review: 'bg-warn/10 border-warn/40 text-warn',
  approved: 'bg-ok/10 border-ok/40 text-ok',
  in_progress: 'bg-info/10 border-info/40 text-info',
  done: 'bg-ok/10 border-ok/40 text-ok',
  cancelled: 'bg-surface-container border-outline-variant text-on-surface-variant/80'
};

const buttonQuiet =
  'min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink disabled:opacity-60';
const buttonPrimary =
  'min-h-[44px] sm:min-h-0 px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold disabled:opacity-60';

const formatDateTime = (iso) => {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
};

const RISK_LABELS = { bajo: 'bajo', medio: 'medio', alto: 'alto', critico: 'crítico' };

const CONTEXT_SOURCES = Object.fromEntries(CONTEXT_KINDS.map((kind) => [kind.key, kind]));

function ContentView({ content, workspace }) {
  const plan = normalizePlanContent(content);
  const missing = new Map(missingPlanPoints(content).map((item) => [item.key, item]));
  const text = (value) => (String(value || '').trim() ? value : <span className="text-on-surface-variant/70">Sin completar</span>);
  return (
    <ol className="flex flex-col gap-2.5">
      {PLAN_POINTS.map((point, index) => {
        const section = plan[point.key];
        let body;
        if (point.kind === 'list') {
          const items = section.filter((item) => String(item || '').trim());
          body = items.length ? (
            <ul className="list-disc pl-4 flex flex-col gap-0.5">
              {items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          ) : (
            text('')
          );
        } else if (point.kind === 'questions') {
          body = section.length ? (
            <ul className="flex flex-col gap-1">
              {section.map((item, i) => (
                <li key={i}>
                  <span className="font-semibold">{item.question}</span> — {text(item.answer)}
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-on-surface-variant">Sin preguntas abiertas.</span>
          );
        } else if (point.kind === 'context') {
          const groups = PLAN_CONTEXT_KEYS.map((key) => {
            const kind = CONTEXT_SOURCES[key];
            const ids = new Set((section[key] || []).map(String));
            const items = (workspace[kind.source] || []).filter((item) => ids.has(String(item.id)));
            const unknown = [...ids].filter((id) => !items.some((item) => String(item.id) === id));
            return { kind, items, unknown };
          }).filter((group) => group.items.length || group.unknown.length);
          body = (
            <div className="flex flex-col gap-1">
              {groups.map(({ kind, items, unknown }) => (
                <p key={kind.key}>
                  <span className="font-semibold">{kind.label}:</span>{' '}
                  {[...items.map((item) => describeEntity(kind.source, item).slice(0, 80)), ...unknown].join(' · ')}
                </p>
              ))}
              {String(section.notes || '').trim() && <p>{section.notes}</p>}
              {!groups.length && !String(section.notes || '').trim() && text('')}
            </div>
          );
        } else if (point.key === 'data_security') {
          body = (
            <p>
              {section.not_applicable && <span className="font-semibold">No aplica. </span>}
              {text(section.detail)}
            </p>
          );
        } else {
          body = (
            <dl className="grid grid-cols-1 md:grid-cols-[minmax(0,12rem)_1fr] gap-x-3 gap-y-1">
              {point.fields.map(([field, label]) => (
                <React.Fragment key={field}>
                  <dt className="text-on-surface-variant">{label.charAt(0).toUpperCase() + label.slice(1)}</dt>
                  <dd className="break-words">{text(section[field])}</dd>
                </React.Fragment>
              ))}
            </dl>
          );
        }
        return (
          <li key={point.key} className="rounded border border-outline-variant bg-surface-container-low p-2.5 text-xs font-inter text-ink">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <h3 className="font-space font-semibold">
                {index + 1}. {point.label}
              </h3>
              {missing.has(point.key) && <span className="text-warn">Falta: {missing.get(point.key).detail}</span>}
            </div>
            {body}
          </li>
        );
      })}
    </ol>
  );
}

function PlanHistory({ plan }) {
  const [versions, setVersions] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    listDevelopmentPlanVersions(plan.id)
      .then((rows) => alive && (setVersions(rows), setError('')))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [plan.id, plan.updated_at]);

  return (
    <section aria-labelledby={`history-${plan.id}`} className="flex flex-col gap-2">
      <h3 id={`history-${plan.id}`} className="text-xs font-space font-semibold text-ink">
        Historial de versiones
      </h3>
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
      {!error && versions.length === 0 && (
        <p className="text-xs font-inter text-on-surface-variant">Aún no hay versiones guardadas: la primera se guarda al enviarlo a revisión.</p>
      )}
      {versions.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {[...versions].reverse().map((v) => (
            <li key={v.id} className="text-xs font-inter text-on-surface-variant break-words">
              <span className="font-mono text-ink">v{v.version}</span> ·{' '}
              <span className={`font-semibold ${v.event === 'approved' ? 'text-ok' : v.event === 'returned' ? 'text-warn' : 'text-ink'}`}>
                {VERSION_EVENTS[v.event] || v.event}
              </span>{' '}
              por {v.actor_name || 'sistema'} · {formatDateTime(v.created_at)}
              {v.note ? `: ${v.note}` : ''}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PlanComments({ plan, actor, canComment }) {
  const [comments, setComments] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      listDevelopmentPlanComments(plan.id)
        .then((rows) => alive && (setComments(rows), setLoadError('')))
        .catch((err) => alive && setLoadError(err.message));
    load();
    const stop = subscribeDevelopmentPlanComments(plan.id, load);
    return () => {
      alive = false;
      stop();
    };
  }, [plan.id]);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      const saved = await addDevelopmentPlanComment(plan, body, actor);
      setComments((prev) => (prev.some((c) => c.id === saved.id) ? prev : [...prev, saved]));
      setBody('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-labelledby={`comments-${plan.id}`} className="flex flex-col gap-2">
      <h3 id={`comments-${plan.id}`} className="text-xs font-space font-semibold text-ink">
        Comentarios del equipo
      </h3>
      {loadError && (
        <p role="alert" className="text-xs font-inter text-error">
          {loadError}
        </p>
      )}
      {!loadError && comments.length === 0 && <p className="text-xs font-inter text-on-surface-variant">Aún no hay comentarios.</p>}
      {comments.length > 0 && (
        <ol className="flex flex-col gap-1.5">
          {comments.map((c) => (
            <li key={c.id} className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-2 text-xs font-inter text-ink">
              <p className="text-on-surface-variant">
                <span className="font-semibold text-ink">{c.author_name || 'Equipo'}</span>
                {c.plan_version ? ` · sobre la v${c.plan_version}` : ''} · {formatDateTime(c.created_at)}
              </p>
              <p className="whitespace-pre-wrap break-words mt-0.5">{c.body}</p>
            </li>
          ))}
        </ol>
      )}
      {canComment && (
        <form onSubmit={send} className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-space font-medium text-on-surface-variant">Nuevo comentario</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              maxLength={4000}
              placeholder="Dudas, sugerencias o lo que revisaste. No cambia el plan ni su versión."
              className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-ink resize-y focus:outline-none focus:border-primary/60"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs font-inter text-error">
              No se envió: {error}
            </p>
          )}
          <button type="submit" disabled={sending || !body.trim()} className={`${buttonQuiet} self-start`}>
            {sending ? 'Enviando…' : 'Comentar'}
          </button>
        </form>
      )}
    </section>
  );
}

function PlanTasks({ plan, tasks, verifications, canCreate, onCreateTasks, onOpenTasks }) {
  const progress = planTaskProgress(tasks);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setCreating(true);
    setError('');
    try {
      await onCreateTasks(plan);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <section aria-labelledby={`tasks-${plan.id}`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`tasks-${plan.id}`} className="text-xs font-space font-semibold text-ink">
          Tareas del plan
        </h3>
        {onOpenTasks && (
          <button type="button" onClick={onOpenTasks} className="text-xs font-space text-primary hover:underline min-h-[44px] sm:min-h-0">
            Ir a Tareas para Agentes
          </button>
        )}
      </div>
      {progress.total === 0 ? (
        <p className="text-xs font-inter text-on-surface-variant">
          {['approved', 'in_progress'].includes(plan.status)
            ? 'Este plan está aprobado y no tiene tareas.'
            : 'Las tareas se crean solas al aprobar el plan: una por cada fase del alcance.'}
        </p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div
              role="progressbar"
              aria-label="Avance de las tareas"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress.percent}
              className="flex-1 h-2 rounded bg-surface-container-high overflow-hidden"
            >
              <div className="h-full bg-ok" style={{ width: `${progress.percent}%` }} />
            </div>
            <span className="text-xs font-mono text-ink">
              {progress.done}/{progress.total} completadas
            </span>
          </div>
          <ul className="flex flex-col gap-1">
            {tasks.map((task) => (
              <li key={task.id} className="text-xs font-inter text-ink flex flex-wrap gap-x-2">
                <span className="font-mono text-on-surface-variant">{task.id}</span>
                <span className="font-semibold">Declarado: {AGENT_TASK_STATUSES[task.status] || task.status}</span>
                <VerifiedBadge verification={verifications?.get(task.id)} />
                <span className="break-words min-w-0">{task.title}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {canCreate && canCreatePlanTasks(plan, tasks) && (
        <button type="button" disabled={creating} onClick={create} className={`${buttonPrimary} self-start`}>
          {creating ? 'Creando…' : 'Crear tareas'}
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          No se crearon las tareas: {error}
        </p>
      )}
    </section>
  );
}

function ApprovalTasksPreview({ plan, tasks, workspace }) {
  const existing = activePlanTasks(tasks).length;
  const preview = useMemo(() => (existing ? [] : previewPlanTasks(plan, { workspace })), [plan, workspace, existing]);
  if (existing) {
    return (
      <p className="text-xs font-inter text-on-surface-variant">
        Al aprobar conserva {existing === 1 ? 'la tarea que ya tiene' : `las ${existing} tareas que ya tiene`}; no se crean otras.
      </p>
    );
  }
  return (
    <div className="text-xs font-inter text-ink flex flex-col gap-1">
      <p className="text-on-surface-variant">
        Al aprobar {preview.length === 1 ? 'se crea esta tarea' : `se crean estas ${preview.length} tareas`} para agentes:
      </p>
      <ul className="list-disc pl-4 flex flex-col gap-0.5">
        {preview.map((task) => (
          <li key={task.title} className="break-words">
            {task.title}
            {task.needsConfirmation && <span className="text-warn"> · riesgo {RISK_LABELS[task.risk] || task.risk}: al aprobar lo aceptas</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReviewPanel({ plan, tasks, workspace, actions, onDecide }) {
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const decide = async (verdict) => {
    if (verdict === 'returned') {
      const problem = validateReturnNote(note);
      setNoteError(problem);
      if (problem) return;
    }
    setSaving(true);
    setError('');
    try {
      await onDecide(verdict, note.trim());
      setNote('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Revisión del plan" className="rounded border border-warn/40 bg-warn/5 p-3 flex flex-col gap-2">
      <h3 className="text-xs font-space font-semibold text-ink">Revisión</h3>
      <p className="text-xs font-inter text-on-surface-variant">
        Apruebas la versión {plan.version} tal como se ve aquí. Si hay que cambiar algo, devuélvelo con una nota: quien lo prepara la verá en el historial.
      </p>
      {actions.approve && <ApprovalTasksPreview plan={plan} tasks={tasks} workspace={workspace} />}
      <label className="flex flex-col gap-1">
        <span className="text-xs font-space font-medium text-on-surface-variant">Nota (obligatoria para devolver)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          aria-invalid={Boolean(noteError)}
          aria-describedby={noteError ? `return-note-${plan.id}` : undefined}
          className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-ink resize-y focus:outline-none focus:border-primary/60"
        />
      </label>
      {noteError && (
        <p id={`return-note-${plan.id}`} role="alert" className="text-xs font-inter text-error">
          {noteError}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {actions.approve && (
          <button type="button" disabled={saving || actions.approveBlocked} onClick={() => decide('approved')} className={buttonPrimary}>
            Aprobar versión {plan.version}
          </button>
        )}
        {actions.returnPlan && (
          <button type="button" disabled={saving} onClick={() => decide('returned')} className={buttonQuiet}>
            Devolver con nota
          </button>
        )}
      </div>
    </section>
  );
}

export default function PlanDetail({
  plan,
  projectLabel,
  projects,
  workspace,
  tasks = [],
  verification = null,
  taskVerifications = null,
  difference = null,
  onOpenDifference,
  isStaff,
  isAdmin,
  actor,
  onSave,
  onTransition,
  onDecide,
  onCreateTasks,
  onOpenTasks,
  onClose
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const actions = useMemo(() => planActions(plan, { isStaff, isAdmin, dirty: editing }), [plan, isStaff, isAdmin, editing]);
  const missing = missingPlanPoints(plan.content);
  const canEdit = isStaff && planIsEditable(plan);

  const transition = async (status, message) => {
    setBusy(true);
    setError('');
    try {
      await onTransition(plan, status, message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article aria-labelledby={`plan-title-${plan.id}`} className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3 sm:p-4 flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-1.5 py-0.5 rounded border text-xs font-mono uppercase ${PLAN_STATUS_STYLES[plan.status] || ''}`}>
              Declarado: {PLAN_STATUSES[plan.status] || plan.status}
            </span>
            <VerifiedBadge verification={verification} />
            <h2 id={`plan-title-${plan.id}`} className="text-sm font-space font-semibold text-ink break-words">
              {plan.title}
            </h2>
          </div>
          <p className="text-xs font-mono text-on-surface-variant break-words">
            {plan.id} · {projectLabel} · versión {plan.version} · preparó {plan.created_by_name || 'el equipo'}
            {plan.approved_at ? ` · aprobó ${plan.approved_by_name || 'una persona administradora'} la v${plan.approved_version} el ${formatDateTime(plan.approved_at)}` : ''}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar el plan" className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 text-on-surface-variant hover:text-ink">
          <Icon name="close" className="text-[18px]" />
        </button>
      </header>

      {plan.status === 'draft' && plan.review_note && (
        <p className="rounded border border-warn/40 bg-warn/5 px-3 py-2 text-xs font-inter text-ink">
          <span className="font-semibold">Devuelto con esta nota:</span> {plan.review_note}
        </p>
      )}

      {error && (
        <div role="alert" className="rounded border border-error/40 bg-error/5 px-3 py-2 text-xs font-inter text-error">
          {error}
        </div>
      )}

      {!editing && <PlanNarration plan={plan} projectLabel={projectLabel} workspace={workspace} verification={verification} />}
      <VerificationDetail declared={PLAN_STATUSES[plan.status] || plan.status} verification={verification} />
      <DifferenceLink difference={difference} onOpen={onOpenDifference} />

      {(actions.approve || actions.returnPlan) && !editing && <ReviewPanel plan={plan} tasks={tasks} workspace={workspace} actions={actions} onDecide={(verdict, note) => onDecide(plan, verdict, note)} />}
      {isStaff && !isAdmin && plan.status === 'in_review' && (
        <p className="text-xs font-inter text-on-surface-variant">
          Está esperando la revisión de una persona administradora. Puedes seguir mejorándolo o dejar un comentario abajo.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {canEdit && !editing && (
          <button type="button" onClick={() => setEditing(true)} className={buttonQuiet}>
            Editar
          </button>
        )}
        {actions.submit && !editing && (
          <button
            type="button"
            disabled={busy || actions.submitBlocked}
            onClick={() => transition('in_review', `Plan ${plan.id} enviado a revisión`)}
            className={buttonPrimary}
            aria-describedby={actions.submitBlocked ? `submit-hint-${plan.id}` : undefined}
          >
            Enviar a revisión
          </button>
        )}
        {actions.start && !editing && (
          <button type="button" disabled={busy} onClick={() => transition('in_progress', `Plan ${plan.id} en curso`)} className={buttonQuiet}>
            Marcar en curso
          </button>
        )}
        {actions.finish && !editing && (
          <button type="button" disabled={busy} onClick={() => transition('done', `Plan ${plan.id} terminado`)} className={buttonQuiet}>
            Marcar terminado
          </button>
        )}
        {actions.reopen && !editing && (
          <button type="button" disabled={busy} onClick={() => transition('draft', `Plan ${plan.id} de vuelta a borrador`)} className={buttonQuiet}>
            Volver a borrador
          </button>
        )}
        {actions.cancel && !editing && (
          <button type="button" disabled={busy} onClick={() => transition('cancelled', `Plan ${plan.id} cancelado`)} className={`${buttonQuiet} hover:text-error`}>
            Cancelar plan
          </button>
        )}
      </div>
      {actions.submit && actions.submitBlocked && !editing && (
        <p id={`submit-hint-${plan.id}`} className="text-xs font-inter text-warn -mt-2">
          Para enviarlo a revisión le falta: {missing.map((m) => m.message).join('; ')}.
        </p>
      )}

      {editing ? (
        <PlanEditor
          plan={plan}
          projects={projects}
          workspace={workspace}
          onSave={async (draft) => {
            const saved = await onSave(plan, draft);
            if (saved) setEditing(false);
            return saved;
          }}
          onClose={() => setEditing(false)}
        />
      ) : (
        <ContentView content={plan.content} workspace={workspace} />
      )}

      <PlanComments plan={plan} actor={actor} canComment={isStaff} />
      <PlanTasks plan={plan} tasks={tasks} verifications={taskVerifications} canCreate={isStaff && !editing} onCreateTasks={onCreateTasks} onOpenTasks={onOpenTasks} />
      <PlanHistory plan={plan} />
    </article>
  );
}
