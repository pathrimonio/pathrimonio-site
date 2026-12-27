import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ContextPicker } from '../agentTasks/AgentTaskComposer';
import { CONTEXT_KINDS } from '../../../lib/agentTasks/agentTaskModel';
import { PLAN_CONTEXT_KEYS, PLAN_POINTS, RISK_LEVELS, missingPlanPoints } from '../../../lib/plans/planModel';
import {
  cleanPlanContent,
  clearPlanDraft,
  editWarning,
  normalizePlanContent,
  readPlanDraft,
  writePlanDraft
} from '../../../lib/plans/planView';
import Icon from '../../ui/Icon';

const inputClass =
  'w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-ink placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary/40';
const labelClass = 'text-xs font-space font-medium text-on-surface-variant';

const PLAN_CONTEXT_KINDS = CONTEXT_KINDS.filter((kind) => PLAN_CONTEXT_KEYS.includes(kind.key));

const RISK_LABELS = { bajo: 'Bajo', medio: 'Medio', alto: 'Alto', critico: 'Crítico' };

const PLACEHOLDERS = {
  'problem.statement': 'Ej: Los pedidos se pierden porque cada vendedor los anota en su cuaderno.',
  'problem.affected': 'Ej: Vendedores y el encargado de almacén.',
  'expected_result.statement': 'Ej: Todos los pedidos quedan registrados en el sistema el mismo día.',
  'expected_result.measure': 'Ej: Pedidos registrados sobre pedidos despachados, cada semana.',
  'scope.includes': 'Ej: Registro de pedidos y su lista por estado.',
  'scope.excludes': 'Ej: Facturación y pagos, que van en otro plan.',
  'technical_decision.chosen': 'Ej: Tabla nueva con permisos por rol.',
  'technical_decision.discarded': 'Ej: Guardar los pedidos en una hoja de cálculo compartida.',
  'technical_decision.reason': 'Ej: La hoja no controla quién edita ni deja historial.',
  'risks.summary': 'Ej: Duplicar pedidos al migrar; se revisa con una muestra antes de publicar.',
  'release.deploy': 'Ej: Aplicar la migración y publicar el sitio.',
  'release.rollback': 'Ej: Ejecutar la reversión de la migración y volver al despliegue anterior.'
};

const toLines = (list) => (Array.isArray(list) ? list.join('\n') : '');
const fromLines = (text) => text.split('\n');

function PointStatus({ missing }) {
  if (!missing) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-space text-ok">
        <Icon name="check_circle" className="text-[14px]" />
        Completo
      </span>
    );
  }
  return <span className="text-xs font-inter text-warn">Falta: {missing.detail}</span>;
}

