import React, { useMemo, useState } from 'react';
import {
  FLOW_KINDS,
  FLOW_STATUSES,
  STEP_TYPES,
  createStep,
  normalizeFlow,
  removeStep,
  validateFlow
} from '../../../lib/flows/flowModel';
import { ChipMultiSelect, Field, ISSUE_STYLE, STEP_STYLE, inputClass, labelClass } from './flowUi';
import Icon from '../../ui/Icon';

function StepEditor({ step, index, steps, options, issues, onChange, onRemove }) {
  const style = STEP_STYLE[step.type];
  const targets = steps.filter((s) => s.id !== step.id);
  const update = (patch) => onChange({ ...step, ...patch });
  const updateEdge = (edgeIndex, patch) =>
    update({ next: step.next.map((edge, i) => (i === edgeIndex ? { ...edge, ...patch } : edge)) });

  return (
    <div className={`rounded-xl border ${issues.length ? 'border-warn/40' : 'border-outline-variant'} bg-surface-container-low p-3 flex flex-col gap-2.5`}>
      <div className="flex items-center gap-2">
        <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${style.className}`}>
          <Icon name={style.icon} className="text-[16px]" />
        </span>
        <span className="font-mono text-xs text-on-surface-variant">#{index + 1}</span>
        <select
          className={`${inputClass} !w-auto`}
          value={step.type}
          onChange={(e) => update({ type: e.target.value, next: e.target.value === 'end' ? [] : step.next })}
        >
          {Object.entries(STEP_TYPES).map(([key, def]) => (
            <option key={key} value={key}>
              {def.label}
            </option>
          ))}
        </select>
        <input
          className={inputClass}
          value={step.label}
          placeholder={STEP_TYPES[step.type].hint}
          onChange={(e) => update({ label: e.target.value })}
        />
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 cursor-pointer shrink-0"
          aria-label="Eliminar paso"
        >
          <Icon name="delete" className="text-[18px]" />
        </button>
      </div>

      {step.type !== 'start' && step.type !== 'end' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Field label="Actor responsable">
            <select className={inputClass} value={step.actorId || ''} onChange={(e) => update({ actorId: e.target.value || null })}>
              <option value="">{step.type === 'system' ? 'El sistema' : 'Sin asignar'}</option>
              {options.actors.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Interfaz donde ocurre">
            <select className={inputClass} value={step.interfaceId || ''} onChange={(e) => update({ interfaceId: e.target.value || null })}>
              <option value="">Ninguna</option>
              {options.interfaces.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tablas que lee o escribe">
            <ChipMultiSelect
              options={options.dataModels}
              value={step.dataModelIds}
              onChange={(dataModelIds) => update({ dataModelIds })}
              placeholder="Añadir tabla…"
              emptyLabel="El proyecto no tiene tablas"
            />
          </Field>
          <Field label="Reglas de negocio que aplica">
            <ChipMultiSelect
              options={options.rules}
              value={step.ruleIds}
              onChange={(ruleIds) => update({ ruleIds })}
              placeholder="Añadir regla…"
              emptyLabel="Aún no hay reglas"
            />
          </Field>
        </div>
      )}

      {step.type !== 'end' && (
        <div className="flex flex-col gap-1.5">
          <span className={labelClass}>{step.type === 'decision' ? 'Salidas (una por condición)' : 'Continúa en'}</span>
          {step.next.map((edge, edgeIndex) => (
            <div key={edgeIndex} className="flex items-center gap-1.5">
              <Icon name="arrow_downward" className="text-[16px] text-on-surface-variant" />
              <select className={inputClass} value={edge.to} onChange={(e) => updateEdge(edgeIndex, { to: e.target.value })}>
                {!targets.some((t) => t.id === edge.to) && <option value={edge.to}>(paso eliminado)</option>}
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{steps.indexOf(t) + 1} · {t.label || STEP_TYPES[t.type].label}
                  </option>
                ))}
              </select>
              <input
                className={`${inputClass} !w-32`}
                value={edge.label}
                placeholder={step.type === 'decision' ? 'Condición' : 'Etiqueta'}
                onChange={(e) => updateEdge(edgeIndex, { label: e.target.value })}
              />
              <button
                type="button"
                onClick={() => update({ next: step.next.filter((_, i) => i !== edgeIndex) })}
                className="p-1 text-on-surface-variant hover:text-error cursor-pointer"
                aria-label="Quitar salida"
              >
                <Icon name="close" className="text-[16px]" />
              </button>
            </div>
          ))}
          {targets.length > 0 && (step.type === 'decision' || step.next.length === 0) && (
            <button
              type="button"
              onClick={() => update({ next: [...step.next, { to: targets[0].id, label: '' }] })}
              className="self-start inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-dashed border-outline-variant text-xs text-on-surface-variant hover:text-ink hover:border-primary cursor-pointer"
            >
              <Icon name="add" className="text-sm" />
              {step.type === 'decision' ? 'Añadir salida' : 'Conectar con un paso'}
            </button>
          )}
        </div>
      )}

      {issues.length > 0 && (
        <ul className="flex flex-col gap-1">
          {issues.map((issue, i) => (
            <li key={i} className={`px-2 py-1 rounded border text-xs ${ISSUE_STYLE[issue.severity]}`}>
              {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Con `proposal` el modal no edita el proceso vigente: arma una versión propuesta para comparar y adoptar después.
export default function FlowEditorModal({ initialFlow, flows, options, modules, onSave, onClose, proposal = null, saving = false }) {
  const [flow, setFlow] = useState(() => normalizeFlow(initialFlow));
  const [changeSummary, setChangeSummary] = useState(proposal?.changeSummary || '');
  const [analysisId, setAnalysisId] = useState(proposal?.analysisId || '');
  const update = (patch) => setFlow((prev) => ({ ...prev, ...patch }));
  const issues = useMemo(() => validateFlow(flow), [flow]);
  const issuesByStep = useMemo(() => {
    const map = new Map();
    issues.filter((i) => i.stepId).forEach((i) => map.set(i.stepId, [...(map.get(i.stepId) || []), i]));
    return map;
  }, [issues]);
  const flowIssues = issues.filter((i) => !i.stepId);
  const businessFlows = flows.filter((f) => f.kind === 'business' && f.projectId === flow.projectId && f.id !== flow.id);

  const updateStep = (updated) => update({ steps: flow.steps.map((s) => (s.id === updated.id ? updated : s)) });

  // Un paso nuevo se inserta antes del Fin y hereda su conexión para que el flujo siga cerrado.
  const addStep = (type) => {
    const step = createStep(type);
    const endIndex = flow.steps.findIndex((s) => s.type === 'end');
    if (endIndex === -1 || type === 'end') {
      update({ steps: [...flow.steps, step] });
      return;
    }
    const endId = flow.steps[endIndex].id;
    step.next = [{ to: endId, label: '' }];
    const steps = flow.steps.map((s) => ({
      ...s,
      next: s.next.map((edge) => (edge.to === endId ? { ...edge, to: step.id } : edge))
    }));
    steps.splice(endIndex, 0, step);
    update({ steps });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!flow.name.trim()) return;
    if (proposal && !changeSummary.trim()) return;
    onSave(flow, proposal ? { changeSummary: changeSummary.trim(), analysisId: analysisId || null } : undefined);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-3xl max-h-[92vh] bg-surface-container border border-outline-variant rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-space text-sm text-ink font-semibold truncate">
              {FLOW_KINDS[flow.kind].label} · <span className="font-mono text-primary">{flow.code}</span>
            </h2>
            <p className="text-xs text-on-surface-variant">
              {proposal
                ? `Propuesta de versión ${proposal.versionNumber}: la vigente no cambia hasta que alguien la adopte.`
                : 'Define los pasos; el diagrama se genera solo.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink cursor-pointer" aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex flex-col gap-4">
          {proposal && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-primary/40 bg-primary/5">
              <Field label="Qué cambia y por qué *" className="sm:col-span-2">
                <textarea
                  className={`${inputClass} min-h-[52px]`}
                  value={changeSummary}
                  required
                  placeholder="Ej. Pedir el proyecto antes de crear la historia, para que no caiga en otro proyecto."
                  onChange={(e) => setChangeSummary(e.target.value)}
                />
              </Field>
              <Field label="Análisis que la origina" className="sm:col-span-2">
                <select className={inputClass} value={analysisId} onChange={(e) => setAnalysisId(e.target.value)}>
                  <option value="">Ninguno</option>
                  {(proposal.analyses || []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.title}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Nombre *" className="sm:col-span-2">
              <input
                className={inputClass}
                value={flow.name}
                required
                autoFocus
                placeholder={flow.kind === 'business' ? 'Ej. Atender pedido de cliente' : 'Ej. Checkout y confirmación de pago'}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
            <Field label="Objetivo" className="sm:col-span-2">
              <textarea className={`${inputClass} min-h-[52px]`} value={flow.objective} onChange={(e) => update({ objective: e.target.value })} />
            </Field>
            <Field label="Evento disparador">
              <input className={inputClass} value={flow.triggerEvent} placeholder="Ej. El cliente envía un pedido" onChange={(e) => update({ triggerEvent: e.target.value })} />
            </Field>
            <Field label="Resultado esperado">
              <input className={inputClass} value={flow.expectedOutcome} placeholder="Ej. Pedido entregado y cobrado" onChange={(e) => update({ expectedOutcome: e.target.value })} />
            </Field>
            <Field label="Módulo">
              <input className={inputClass} list="flow-modules" value={flow.module} onChange={(e) => update({ module: e.target.value })} />
              <datalist id="flow-modules">
                {modules.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <Field label="Estado">
              <select className={inputClass} value={flow.status} onChange={(e) => update({ status: e.target.value })}>
                {Object.entries(FLOW_STATUSES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Dueño del proceso">
              <select className={inputClass} value={flow.ownerActorId || ''} onChange={(e) => update({ ownerActorId: e.target.value || null })}>
                <option value="">Sin dueño</option>
                {options.actors.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            {flow.kind === 'software' ? (
              <Field label="Implementa el proceso de negocio">
                <select className={inputClass} value={flow.implementsFlowId || ''} onChange={(e) => update({ implementsFlowId: e.target.value || null })}>
                  <option value="">Ninguno</option>
                  {businessFlows.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} · {f.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <div />
            )}
            <Field label="Historias de usuario que cubre" className="sm:col-span-2">
              <ChipMultiSelect
                options={options.stories}
                value={flow.linkedStoryIds}
                onChange={(linkedStoryIds) => update({ linkedStoryIds })}
                placeholder="Añadir historia…"
                emptyLabel="El proyecto no tiene historias"
              />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="font-space text-xs text-ink font-semibold">Pasos ({flow.steps.length})</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(STEP_TYPES).map(([type, def]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addStep(type)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs cursor-pointer hover:brightness-125 ${STEP_STYLE[type].className}`}
                >
                  <Icon name="add" className="text-sm" />
                  {def.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {flow.steps.map((step, index) => (
              <StepEditor
                key={step.id}
                step={step}
                index={index}
                steps={flow.steps}
                options={options}
                issues={issuesByStep.get(step.id) || []}
                onChange={updateStep}
                onRemove={() => setFlow((prev) => removeStep(prev, step.id))}
              />
            ))}
          </div>

          {flowIssues.length > 0 && (
            <ul className="flex flex-col gap-1">
              {flowIssues.map((issue, i) => (
                <li key={i} className={`px-2 py-1 rounded border text-xs ${ISSUE_STYLE[issue.severity]}`}>
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="px-5 py-3 border-t border-outline-variant flex items-center justify-between gap-3">
          <span className="text-xs text-on-surface-variant">
            {issues.length === 0 ? 'Flujo consistente.' : `${issues.length} observación(es); puedes guardar y corregir después.`}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:text-ink cursor-pointer">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!flow.name.trim() || saving || (proposal && !changeSummary.trim())}
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              {saving ? 'Guardando…' : proposal ? 'Guardar propuesta' : 'Guardar flujo'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
