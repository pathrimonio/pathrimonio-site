import React from 'react';
import { STEP_TYPES } from '../../../lib/flows/flowModel';
import { parseFlowText } from '../../../lib/flows/flowText';
import { Facts, PlainText, textFacts } from './FlowFacts';
import { STEP_STYLE } from './flowUi';
import Icon from '../../ui/Icon';

const FORMALIA_ROLE = 'Rol en Formalia';
const formaliaRole = (step) => parseFlowText(step.description).fields.find((f) => f.label === FORMALIA_ROLE)?.values[0];
const missing = (id) => `${id} (ya no existe)`;

export function StepFacts({ step, maps }) {
  const iface = maps.interfaces.get(step.interfaceId);
  return (
    <div className="flex flex-col gap-2">
      <PlainText text={step.description} />
      <Facts
        facts={[
          { label: 'Pantalla', value: step.interfaceId && (iface?.title || missing(step.interfaceId)) },
          {
            label: 'Tablas',
            value: step.dataModelIds.map((id) => maps.dataModels.get(id)?.tableName || maps.dataModels.get(id)?.name || missing(id)).join(', ')
          },
          ...textFacts(step.description).filter((fact) => fact.label !== FORMALIA_ROLE),
          ...step.ruleIds.map((id) => {
            const rule = maps.rules.get(id);
            return { label: rule?.code || 'Regla', value: rule ? rule.statement || rule.name : missing(id) };
          })
        ]}
      />
    </div>
  );
}

export const hasStepFacts = (step) => Boolean(step.description.replace(/^Rol en Formalia: .*$/m, '').trim() || step.interfaceId || step.dataModelIds.length || step.ruleIds.length);

/** Solo se dice a dónde sigue un paso cuando no es simplemente el siguiente de la lista. */
function nextNotes(step, index, steps) {
  const position = new Map(steps.map((s, i) => [s.id, i]));
  const edges = step.next.filter((edge) => position.has(edge.to));
  if (edges.length === 1 && !edges[0].label && position.get(edges[0].to) === index + 1) return [];
  return edges.map((edge) => ({
    key: `${edge.to}-${edge.label}`,
    condition: edge.label,
    target: `${position.get(edge.to) + 1}. ${steps[position.get(edge.to)].label || 'Sin nombre'}`
  }));
}

export default function FlowStepList({ flow, maps, issuesByStep, selectedStepId, onSelectStep }) {
  if (flow.steps.length === 0) return <p className="text-ui text-muted">Este flujo todavía no tiene pasos.</p>;
  return (
    <ol className="flex flex-col" aria-label={`Pasos de ${flow.name}`}>
      {flow.steps.map((step, index) => {
        const open = step.id === selectedStepId;
        const expandable = hasStepFacts(step);
        // La falta de responsable ya se ve arriba, agrupada: repetirla en cada tarea tapa el resto.
        const issues = (issuesByStep.get(step.id) || []).filter((issue) => issue.code !== 'TASK_NO_ACTOR');
        const who = maps.actors.get(step.actorId)?.name || formaliaRole(step) || (step.type === 'system' ? 'Sistema' : step.actorId ? missing(step.actorId) : '');
        const notes = nextNotes(step, index, flow.steps);
        const panelId = `step-${step.id}`;
        const Tag = expandable ? 'button' : 'div';
        return (
          <li key={step.id} id={`flow-step-${step.id}`} className="relative flex gap-3 pb-4 last:pb-0">
            {index < flow.steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[13px] top-7 w-px bg-rule-strong" />}
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-caption tabular-nums ${
                open ? 'border-ink bg-ink text-ground' : 'border-rule-strong bg-card text-ink-2'
              }`}>
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <Tag
                {...(expandable
                  ? { type: 'button', 'aria-expanded': open, 'aria-controls': panelId, onClick: () => onSelectStep(open ? null : step.id) }
                  : {})}
                className={`flex w-full items-start gap-2 pt-0.5 text-left ${expandable ? 'group cursor-pointer max-sm:min-h-11' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block break-words text-ui font-semibold text-ink ${expandable ? 'group-hover:underline' : ''}`}>{step.label || 'Sin nombre'}</span>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-caption text-muted">
                    <Icon name={STEP_STYLE[step.type].icon} className="text-caption" />
                    {[who, STEP_TYPES[step.type].label].filter((text, i, all) => text && all.indexOf(text) === i).join(' · ')}
                    {issues.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-warn">
                        <Icon name="warning" className="text-caption" />
                        {issues.length} por revisar
                      </span>
                    )}
                  </span>
                </span>
                {expandable && <Icon name="expand_more" className={`mt-0.5 text-[16px] text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
              </Tag>
              {notes.length > 0 && (
                <ul className="mt-1 flex flex-col gap-0.5 text-caption text-ink-2">
                  {notes.map((note) => (
                    <li key={note.key}>
                      {note.condition ? <strong className="font-semibold text-ink">{note.condition}</strong> : 'Sigue'} → {note.target}
                    </li>
                  ))}
                </ul>
              )}
              {expandable && open && (
                <div id={panelId} className="mt-2 border-l-2 border-rule-strong pl-3">
                  <StepFacts step={step} maps={maps} />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