function FieldsPoint({ point, section, onChange }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      {point.fields.map(([field, text]) => {
        const id = `${point.key}.${field}`;
        if (point.key === 'risks' && field === 'level') {
          return (
            <label key={field} className="flex flex-col gap-1">
              <span className={labelClass}>Nivel de riesgo</span>
              <select value={section.level || ''} onChange={(e) => onChange({ ...section, level: e.target.value })} className={inputClass}>
                <option value="">Elige el nivel…</option>
                {RISK_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {RISK_LABELS[level]}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        return (
          <label key={field} className="flex flex-col gap-1">
            <span className={labelClass}>{text.charAt(0).toUpperCase() + text.slice(1)}</span>
            <textarea
              value={section[field] || ''}
              onChange={(e) => onChange({ ...section, [field]: e.target.value })}
              rows={2}
              placeholder={PLACEHOLDERS[id] || ''}
              className={`${inputClass} resize-y`}
            />
          </label>
        );
      })}
    </div>
  );
}

function DataSecurityPoint({ section, onChange }) {
  return (
    <div className="flex flex-col gap-2">
      <label className="inline-flex items-center gap-2 text-xs font-inter text-ink min-h-[44px] sm:min-h-0">
        <input
          type="checkbox"
          checked={Boolean(section.not_applicable)}
          onChange={(e) => onChange({ ...section, not_applicable: e.target.checked })}
          className="h-4 w-4 accent-primary"
        />
        No toca datos, permisos ni datos personales
      </label>
      <label className="flex flex-col gap-1">
        <span className={labelClass}>
          {section.not_applicable ? 'Por qué no aplica' : 'Migraciones, permisos y datos personales'}
        </span>
        <textarea
          value={section.detail || ''}
          onChange={(e) => onChange({ ...section, detail: e.target.value })}
          rows={2}
          placeholder={
            section.not_applicable
              ? 'Ej: No aplica: solo cambia textos de la pantalla, sin tablas ni permisos.'
              : 'Ej: Tabla nueva pedidos con RLS por rol; guarda nombre y teléfono del cliente.'
          }
          className={`${inputClass} resize-y`}
        />
      </label>
    </div>
  );
}

function ListPoint({ point, value, onChange }) {
  const placeholder =
    point.key === 'tests'
      ? 'Ej: Prueba que un vendedor no ve pedidos de otra tienda\nRevisión en móvil a 375 px'
      : 'Ej: Un vendedor registra un pedido en menos de un minuto\nEl encargado ve los pedidos del día por estado';
  return (
    <label className="flex flex-col gap-1">
      <span className={labelClass}>Uno por línea</span>
      <textarea value={toLines(value)} onChange={(e) => onChange(fromLines(e.target.value))} rows={3} placeholder={placeholder} className={`${inputClass} resize-y`} />
    </label>
  );
}

function QuestionsPoint({ value, onChange }) {
  const items = Array.isArray(value) ? value : [];
  const setItem = (index, patch) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <div className="flex flex-col gap-2">
      {items.length === 0 && <p className="text-xs font-inter text-on-surface-variant">Sin preguntas abiertas. Agrega las dudas que haya que resolver antes de aprobar.</p>}
      {items.map((item, index) => (
        <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2 items-start">
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Pregunta {index + 1}</span>
            <input value={item.question || ''} onChange={(e) => setItem(index, { question: e.target.value })} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Respuesta</span>
            <input
              value={item.answer || ''}
              onChange={(e) => setItem(index, { answer: e.target.value })}
              placeholder="Sin responder"
              className={inputClass}
            />
          </label>
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
            aria-label={`Quitar la pregunta ${index + 1}`}
            className="md:mt-5 min-h-[44px] md:min-h-0 px-2 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-error"
          >
            Quitar
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, { question: '', answer: '' }])}
        className="self-start min-h-[44px] sm:min-h-0 px-2.5 py-1 rounded border border-outline-variant text-xs font-space text-primary hover:text-ink inline-flex items-center gap-1"
      >
        <Icon name="add" className="text-[15px]" />
        Agregar pregunta
      </button>
    </div>
  );
}

function ContextPoint({ section, onChange, workspace, projectId }) {
  const contextRefs = Object.fromEntries(PLAN_CONTEXT_KEYS.map((key) => [key, section[key] || []]));
  return (
    <div className="flex flex-col gap-2.5">
      {projectId ? (
        <ContextPicker
          workspace={workspace}
          projectId={projectId}
          contextRefs={contextRefs}
          kinds={PLAN_CONTEXT_KINDS}
          onChange={(next) => onChange({ ...section, ...next })}
        />
      ) : (
        <p className="text-xs font-inter text-on-surface-variant">Elige el proyecto para enlazar sus historias, pantallas, tablas, procesos y reglas.</p>
      )}
      <label className="flex flex-col gap-1">
        <span className={labelClass}>Nota de contexto (o indica que las piezas son nuevas)</span>
        <textarea
          value={section.notes || ''}
          onChange={(e) => onChange({ ...section, notes: e.target.value })}
          rows={2}
          placeholder="Ej: La pantalla de pedidos es nueva; se registrará como interfaz al aprobar el plan."
          className={`${inputClass} resize-y`}
        />
      </label>
    </div>
  );
}

const snapshot = (draft) => JSON.stringify({ projectId: draft.projectId, title: draft.title, content: cleanPlanContent(draft.content) });

export default function PlanEditor({ plan = null, projects = [], defaultProjectId, workspace = {}, onSave, onClose }) {
  const initial = useMemo(
    () => ({
      projectId: plan?.project_id || (defaultProjectId && defaultProjectId !== 'all' ? defaultProjectId : ''),
      title: plan?.title || '',
      content: normalizePlanContent(plan?.content)
    }),
    [plan, defaultProjectId]
  );
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [recovered, setRecovered] = useState(() => {
    const stored = readPlanDraft(plan?.id);
    return stored && snapshot({ ...stored, content: normalizePlanContent(stored.content) }) !== snapshot(initial) ? stored : null;
  });
  const savedSnapshot = useRef(snapshot(initial));
  // Base de la edición: si otra persona guarda mientras escribes, la base sigue siendo la que abriste
  // y la base rechaza el guardado en vez de pisar su cambio.
  const baseUpdatedAt = useRef(plan?.updated_at || null);

  const dirty = snapshot(draft) !== savedSnapshot.current;
  const missing = useMemo(() => missingPlanPoints(cleanPlanContent(draft.content)), [draft.content]);
  const missingByKey = new Map(missing.map((item) => [item.key, item]));
  const warning = editWarning(plan);
  const asksReapproval = plan && ['approved', 'in_progress'].includes(plan.status);

  useEffect(() => {
    if (!dirty) return undefined;
    const timer = setTimeout(() => writePlanDraft(plan?.id, draft), 400);
    return () => clearTimeout(timer);
  }, [draft, dirty, plan?.id]);

  const setContent = (key, value) => setDraft((d) => ({ ...d, content: { ...d.content, [key]: value } }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setTitleError('Ponle un título al plan.');
      return;
    }
    if (!draft.projectId) {
      setTitleError('Elige el proyecto del plan.');
      return;
    }
    setTitleError('');
    setSaving(true);
    setError('');
    try {
      const saved = await onSave({
        projectId: draft.projectId,
        title: draft.title.trim(),
        content: cleanPlanContent(draft.content),
        baseUpdatedAt: baseUpdatedAt.current
      });
      if (saved) {
        baseUpdatedAt.current = saved.updated_at || null;
        clearPlanDraft(plan?.id);
        if (!plan) clearPlanDraft(saved.id);
        savedSnapshot.current = snapshot(draft);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    clearPlanDraft(plan?.id);
    setDraft(initial);
    onClose?.();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" aria-label={plan ? `Editar ${plan.id}` : 'Nuevo plan'}>
      {recovered && (
        <div role="status" className="rounded border border-info/40 bg-info/5 px-3 py-2 flex flex-wrap items-center gap-2 text-xs font-inter text-ink">
          <span className="flex-1 min-w-[12rem]">Tienes cambios sin guardar de este plan en este navegador.</span>
          <button
            type="button"
            onClick={() => {
              setDraft({ ...initial, ...recovered, content: normalizePlanContent(recovered.content) });
              setRecovered(null);
            }}
            className="min-h-[44px] sm:min-h-0 px-2.5 py-1 rounded bg-info/15 border border-info/40 text-xs font-space text-info"
          >
            Recuperarlos
          </button>
          <button
            type="button"
            onClick={() => {
              clearPlanDraft(plan?.id);
              setRecovered(null);
            }}
            className="min-h-[44px] sm:min-h-0 px-2.5 py-1 rounded border border-outline-variant text-xs font-space text-on-surface-variant"
          >
            Descartarlos
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,14rem)_1fr] gap-3">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Proyecto</span>
          <select
            value={draft.projectId}
            disabled={Boolean(plan)}
            onChange={(e) => setDraft((d) => ({ ...d, projectId: e.target.value }))}
            className={`${inputClass} disabled:opacity-70`}
          >
            <option value="">Elige un proyecto…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortName || p.name || p.id}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Título del plan</span>
          <input
            value={draft.title}
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            placeholder="Ej: Registro de pedidos por vendedor"
            className={inputClass}
          />
        </label>
      </div>
      {titleError && (
        <p role="alert" className="text-xs font-inter text-error -mt-2">
          {titleError}
        </p>
      )}

      <div aria-live="polite" className={`rounded border px-3 py-2 text-xs font-inter ${missing.length ? 'border-warn/40 bg-warn/5 text-ink' : 'border-ok/40 bg-ok/5 text-ink'}`}>
        {missing.length
          ? `Le faltan ${missing.length} de ${PLAN_POINTS.length} puntos para poder enviarlo a revisión: ${missing.map((m) => m.label).join(', ')}.`
          : 'Tiene los once puntos completos. Ya se puede enviar a revisión.'}
      </div>

      <ol className="flex flex-col gap-3">
        {PLAN_POINTS.map((point, index) => {
          const section = draft.content[point.key];
          return (
            <li key={point.key}>
              <fieldset className="rounded-lg border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2.5">
                <legend className="px-1 text-xs font-space font-semibold text-ink">
                  {index + 1}. {point.label}
                </legend>
                <PointStatus missing={missingByKey.get(point.key)} />
                {point.key === 'data_security' ? (
                  <DataSecurityPoint section={section} onChange={(v) => setContent(point.key, v)} />
                ) : point.kind === 'context' ? (
                  <ContextPoint section={section} onChange={(v) => setContent(point.key, v)} workspace={workspace} projectId={draft.projectId} />
                ) : point.kind === 'list' ? (
                  <ListPoint point={point} value={section} onChange={(v) => setContent(point.key, v)} />
                ) : point.kind === 'questions' ? (
                  <QuestionsPoint value={section} onChange={(v) => setContent(point.key, v)} />
                ) : (
                  <FieldsPoint point={point} section={section} onChange={(v) => setContent(point.key, v)} />
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>

      {warning && (
        <p className={`rounded border px-3 py-2 text-xs font-inter ${asksReapproval ? 'border-warn/40 bg-warn/5 text-ink' : 'border-outline-variant text-on-surface-variant'}`}>
          {warning}
        </p>
      )}
      {error && (
        <div role="alert" className="rounded border border-error/40 bg-error/5 px-3 py-2 text-xs font-inter text-error">
          No se guardó: {error} Lo que escribiste sigue aquí y en este navegador.
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={dirty ? discard : onClose}
          className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink"
        >
          {dirty ? 'Descartar cambios' : 'Cerrar'}
        </button>
        <button
          type="submit"
          disabled={saving || (plan && !dirty)}
          className="min-h-[44px] sm:min-h-0 px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
        >
          <Icon name="save" className="text-[16px]" />
          {saving ? 'Guardando…' : asksReapproval ? 'Guardar y pedir nueva aprobación' : plan ? 'Guardar cambios' : 'Crear borrador'}
        </button>
      </div>
    </form>
  );
}
