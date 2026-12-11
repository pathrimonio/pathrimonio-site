import React, { useEffect, useMemo, useState } from 'react';
import {
  FLOW_KINDS,
  FLOW_STATUSES,
  STEP_TYPES,
  buildFlowMermaid,
  createFlow,
  createRule,
  normalizeFlow,
  validateFlow
} from '../../../lib/flows/flowModel';
import { analyzeFlows } from '../../../lib/flows/flowAnalysis';
import SectionInfoPopover from '../SectionInfoPopover';
import FlowDiagram from './FlowDiagram';
import FlowEditorModal from './FlowEditorModal';
import FormaliaImportPanel from './FormaliaImportPanel';
import RuleEditorModal from './RuleEditorModal';
import RulesCatalog from './RulesCatalog';
import TraceabilityPanel from './TraceabilityPanel';
import { FLOW_STATUS_STYLE, ISSUE_STYLE, STEP_STYLE, inputClass } from './flowUi';

const SECTIONS = [
  { id: 'business', label: 'Procesos de negocio', icon: 'storefront' },
  { id: 'software', label: 'Flujos de software', icon: 'account_tree' },
  { id: 'rules', label: 'Reglas de negocio', icon: 'gavel' },
  { id: 'trace', label: 'Trazabilidad', icon: 'hub' },
  { id: 'formalia', label: 'Formalia', icon: 'auto_awesome' }
];

const byIdMap = (list) => new Map(list.map((x) => [String(x.id), x]));

