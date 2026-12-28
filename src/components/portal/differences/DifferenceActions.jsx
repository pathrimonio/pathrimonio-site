import React, { useEffect, useRef, useState } from 'react';
import { MIN_REASON_LENGTH, statusLabel } from '../../../lib/verification/differences';

export const fieldClass =
  'w-full min-h-[44px] sm:min-h-0 min-w-0 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-xs font-inter text-ink focus:outline-none focus:border-primary/60';
export const quietButton =
  'min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-primary hover:text-ink disabled:opacity-60';
const primaryButton = 'min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded bg-primary text-amber-on text-xs font-space font-bold disabled:opacity-60';

const TITLES = { accepted: 'Aceptar', corrected: 'Corregir', justified: 'Justificar', link: 'Enlazar a una tarea' };

/** Panel de confirmación: muestra el estado actual y el nuevo antes de cambiar nada. */
function ActionPanel({ action, difference, tasks, onSubmit, onClose }) {
  const [status, setStatus] = useState('');
  const [taskId, setTaskId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const firstRef = useRef(null);
  useEffect(() => firstRef.current?.focus(), []);

  const target = action === 'accepted' ? difference.proposal.status : action === 'corrected' ? status : null;
  const incomplete =
    (action === 'corrected' && !status) ||
    (action === 'link' && !taskId) ||
    (action === 'justified' && reason.trim().length < MIN_REASON_LENGTH);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit({ action, status, reason, taskId });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      aria-label={`${TITLES[action]}: ${difference.title}`}
      className="rounded border border-outline-variant bg-surface-container p-2.5 flex flex-col gap-2 min-w-0"
    >
      {action === 'corrected' && (
        <label className="flex flex-col gap-1">
          <span className="text-xs font-space font-medium text-on-surface-variant">Estado nuevo</span>
          <select ref={firstRef} value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
            <option value="">Elige un estado</option>
            {difference.choices.map((choice) => (
              <option key={choice.status} value={choice.status}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {action === 'link' && (
        <label className="flex flex-col gap-1">
          <span className="text-xs font-space font-medium text-on-surface-variant">Tarea del proyecto</span>
          <select ref={firstRef} value={taskId} onChange={(e) => setTaskId(e.target.value)} className={fieldClass}>
            <option value="">{tasks.length ? 'Elige una tarea' : 'El proyecto no tiene tareas'}</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.id} · {task.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {target && (
        <p className="text-xs font-inter text-ink" role="status">
          Estado actual: <span className="font-semibold">{difference.declaredLabel}</span> → nuevo:{' '}
          <span className="font-semibold">{statusLabel(difference.itemType, target)}</span>
        </p>
      )}
      {action !== 'link' && (
        <label className="flex flex-col gap-1">
          <span className="text-xs font-space font-medium text-on-surface-variant">
            {action === 'justified' ? `Motivo (obligatorio, ${MIN_REASON_LENGTH} caracteres o más)` : 'Motivo (opcional)'}
          </span>
          <textarea ref={['accepted', 'justified'].includes(action) ? firstRef : null} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={fieldClass} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving || incomplete} className={primaryButton}>
          {saving ? 'Guardando…' : `Confirmar: ${TITLES[action].toLowerCase()}`}
        </button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancelar
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
    </form>
  );
}

export default function DifferenceActions({ difference, actions, tasks = [], onSubmit }) {
  const [open, setOpen] = useState(null);
  const triggers = useRef({});
  const close = () => {
    const action = open;
    setOpen(null);
    requestAnimationFrame(() => triggers.current[action]?.focus());
  };

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action}
            ref={(node) => {
              triggers.current[action] = node;
            }}
            type="button"
            aria-expanded={open === action}
            aria-label={`${TITLES[action]}: ${difference.title}`}
            onClick={() => setOpen(open === action ? null : action)}
            className={quietButton}
          >
            {TITLES[action]}
          </button>
        ))}
      </div>
      {open && <ActionPanel key={open} action={open} difference={difference} tasks={tasks} onSubmit={onSubmit} onClose={close} />}
    </div>
  );
}
