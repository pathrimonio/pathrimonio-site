export function buildPriorityActions({
  rolesGovernance,
  viewRedundancies,
  dataVisibility,
  dataModelHealth,
  businessIntelligence,
  flowsGovernance = null,
  storiesCount = 0
}) {
  const actions = [];

  if (flowsGovernance) actions.push(...buildFlowActions(flowsGovernance, storiesCount));

  if (rolesGovernance.ghostRoles.length > 0) {
    const first = rolesGovernance.ghostRoles[0];
    actions.push({
      id: 'ACT-GHOST-ROLES',
      pillar: 'roles',
      severity: 'alta',
      title: `${rolesGovernance.ghostRoles.length} rol(es) usados en interfaces/historias sin ficha formal en Actores`,
      detail: `Por ejemplo "${first.roleName}" aparece en ${first.usedInInterfaces.length} vista(s) y ${first.usedInStories.length} historia(s) sin registro oficial en Actores & Roles.`,
      targetTab: 'roles'
    });
  }

  const mapping = rolesGovernance.actorRoleMapping;
  // Solo tiene sentido exigir el mapeo cuando el proyecto ya modela roles del software.
  if (mapping && mapping.softwareRoles > 0 && (mapping.actorsWithoutRole.length || mapping.screensWithBusinessActor.length)) {
    const parts = [];
    if (mapping.actorsWithoutRole.length) {
      parts.push(`${mapping.actorsWithoutRole.length} actor(es) que usan el sistema sin rol de usuario (p. ej. "${mapping.actorsWithoutRole[0].name}")`);
    }
    if (mapping.screensWithBusinessActor.length) {
      const screen = mapping.screensWithBusinessActor[0];
      parts.push(`${mapping.screensWithBusinessActor.length} pantalla(s) asignadas a un actor del negocio en vez de a un rol (p. ej. "${screen.title || screen.interfaceId}" → ${screen.roleName})`);
    }
    actions.push({
      id: 'ACT-ACTOR-ROLE-MAPPING',
      pillar: 'roles',
      severity: 'media',
      title: `Mapeo Actor ↔ Rol del software incompleto (${mapping.mappedPct}% de actores con rol)`,
      detail: `${parts.join('; ')}. Complétalo en Actores & Roles › Matriz Actor ↔ Rol.`,
      targetTab: 'roles'
    });
  }

  if (viewRedundancies.redundantPairs.length > 0) {
    const top = viewRedundancies.redundantPairs[0];
    const topGroup = viewRedundancies.consolidationGroups[0];
    actions.push({
      id: 'ACT-VIEW-REDUNDANCY',
      pillar: 'views',
      severity: top.severity,
      title: `${viewRedundancies.consolidationGroups.length} grupo(s) de vistas consolidables (${viewRedundancies.redundantPairs.length} par(es) redundantes)`,
      detail:
        topGroup && topGroup.size > 2
          ? topGroup.recommendation
          : `"${top.viewA.title}" y "${top.viewB.title}" muestran ${top.similarityPct}% de solapamiento (${top.sharedFields.length} campos compartidos).`,
      targetTab: 'views'
    });
  }

  if (dataVisibility.unexposedImportantFields.length > 0) {
    const topField = dataVisibility.unexposedImportantFields[0];
    actions.push({
      id: 'ACT-UNEXPOSED-DATA',
      pillar: 'data_visibility',
      severity: 'alta',
      title: `${dataVisibility.unexposedImportantFields.length} dato(s) registrados importantes sin mostrarse en interfaces`,
      detail: `Ejemplo: ${topField.tableName}.${topField.attribute} (${topField.importanceReason})${topField.suggestedInterface ? ` → sugerido para "${topField.suggestedInterface.title}"` : ''}.`,
      targetTab: 'data_visibility'
    });
  }

  if (dataModelHealth.inferredMissingForeignKeys.length > 0 || dataModelHealth.tablesWithoutPrimaryKey.length > 0) {
    actions.push({
      id: 'ACT-SCHEMA-INTEGRITY',
      pillar: 'data_model',
      severity: dataModelHealth.tablesWithoutPrimaryKey.length > 0 ? 'alta' : 'media',
      title: `Mejoras estructurales en Modelado de Datos (${dataModelHealth.inferredMissingForeignKeys.length} FKs por vincular, ${dataModelHealth.tablesWithoutPrimaryKey.length} sin PK)`,
      detail: `Detectadas columnas *_id sin clave foránea formal o tablas aisladas que debilitan la integridad relacional.`,
      targetTab: 'data_model'
    });
  }

  if (businessIntelligence.uncoveredBiMetricsCount > 0) {
    actions.push({
      id: 'ACT-BI-COVERAGE',
      pillar: 'bi',
      severity: 'media',
      title: `${businessIntelligence.uncoveredBiMetricsCount} KPI(s) de Inteligencia de Negocios derivables aún sin panel visual`,
      detail: `Tus tablas tienen columnas de estado, fechas SLA y métricas numéricas listas para cuadros de mando ejecutivos.`,
      targetTab: 'bi'
    });
  }

  const staffing = rolesGovernance.teamStaffing;
  if (staffing && (staffing.unstaffedActors.length > 0 || staffing.staleAssignments.length > 0)) {
    const first = staffing.unstaffedActors[0] || staffing.staleAssignments[0];
    actions.push({
      id: 'ACT-ROLE-STAFFING',
      pillar: 'roles',
      severity: staffing.staleAssignments.length > 0 ? 'alta' : 'media',
      title: `${staffing.unstaffedActors.length} rol(es) sin responsable y ${staffing.staleAssignments.length} asignado(s) a personas fuera del equipo`,
      detail: `Ejemplo: "${first.name}". Asigna a un miembro del proyecto para que reciba sus historias e interfaces.`,
      targetTab: 'roles'
    });
  }

  if (businessIntelligence.roleDashboardGaps.length > 0) {
    const gap = businessIntelligence.roleDashboardGaps[0];
    actions.push({
      id: 'ACT-ROLE-DASHBOARD',
      pillar: 'bi',
      severity: 'media',
      title: `${businessIntelligence.roleDashboardGaps.length} rol(es) de decisión sin panel de indicadores`,
      detail: `"${gap.roleName}" no tiene una vista analítica asignada${gap.suggestedKpis[0] ? `; empieza por "${gap.suggestedKpis[0]}"` : ''}.`,
      targetTab: 'bi'
    });
  }

  if (rolesGovernance.orphanActors.length > 0) {
    actions.push({
      id: 'ACT-ORPHAN-ROLES',
      pillar: 'roles',
      severity: 'media',
      title: `${rolesGovernance.orphanActors.length} actor(es) sin historias ni pantallas asignadas`,
      detail: `Revisa si siguen vigentes o asígnales vistas e historias para cerrar brechas operativas.`,
      targetTab: 'roles'
    });
  }

  return actions;
}

