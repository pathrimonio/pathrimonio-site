import React, { useState } from 'react';
import { EVIDENCE_STATUSES, QUALITY_GATES, openGates, taskEvidence, taskQualityGates, taskReviewState } from '../../../lib/agentTasks/qualityGates';
import Icon from '../../ui/Icon';

const EVIDENCE_TONE = { passed: 'text-ok', not_applicable: 'text-on-surface-variant', pending: 'text-warn', failed: 'text-error' };

const formatDate = (iso) => (iso ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '');

function GateRow({ id, evidence, closed, confirmed }) {
  const { label, icon, ask, owner } = QUALITY_GATES[id];
  const status = confirmed ? 'Confirmada en la revisión' : evidence && EVIDENCE_STATUSES[evidence.status];
  const tone = confirmed ? 'text-ok' : EVIDENCE_TONE[evidence?.status];
  const waiting = owner === 'person' ? 'La confirma una persona' : closed ? 'Sin evidencia' : 'Se pide al cerrar';
  return (
    <li className="flex gap-2 text-xs font-inter">
      <Icon name={icon} className="text-[15px] text-on-surface-variant mt-0.5 shrink-0" />
      <div className="min-w-0">
        <span className="font-semibold text-ink">{label}</span>{' '}
        <span className={`font-semibold ${status ? tone : closed ? 'text-warn' : 'text-on-surface-variant'}`}>
          · {status || waiting}
        </span>
        <p className="text-on-surface-variant break-words">{evidence?.detail || ask}</p>
      </div>
    </li>
  );
}

function ReviewForm({ task, onReview }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const open = openGates(task);

  const submit = async (verdict) => {
    setSaving(true);
    setError('');
    try {
      await onReview(task, verdict, note);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t border-outline-variant pt-2.5">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-space font-medium text-on-surface-variant">
          {open.length
            ? `Falta comprobar: ${open.map((id) => QUALITY_GATES[id].label).join(', ')}. Di cómo se comprobó, o qué hay que corregir.`
            : 'Nota de revisión (obligatoria si pides cambios)'}
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-ink resize-y focus:outline-none focus:border-primary/60"
        />
      </label>
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          disabled={saving}
          onClick={() => submit('approved')}
          className="px-3 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on text-xs font-space font-bold disabled:opacity-60"
        >
          Aprobar
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => submit('changes_requested')}
          className="px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink disabled:opacity-60"
        >
          Pedir cambios
        </button>
      </div>
    </div>
  );
}

export default function TaskQualityReview({ task, onReview }) {
  const gates = taskQualityGates(task);
  const evidence = new Map(taskEvidence(task).map((row) => [row.gate, row]));
  const history = task.result_details?.review_history || [];
  const confirmed = new Set(task.result_details?.review?.confirmed_gates || []);
  const canReview = taskReviewState(task) === 'pending' && onReview;
  if (!gates.length && !history.length && !canReview) return null;

  return (
    <section aria-label="Calidad" className="rounded border border-outline-variant bg-surface-container-lowest p-2.5 flex flex-col gap-2.5">
      <h3 className="text-xs font-space font-semibold text-ink">Calidad</h3>
      {gates.length > 0 && (
        <ul className="flex flex-col gap-2">
          {gates.map((id) => (
            <GateRow key={id} id={id} evidence={evidence.get(id)} closed={task.status === 'done'} confirmed={confirmed.has(id)} />
          ))}
        </ul>
      )}
      {history.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-outline-variant pt-2.5">
          {history.map((entry) => (
            <li key={`${entry.at}-${entry.verdict}`} className="text-xs font-inter text-on-surface-variant break-words">
              <span className={`font-semibold ${entry.verdict === 'approved' ? 'text-ok' : 'text-warn'}`}>
                {entry.verdict === 'approved' ? 'Aprobada' : 'Cambios pedidos'}
              </span>{' '}
              por {entry.by} · {formatDate(entry.at)}
              {entry.note ? `: ${entry.note}` : ''}
            </li>
          ))}
        </ul>
      )}
      {canReview && <ReviewForm task={task} onReview={onReview} />}
    </section>
  );
}
