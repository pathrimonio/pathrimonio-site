import React, { useEffect, useMemo, useState } from 'react';
import { FLOW_STATUSES, validateFlow } from '../../../lib/flows/flowModel';
import { VERSION_STATUSES } from '../../../lib/flows/flowVersions';
import { ActionMenu, Button, Tabs } from '../../ui';
import Icon from '../../ui/Icon';
import FlowBrief from './FlowBrief';
import { Facts, PlainText, textFacts } from './FlowFacts';
import FlowDiagram from './FlowDiagram';
import FlowStepList, { StepFacts, hasStepFacts } from './FlowStepList';
import { VERSION_STATUS_STYLE } from './FlowVersionCompare';
import { FLOW_STATUS_STYLE } from './flowUi';

const VIEWS = [
  { id: 'steps', label: 'Pasos', panelId: 'flow-view' },
  { id: 'diagram', label: 'Diagrama', panelId: 'flow-view' }
];

const GROUPED_ISSUES = {
  TASK_NO_ACTOR: 'Tareas sin responsable',
  DEAD_END: 'Pasos que no siguen a ninguna parte',
  UNREACHABLE: 'Pasos a los que nunca se llega',
  DANGLING_NEXT: 'Pasos que apuntan a otro borrado',
  DECISION_BRANCHES: 'Decisiones con una sola salida',
  DECISION_UNLABELED: 'Decisiones con salidas sin nombre'
};

/** Un problema repetido en seis pasos es una línea con seis pasos, no seis líneas. */
function groupIssues(issues, steps) {
  const groups = new Map();
  for (const issue of issues) {
    const key = GROUPED_ISSUES[issue.code] && issue.stepId ? issue.code : `${issue.code}-${groups.size}`;
    const group = groups.get(key) || { key, severity: issue.severity, text: GROUPED_ISSUES[issue.code] || issue.message, stepIds: [] };
    if (issue.stepId && !group.stepIds.includes(issue.stepId)) group.stepIds.push(issue.stepId);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    steps: group.stepIds.map((id) => ({ id, position: steps.findIndex((s) => s.id === id) + 1, label: steps.find((s) => s.id === id)?.label }))
  }));
}

function FlowLinks({ flows, onOpen }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {flows.map((f) => (
        <button key={f.id} type="button" onClick={() => onOpen(f)} className="text-left font-semibold text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink">
          <span className="font-mono text-code">{f.code}</span> {f.name}
        </button>
      ))}
    </span>
  );
}

