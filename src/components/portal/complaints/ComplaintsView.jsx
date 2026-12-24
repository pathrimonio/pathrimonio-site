import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import SectionInfoPopover from '../SectionInfoPopover';
import Icon from '../../ui/Icon';
import {
  COMPLAINT_RESPONSE_BUSINESS_DAYS,
  COMPLAINT_STATUSES,
  DUE_SOON_BUSINESS_DAYS,
  PERU_HOLIDAYS,
  complaintUrgency,
  describeRemaining,
  limaDateKey,
  sortComplaintsByUrgency,
  summarizeComplaints
} from '../../../lib/complaints/complaintDeadline';
import { RESPONSE_MAX_LENGTH, buildComplaintResponsePatch } from '../../../lib/complaints/complaintResponse';
import { fetchComplaintDetail, fetchComplaintSummaries, saveComplaintResponse } from '../../../services/complaintsService';

const URGENCY_TONE = {
  overdue: 'text-error',
  due_soon: 'text-warn',
  on_time: 'text-ink-2',
  answered: 'text-ok'
};

const STATUS_LABEL = Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s.id, s.label]));

function formatDate(value) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' }).format(
      new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00-05:00` : value)
    );
  } catch {
    return String(value);
  }
}

function urgencyText(urgency) {
  if (urgency.level === 'answered') return 'Respondida';
  return describeRemaining(urgency.remaining);
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="text-ui text-ink break-words whitespace-pre-wrap">{children || '—'}</dd>
    </div>
  );
}

function ComplaintRow({ complaint, selected, onSelect }) {
  const { urgency } = complaint;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(complaint.complaint_code)}
        aria-current={selected ? 'true' : undefined}
        className={`w-full text-left rounded-[4px] border px-3 py-2.5 flex flex-col gap-1 transition-colors ${
          selected ? 'border-amber bg-raised' : 'border-rule hover:border-rule-strong bg-card'
        }`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-mono text-code text-ink truncate">{complaint.complaint_code}</span>
          <span className={`text-caption font-semibold shrink-0 tabular-nums ${URGENCY_TONE[urgency.level]}`}>
            {urgencyText(urgency)}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-ink-2">
          <span>{complaint.record_type}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDate(complaint.created_at)}</span>
          <span aria-hidden="true">·</span>
          <span>{STATUS_LABEL[complaint.status] || complaint.status}</span>
        </span>
      </button>
    </li>
  );
}

function ResponseForm({ complaint, currentUser, onSaved, onNotify }) {
  const todayKey = limaDateKey(new Date());
  const [status, setStatus] = useState(complaint.status === 'respondido' ? 'respondido' : 'en_revision');
  const [responseText, setResponseText] = useState(complaint.response_text || '');
  const [respondedOn, setRespondedOn] = useState(limaDateKey(complaint.responded_at) || todayKey);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const { patch, error: validationError } = buildComplaintResponsePatch({
      status,
      responseText,
      respondedOn,
      createdAt: complaint.created_at
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await saveComplaintResponse(complaint.complaint_code, patch, currentUser);
      onSaved(saved);
      onNotify?.(status === 'respondido' ? `Respuesta de ${saved.complaint_code} registrada.` : `${saved.complaint_code} quedó en revisión.`);
    } catch (err) {
      setError(err?.message || 'No se pudo guardar la respuesta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-rule pt-4" noValidate>
      <h4 className="text-h3 font-semibold text-ink">Registrar la respuesta</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-ink-2">Estado</span>
          <select className="field select-chevron" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="en_revision">En revisión</option>
            <option value="respondido">Respondido</option>
          </select>
        </label>
        {status === 'respondido' && (
          <label className="flex flex-col gap-1">
            <span className="text-caption text-ink-2">Fecha en que se respondió</span>
            <input
              type="date"
              className="field"
              value={respondedOn}
              min={limaDateKey(complaint.created_at) || undefined}
              max={todayKey}
              onChange={(e) => setRespondedOn(e.target.value)}
            />
          </label>
        )}
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-ink-2">
          {status === 'respondido' ? 'Respuesta dada al consumidor' : 'Notas de la revisión (opcional)'}
        </span>
        <textarea
          className="field"
          rows={5}
          maxLength={RESPONSE_MAX_LENGTH}
          value={responseText}
          onChange={(e) => setResponseText(e.target.value)}
          aria-invalid={error ? 'true' : undefined}
        />
        <span className="text-caption text-muted tabular-nums self-end">{responseText.length}/{RESPONSE_MAX_LENGTH}</span>
      </label>
      {error && <p role="alert" className="text-caption text-error">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" className="btn-accent min-h-[40px] px-4 text-ui" disabled={saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

function ComplaintDetail({ code, currentUser, onBack, onSaved, onNotify }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setDetail(null);
    setError(null);
    fetchComplaintDetail(code)
      .then((row) => active && setDetail(row))
      .catch((err) => active && setError(err?.message || 'No se pudo abrir la hoja.'));
    return () => {
      active = false;
    };
  }, [code]);

  const urgency = detail ? complaintUrgency(detail) : null;

  return (
    <section aria-label={`Hoja ${code}`} className="card-minimal p-4 flex flex-col gap-4 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="btn-ghost lg:hidden -ml-2 mb-1 min-h-[36px] px-2 text-ui">
            <ArrowLeft size={16} aria-hidden="true" /> Volver a la lista
          </button>
          <h3 className="font-mono text-code text-ink">{code}</h3>
          {detail && (
            <p className="text-caption text-ink-2 mt-0.5">
              {detail.record_type} · presentada el {formatDate(detail.created_at)} · {STATUS_LABEL[detail.status] || detail.status}
            </p>
          )}
        </div>
        {urgency && (
          <div className="text-right shrink-0">
            <p className={`text-ui font-semibold tabular-nums ${URGENCY_TONE[urgency.level]}`}>{urgencyText(urgency)}</p>
            <p className="text-caption text-muted">Vence el {formatDate(urgency.dueDate)}</p>
          </div>
        )}
      </div>

      {error && <p role="alert" className="text-ui text-error">{error}</p>}
      {!detail && !error && <p className="text-ui text-muted">Abriendo la hoja…</p>}

      {detail && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Consumidor">{detail.consumer_name}</Field>
            <Field label="Documento">{[detail.document_type, detail.document_number].filter(Boolean).join(' ')}</Field>
            <Field label="Correo">{detail.email}</Field>
            <Field label="Teléfono">{detail.phone}</Field>
            <Field label="Dirección">{detail.address}</Field>
            {detail.is_minor && <Field label="Menor de edad, representado por">{detail.guardian_name}</Field>}
            <Field label="Servicio">{detail.service_type}</Field>
            <Field label="Monto reclamado">{detail.claimed_amount}</Field>
          </dl>
          <dl className="flex flex-col gap-3">
            <Field label="Descripción del servicio">{detail.service_description}</Field>
            <Field label={detail.record_type === 'Queja' ? 'Detalle de la queja' : 'Detalle del reclamo'}>{detail.detail}</Field>
            <Field label="Pedido del consumidor">{detail.consumer_request}</Field>
          </dl>

          {detail.status === 'respondido' && (
            <div className="rounded-[4px] border border-rule bg-raised px-3 py-2.5 flex flex-col gap-1">
              <p className="text-caption text-ink-2">
                Respondida el {formatDate(detail.responded_at)}
                {detail.responded_by_email ? ` por ${detail.responded_by_email}` : ''}
              </p>
              <p className="text-ui text-ink whitespace-pre-wrap break-words">{detail.response_text}</p>
            </div>
          )}

          <ResponseForm
            key={`${detail.complaint_code}-${detail.status}-${detail.responded_at || ''}`}
            complaint={detail}
            currentUser={currentUser}
            onNotify={onNotify}
            onSaved={(saved) => {
              setDetail(saved);
              onSaved(saved);
            }}
          />
        </>
      )}
    </section>
  );
}

export default function ComplaintsView({ currentUser, onNotify, onSummaryChange }) {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedCode, setSelectedCode] = useState(null);
  const [showAnswered, setShowAnswered] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { complaints: rows, error } = await fetchComplaintSummaries();
    setComplaints(rows);
    setLoadError(error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sorted = useMemo(() => sortComplaintsByUrgency(complaints), [complaints]);
  const summary = useMemo(() => summarizeComplaints(complaints), [complaints]);
  const answeredCount = sorted.length - summary.pending;
  const visible = showAnswered ? sorted : sorted.filter((c) => c.urgency.level !== 'answered');

  useEffect(() => {
    if (!loading && !loadError) onSummaryChange?.(summary);
  }, [loading, loadError, summary, onSummaryChange]);

  const handleSaved = (saved) => {
    setComplaints((prev) =>
      prev.map((c) =>
        c.complaint_code === saved.complaint_code ? { ...c, status: saved.status, responded_at: saved.responded_at } : c
      )
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h2 font-bold text-ink flex items-center gap-2">
            <Icon name="gavel" className="text-[22px] text-ink-2" />
            Reclamos
            <SectionInfoPopover
              title="Libro de Reclamaciones"
              description={`Cada hoja tiene ${COMPLAINT_RESPONSE_BUSINESS_DAYS} días hábiles de plazo, contados de lunes a viernes en hora de Perú desde el día siguiente a su presentación.${PERU_HOLIDAYS.length ? '' : ' La lista de feriados aún no está cargada, así que el plazo solo salta fines de semana.'}`}
            />
          </h2>
          <p className="text-caption text-ink-2 mt-1">
            {summary.pending === 0
              ? 'No hay hojas sin responder.'
              : `${summary.pending} sin responder${summary.overdue ? `, ${summary.overdue} vencidas` : ''}${summary.dueSoon ? `, ${summary.dueSoon} vencen en ${DUE_SOON_BUSINESS_DAYS} días hábiles o menos` : ''}.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {answeredCount > 0 && (
            <button type="button" onClick={() => setShowAnswered((v) => !v)} className="btn-secondary-ghost min-h-[36px] px-3 text-ui">
              {showAnswered ? 'Ocultar respondidas' : `Ver respondidas (${answeredCount})`}
            </button>
          )}
          <button type="button" onClick={load} className="btn-ghost min-h-[36px] px-2" aria-label="Actualizar la lista" title="Actualizar la lista">
            <RefreshCw size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-ui text-error">No se pudo leer el Libro de Reclamaciones: {loadError}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(260px,360px)_1fr] items-start">
        <div className={selectedCode ? 'hidden lg:block' : ''}>
          {loading ? (
            <p className="text-ui text-muted">Cargando hojas…</p>
          ) : visible.length === 0 ? (
            <p className="text-ui text-ink-2 card-minimal p-4">
              {sorted.length === 0 ? 'Todavía no llega ninguna hoja.' : 'Todas las hojas están respondidas.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Hojas del Libro de Reclamaciones">
              {visible.map((complaint) => (
                <ComplaintRow
                  key={complaint.complaint_code}
                  complaint={complaint}
                  selected={complaint.complaint_code === selectedCode}
                  onSelect={setSelectedCode}
                />
              ))}
            </ul>
          )}
        </div>
        {selectedCode ? (
          <ComplaintDetail
            code={selectedCode}
            currentUser={currentUser}
            onBack={() => setSelectedCode(null)}
            onSaved={handleSaved}
            onNotify={onNotify}
          />
        ) : (
          <p className="hidden lg:block text-ui text-muted card-minimal p-4">Elige una hoja para ver su contenido y registrar la respuesta.</p>
        )}
      </div>
    </div>
  );
}
