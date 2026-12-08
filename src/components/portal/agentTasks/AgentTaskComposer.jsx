import React, { useMemo, useState } from 'react';
import RiskAssessmentCard from '../../pathcom/risk/RiskAssessmentCard';
import RiskConfirmDialog from '../../pathcom/risk/RiskConfirmDialog';
import {
  AGENT_TARGETS,
  AGENT_TASK_PRIORITIES,
  CONTEXT_KINDS,
  assessAgentTaskRisk,
  buildAgentTaskPrompt,
  buildAgentTaskRecord,
  describeEntity,
  parseCriteria,
  validateAgentTaskDraft
} from '../../../lib/agentTasks/agentTaskModel';

const EMPTY_DRAFT = { title: '', instructions: '', criteriaText: '', priority: 'normal', targetAgent: 'claude-code', contextRefs: {} };

const inputClass =
  'w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-white placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary/60';
const labelClass = 'text-[11px] font-space font-medium text-on-surface-variant';

const inProject = (projectId) => (item) => !item.projectId || String(item.projectId) === String(projectId);

function ContextPicker({ workspace, projectId, contextRefs, onChange }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {CONTEXT_KINDS.map(({ key, label, source }) => {
        const options = (workspace[source] || []).filter(inProject(projectId));
        const selected = new Set((contextRefs[key] || []).map(String));
        const toggle = (id, on) => {
          const next = on ? [...selected, String(id)] : [...selected].filter((x) => x !== String(id));
          onChange({ ...contextRefs, [key]: next });
        };
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <select
              aria-label={`Agregar ${label.toLowerCase()} al contexto`}
              value=""
              disabled={options.length === 0}
              onChange={(e) => e.target.value && toggle(e.target.value, true)}
              className={`${inputClass} disabled:opacity-50`}
            >
              <option value="">
                {options.length ? `+ ${label} (${options.length})` : `${label}: sin registros en el proyecto`}
              </option>
              {options
                .filter((item) => !selected.has(String(item.id)))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {describeEntity(source, item).slice(0, 90)}
                  </option>
                ))}
            </select>
            {selected.size > 0 && (
              <div className="flex flex-wrap gap-1">
                {options
                  .filter((item) => selected.has(String(item.id)))
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggle(item.id, false)}
                      title="Quitar del contexto"
                      className="max-w-full inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 border border-primary/30 text-[10px] font-mono text-primary hover:bg-primary/20"
                    >
                      <span className="truncate">{describeEntity(source, item).slice(0, 48)}</span>
                      <span className="material-symbols-outlined text-[12px]">close</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function AgentTaskComposer({ projects = [], defaultProjectId, workspace, currentUser, onCreate, onClose }) {
  const [draft, setDraft] = useState({ ...EMPTY_DRAFT, projectId: defaultProjectId && defaultProjectId !== 'all' ? defaultProjectId : '' });
  const [errors, setErrors] = useState({});
  const [showPrompt, setShowPrompt] = useState(false);
  const [pendingRecord, setPendingRecord] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const project = projects.find((p) => String(p.id) === String(draft.projectId)) || null;
  const acceptanceCriteria = useMemo(() => parseCriteria(draft.criteriaText), [draft.criteriaText]);
  const hasDescription = draft.title.trim().length >= 4 || draft.instructions.trim().length >= 15;

  const assessment = useMemo(
    () =>
      project && hasDescription
        ? assessAgentTaskRisk({ title: draft.title, instructions: draft.instructions, projectId: project.id, workspace })
        : null,
    [project, hasDescription, draft.title, draft.instructions, workspace]
  );

  const promptPreview = useMemo(
    () =>
      project && hasDescription
        ? buildAgentTaskPrompt({ taskId: 'TASK-PREVIEW', project, draft: { ...draft, acceptanceCriteria }, workspace, assessment })
        : '',
    [project, hasDescription, draft, acceptanceCriteria, workspace, assessment]
  );

  const send = async (record) => {
    setSubmitting(true);
    try {
      const created = await onCreate(record);
      setPendingRecord(null);
      if (created) setDraft({ ...EMPTY_DRAFT, projectId: draft.projectId });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validation = validateAgentTaskDraft(draft);
    setErrors(validation.errors);
    if (!validation.ok || !project) return;
    const needsConfirmation = Boolean(assessment?.requiresConfirmation);
    const record = buildAgentTaskRecord({
      draft: { ...draft, acceptanceCriteria },
      project,
      workspace,
      actor: currentUser || {},
      assessment,
      riskConfirmed: needsConfirmation
    });
    if (needsConfirmation) setPendingRecord(record);
    else send(record);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-surface-container-low border border-primary/35 rounded-lg p-4 flex flex-col gap-3.5 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-space text-sm font-semibold text-white flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-primary">send</span>
          Nueva tarea para un agente
        </h2>
        <button type="button" onClick={onClose} className="text-on-surface-variant hover:text-white" aria-label="Cerrar formulario">
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Proyecto</span>
          <select value={draft.projectId} onChange={(e) => set({ projectId: e.target.value, contextRefs: {} })} className={inputClass}>
            <option value="">Elige un proyecto…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.shortName || p.name || p.id}
              </option>
            ))}
          </select>
          {errors.projectId && <span className="text-[10px] text-rose-300">{errors.projectId}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Prioridad</span>
          <select value={draft.priority} onChange={(e) => set({ priority: e.target.value })} className={inputClass}>
            {Object.entries(AGENT_TASK_PRIORITIES).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelClass}>Agente</span>
          <select value={draft.targetAgent} onChange={(e) => set({ targetAgent: e.target.value })} className={inputClass}>
            {Object.entries(AGENT_TARGETS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Título</span>
        <input
          value={draft.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="Ej: Agregar filtro por estado en el Buzón de Proyecto"
          className={inputClass}
        />
        {errors.title && <span className="text-[10px] text-rose-300">{errors.title}</span>}
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Instrucciones para el agente</span>
        <textarea
          value={draft.instructions}
          onChange={(e) => set({ instructions: e.target.value })}
          rows={5}
          placeholder="Qué debe construir o corregir, dónde, restricciones y cómo verificarlo."
          className={`${inputClass} resize-y`}
        />
        {errors.instructions && <span className="text-[10px] text-rose-300">{errors.instructions}</span>}
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Criterios de aceptación (uno por línea)</span>
        <textarea
          value={draft.criteriaText}
          onChange={(e) => set({ criteriaText: e.target.value })}
          rows={3}
          placeholder={'El filtro persiste al recargar\nLos tests pasan'}
          className={`${inputClass} resize-y`}
        />
      </label>

      {project && (
        <div className="flex flex-col gap-1.5">
          <span className={labelClass}>Contexto SDD que recibirá el agente</span>
          <ContextPicker
            workspace={workspace}
            projectId={project.id}
            contextRefs={draft.contextRefs}
            onChange={(contextRefs) => set({ contextRefs })}
          />
        </div>
      )}

      {assessment && (
        <div className="flex flex-col gap-1.5">
          <span className={labelClass}>Riesgo estimado del cambio</span>
          <RiskAssessmentCard assessment={assessment} maxRisks={3} />
        </div>
      )}

      {project && hasDescription && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setShowPrompt((v) => !v)}
            aria-expanded={showPrompt}
            className="self-start inline-flex items-center gap-1 text-[11px] font-space text-primary hover:underline"
          >
            <span className="material-symbols-outlined text-[15px]">{showPrompt ? 'expand_less' : 'expand_more'}</span>
            {showPrompt ? 'Ocultar el prompt' : 'Ver el prompt que recibirá el agente'}
          </button>
          {showPrompt && (
            <pre className="text-[11px] font-mono text-slate-300 bg-surface-container-lowest border border-outline-variant rounded p-2.5 max-h-72 overflow-auto whitespace-pre-wrap">
              {promptPreview}
            </pre>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-white">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-surface-container-lowest font-space text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[16px]">rocket_launch</span>
          {submitting ? 'Enviando…' : 'Enviar a la cola'}
        </button>
      </div>

      <RiskConfirmDialog
        assessment={pendingRecord ? assessment : null}
        confirmLabel="Enviar asumiendo el riesgo"
        onCancel={() => setPendingRecord(null)}
        onConfirm={() => send(pendingRecord)}
      />
    </form>
  );
}
