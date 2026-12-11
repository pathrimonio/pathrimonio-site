import { analyzeFlows } from '../flows/flowAnalysis.js';
import { analyzeBusinessIntelligencePillar } from './intelligence/businessIntelligencePillar.js';
import { analyzeDataModelPillar } from './intelligence/dataModelPillar.js';
import { analyzeDataVisibilityPillar } from './intelligence/dataVisibilityPillar.js';
import { buildPriorityActions } from './intelligence/priorityActions.js';
import { analyzeRolesPillar } from './intelligence/rolesPillar.js';
import { getProjectId, isDeprecatedTable } from './intelligence/shared.js';
import { buildViewerWorkspace } from './intelligence/viewerWorkspace.js';
import { analyzeViewsRedundancyPillar } from './intelligence/viewsPillar.js';

/**
 * Ejecuta la auditoría unificada de Pathcom sobre roles, redundancia de vistas,
 * visibilidad de datos en UI, integridad del modelado de datos, procesos y reglas de negocio e inteligencia de negocios.
 */
export function runPathcomWorkspaceIntelligence({
  projectId = 'all',
  projects = [],
  actors = [],
  stories = [],
  interfaces = [],
  dataModels = [],
  businessFlows = [],
  businessRules = [],
  formaliaSessions = [],
  pathLogs = [],
  marketPaths = [],
  inboxItems = [],
  teamMembers = [],
  viewer = null
} = {}) {
  const scopeId = projectId && projectId !== 'all' ? String(projectId) : 'all';
  const inScope = (pid, { allowUnassigned = false } = {}) =>
    scopeId === 'all' || (allowUnassigned && !pid) || String(pid ?? '') === scopeId;
  const matchScope = (item) => inScope(getProjectId(item, ''));

  const scopedProjects = projects.filter((p) => inScope(p.id));
  const scopedActors = actors.filter(matchScope);
  const scopedStories = stories.filter(matchScope);
  const scopedInterfaces = interfaces.filter(matchScope);
  const scopedModelsWithDeprecated = dataModels.filter(matchScope);
  const scopedModels = scopedModelsWithDeprecated.filter((t) => !isDeprecatedTable(t));
  const scopedFlows = businessFlows.filter(matchScope);
  const scopedRules = businessRules.filter(matchScope);
  const scopedInbox = inboxItems.filter((i) => inScope(i.project_id));
  const scopedFormalia = formaliaSessions.filter((s) => inScope(s.project_id, { allowUnassigned: true }));
  const scopedTeam = (Array.isArray(teamMembers) ? teamMembers : []).filter((m) =>
    inScope(m.projectId, { allowUnassigned: true })
  );

  const rolesGovernance = analyzeRolesPillar({
    actors: scopedActors,
    stories: scopedStories,
    interfaces: scopedInterfaces,
    teamMembers: scopedTeam
  });

  const viewRedundancies = analyzeViewsRedundancyPillar({
    interfaces: scopedInterfaces
  });

  const dataVisibility = analyzeDataVisibilityPillar({
    dataModels: scopedModels,
    interfaces: scopedInterfaces
  });

  const dataModelHealth = analyzeDataModelPillar({
    dataModels: scopedModels,
    interfaces: scopedInterfaces
  });

  const flowsGovernance = analyzeFlows({
    flows: scopedFlows,
    rules: scopedRules,
    actors: scopedActors,
    stories: scopedStories,
    interfaces: scopedInterfaces,
    dataModels: scopedModels
  });

  const businessIntelligence = analyzeBusinessIntelligencePillar({
    stories: scopedStories,
    interfaces: scopedInterfaces,
    dataModels: scopedModels,
    formaliaSessions: scopedFormalia,
    pathLogs,
    marketPaths,
    inboxItems: scopedInbox,
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    flowsGovernance
  });

  const priorityActions = buildPriorityActions({
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    businessIntelligence,
    flowsGovernance,
    storiesCount: scopedStories.length
  });

  return {
    generatedAt: new Date().toISOString(),
    scopeProjectId: scopeId,
    scopeLabel:
      scopeId === 'all'
        ? `Todos los proyectos (${scopedProjects.length || 'Consolidado'})`
        : (scopedProjects[0]?.name || scopeId),
    counts: {
      projects: scopedProjects.length,
      actors: scopedActors.length,
      stories: scopedStories.length,
      interfaces: scopedInterfaces.length,
      dataModels: scopedModels.length,
      deprecatedDataModels: scopedModelsWithDeprecated.length - scopedModels.length,
      businessFlows: scopedFlows.length,
      businessRules: scopedRules.length,
      teamMembers: scopedTeam.length
    },
    viewerWorkspace: buildViewerWorkspace({
      viewer,
      rolesGovernance,
      stories: scopedStories,
      interfaces: scopedInterfaces,
      dataVisibility
    }),
    availableInterfaces: scopedInterfaces.map((i) => ({
      id: i.id,
      projectId: getProjectId(i),
      title: i.title,
      module: i.module || 'General'
    })),
    rolesGovernance,
    viewRedundancies,
    dataVisibility,
    dataModelHealth,
    flowsGovernance,
    businessIntelligence,
    priorityActions
  };
}