function StepDetail({ step, maps, onClose }) {
  const style = STEP_STYLE[step.type];
  const actor = maps.actors.get(step.actorId);
  const iface = maps.interfaces.get(step.interfaceId);
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className={`w-7 h-7 rounded-lg border flex items-center justify-center ${style.className}`}>
          <span className="material-symbols-outlined text-[16px]">{style.icon}</span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-space text-[10px] uppercase tracking-wider text-on-surface-variant">{STEP_TYPES[step.type].label}</div>
          <div className="text-sm text-white font-semibold truncate">{step.label || 'Sin nombre'}</div>
        </div>
        <button type="button" onClick={onClose} className="p-1 text-on-surface-variant hover:text-white cursor-pointer" aria-label="Cerrar detalle">
          <span className="material-symbols-outlined text-[17px]">close</span>
        </button>
      </div>
      <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-[11px]">
        <dt className="text-on-surface-variant">Actor</dt>
        <dd className="text-white">{actor?.name || (step.actorId ? `${step.actorId} (no existe)` : step.type === 'system' ? 'El sistema' : '—')}</dd>
        <dt className="text-on-surface-variant">Interfaz</dt>
        <dd className="text-white">{iface ? `${iface.number || iface.id} · ${iface.title}` : step.interfaceId ? `${step.interfaceId} (no existe)` : '—'}</dd>
        <dt className="text-on-surface-variant">Tablas</dt>
        <dd className="text-white">
          {step.dataModelIds.length
            ? step.dataModelIds.map((id) => maps.dataModels.get(id)?.tableName || maps.dataModels.get(id)?.name || `${id} (no existe)`).join(', ')
            : '—'}
        </dd>
      </dl>
      {step.ruleIds.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="font-space text-[10px] uppercase tracking-wider text-on-surface-variant">Reglas aplicadas</span>
          {step.ruleIds.map((id) => {
            const rule = maps.rules.get(id);
            return (
              <div key={id} className="px-2 py-1.5 rounded-lg bg-surface-container-high text-[11px]">
                <span className="font-mono text-primary mr-1">{rule?.code || id}</span>
                <span className="text-white">{rule?.name || 'Regla eliminada'}</span>
                {rule?.statement && <p className="text-on-surface-variant mt-0.5">{rule.statement}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function BusinessFlowsView({
  activeProject,
  activeProjectId,
  actors = [],
  stories = [],
  interfaces = [],
  dataModels = [],
  flowsApi,
  canEdit = false,
  currentUser = null,
  formaliaView = null,
  onNotify
}) {
  const { flows, rules, loading, source, remoteError, saveFlow, deleteFlow, saveRule, deleteRule } = flowsApi;
  const [section, setSection] = useState('business');
  const [selectedFlowId, setSelectedFlowId] = useState(null);
  const [selectedStepId, setSelectedStepId] = useState(null);
  const [editingFlow, setEditingFlow] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [query, setQuery] = useState('');

  const isConsolidated = activeProjectId === 'all';
  const projectLabel = isConsolidated ? 'Todos los proyectos' : activeProject?.shortName || activeProject?.name || activeProjectId;
  const author = currentUser?.email || currentUser?.name || null;

  const maps = useMemo(
    () => ({
      actors: byIdMap(actors),
      stories: byIdMap(stories),
      interfaces: byIdMap(interfaces),
      dataModels: byIdMap(dataModels),
      rules: byIdMap(rules)
    }),
    [actors, stories, interfaces, dataModels, rules]
  );

  const labels = useMemo(
    () => ({
      story: (id) => {
        const s = maps.stories.get(String(id));
        return s ? `${s.id} · ${String(s.action || s.role || '').slice(0, 60)}` : `${id} (no existe)`;
      },
      interface: (id) => {
        const i = maps.interfaces.get(String(id));
        return i ? `${i.number || i.id} · ${i.title}` : `${id} (no existe)`;
      },
      dataModel: (id) => {
        const d = maps.dataModels.get(String(id));
        return d ? d.tableName || d.name : `${id} (no existe)`;
      }
    }),
    [maps]
  );

  const options = useMemo(
    () => ({
      actors: actors.map((a) => ({ id: String(a.id), label: a.name })),
      stories: stories.map((s) => ({ id: String(s.id), label: labels.story(s.id) })),
      interfaces: interfaces.map((i) => ({ id: String(i.id), label: labels.interface(i.id) })),
      dataModels: dataModels.map((d) => ({ id: String(d.id), label: labels.dataModel(d.id) })),
      rules: rules.filter((r) => r.status !== 'deprecated').map((r) => ({ id: r.id, label: `${r.code} · ${r.name}` }))
    }),
    [actors, stories, interfaces, dataModels, rules, labels]
  );

  const modules = useMemo(
    () => Array.from(new Set([...(activeProject?.modules || []), ...flows.map((f) => f.module)].filter(Boolean))),
    [activeProject?.modules, flows]
  );

  const analysis = useMemo(
    () => analyzeFlows({ flows, rules, actors, stories, interfaces, dataModels }),
    [flows, rules, actors, stories, interfaces, dataModels]
  );

  const sectionFlows = useMemo(
    () =>
      flows
        .filter((f) => f.kind === section)
        .filter((f) => !query.trim() || `${f.code} ${f.name} ${f.module}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [flows, section, query]
  );

  const selectedFlow = flows.find((f) => f.id === selectedFlowId) || null;

  useEffect(() => {
    if (section !== 'business' && section !== 'software') return;
    if (!selectedFlow || selectedFlow.kind !== section) {
      setSelectedFlowId(sectionFlows[0]?.id || null);
      setSelectedStepId(null);
    }
  }, [section, sectionFlows, selectedFlow]);

  const selectedIssues = useMemo(() => (selectedFlow ? validateFlow(selectedFlow) : []), [selectedFlow]);
  const issuesByStep = useMemo(() => {
    const map = new Map();
    selectedIssues.filter((i) => i.stepId).forEach((i) => map.set(i.stepId, [...(map.get(i.stepId) || []), i]));
    return map;
  }, [selectedIssues]);
  const selectedStep = selectedFlow?.steps.find((s) => s.id === selectedStepId) || null;

  const openFlow = (flow) => {
    setSection(flow.kind);
    setSelectedFlowId(flow.id);
    setSelectedStepId(null);
  };

  const handleNewFlow = (kind) => setEditingFlow(createFlow({ projectId: activeProjectId, kind, flows, author }));

  const handleSaveFlow = (flow) => {
    const saved = saveFlow(flow);
    setEditingFlow(null);
    openFlow(saved);
    onNotify?.(`${FLOW_KINDS[saved.kind].label} ${saved.code} guardado.`);
  };

  const handleDeleteFlow = (flow) => {
    const dependants = flows.filter((f) => f.implementsFlowId === flow.id);
    const warning = dependants.length ? `\n\n${dependants.length} flujo(s) de software dejarán de estar enlazados a este proceso.` : '';
    if (!window.confirm(`¿Eliminar ${flow.code} "${flow.name}"?${warning}`)) return;
    deleteFlow(flow.id);
    setSelectedFlowId(null);
    onNotify?.(`${flow.code} eliminado.`);
  };

  const handleDuplicateFlow = (flow) => {
    const copy = createFlow({ projectId: flow.projectId, kind: flow.kind, flows, author });
    setEditingFlow(normalizeFlow({ ...flow, id: copy.id, code: copy.code, name: `${flow.name} (copia)`, status: 'draft', author }));
  };

  const handleSaveRule = (rule) => {
    const saved = saveRule(rule);
    setEditingRule(null);
    onNotify?.(`Regla ${saved.code} guardada.`);
  };

  const handleDeleteRule = (rule) => {
    if (!window.confirm(`¿Eliminar la regla ${rule.code} "${rule.name}"? Se quitará de los pasos que la aplican.`)) return;
    deleteRule(rule.id);
    onNotify?.(`Regla ${rule.code} eliminada.`);
  };

  const handleCopyMermaid = async (flow) => {
    try {
      await navigator.clipboard.writeText(buildFlowMermaid(flow, { actorsById: maps.actors }));
      onNotify?.(`Diagrama Mermaid de ${flow.code} copiado.`);
    } catch {
      onNotify?.('No se pudo copiar al portapapeles.');
    }
  };

  const implementedBy = selectedFlow ? flows.filter((f) => f.implementsFlowId === selectedFlow.id) : [];
  const implementsFlow = selectedFlow?.implementsFlowId ? flows.find((f) => f.id === selectedFlow.implementsFlowId) : null;
  const canCreate = canEdit && !isConsolidated;

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-x-3.5 min-w-0">
            <div className="w-10 h-10 rounded bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-[22px]">schema</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-x-2 flex-wrap">
                <h1 className="font-space text-base sm:text-lg text-white font-semibold tracking-tight truncate">Procesos y Flujos · {projectLabel}</h1>
                <SectionInfoPopover
                  title="Procesos de negocio, flujos de software y reglas"
                  description="El único lugar de procesos del proyecto: aquí llegan los que crea Pathcom desde el chat y los lienzos de Formalia. Modela cómo opera el negocio, cómo lo implementa el software y qué reglas se deben cumplir. Cada paso se enlaza con actores, interfaces, tablas y reglas para medir la trazabilidad."
                />
              </div>
              <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                {analysis.counts.businessFlows} procesos · {analysis.counts.softwareFlows} flujos de software · {analysis.counts.rules} reglas vigentes · salud {analysis.hasData ? `${analysis.flowsHealthScore}%` : '—'}
              </p>
            </div>
          </div>
          {canCreate && section !== 'formalia' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleNewFlow('business')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">add</span> Proceso de negocio
              </button>
              <button type="button" onClick={() => handleNewFlow('software')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-white hover:border-primary cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">add</span> Flujo de software
              </button>
              <button type="button" onClick={() => setEditingRule(createRule({ projectId: activeProjectId, rules, author }))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-white hover:border-primary cursor-pointer">
                <span className="material-symbols-outlined text-[16px]">add</span> Regla
              </button>
            </div>
          )}
        </div>

        {source === 'local' && section !== 'formalia' && (
          <div className="px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-200">
            {remoteError
              ? 'Los flujos se guardan solo en este navegador: falta aplicar la migración business_flows en Supabase.'
              : 'Modo local: los flujos se guardan en este navegador.'}
          </div>
        )}
        {canCreate && section !== 'formalia' && (
          <FormaliaImportPanel
            projectId={activeProjectId}
            currentUser={currentUser}
            flows={flows}
            actors={actors}
            saveFlow={saveFlow}
            onImported={openFlow}
            onOpenFlow={openFlow}
            onNotify={onNotify}
          />
        )}
        {isConsolidated && section !== 'formalia' && (
          <div className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container text-[11px] text-on-surface-variant">
            Vista consolidada de solo lectura. Elige un proyecto en "Proyecto Activo" para crear o editar flujos y reglas.
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                section === s.id ? 'bg-primary/15 border-primary/50 text-primary' : 'border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{s.icon}</span>
              {s.label}
            </button>
          ))}
        </div>
      </section>

      <div className={section === 'formalia' ? 'w-full' : 'px-3 sm:px-4 lg:px-5 py-4'}>
        {section === 'formalia' ? (
          formaliaView || (
            <div className="p-10 rounded-2xl border border-dashed border-outline-variant text-center text-xs text-on-surface-variant">
              La vista de Formalia no está disponible.
            </div>
          )
        ) : loading ? (
          <div className="p-10 text-center text-xs font-space text-on-surface-variant">Cargando procesos y reglas…</div>
        ) : section === 'rules' ? (
          <RulesCatalog rules={rules} flows={flows} labels={labels} canEdit={canEdit && !isConsolidated} onEdit={setEditingRule} onDelete={handleDeleteRule} />
        ) : section === 'trace' ? (
          <TraceabilityPanel analysis={analysis} labels={labels} onOpenFlow={openFlow} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4 items-start">
            <aside className="flex flex-col gap-2">
              <input className={inputClass} value={query} placeholder="Buscar flujo…" onChange={(e) => setQuery(e.target.value)} />
              {sectionFlows.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-outline-variant text-[11px] text-on-surface-variant">
                  {section === 'business'
                    ? 'Sin procesos de negocio. Describe cómo opera el negocio: quién hace qué, qué decide y con qué resultado.'
                    : 'Sin flujos de software. Describe cómo el sistema implementa cada proceso: pantallas, tablas y reglas.'}
                </div>
              ) : (
                sectionFlows.map((flow) => {
                  const issues = validateFlow(flow);
                  return (
                    <button
                      key={flow.id}
                      type="button"
                      onClick={() => {
                        setSelectedFlowId(flow.id);
                        setSelectedStepId(null);
                      }}
                      className={`text-left p-3 rounded-xl border cursor-pointer transition-colors ${
                        flow.id === selectedFlowId ? 'border-primary/60 bg-primary/10' : 'border-outline-variant bg-surface-container-low hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-primary">{flow.code}</span>
                        <span className={`px-1.5 rounded border text-[10px] ${FLOW_STATUS_STYLE[flow.status]}`}>{FLOW_STATUSES[flow.status]}</span>
                        {issues.length > 0 && (
                          <span className="ml-auto font-mono text-[10px] text-amber-300" title="Observaciones">
                            ⚠ {issues.length}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-white font-semibold mt-1 line-clamp-2">{flow.name || 'Sin nombre'}</div>
                      <div className="text-[10px] text-on-surface-variant mt-0.5">
                        {flow.module} · {flow.steps.length} pasos
                      </div>
                    </button>
                  );
                })
              )}
            </aside>

            {selectedFlow ? (
              <div className="flex flex-col gap-3 min-w-0">
                <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 flex flex-col gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs text-primary">{selectedFlow.code}</span>
                        <span className={`px-1.5 rounded border text-[10px] ${FLOW_STATUS_STYLE[selectedFlow.status]}`}>{FLOW_STATUSES[selectedFlow.status]}</span>
                        <span className="px-1.5 rounded border border-outline-variant text-[10px] text-on-surface-variant">{selectedFlow.module}</span>
                      </div>
                      <h2 className="font-space text-base text-white font-semibold mt-1">{selectedFlow.name}</h2>
                      {selectedFlow.objective && <p className="text-xs text-on-surface-variant mt-1">{selectedFlow.objective}</p>}
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => handleCopyMermaid(selectedFlow)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-white cursor-pointer" title="Copiar como Mermaid">
                        <span className="material-symbols-outlined text-[18px]">content_copy</span>
                      </button>
                      {canEdit && !isConsolidated && (
                        <>
                          <button type="button" onClick={() => handleDuplicateFlow(selectedFlow)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-white cursor-pointer" title="Duplicar">
                            <span className="material-symbols-outlined text-[18px]">file_copy</span>
                          </button>
                          <button type="button" onClick={() => setEditingFlow(selectedFlow)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-white cursor-pointer" title="Editar">
                            <span className="material-symbols-outlined text-[18px]">edit</span>
                          </button>
                          <button type="button" onClick={() => handleDeleteFlow(selectedFlow)} className="p-1.5 rounded-lg text-on-surface-variant hover:text-red-300 cursor-pointer" title="Eliminar">
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                    <span className="text-on-surface-variant">
                      Disparador: <span className="text-white">{selectedFlow.triggerEvent || '—'}</span>
                    </span>
                    <span className="text-on-surface-variant">
                      Resultado: <span className="text-white">{selectedFlow.expectedOutcome || '—'}</span>
                    </span>
                    <span className="text-on-surface-variant">
                      Dueño: <span className="text-white">{maps.actors.get(selectedFlow.ownerActorId)?.name || '—'}</span>
                    </span>
                    <span className="text-on-surface-variant">
                      Historias: <span className="text-white">{selectedFlow.linkedStoryIds.length}</span>
                    </span>
                    {selectedFlow.kind === 'software' ? (
                      <span className="text-on-surface-variant sm:col-span-2">
                        Implementa:{' '}
                        {implementsFlow ? (
                          <button type="button" onClick={() => openFlow(implementsFlow)} className="text-primary hover:underline cursor-pointer">
                            {implementsFlow.code} · {implementsFlow.name}
                          </button>
                        ) : (
                          <span className="text-amber-300">ningún proceso de negocio</span>
                        )}
                      </span>
                    ) : (
                      <span className="text-on-surface-variant sm:col-span-2">
                        Implementado por:{' '}
                        {implementedBy.length ? (
                          implementedBy.map((f) => (
                            <button key={f.id} type="button" onClick={() => openFlow(f)} className="text-primary hover:underline cursor-pointer mr-2">
                              {f.code}
                            </button>
                          ))
                        ) : (
                          <span className="text-amber-300">ningún flujo de software</span>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="relative w-full h-[480px] rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
                  <FlowDiagram
                    flow={selectedFlow}
                    actorsById={maps.actors}
                    interfacesById={maps.interfaces}
                    issuesByStep={issuesByStep}
                    selectedStepId={selectedStepId}
                    onSelectStep={setSelectedStepId}
                  />
                </div>

                {selectedStep && <StepDetail step={selectedStep} maps={maps} onClose={() => setSelectedStepId(null)} />}

                {selectedIssues.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {selectedIssues.map((issue, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => issue.stepId && setSelectedStepId(issue.stepId)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] ${ISSUE_STYLE[issue.severity]} ${issue.stepId ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          {issue.message}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="p-10 rounded-2xl border border-dashed border-outline-variant text-center text-xs text-on-surface-variant">
                Selecciona o crea un flujo para ver su diagrama.
              </div>
            )}
          </div>
        )}
      </div>

      {editingFlow && (
        <FlowEditorModal initialFlow={editingFlow} flows={flows} options={options} modules={modules} onSave={handleSaveFlow} onClose={() => setEditingFlow(null)} />
      )}
      {editingRule && <RuleEditorModal initialRule={editingRule} options={options} onSave={handleSaveRule} onClose={() => setEditingRule(null)} />}
    </div>
  );
}
