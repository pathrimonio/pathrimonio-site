import React, { useState } from 'react';
import { RULE_CATEGORIES, RULE_STATUSES, normalizeRule } from '../../../lib/flows/flowModel';
import { ChipMultiSelect, Field, inputClass } from './flowUi';

export default function RuleEditorModal({ initialRule, options, onSave, onClose }) {
  const [rule, setRule] = useState(() => normalizeRule(initialRule));
  const update = (patch) => setRule((prev) => ({ ...prev, ...patch }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!rule.name.trim() || !rule.statement.trim()) return;
    onSave(rule);
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-2xl max-h-[92vh] bg-surface-container border border-outline-variant rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3">
          <h2 className="font-space text-sm text-white font-semibold">
            Regla de negocio · <span className="font-mono text-primary">{rule.code}</span>
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-on-surface-variant hover:text-white cursor-pointer" aria-label="Cerrar">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Nombre *" className="sm:col-span-2">
            <input
              className={inputClass}
              value={rule.name}
              required
              autoFocus
              placeholder="Ej. Stock mínimo para publicar"
              onChange={(e) => update({ name: e.target.value })}
            />
          </Field>
          <Field label="Enunciado de la regla *" className="sm:col-span-2">
            <textarea
              className={`${inputClass} min-h-[72px]`}
              value={rule.statement}
              required
              placeholder="Ej. Un producto solo se muestra en el catálogo si su stock es mayor a 0 y tiene precio."
              onChange={(e) => update({ statement: e.target.value })}
            />
          </Field>
          <Field label="Categoría">
            <select className={inputClass} value={rule.category} onChange={(e) => update({ category: e.target.value })}>
              {Object.entries(RULE_CATEGORIES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Estado">
            <select className={inputClass} value={rule.status} onChange={(e) => update({ status: e.target.value })}>
              {Object.entries(RULE_STATUSES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fuente u origen" className="sm:col-span-2">
            <input
              className={inputClass}
              value={rule.source}
              placeholder="Ej. Política comercial 2026, normativa SUNAT, acuerdo con el cliente"
              onChange={(e) => update({ source: e.target.value })}
            />
          </Field>
          <Field label="Historias que la exigen">
            <ChipMultiSelect options={options.stories} value={rule.linkedStoryIds} onChange={(linkedStoryIds) => update({ linkedStoryIds })} placeholder="Añadir historia…" emptyLabel="Sin historias" />
          </Field>
          <Field label="Interfaces donde se aplica">
            <ChipMultiSelect options={options.interfaces} value={rule.linkedInterfaceIds} onChange={(linkedInterfaceIds) => update({ linkedInterfaceIds })} placeholder="Añadir interfaz…" emptyLabel="Sin interfaces" />
          </Field>
          <Field label="Tablas que restringe" className="sm:col-span-2">
            <ChipMultiSelect options={options.dataModels} value={rule.linkedDataModelIds} onChange={(linkedDataModelIds) => update({ linkedDataModelIds })} placeholder="Añadir tabla…" emptyLabel="Sin tablas" />
          </Field>
        </div>

        <div className="px-5 py-3 border-t border-outline-variant flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:text-white cursor-pointer">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!rule.name.trim() || !rule.statement.trim()}
            className="px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            Guardar regla
          </button>
        </div>
      </form>
    </div>
  );
}
