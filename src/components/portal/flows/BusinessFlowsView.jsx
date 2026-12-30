import React, { useEffect, useMemo, useState } from 'react';
import { FLOW_KINDS, FLOW_STATUSES, buildFlowMermaid, createFlow, createRule, normalizeFlow, validateFlow } from '../../../lib/flows/flowModel';
import { analyzeFlows } from '../../../lib/flows/flowAnalysis';
import { buildProposal, versionsOfFlow } from '../../../lib/flows/flowVersions';
import { createAnalysis } from '../../../lib/analysis/projectAnalysis';
import AnalysisEditorModal from './AnalysisEditorModal';
import FlowVersionCompare from './FlowVersionCompare';
import ProjectAnalysisPanel from './ProjectAnalysisPanel';
import useProjectAnalyses from './useProjectAnalyses';
import SectionInfoPopover from '../SectionInfoPopover';
import FlowDetail from './FlowDetail';
import FlowEditorModal from './FlowEditorModal';
import FormaliaImportPanel from './FormaliaImportPanel';
import RuleEditorModal from './RuleEditorModal';
import RulesCatalog from './RulesCatalog';
import TraceabilityPanel from './TraceabilityPanel';
import { ActionMenu, Button, EmptyState, Select, Tabs, TextInput } from '../../ui';
import Icon from '../../ui/Icon';

const PANEL_ID = 'flows-section';

const EMPTY_FLOWS = {
  business: {
    title: 'Aún no hay procesos de negocio',
    description: 'Un proceso cuenta quién hace qué, qué se decide y con qué resultado.',
    action: 'Nuevo proceso'
  },
  software: {
    title: 'Aún no hay flujos de software',
    description: 'Un flujo cuenta cómo el sistema resuelve un proceso: pantallas, datos y reglas.',
    action: 'Nuevo flujo'
  }
};

