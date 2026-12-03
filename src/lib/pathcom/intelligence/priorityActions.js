export function buildPriorityActions({
  rolesGovernance,
  viewRedundancies,
  dataVisibility,
  dataModelHealth,
  businessIntelligence
}) {
  const actions = [];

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
