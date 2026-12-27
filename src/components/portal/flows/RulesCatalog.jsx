import React, { useMemo, useState } from 'react';
import { RULE_CATEGORIES, RULE_STATUSES } from '../../../lib/flows/flowModel';
import { rulesNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';
import { EmptyState, Select, TextInput } from '../../ui';
import Icon from '../../ui/Icon';

const SHORT_LIST = 6;

function RowAction({ icon, label, onClick, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-raised max-sm:h-11 max-sm:w-11 ${danger ? 'hover:text-error' : 'hover:text-ink'}`}
    >
      <Icon name={icon} className="text-[16px]" />
    </button>
  );
}

export default function RulesCatalog({ rules, flows, labels, canEdit, onEdit, onDelete }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const { stepsByRule, flowCodesByRule } = useMemo(() => {
    const steps = new Map();
    const codes = new Map();
    flows.forEach((flow) =>
      flow.steps.forEach((step) =>
        step.ruleIds.forEach((id) => {
          steps.set(id, [...(steps.get(id) || []), `${flow.code} · ${step.label || step.type}`]);
          codes.set(id, (codes.get(id) || new Set()).add(flow.code));
        })
      )
    );
    return { stepsByRule: steps, flowCodesByRule: codes };
  }, [flows]);

  const visible = rules.filter(
    (r) =>
      (category === 'all' || r.category === category) &&
      (!query.trim() || `${r.code} ${r.name} ${r.statement}`.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const categories = Object.entries(RULE_CATEGORIES).filter(([key]) => rules.some((r) => r.category === key));

  if (rules.length === 0) {
    return <EmptyState title="Aún no hay reglas" description="Una regla dice qué debe cumplirse siempre: validaciones, cálculos, permisos y políticas." />;
  }

  return (
    <div className="flex flex-col gap-4">
      {rules.length > SHORT_LIST && (
        <div className="flex flex-wrap gap-2">
          <TextInput className="w-full sm:w-72" type="search" aria-label="Buscar regla" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Select
            className="w-full sm:w-56"
            aria-label="Filtrar por tipo"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[{ value: 'all', label: 'Todos los tipos' }, ...categories.map(([value, label]) => ({ value, label }))]}
          />
        </div>
      )}

      {visible.length > 0 && <NarrationBrief narration={rulesNarration(visible, stepsByRule)} groupLabel="Narración de las reglas" fullLabel="Narrar reglas" />}

      {visible.length === 0 ? (
        <p className="py-6 text-ui text-muted">Ninguna regla coincide.</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {visible.map((rule) => {
            const usedIn = [...(flowCodesByRule.get(rule.id) || [])];
            const links = [
              ['Historias', rule.linkedStoryIds.join(', ')],
              ['Pantallas', rule.linkedInterfaceIds.map(labels.interface).join(', ')],
              ['Tablas', rule.linkedDataModelIds.map(labels.dataModel).join(', ')],
              ['Fuente', rule.source]
            ].filter(([, value]) => value);
            return (
              <li key={rule.id} className={`flex items-start gap-3 py-3 ${rule.status === 'deprecated' ? 'opacity-60' : ''}`}>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-ui font-semibold text-ink">{rule.name}</h3>
                  {rule.statement && rule.statement !== rule.name && (
                    <p className="mt-0.5 max-w-[80ch] whitespace-pre-line break-words text-ui text-ink-2">{rule.statement}</p>
                  )}
                  <p className="mt-1 flex flex-wrap gap-x-1.5 text-caption text-muted">
                    <span className="font-mono">{rule.code}</span>
                    <span>· {RULE_CATEGORIES[rule.category]}</span>
                    {rule.status !== 'active' && <span>· {RULE_STATUSES[rule.status]}</span>}
                    {usedIn.length > 0 ? <span>· Se aplica en {usedIn.join(', ')}</span> : <span className="text-warn">· Sin aplicar en ningún flujo</span>}
                  </p>
                  {links.length > 0 && (
                    <details className="mt-1 text-caption text-ink-2">
                      <summary className="cursor-pointer text-muted hover:text-ink">Relacionado</summary>
                      {links.map(([label, value]) => (
                        <p key={label} className="mt-0.5 break-words">
                          <span className="text-muted">{label}:</span> {value}
                        </p>
                      ))}
                    </details>
                  )}
                </div>
                {canEdit && (
                  <div className="flex shrink-0">
                    <RowAction icon="edit" label={`Editar ${rule.code}`} onClick={() => onEdit(rule)} />
                    <RowAction icon="delete" label={`Eliminar ${rule.code}`} onClick={() => onDelete(rule)} danger />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