const byIdMap = (list) => new Map(list.map((x) => [String(x.id), x]));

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
  const [chosenSection, setSection] = useState(null);
  const [selectedFlowId, setSelectedFlowId] = useState(null);
  const [flowView, setFlowView] = useState('steps');
  const [editingFlow, setEditingFlow] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [query, setQuery] = useState('');
  const [proposalFor, setProposalFor] = useState(null);
  const [savingProposal, setSavingProposal] = useState(false);
  const [editingAnalysis, setEditingAnalysis] = useState(null);
  const [comparingVersionId, setComparingVersionId] = useState(null);

  const isConsolidated = activeProjectId === 'all';
  const projectLabel = isConsolidated ? 'Todos los proyectos' : activeProject?.shortName || activeProject?.name || activeProjectId;
  const author = currentUser?.email || currentUser?.name || null;
  const analysesApi = useProjectAnalyses(isConsolidated ? null : activeProjectId);
  const { analyses, versions } = analysesApi;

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
        if (!s) return `${id} (no existe)`;
        const text = String(s.action || s.role || '');
        return `${s.id} · ${text.length > 80 ? `${text.slice(0, 80).replace(/[\s,]+\S*$/, '')}…` : text}`;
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

  const countOf = (kind) => flows.filter((f) => f.kind === kind).length;
  const counts = { business: countOf('business'), software: countOf('software'), rules: rules.length };
  // Un proyecto con flujos y sin procesos abría en una pestaña vacía: se empieza por la primera con datos.
  const section = chosenSection || ['business', 'software', 'rules'].find((id) => counts[id] > 0) || 'business';
  const isFlowSection = section === 'business' || section === 'software';

  useEffect(() => {
    setSection(null);
    setSelectedFlowId(null);
    setQuery('');
  }, [activeProjectId]);

  const kindFlows = useMemo(
    () => flows.filter((f) => f.kind === section).sort((a, b) => a.code.localeCompare(b.code)),
    [flows, section]
  );
  const sectionFlows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? kindFlows.filter((f) => `${f.code} ${f.name} ${f.module}`.toLowerCase().includes(q)) : kindFlows;
  }, [kindFlows, query]);
  const selectedFlow = kindFlows.find((f) => f.id === selectedFlowId) || kindFlows[0] || null;

  const openFlow = (flow) => {
    setSection(flow.kind);
    setSelectedFlowId(flow.id);
  };

  const handleNewFlow = (kind) => setEditingFlow(createFlow({ projectId: activeProjectId, kind, flows, author }));

  const handleSaveFlow = (flow, proposalMeta) => {
    if (proposalMeta) {
      handleSaveProposal(flow, proposalMeta);
      return;
    }
    const saved = saveFlow(flow);
    setEditingFlow(null);
    openFlow(saved);
    onNotify?.(`${FLOW_KINDS[saved.kind].label} ${saved.code} guardado.`);
  };

  const openProposal = (baseFlow, { isNew = false, analysisId = null } = {}) => {
    const currentFlow = isNew ? null : flows.find((f) => f.id === baseFlow.id) || null;
    const draft = buildProposal({ proposedFlow: baseFlow, currentFlow, versions, author });
    setProposalFor({ versionNumber: draft.versionNumber, analyses, analysisId });
    setEditingFlow(normalizeFlow({ ...baseFlow, author }));
  };

  const handleSaveProposal = async (flow, { changeSummary, analysisId }) => {
    const currentFlow = flows.find((f) => f.id === flow.id) || null;
    setSavingProposal(true);
    try {
      const saved = await analysesApi.proposeVersion(
        buildProposal({ proposedFlow: flow, currentFlow, versions, analysisId, changeSummary, author })
      );
      setEditingFlow(null);
      setProposalFor(null);
      setComparingVersionId(saved.id);
      onNotify?.(`Propuesta ${saved.versionNumber} de ${saved.flowCode} guardada. La versión vigente no cambió.`);
    } catch (error) {
      onNotify?.(`No se guardó la propuesta: ${error?.message || error}`);
    } finally {
      setSavingProposal(false);
    }
  };

  const handleSaveAnalysis = async (analysis) => {
    const saved = await analysesApi.saveAnalysis(analysis);
    setEditingAnalysis(null);
    onNotify?.(`Análisis ${saved.code} guardado.`);
  };

  const handleDeleteAnalysis = async (analysis) => {
    if (!window.confirm(`¿Eliminar el análisis ${analysis.code} "${analysis.title}"? Las versiones propuestas se conservan.`)) return;
    try {
      await analysesApi.removeAnalysis(analysis.id);
      onNotify?.(`Análisis ${analysis.code} eliminado.`);
    } catch (error) {
      onNotify?.(`No se eliminó: ${error?.message || error}`);
    }
  };

  const comparingVersion = versions.find((v) => v.id === comparingVersionId) || null;
  const comparingCurrent = comparingVersion ? flows.find((f) => f.id === comparingVersion.flowId) || null : null;
  const selectedVersions = selectedFlow ? versionsOfFlow(versions, selectedFlow) : [];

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

  const canCreate = canEdit && !isConsolidated;
  const handleNewRule = () => setEditingRule(createRule({ projectId: activeProjectId, rules, author }));
  const handleNewAnalysis = () => setEditingAnalysis(createAnalysis({ projectId: activeProjectId, analyses, author }));
  const handleProposeNewFlow = (kind) =>
    openProposal(
      createFlow({ projectId: activeProjectId, kind, flows: [...flows, ...versions.map((v) => ({ kind: v.kind, code: v.flowCode }))], author }),
      { isNew: true }
    );

  const createActions = {
    business: { label: 'Nuevo proceso', icon: 'storefront', onSelect: () => handleNewFlow('business') },
    software: { label: 'Nuevo flujo', icon: 'account_tree', onSelect: () => handleNewFlow('software') },
    rules: { label: 'Nueva regla', icon: 'gavel', onSelect: handleNewRule },
    analysis: analysesApi.enabled && { label: 'Nuevo análisis', icon: 'fact_check', onSelect: handleNewAnalysis }
  };
  const primaryAction = canCreate && section !== 'formalia' && createActions[section];
  const otherActions =
    canCreate && section !== 'formalia'
      ? [
          ...Object.entries(createActions)
            .filter(([id, action]) => action && action !== primaryAction && id !== 'analysis')
            .map(([id, action]) => ({ id, ...action })),
          ...(section === 'analysis' && analysesApi.enabled
            ? [
                { id: 'propose-business', label: 'Proponer un proceso', icon: 'difference', onSelect: () => handleProposeNewFlow('business') },
                { id: 'propose-software', label: 'Proponer un flujo', icon: 'difference', onSelect: () => handleProposeNewFlow('software') }
              ]
            : [])
        ]
      : [];

  const tabs = [
    { id: 'business', label: 'Procesos', count: counts.business },
    { id: 'software', label: 'Flujos de software', count: counts.software },
    { id: 'rules', label: 'Reglas', count: counts.rules },
    { id: 'trace', label: 'Trazabilidad' },
    { id: 'analysis', label: 'Análisis' },
    { id: 'formalia', label: 'Formalia' }
  ].map((tab) => ({ ...tab, panelId: PANEL_ID }));

  const formaliaImport = canCreate && (
    <FormaliaImportPanel projectId={activeProjectId} currentUser={currentUser} flows={flows} onImported={openFlow} onOpenFlow={openFlow} onNotify={onNotify} />
  );

  const renderFlows = () => {
    if (kindFlows.length === 0) {
      const empty = EMPTY_FLOWS[section];
      return (
        <div className="flex flex-col gap-4">
          {formaliaImport}
          <EmptyState
            title={empty.title}
            description={empty.description}
            action={
              canCreate && (
                <Button variant="secondary" onClick={() => setSection('formalia')}>
                  Contarlo en Formalia
                </Button>
              )
            }
          />
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Select
            className="lg:hidden"
            aria-label={section === 'business' ? 'Elegir proceso' : 'Elegir flujo'}
            value={selectedFlow.id}
            onChange={(e) => setSelectedFlowId(e.target.value)}
            options={kindFlows.map((flow) => ({ value: flow.id, label: `${flow.code} · ${flow.name || 'Sin nombre'}` }))}
          />
          {kindFlows.length > 6 && (
            <TextInput className="max-lg:hidden" type="search" aria-label="Buscar" placeholder="Buscar" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          <ul className="flex flex-col divide-y divide-rule overflow-hidden rounded-lg border border-rule bg-card max-lg:hidden">
            {sectionFlows.length === 0 && <li className="px-3 py-3 text-ui text-muted">Nada coincide con «{query.trim()}».</li>}
            {sectionFlows.map((flow) => {
              const selected = flow.id === selectedFlow.id;
              const issueCount = validateFlow(flow).length;
              return (
                <li key={flow.id}>
                  <button
                    type="button"
                    aria-current={selected || undefined}
                    onClick={() => setSelectedFlowId(flow.id)}
                    className={`relative w-full px-3 py-2.5 text-left transition-colors ${selected ? 'bg-raised' : 'hover:bg-raised'}`}
                  >
                    {selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-amber" />}
                    <span className={`line-clamp-2 text-ui text-ink ${selected ? 'font-semibold' : 'font-medium'}`}>{flow.name || 'Sin nombre'}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-caption text-muted">
                      <span className="font-mono">{flow.code}</span>
                      <span>· {FLOW_STATUSES[flow.status]}</span>
                      {issueCount > 0 && <span className="text-warn">· {issueCount} por revisar</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {formaliaImport}
        </div>
        <FlowDetail
          key={selectedFlow.id}
          flow={selectedFlow}
          flows={flows}
          versions={versionsOfFlow(versions, selectedFlow)}
          maps={maps}
          view={flowView}
          onViewChange={setFlowView}
          canEdit={canCreate}
          canPropose={canCreate && analysesApi.enabled}
          onOpenFlow={openFlow}
          onEdit={setEditingFlow}
          onDuplicate={handleDuplicateFlow}
          onPropose={(flow) => openProposal(flow)}
          onCopyMermaid={handleCopyMermaid}
          onDelete={handleDeleteFlow}
          onCompareVersion={(v) => setComparingVersionId(v.id)}
        />
      </div>
    );
  };

  const renderSection = () => {
    if (section === 'formalia') return formaliaView || <EmptyState title="Formalia no está disponible" />;
    if (section === 'analysis') {
      return (
        <ProjectAnalysisPanel
          api={analysesApi}
          isConsolidated={isConsolidated}
          flows={flows}
          canEdit={canCreate}
          onEditAnalysis={setEditingAnalysis}
          onDeleteAnalysis={handleDeleteAnalysis}
          onCompareVersion={(v) => setComparingVersionId(v.id)}
        />
      );
    }
    if (loading) return <p className="py-10 text-center text-ui text-muted">Cargando…</p>;
    if (section === 'rules') return <RulesCatalog rules={rules} flows={flows} labels={labels} canEdit={canCreate} onEdit={setEditingRule} onDelete={handleDeleteRule} />;
    if (section === 'trace') return <TraceabilityPanel analysis={analysis} labels={labels} onOpenFlow={openFlow} />;
    return renderFlows();
  };

  return (
    <div className="flex w-full flex-col">
      <header className="flex flex-col gap-4 px-3 pt-4 sm:px-4 lg:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="text-h2 text-ink">Procesos y flujos</h2>
            <span className="max-w-[16rem] truncate rounded-full border border-rule px-2.5 py-0.5 text-caption text-ink-2">{projectLabel}</span>
            <SectionInfoPopover
              title="Procesos y flujos"
              description="Cómo opera el negocio, cómo lo resuelve el software y qué reglas se cumplen. Aquí también llega lo que creas con Pathcom y con Formalia."
            />
          </div>
          {(primaryAction || otherActions.length > 0) && (
            <div className="flex gap-2">
              {primaryAction && (
                <Button onClick={primaryAction.onSelect}>
                  <Icon name="add" className="text-[16px]" />
                  {primaryAction.label}
                </Button>
              )}
              <ActionMenu items={otherActions} label={primaryAction ? 'Más' : 'Crear'} />
            </div>
          )}
        </div>

        {source === 'local' && isFlowSection && (
          <p className="flex items-start gap-2 text-caption text-warn" role="status">
            <Icon name="warning" className="mt-0.5 text-caption" />
            {remoteError ? 'Sin conexión con el servidor: los cambios se guardan solo en este navegador.' : 'Los cambios se guardan solo en este navegador.'}
          </p>
        )}
        {isConsolidated && section !== 'formalia' && <p className="text-caption text-muted">Solo lectura. Elige un proyecto para crear o editar.</p>}

        <Tabs label="Secciones de procesos y flujos" tabs={tabs} value={section} onChange={setSection} />
      </header>

      <div id={PANEL_ID} role="tabpanel" aria-label={tabs.find((tab) => tab.id === section).label} className={section === 'formalia' ? 'w-full' : 'px-3 py-5 sm:px-4 lg:px-5'}>
        {renderSection()}
      </div>

      {editingFlow && (
        <FlowEditorModal
          initialFlow={editingFlow}
          flows={flows}
          options={options}
          modules={modules}
          proposal={proposalFor}
          saving={savingProposal}
          onSave={handleSaveFlow}
          onClose={() => {
            setEditingFlow(null);
            setProposalFor(null);
          }}
        />
      )}
      {editingAnalysis && <AnalysisEditorModal initialAnalysis={editingAnalysis} onSave={handleSaveAnalysis} onClose={() => setEditingAnalysis(null)} />}
      {comparingVersion && (
        <FlowVersionCompare
          version={comparingVersion}
          currentFlow={comparingCurrent}
          maps={maps}
          flowsById={byIdMap(flows)}
          analysis={analyses.find((a) => a.id === comparingVersion.analysisId) || null}
          canDecide={canCreate}
          onAdopt={async () => {
            const adopted = await analysesApi.adoptVersion(comparingVersion.id);
            setComparingVersionId(null);
            onNotify?.(`${adopted.code} ahora está en su versión ${adopted.version}. La anterior quedó en el historial.`);
          }}
          onReject={async () => {
            await analysesApi.rejectVersion(comparingVersion.id);
            setComparingVersionId(null);
            onNotify?.(`Propuesta ${comparingVersion.versionNumber} de ${comparingVersion.flowCode} descartada.`);
          }}
          onClose={() => setComparingVersionId(null)}
        />
      )}
      {editingRule && <RuleEditorModal initialRule={editingRule} options={options} onSave={handleSaveRule} onClose={() => setEditingRule(null)} />}
    </div>
  );
}