export default function FlowDetail({ flow, flows, versions, maps, view, onViewChange, canEdit, canPropose, onOpenFlow, onEdit, onDuplicate, onPropose, onCopyMermaid, onDelete, onCompareVersion }) {
  const [selectedStepId, setSelectedStepId] = useState(null);

  const issues = useMemo(() => validateFlow(flow), [flow]);
  const issuesByStep = useMemo(() => {
    const map = new Map();
    issues.filter((i) => i.stepId).forEach((i) => map.set(i.stepId, [...(map.get(i.stepId) || []), i]));
    return map;
  }, [issues]);

  // Al elegir un paso desde «por revisar» hay que llevar la vista hasta él.
  useEffect(() => {
    if (selectedStepId && view === 'steps') document.getElementById(`flow-step-${selectedStepId}`)?.scrollIntoView({ block: 'nearest' });
  }, [selectedStepId]);

  const selectedStep = flow.steps.find((s) => s.id === selectedStepId) || null;

  const related = flow.kind === 'software' ? flows.filter((f) => f.id === flow.implementsFlowId) : flows.filter((f) => f.implementsFlowId === flow.id);
  const otherVersions = versions.filter((v) => !(v.status === 'adopted' && v.versionNumber === flow.version));

  return (
    <article className="flex min-w-0 flex-col gap-5" aria-label={flow.name}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="flex flex-wrap items-center gap-2 text-caption">
            <span className="font-mono text-code text-ink-2">{flow.code}</span>
            <span className={`rounded border px-1.5 ${FLOW_STATUS_STYLE[flow.status]}`}>{FLOW_STATUSES[flow.status]}</span>
            {flow.module !== 'General' && <span className="text-muted">{flow.module}</span>}
          </p>
          <h3 className="mt-1 break-words text-h3 text-ink">{flow.name || 'Sin nombre'}</h3>
          <PlainText text={flow.objective} className="mt-1" />
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="secondary" onClick={() => onEdit(flow)}>
              <Icon name="edit" className="text-[16px]" />
              Editar
            </Button>
          )}
          <ActionMenu
            items={[
              canPropose && { id: 'propose', label: 'Proponer versión', icon: 'difference', onSelect: () => onPropose(flow) },
              canEdit && { id: 'duplicate', label: 'Duplicar', icon: 'file_copy', onSelect: () => onDuplicate(flow) },
              { id: 'mermaid', label: 'Copiar como Mermaid', icon: 'content_copy', onSelect: () => onCopyMermaid(flow) },
              canEdit && { id: 'delete', label: 'Eliminar', icon: 'delete', danger: true, onSelect: () => onDelete(flow) }
            ]}
          />
        </div>
      </header>

      <FlowBrief flow={flow} maps={maps} />

      <Facts
        facts={[
          { label: 'Empieza cuando', value: flow.triggerEvent },
          { label: 'Termina con', value: flow.expectedOutcome },
          { label: 'Responsable', value: maps.actors.get(flow.ownerActorId)?.name },
          {
            label: flow.kind === 'software' ? 'Implementa' : 'Lo implementa',
            value: related.length ? <FlowLinks flows={related} onOpen={onOpenFlow} /> : <span className="text-warn">{flow.kind === 'software' ? 'Ningún proceso todavía' : 'Ningún flujo de software todavía'}</span>
          },
          ...textFacts(flow.objective),
          flow.linkedStoryIds.length > 0 && { label: 'Historias', value: flow.linkedStoryIds.join(', ') },
          otherVersions.length > 0 && {
            label: 'Versiones',
            value: (
              <span className="flex flex-wrap gap-1.5">
                <span className="rounded border border-ok/40 px-1.5 text-ok">v{flow.version} vigente</span>
                {otherVersions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onCompareVersion(v)}
                    className={`rounded border px-1.5 hover:underline ${VERSION_STATUS_STYLE[v.status]}`}
                    title={v.changeSummary || 'Comparar con la vigente'}
                  >
                    v{v.versionNumber} {VERSION_STATUSES[v.status].toLowerCase()}
                  </button>
                ))}
              </span>
            )
          }
        ]}
      />

      {issues.length > 0 && (
        <details className="rounded-lg border border-rule px-3 py-2">
          <summary className="cursor-pointer text-ui font-semibold text-ink">
            {issues.length === 1 ? '1 punto por revisar' : `${issues.length} puntos por revisar`}
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {groupIssues(issues, flow.steps).map((group) => (
              <li key={group.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ui text-ink-2">
                <Icon name="warning" className={`text-[14px] ${group.severity === 'alta' ? 'text-error' : 'text-warn'}`} label={`Importancia ${group.severity}`} />
                <span>{group.text}{group.steps.length > 0 && ':'}</span>
                {group.steps.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    title={step.label}
                    aria-label={`Ver paso ${step.position}: ${step.label}`}
                    onClick={() => setSelectedStepId(step.id)}
                    className="min-w-7 rounded border border-rule-strong px-1.5 font-mono text-caption tabular-nums text-ink hover:bg-raised max-sm:min-h-11 max-sm:min-w-11"
                  >
                    {step.position}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </details>
      )}

      <section className="flex flex-col gap-4">
        <Tabs label="Cómo ver el flujo" size="sm" tabs={VIEWS.map((v) => (v.id === 'steps' ? { ...v, count: flow.steps.length } : v))} value={view} onChange={onViewChange} />
        <div id="flow-view" role="tabpanel" aria-label={view === 'steps' ? 'Pasos' : 'Diagrama'}>
          {view === 'steps' ? (
            <FlowStepList flow={flow} maps={maps} issuesByStep={issuesByStep} selectedStepId={selectedStepId} onSelectStep={setSelectedStepId} />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="relative h-[60vh] min-h-[360px] w-full overflow-hidden rounded-lg border border-rule bg-ground">
                <FlowDiagram
                  flow={flow}
                  actorsById={maps.actors}
                  interfacesById={maps.interfaces}
                  issuesByStep={issuesByStep}
                  selectedStepId={selectedStepId}
                  onSelectStep={setSelectedStepId}
                />
              </div>
              {selectedStep && (
                <section className="rounded-lg border border-rule p-4" aria-label="Paso elegido">
                  <h4 className="text-ui font-semibold text-ink">{selectedStep.label || 'Sin nombre'}</h4>
                  {hasStepFacts(selectedStep) ? (
                    <div className="mt-2">
                      <StepFacts step={selectedStep} maps={maps} />
                    </div>
                  ) : (
                    <p className="mt-1 text-ui text-muted">Este paso no tiene más detalles.</p>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </section>
    </article>
  );
}
