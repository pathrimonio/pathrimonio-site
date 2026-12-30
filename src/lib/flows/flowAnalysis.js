import { STEP_TYPES, normalizeFlow, normalizeRule, validateFlow } from './flowModel.js';

// null = no hay nada que medir. Un 100 % sin procesos registrados daba por sano un proyecto vacío.
const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : null);
const average = (values) => {
  const measured = values.filter((value) => value !== null);
  return measured.length ? Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length) : 0;
};
const isActiveStatus = (status) => !/inactiv|obsolet|archiv|deprecad/i.test(String(status || ''));

/**
 * Cruza procesos de negocio, flujos de software y reglas con actores, historias, interfaces y tablas
 * del proyecto para detectar huecos de trazabilidad.
 */
export function analyzeFlows({ flows = [], rules = [], actors = [], stories = [], interfaces = [], dataModels = [] } = {}) {
  const liveFlows = flows.map(normalizeFlow).filter((f) => f.status !== 'obsolete');
  const liveRules = rules.map(normalizeRule).filter((r) => r.status !== 'deprecated');
  const businessFlows = liveFlows.filter((f) => f.kind === 'business');
  const softwareFlows = liveFlows.filter((f) => f.kind === 'software');

  const ids = (list) => new Set(list.map((x) => String(x.id)));
  const actorIds = ids(actors);
  const interfaceIds = ids(interfaces);
  const dataModelIds = ids(dataModels);
  const ruleIds = ids(rules.map(normalizeRule));

  const usedActorIds = new Set();
  const usedRuleIds = new Set();
  const coveredStoryIds = new Set();
  const brokenReferences = [];
  const softwareStepsWithoutBinding = [];
  const flowsWithIssues = [];

  for (const flow of liveFlows) {
    if (flow.ownerActorId) usedActorIds.add(flow.ownerActorId);
    flow.linkedStoryIds.forEach((id) => coveredStoryIds.add(id));

    const issues = validateFlow(flow);
    if (issues.length) flowsWithIssues.push({ flow, issues, highCount: issues.filter((i) => i.severity === 'alta').length });

    for (const step of flow.steps) {
      const ref = { flowId: flow.id, flowCode: flow.code, flowName: flow.name, stepId: step.id, stepLabel: step.label || STEP_TYPES[step.type].label };
      if (step.actorId) {
        usedActorIds.add(step.actorId);
        if (!actorIds.has(step.actorId)) brokenReferences.push({ ...ref, refType: 'actor', refId: step.actorId });
      }
      if (step.interfaceId && !interfaceIds.has(step.interfaceId)) {
        brokenReferences.push({ ...ref, refType: 'interface', refId: step.interfaceId });
      }
      step.dataModelIds
        .filter((id) => !dataModelIds.has(id))
        .forEach((id) => brokenReferences.push({ ...ref, refType: 'dataModel', refId: id }));
      step.ruleIds.forEach((id) => {
        usedRuleIds.add(id);
        if (!ruleIds.has(id)) brokenReferences.push({ ...ref, refType: 'rule', refId: id });
      });
      if (flow.kind === 'software' && (step.type === 'task' || step.type === 'system') && !step.interfaceId && step.dataModelIds.length === 0) {
        softwareStepsWithoutBinding.push(ref);
      }
    }
  }

  const implementedBy = new Map();
  softwareFlows
    .filter((f) => f.implementsFlowId)
    .forEach((f) => implementedBy.set(f.implementsFlowId, [...(implementedBy.get(f.implementsFlowId) || []), f]));

  const businessIdSet = ids(businessFlows);
  const businessWithoutSoftware = businessFlows.filter((f) => !implementedBy.has(f.id));
  const softwareWithoutBusiness = softwareFlows.filter((f) => !f.implementsFlowId || !businessIdSet.has(f.implementsFlowId));
  const unusedRules = liveRules.filter((r) => !usedRuleIds.has(r.id));
  const rulesWithoutStory = liveRules.filter((r) => r.linkedStoryIds.length === 0);
  const activeActors = actors.filter((a) => isActiveStatus(a.status));
  const actorsWithoutFlow = activeActors.filter((a) => !usedActorIds.has(String(a.id)));
  const storiesWithoutFlow = stories.filter((s) => !coveredStoryIds.has(String(s.id)));

  const trace = businessFlows.map((flow) => {
    const implementations = implementedBy.get(flow.id) || [];
    const chain = [flow, ...implementations];
    const collect = (pick) => Array.from(new Set(chain.flatMap(pick)));
    return {
      flow,
      implementations,
      storyIds: collect((f) => f.linkedStoryIds),
      ruleIds: collect((f) => f.steps.flatMap((s) => s.ruleIds)),
      interfaceIds: collect((f) => f.steps.map((s) => s.interfaceId).filter(Boolean)),
      dataModelIds: collect((f) => f.steps.flatMap((s) => s.dataModelIds)),
      actorIds: collect((f) => f.steps.map((s) => s.actorId).filter(Boolean))
    };
  });

  const coverage = {
    businessImplementedPct: pct(businessFlows.length - businessWithoutSoftware.length, businessFlows.length),
    storiesCoveragePct: pct(stories.length - storiesWithoutFlow.length, stories.length),
    rulesUsagePct: pct(liveRules.length - unusedRules.length, liveRules.length),
    structuralPct: pct(liveFlows.length - flowsWithIssues.filter((f) => f.highCount > 0).length, liveFlows.length)
  };
  const hasData = liveFlows.length > 0 || liveRules.length > 0;

  return {
    hasData,
    counts: {
      businessFlows: businessFlows.length,
      softwareFlows: softwareFlows.length,
      rules: liveRules.length,
      steps: liveFlows.reduce((acc, f) => acc + f.steps.length, 0),
      decisions: liveFlows.reduce((acc, f) => acc + f.steps.filter((s) => s.type === 'decision').length, 0)
    },
    coverage,
    flowsHealthScore: hasData ? average(Object.values(coverage)) : 0,
    businessWithoutSoftware,
    softwareWithoutBusiness,
    flowsWithIssues: flowsWithIssues.sort((a, b) => b.highCount - a.highCount),
    brokenReferences,
    softwareStepsWithoutBinding,
    unusedRules,
    rulesWithoutStory,
    actorsWithoutFlow,
    storiesWithoutFlow,
    trace
  };
}
