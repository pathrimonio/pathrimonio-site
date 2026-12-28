import React, { useMemo, useState } from 'react';
import { RULE_CATEGORIES, RULE_STATUSES } from '../../../lib/flows/flowModel';
import { rulesNarration } from '../../../lib/flows/catalogNarration';
import NarrationBrief from '../narration/NarrationBrief';
import { inputClass } from './flowUi';
import Icon from '../../ui/Icon';
import ElementAnchors, { ElementBadge } from '../verification/ElementAnchors';

const asItem = (rule) => ({ id: rule.id, project_id: rule.projectId, status: rule.status, source: rule.source });

export default function RulesCatalog({ rules, flows, labels, canEdit, onEdit, onDelete, verification = null }) {
  const [anchoring, setAnchoring] = useState(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const usage = useMemo(() => {
    const map = new Map();
    flows.forEach((flow) =>
      flow.steps.forEach((step) =>
        step.ruleIds.forEach((id) => map.set(id, [...(map.get(id) || []), `${flow.code} · ${step.label || step.type}`]))
      )
    );
    return map;
  }, [flows]);

  const visible = rules.filter(
    (r) =>
      (category === 'all' || r.category === category) &&
      (!query.trim() || `${r.code} ${r.name} ${r.statement}`.toLowerCase().includes(query.trim().toLowerCase()))
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputClass} !w-64`} value={query} placeholder="Buscar regla…" onChange={(e) => setQuery(e.target.value)} />
        <select className={`${inputClass} !w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">Todas las categorías</option>
          {Object.entries(RULE_CATEGORIES).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {visible.length > 0 && <NarrationBrief narration={rulesNarration(visible, usage)} groupLabel="Narración de las reglas" fullLabel="Narrar reglas" />}

      {visible.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-outline-variant text-center text-xs text-on-surface-variant">
          {rules.length === 0
            ? 'Aún no hay reglas de negocio. Registra validaciones, cálculos, permisos y políticas que el software debe respetar.'
            : 'Ninguna regla coincide con el filtro.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {visible.map((rule) => {
            const usedIn = usage.get(rule.id) || [];
            return (
              <article
                key={rule.id}
                className={`rounded-xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2 ${rule.status === 'deprecated' ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs text-primary">{rule.code}</span>
                      <span className="px-1.5 py-0.5 rounded border border-outline-variant text-xs text-on-surface-variant">
                        {RULE_CATEGORIES[rule.category]}
                      </span>
                      <span className="px-1.5 py-0.5 rounded border border-outline-variant text-xs text-on-surface-variant">
                        {RULE_STATUSES[rule.status]}
                      </span>
                    </div>
                    <h3 className="font-space text-sm text-ink font-semibold mt-1">{rule.name}</h3>
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0">
                      <button type="button" onClick={() => onEdit(rule)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-ink cursor-pointer" aria-label="Editar regla">
                        <Icon name="edit" className="text-[17px]" />
                      </button>
                      <button type="button" onClick={() => onDelete(rule)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-error cursor-pointer" aria-label="Eliminar regla">
                        <Icon name="delete" className="text-[17px]" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed whitespace-pre-line">{rule.statement}</p>
                {rule.source && <p className="text-xs text-on-surface-variant/80 break-all">Fuente: {rule.source}</p>}
                {verification?.data && (
                  <div className="flex flex-col gap-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <ElementBadge type="rule" item={asItem(rule)} data={verification.data} />
                      <button
                        type="button"
                        aria-expanded={anchoring === rule.id}
                        aria-label={`Anclas de ${rule.code}`}
                        onClick={() => setAnchoring(anchoring === rule.id ? null : rule.id)}
                        className="min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline"
                      >
                        Anclas
                      </button>
                    </div>
                    {anchoring === rule.id && <ElementAnchors type="rule" item={asItem(rule)} data={verification.data} onChanged={verification.reload} />}
                  </div>
                )}
                <div className="flex flex-wrap gap-1 text-xs">
                  {rule.linkedStoryIds.map((id) => (
                    <span key={`s-${id}`} className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">US {labels.story(id)}</span>
                  ))}
                  {rule.linkedInterfaceIds.map((id) => (
                    <span key={`i-${id}`} className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">UI {labels.interface(id)}</span>
                  ))}
                  {rule.linkedDataModelIds.map((id) => (
                    <span key={`d-${id}`} className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant">DB {labels.dataModel(id)}</span>
                  ))}
                </div>
                <div className={`text-xs ${usedIn.length ? 'text-ok' : 'text-warn'}`}>
                  {usedIn.length ? `Aplicada en ${usedIn.length} paso(s): ${usedIn.slice(0, 3).join(', ')}${usedIn.length > 3 ? '…' : ''}` : 'No se aplica en ningún paso de flujo.'}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
