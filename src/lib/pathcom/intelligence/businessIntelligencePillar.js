import { clampScore, getInterfaceDataUsage, getProjectId, getTableAttrs, getTableName, isAnalyticalInterface, isCompletedStatus, isDecisionRole, isInactiveStatus, norm } from './shared.js';

export function analyzeBusinessIntelligencePillar({
  stories,
  interfaces,
  dataModels,
  formaliaSessions = [],
  pathLogs = [],
  marketPaths = [],
  inboxItems = [],
  rolesGovernance,
  viewRedundancies,
  dataVisibility,
  dataModelHealth,
  flowsGovernance = null
}) {
  const completedStories = stories.filter((s) => isCompletedStatus(s.status)).length;
  const storiesCompletionPct = stories.length ? Math.round((completedStories / stories.length) * 100) : 0;

  const approvedInterfaces = interfaces.filter((i) => /aprob|live|producc/i.test(String(i.status || ''))).length;
  const interfacesApprovalPct = interfaces.length ? Math.round((approvedInterfaces / interfaces.length) * 100) : 0;

  const analyticalIfaces = interfaces.filter(isAnalyticalInterface);
  const analyticalBoundFields = new Set(
    analyticalIfaces.flatMap((iface) =>
      getInterfaceDataUsage(iface).map((u) => `${norm(u.tableName)}.${norm(u.attribute)}`)
    )
  );

  const recommendedBiMetrics = [];
  for (const table of dataModels) {
    const tName = getTableName(table);
    const attrs = getTableAttrs(table);
    const pid = getProjectId(table);

    const statusCol = attrs.find((a) => /(status|estado|cms_state|stage|priorit)/i.test(a.name));
    const metricCol = attrs.find((a) =>
      /(total|amount|price|precio|monto|balance|saldo|credit|stock|score|rating|progress|duration|qty|quantity)/i.test(a.name)
    );
    const dateCols = attrs.filter((a) => /(created_at|updated_at|approved_at|recorded_at|due_date|fecha)/i.test(a.name));

    if (statusCol) {
      const covered = analyticalBoundFields.has(`${norm(tName)}.${norm(statusCol.name)}`);
      recommendedBiMetrics.push({
        id: `BI-STATUS-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Embudo y tasa por estado de ${table.name || tName}`,
        formula: `COUNT(*) GROUP BY ${tName}.${statusCol.name}`,
        sourceColumn: `${tName}.${statusCol.name}`,
        dimensionType: 'Distribución / Embudo',
        coveredInUi: covered
      });
    }
    if (metricCol) {
      const covered = analyticalBoundFields.has(`${norm(tName)}.${norm(metricCol.name)}`);
      recommendedBiMetrics.push({
        id: `BI-METRIC-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Acumulado y promedio de ${metricCol.name} (${table.name || tName})`,
        formula: `SUM / AVG(${tName}.${metricCol.name})`,
        sourceColumn: `${tName}.${metricCol.name}`,
        dimensionType: 'Rendimiento / Valor',
        coveredInUi: covered
      });
    }
    if (dateCols.length >= 2) {
      const colPair = `${dateCols[0].name} → ${dateCols[1].name}`;
      const covered = dateCols.some((c) => analyticalBoundFields.has(`${norm(tName)}.${norm(c.name)}`));
      recommendedBiMetrics.push({
        id: `BI-SLA-${table.id}`,
        projectId: pid,
        tableName: tName,
        tableLabel: table.name || tName,
        module: table.module || 'General',
        kpiTitle: `Tiempo de ciclo (SLA) en ${table.name || tName}`,
        formula: `AVG(${colPair})`,
        sourceColumn: `${tName}.${dateCols[0].name}`,
        dimensionType: 'Velocidad / SLA',
        coveredInUi: covered
      });
    }
  }

  let totalSteps = 0;
  let manualBottlenecks = 0;
  const bottleneckCanvases = [];
  for (const s of formaliaSessions) {
    const stepsCount = Number(s.steps_count ?? s.process_graph?.steps?.length ?? 0);
    const bottlenecks = Number(
      s.bottlenecks_count ??
        (Array.isArray(s.process_graph?.steps)
          ? s.process_graph.steps.filter((st) => st.is_manual_bottleneck).length
          : 0)
    );
    totalSteps += stepsCount;
    manualBottlenecks += bottlenecks;
    if (bottlenecks > 0) {
      bottleneckCanvases.push({
        session_id: s.session_id || s.id,
        title: s.canvas_title || s.title || s.process_name || 'Lienzo Formalia',
        bottlenecks,
        stepsCount
      });
    }
  }
  const automationOpportunityPct = totalSteps > 0 ? Math.round((manualBottlenecks / totalSteps) * 100) : 0;

  const totalMinutesLogged = pathLogs.reduce((acc, l) => acc + (Number(l.duration_minutes) || 0), 0);
  const validatedMarketCount = marketPaths.filter((m) => m.status === 'VALIDATED' || m.is_patrimonio_validated).length;
  const openBugsCount = inboxItems.filter((i) => i.type === 'bug' && !/resuelto|cerrado|done/i.test(String(i.status || ''))).length;
  const topSuggestions = [...inboxItems]
    .filter((i) => i.type === 'suggestion')
    .sort((a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0))
    .slice(0, 3)
    .map((s) => ({ id: s.id, title: s.title, upvotes: Number(s.upvotes || 0), projectId: s.project_id }));

  // Un proyecto sin procesos modelados no se penaliza en la nota global: ese hueco lo señala una acción prioritaria.
  const pillarScores = [
    rolesGovernance.rolesHealthScore,
    viewRedundancies.viewsEfficiencyScore,
    dataVisibility.dataCoveragePct,
    dataModelHealth.schemaHealthScore,
    ...(flowsGovernance?.hasData ? [flowsGovernance.flowsHealthScore] : [])
  ];
  const globalScore = clampScore(pillarScores.reduce((acc, v) => acc + v, 0) / pillarScores.length);

  const roleDashboardGaps = analyzeRoleDashboardGaps({ rolesGovernance, interfaces, recommendedBiMetrics });
  const staffing = rolesGovernance.teamStaffing;

  return {
    globalScore,
    kpis: {
      teamSize: staffing?.teamSize || 0,
      staffedRolesPct: staffing?.staffedRolesPct ?? 100,
      decisionRolesWithoutDashboard: roleDashboardGaps.length,
      storiesTotal: stories.length,
      storiesCompleted: completedStories,
      storiesCompletionPct,
      interfacesTotal: interfaces.length,
      interfacesApproved: approvedInterfaces,
      interfacesApprovalPct,
      analyticalInterfacesCount: analyticalIfaces.length,
      pathLogsCount: pathLogs.length,
      totalMinutesLogged,
      validatedMarketCount,
      openBugsCount,
      formaliaCanvasesCount: formaliaSessions.length,
      formaliaTotalSteps: totalSteps,
      formaliaManualBottlenecks: manualBottlenecks,
      automationOpportunityPct
    },
    bottleneckCanvases: bottleneckCanvases.sort((a, b) => b.bottlenecks - a.bottlenecks).slice(0, 5),
    topSuggestions,
    roleDashboardGaps,
    recommendedBiMetrics: recommendedBiMetrics.slice(0, 24),
    uncoveredBiMetricsCount: recommendedBiMetrics.filter((m) => !m.coveredInUi).length
  };
}

function analyzeRoleDashboardGaps({ rolesGovernance, interfaces, recommendedBiMetrics }) {
  const analyticalIds = new Set(interfaces.filter(isAnalyticalInterface).map((i) => String(i.id)));
  return rolesGovernance.actors
    .filter((a) => !isInactiveStatus(a.status) && isDecisionRole(a))
    .filter((a) => !a.interfaceIds.some((id) => analyticalIds.has(String(id))))
    .map((a) => {
      const areas = new Set(a.systemAreas.map(norm));
      const relevant = recommendedBiMetrics.filter(
        (m) => String(m.projectId) === String(a.projectId) && (areas.size === 0 || areas.has(norm(m.module)))
      );
      const pool = relevant.length ? relevant : recommendedBiMetrics.filter((m) => String(m.projectId) === String(a.projectId));
      return {
        actorId: a.id,
        projectId: a.projectId,
        roleName: a.name,
        category: a.category,
        suggestedKpis: pool.slice(0, 3).map((m) => m.kpiTitle)
      };
    });
}
