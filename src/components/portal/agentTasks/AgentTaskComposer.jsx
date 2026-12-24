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
  draftQualityGates,
  parseCriteria,
  validateAgentTaskDraft
} from '../../../lib/agentTasks/agentTaskModel';
import { BASE_GATES, QUALITY_GATES, QUALITY_GATE_IDS } from '../../../lib/agentTasks/qualityGates';
import Icon from '../../ui/Icon';

const EMPTY_DRAFT = { title: '', problem: '', gateChoices: {}, instructions: '', criteriaText: '', priority: 'normal', targetAgent: 'claude-code', contextRefs: {} };

const inputClass =
  'w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-2 text-xs font-inter text-ink placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary/60';
const labelClass = 'text-xs font-space font-medium text-on-surface-variant';

const inProject = (projectId) => (item) => !item.projectId || String(item.projectId) === String(projectId);

export function ContextPicker({ workspace, projectId, contextRefs, onChange, kinds = CONTEXT_KINDS }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {kinds.map(({ key, label, source }) => {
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
                      className="max-w-full inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 border border-primary/30 text-xs font-mono text-primary hover:bg-primary/20"
                    >
                      <span className="truncate">{describeEntity(source, item).slice(0, 48)}</span>
                      <Icon name="close" className="text-xs" />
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

function GatePicker({ gates, choices, onChange }) {
  const active = new Set(gates);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {QUALITY_GATE_IDS.map((id) => {
          const { label, icon, ask } = QUALITY_GATES[id];
          const on = active.has(id);
          const fixed = BASE_GATES.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={fixed}
              title={fixed ? `Siempre se pide. ${ask}` : ask}
              onClick={() => onChange({ ...choices, [id]: !on })}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-space disabled:cursor-default ${
                on ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
              }`}
            >
              <Icon name={icon} className="text-[14px]" />
              {label}
            </button>
          );
        })}
      </div>
      <p className="text-xs font-inter text-on-surface-variant">
        Se marcan según lo que escribes; ajústalas si hace falta. El agente no cierra la tarea sin su evidencia, y la validación con un usuario real la confirma quien revisa.
      </p>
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

  const gates = useMemo(() => draftQualityGates(draft, assessment), [draft, assessment]);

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
    const validation = validateAgentTaskDraft({ ...draft, acceptanceCriteria });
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
    <form onSubmit={handleSubmit} className="bg-surface-container-low border border-primary/35 rounded-lg p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-space text-sm font-semibold text-ink flex items-center gap-2">
          <Icon name="send" className="text-[18px] text-primary" />
          Nueva tarea para un agente
        </h2>
        <button type="button" onClick={onClose} className="text-on-surface-variant hover:text-ink" aria-label="Cerrar formulario">
          <Icon name="close" className="text-[18px]" />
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
          {errors.projectId && <span className="text-xs text-error">{errors.projectId}</span>}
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
        {errors.title && <span className="text-xs text-error">{errors.title}</span>}
      </label>

      <label className="flex flex-col gap-1">
        <span className={labelClass}>Problema real que resuelve y para quién (recomendado)</span>
        <textarea
          value={draft.problem}
          onChange={(e) => set({ problem: e.target.value })}
          rows={2}
          placeholder="Ej: El almacenero revisa 80 reportes a mano porque no puede ver solo los pendientes."
          className={`${inputClass} resize-y`}
        />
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
        {errors.instructions && <span className="text-xs text-error">{errors.instructions}</span>}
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
        {errors.acceptanceCriteria && <span className="text-xs text-error">{errors.acceptanceCriteria}</span>}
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

      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Puertas de calidad</span>
        <GatePicker gates={gates} choices={draft.gateChoices} onChange={(gateChoices) => set({ gateChoices })} />
      </div>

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
            className="self-start inline-flex items-center gap-1 text-xs font-space text-primary hover:underline"
          >
            <Icon name={showPrompt ? 'expand_less' : 'expand_more'} className="text-[15px]" />
            {showPrompt ? 'Ocultar el prompt' : 'Ver el prompt que recibirá el agente'}
          </button>
          {showPrompt && (
            <pre className="text-xs font-mono text-ink bg-surface-container-lowest border border-outline-variant rounded p-2.5 max-h-72 overflow-auto whitespace-pre-wrap">
              {promptPreview}
            </pre>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
        >
          <Icon name="rocket_launch" className="text-[16px]" />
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