function buildFlowActions(flows, storiesCount) {
  const actions = [];
  if (!flows.hasData) {
    if (storiesCount > 0) {
      actions.push({
        id: 'ACT-FLOWS-MISSING',
        pillar: 'flows',
        severity: 'media',
        title: 'El proyecto no tiene procesos de negocio ni reglas modelados',
        detail: `Hay ${storiesCount} historia(s) sin un proceso que explique cómo opera el negocio. Modela los procesos principales y sus reglas en Procesos & Flujos.`,
        targetTab: 'flows'
      });
    }
    return actions;
  }

  const broken = flows.flowsWithIssues.filter((f) => f.highCount > 0);
  if (broken.length > 0 || flows.brokenReferences.length > 0) {
    const first = broken[0]?.flow;
    actions.push({
      id: 'ACT-FLOWS-STRUCTURE',
      pillar: 'flows',
      severity: 'alta',
      title: `${broken.length} flujo(s) con errores de estructura y ${flows.brokenReferences.length} referencia(s) rotas`,
      detail: first
        ? `${first.code} "${first.name}": ${broken[0].issues.find((i) => i.severity === 'alta')?.message || 'revisa sus pasos'}`
        : 'Hay pasos que apuntan a actores, interfaces, tablas o reglas que ya no existen.',
      targetTab: 'flows'
    });
  }

  if (flows.businessWithoutSoftware.length > 0) {
    const first = flows.businessWithoutSoftware[0];
    actions.push({
      id: 'ACT-FLOWS-UNIMPLEMENTED',
      pillar: 'flows',
      severity: 'media',
      title: `${flows.businessWithoutSoftware.length} proceso(s) de negocio sin flujo de software que los implemente`,
      detail: `Por ejemplo ${first.code} "${first.name}". Define cómo lo resuelve el sistema: pantallas, tablas y reglas.`,
      targetTab: 'flows'
    });
  }

  if (flows.unusedRules.length > 0) {
    actions.push({
      id: 'ACT-RULES-UNUSED',
      pillar: 'flows',
      severity: 'media',
      title: `${flows.unusedRules.length} regla(s) de negocio vigentes que ningún paso aplica`,
      detail: `Ejemplo: ${flows.unusedRules[0].code} "${flows.unusedRules[0].name}". Asígnala al paso donde debe validarse o márcala como derogada.`,
      targetTab: 'flows'
    });
  }

  if (flows.storiesWithoutFlow.length > 0) {
    actions.push({
      id: 'ACT-STORIES-WITHOUT-FLOW',
      pillar: 'flows',
      severity: 'baja',
      title: `${flows.storiesWithoutFlow.length} historia(s) de usuario fuera de cualquier flujo`,
      detail: 'Enlázalas al proceso o flujo de software que las cubre para cerrar la trazabilidad.',
      targetTab: 'flows'
    });
  }
  return actions;
}
