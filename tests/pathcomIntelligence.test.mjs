import test from 'node:test';
import assert from 'node:assert/strict';
import { runPathcomWorkspaceIntelligence } from '../src/lib/pathcom/intelligenceAnalyzer.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import pathcomHandler from '../api/v1/pathcom.js';

function makeActor(roleCode, userId = `USR-${roleCode.toUpperCase()}`, email = `${roleCode}@pyme.pe`) {
  return {
    authenticated: roleCode !== 'guest',
    roleCode,
    userId: roleCode === 'guest' ? null : userId,
    userEmail: roleCode === 'guest' ? null : email,
    userName: roleCode === 'guest' ? 'Visitante' : `Test ${roleCode}`,
    timezone: 'America/Lima'
  };
}

function createSampleWorkspaceSeed() {
  return {
    portalProjects: [
      { id: 'proj-retail', name: 'Retail Demo', owner_email: 'owner@pyme.pe', owner_user_id: 'USR-OWNER' },
      { id: 'proj-secret', name: 'Proyecto Confidencial', owner_email: 'other@pyme.pe', owner_user_id: 'USR-OTHER' }
    ],
    portalActors: [
      {
        id: 'ACT-1',
        projectId: 'proj-retail',
        name: 'Administrador',
        category: 'Directivo',
        permissionLevel: 'Control Total',
        systemAreas: ['Ventas', 'Reportes'],
        description: 'Responsable general'
      },
      {
        id: 'ACT-2',
        projectId: 'proj-retail',
        name: 'Auditor Pasivo',
        category: 'Control',
        permissionLevel: 'Solo Lectura',
        systemAreas: ['Auditoría'],
        description: 'Sin pantallas asignadas'
      }
    ],
    portalStories: [
      {
        id: 'US-1',
        projectId: 'proj-retail',
        module: 'Ventas',
        status: 'Completado',
        role: 'Cajero',
        action: 'Registrar venta y cobro diario',
        benefit: 'Control de caja'
      },
      {
        id: 'US-2',
        projectId: 'proj-retail',
        module: 'Reportes',
        status: 'En Progreso',
        role: 'Administrador',
        action: 'Consultar KPIs diarios',
        benefit: 'Decisiones rápidas'
      }
    ],
    portalInterfaces: [
      {
        id: 'INT-1',
        projectId: 'proj-retail',
        number: 'UI-01',
        title: 'Control de Ventas Diarias',
        module: 'Ventas',
        status: 'Aprobado',
        platform: 'Web',
        roles: ['Administrador', 'Cajero'],
        linkedStory: 'US-1',
        fields: {
          objetivo: 'Gestionar el cobro diario de pedidos y revisar montos totales de caja.',
          contenido: 'Listado de pedidos, cliente y total cobrado.'
        },
        dataUsage: [
          { tableId: 'TBL-ORD', tableName: 'orders', attribute: 'order_code', type: 'VARCHAR(32)' },
          { tableId: 'TBL-ORD', tableName: 'orders', attribute: 'total_amount', type: 'NUMERIC(12,2)' }
        ]
      },
      {
        id: 'INT-2',
        projectId: 'proj-retail',
        number: 'UI-02',
        title: 'Resumen de Ventas Diarias',
        module: 'Ventas',
        status: 'Borrador',
        platform: 'Web',
        roles: ['Administrador', 'Cajero'],
        linkedStory: 'US-1',
        fields: {
          objetivo: 'Revisar el cobro diario de pedidos y controlar montos totales.',
          contenido: 'Listado de pedidos, total cobrado y resumen.'
        },
        dataUsage: [
          { tableId: 'TBL-ORD', tableName: 'orders', attribute: 'order_code', type: 'VARCHAR(32)' },
          { tableId: 'TBL-ORD', tableName: 'orders', attribute: 'total_amount', type: 'NUMERIC(12,2)' }
        ]
      },
      {
        id: 'INT-SECRET',
        projectId: 'proj-secret',
        title: 'Bóveda Secreta Privada',
        module: 'Finanzas',
        roles: ['Administrador'],
        fields: { objetivo: 'Confidencial' },
        dataUsage: []
      }
    ],
    portalDataModels: [
      {
        id: 'TBL-CUST',
        projectId: 'proj-retail',
        tableName: 'customers',
        name: 'Clientes',
        module: 'Ventas',
        attributes: [
          { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
          { id: 'c2', name: 'full_name', type: 'TEXT', isPrimary: false, isNullable: false },
          { id: 'c3', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false }
        ]
      },
      {
        id: 'TBL-ORD',
        projectId: 'proj-retail',
        tableName: 'orders',
        name: 'Pedidos',
        module: 'Ventas',
        linkedInterface: 'INT-1',
        attributes: [
          { id: 'o1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false },
          { id: 'o2', name: 'order_code', type: 'VARCHAR(32)', isPrimary: false, isNullable: false },
          { id: 'o3', name: 'customer_id', type: 'UUID', isPrimary: false, isNullable: false, foreignKey: null },
          { id: 'o4', name: 'status', type: 'VARCHAR(40)', isPrimary: false, isNullable: false },
          { id: 'o5', name: 'total_amount', type: 'NUMERIC(12,2)', isPrimary: false, isNullable: false },
          { id: 'o6', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false },
          { id: 'o7', name: 'approved_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: true }
        ]
      },
      {
        id: 'TBL-ISO',
        projectId: 'proj-retail',
        tableName: 'legacy_notes',
        name: 'Notas sin PK',
        module: 'General',
        attributes: [
          { id: 'n1', name: 'note_text', type: 'TEXT', isPrimary: false, isNullable: true }
        ]
      }
    ],
    formaliaSessions: [
      {
        session_id: 'FS-BI-1',
        project_id: 'proj-retail',
        canvas_title: 'Cierre de Caja Retail',
        user_id: 'USR-OWNER',
        user_email: 'owner@pyme.pe',
        process_graph: {
          actors: [{ id: 'a1', name: 'Cajero' }],
          steps: [
            { id: 's1', actor_id: 'a1', label: 'Cuadra efectivo en Excel manual', is_manual_bottleneck: true },
            { id: 's2', actor_id: 'a1', label: 'Emite reporte final', is_manual_bottleneck: false }
          ],
          edges: [{ from: 's1', to: 's2' }]
        }
      }
    ]
  };
}

test('Intelligence Analyzer detecta los 5 pilares: roles, redundancias UI, datos ocultos, modelado BD e Inteligencia de Negocios', () => {
  const seed = createSampleWorkspaceSeed();
  const report = runPathcomWorkspaceIntelligence({
    projectId: 'proj-retail',
    projects: seed.portalProjects,
    actors: seed.portalActors,
    stories: seed.portalStories,
    interfaces: seed.portalInterfaces,
    dataModels: seed.portalDataModels,
    formaliaSessions: seed.formaliaSessions
  });

  // 1. Roles: Cajero sin ficha y Auditor Pasivo huérfano
  assert.equal(report.rolesGovernance.ghostRoles.length, 1);
  assert.equal(report.rolesGovernance.ghostRoles[0].roleName, 'Cajero');
  assert.ok(report.rolesGovernance.orphanActors.some((a) => a.name === 'Auditor Pasivo'));

  // 2. Redundancias en vistas: INT-1 y INT-2 solapan dataUsage, módulo y roles
  assert.equal(report.viewRedundancies.redundantPairs.length, 1);
  assert.ok(report.viewRedundancies.redundantPairs[0].similarityPct >= 65);
  assert.equal(report.viewRedundancies.redundantPairs[0].severity, 'alta');

  // 3. Datos registrados importantes que faltan mostrarse en interfaces (ej. orders.status, customers.full_name)
  assert.ok(
    report.dataVisibility.unexposedImportantFields.some(
      (f) => f.tableName === 'orders' && f.attribute === 'status'
    )
  );
  const statusSuggestion = report.dataVisibility.unexposedImportantFields.find(
    (f) => f.tableName === 'orders' && f.attribute === 'status'
  );
  assert.equal(statusSuggestion.suggestedInterface?.id, 'INT-1');

  // 4. Modelado de datos: legacy_notes sin PK + orders.customer_id sin FK + legacy_notes aislada
  assert.equal(report.dataModelHealth.tablesWithoutPrimaryKey.length, 1);
  assert.equal(report.dataModelHealth.tablesWithoutPrimaryKey[0].tableName, 'legacy_notes');
  assert.ok(
    report.dataModelHealth.inferredMissingForeignKeys.some(
      (fk) => fk.tableName === 'orders' && fk.attribute === 'customer_id' && fk.suggestedForeignKey === 'customers(id)'
    )
  );

  // 5. Inteligencia de Negocios: KPIs de esquema + cuellos Formalia
  assert.ok(report.businessIntelligence.recommendedBiMetrics.some((m) => m.tableName === 'orders'));
  assert.equal(report.businessIntelligence.kpis.formaliaManualBottlenecks, 1);
  assert.equal(report.businessIntelligence.kpis.storiesCompletionPct, 50);
});

test('Herramientas sdd_intelligence_tool respetan RBAC y permiten corregir roles, vincular datos en UI y reparar FKs', async () => {
  const seed = createSampleWorkspaceSeed();
  const repo = createMemoryPathcomRepo(seed);
  const owner = makeActor('partner', 'USR-OWNER', 'owner@pyme.pe');
  const collab = makeActor('collaborator');
  const guest = makeActor('guest');

  // Guest bloqueado por RBAC
  const guestRes = await executePathcomTool({
    actor: guest,
    toolName: 'sdd_intelligence_tool',
    operation: 'analyze_workspace_intelligence',
    args: { project_id: 'all' },
    repo
  });
  assert.equal(guestRes.ok, false);
  assert.equal(guestRes.rbac_denied, true);

  // Partner (owner@pyme.pe) ve proj-retail pero NO ve proj-secret
  const ownerAudit = await executePathcomTool({
    actor: owner,
    toolName: 'sdd_intelligence_tool',
    operation: 'analyze_workspace_intelligence',
    args: { project_id: 'all' },
    repo
  });
  assert.equal(ownerAudit.ok, true);
  assert.equal(ownerAudit.data.report.counts.projects, 1);
  assert.ok(!ownerAudit.data.report.availableInterfaces.some((i) => i.id === 'INT-SECRET'));

  // Owner crea ficha del rol faltante 'Cajero'
  const actorFix = await executePathcomTool({
    actor: owner,
    toolName: 'sdd_intelligence_tool',
    operation: 'register_missing_actor',
    args: { project_id: 'proj-retail', name: 'Cajero', system_areas: ['Ventas'] },
    repo
  });
  assert.equal(actorFix.ok, true);

  // Owner vincula orders.status dentro de INT-1
  const bindFix = await executePathcomTool({
    actor: owner,
    toolName: 'sdd_intelligence_tool',
    operation: 'bind_data_to_interface',
    args: {
      interface_id: 'INT-1',
      data_model_id: 'TBL-ORD',
      table_name: 'orders',
      attribute: 'status',
      data_type: 'VARCHAR(40)'
    },
    repo
  });
  assert.equal(bindFix.ok, true);

  // Non-staff NO puede ejecutar apply_data_model_fix; Collaborator SÍ puede
  const partnerSchemaDenied = await executePathcomTool({
    actor: owner,
    toolName: 'sdd_intelligence_tool',
    operation: 'apply_data_model_fix',
    args: {
      data_model_id: 'TBL-ORD',
      attribute: 'customer_id',
      fix_type: 'set_foreign_key',
      foreign_key: 'customers(id)'
    },
    repo
  });
  assert.equal(partnerSchemaDenied.ok, false);
  assert.equal(partnerSchemaDenied.rbac_denied, true);

  const collabSchemaFix = await executePathcomTool({
    actor: collab,
    toolName: 'sdd_intelligence_tool',
    operation: 'apply_data_model_fix',
    args: {
      data_model_id: 'TBL-ORD',
      attribute: 'customer_id',
      fix_type: 'set_foreign_key',
      foreign_key: 'customers(id)'
    },
    repo
  });
  assert.equal(collabSchemaFix.ok, true);

  // Re-analizar confirma las 3 mejoras aplicadas
  const afterAudit = await executePathcomTool({
    actor: collab,
    toolName: 'sdd_intelligence_tool',
    operation: 'analyze_workspace_intelligence',
    args: { project_id: 'proj-retail' },
    repo
  });
  assert.equal(afterAudit.data.report.rolesGovernance.ghostRoles.length, 0);
  assert.equal(
    afterAudit.data.report.dataVisibility.unexposedImportantFields.some(
      (f) => f.tableName === 'orders' && f.attribute === 'status'
    ),
    false
  );
  assert.equal(afterAudit.data.report.dataModelHealth.inferredMissingForeignKeys.length, 0);
});

test('Pathcom chat determinista y endpoint /api/v1/pathcom/intelligence responden hallazgos reales con protección RBAC', async () => {
  const seed = createSampleWorkspaceSeed();
  const repo = createMemoryPathcomRepo(seed);
  const admin = makeActor('admin');

  const turn = await runPathcomAgentTurn({
    message:
      'Analiza roles, redundancias en vistas, datos importantes ocultos en interfaces, modelado de datos e inteligencia de negocios del proyecto proj-retail',
    actor: admin,
    repo
  });
  assert.equal(turn.rbac_denied, false);
  assert.match(turn.reply_text, /Cajero/);
  assert.match(turn.reply_text, /Control de Ventas Diarias/);
  assert.match(turn.reply_text, /orders\.status/);
  assert.match(turn.reply_text, /customers\(id\)/);

  // API Handler GET /api/v1/pathcom/intelligence sin token -> 403 Forbidden
  const resAnon = {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(p) {
      this.body = p;
      return this;
    }
  };
  await pathcomHandler(
    { method: 'GET', url: '/api/v1/pathcom/intelligence', query: { action: 'intelligence' }, headers: {} },
    resAnon
  );
  assert.equal(resAnon.statusCode, 403);
  assert.equal(resAnon.body.rbac_denied, true);
});

test('Pathcom vincula equipo, rol del usuario y consolidación de vistas al proyecto activo', () => {
  const report = runPathcomWorkspaceIntelligence({
    projectId: 'p1',
    actors: [
      { id: 'A1', projectId: 'p1', name: 'Gerente', category: 'Directivo', permissionLevel: 'Control Total', systemAreas: ['Ventas'], assignedWorker: 'ex@pyme.pe' },
      { id: 'A2', projectId: 'p1', name: 'Cajero', systemAreas: ['Ventas'] },
      { id: 'A9', projectId: 'p2', name: 'Ajeno', systemAreas: [] }
    ],
    stories: [{ id: 'S1', projectId: 'p1', role: 'Cajero', status: 'Pendiente', action: 'Cobrar' }],
    interfaces: ['Registro de ventas', 'Registro de ventas diario', 'Registro de ventas copia'].map((title, i) => ({
      id: `I${i}`,
      projectId: 'p1',
      title,
      module: 'Ventas',
      roles: ['Cajero'],
      dataUsage: [{ tableName: 'ventas', attribute: 'total' }]
    })),
    dataModels: [
      { id: 'T1', projectId: 'p1', tableName: 'ventas', module: 'Ventas', attributes: [{ name: 'id', isPrimary: true }, { name: 'total' }, { name: 'status' }, { name: 'cliente_id' }] }
    ],
    teamMembers: [
      { id: 'U1', projectId: 'p1', email: 'bob@pyme.pe', name: 'Bob', projectRole: 'Cajero' },
      { id: 'U2', projectId: 'p2', email: 'otro@pyme.pe', name: 'Otro', projectRole: 'Admin' }
    ],
    viewer: { email: 'bob@pyme.pe', name: 'Bob', projectRole: 'Cajero' }
  });

  const staffing = report.rolesGovernance.teamStaffing;
  assert.equal(staffing.teamSize, 1);
  assert.equal(staffing.unstaffedActors[0].suggestedMember.email, 'bob@pyme.pe');
  assert.equal(staffing.staleAssignments[0].id, 'A1');

  assert.equal(report.viewRedundancies.consolidationGroups.length, 1);
  assert.equal(report.viewRedundancies.consolidationGroups[0].size, 3);

  assert.equal(report.viewerWorkspace.interfaces.length, 3);
  assert.equal(report.viewerWorkspace.pendingStoriesCount, 1);
  assert.ok(report.viewerWorkspace.hiddenRelevantFields.some((f) => f.attribute === 'status'));

  assert.equal(report.businessIntelligence.roleDashboardGaps[0].roleName, 'Gerente');
  assert.ok(report.dataModelHealth.suggestedIndexes.some((i) => i.attribute === 'cliente_id'));
  assert.ok(report.priorityActions.some((a) => a.id === 'ACT-ROLE-STAFFING'));
});

function redundantTablesSeed() {
  const T = (id, tableName, cols, status) => ({
    id,
    projectId: 'sihay',
    tableName,
    status,
    attributes: [{ name: 'id', isPrimary: true }, ...cols.map((c) => (typeof c === 'string' ? { name: c } : c)), { name: 'created_at' }]
  });
  return {
    portalProjects: [{ id: 'sihay', name: 'SiHay', owner_email: 'owner@pyme.pe', owner_user_id: 'USR-OWNER' }],
    portalDataModels: [
      T('M1', 'users', ['email', 'name', 'phone']),
      T('M2', 'businesses', ['name', 'ruc', 'address']),
      T('M3', 'businesses_old', ['name', 'ruc', 'address']),
      T('M4', 'bi.dim_user', ['user_id', 'email', 'name']),
      T('M5', 'bi.dim_business', ['business_id', 'name', 'ruc']),
      T('M6', 'favorites', [{ name: 'user_id', foreignKey: 'users(id)' }, 'business_id']),
      T('M7', 'user', ['email', 'name', 'phone']),
      T('M8', 'reviews', [{ name: 'user_id', foreignKey: 'user(id)' }, 'rating', 'comment']),
      T('M9', 'user_profiles', ['bio', 'avatar', { name: 'user_id', foreignKey: 'users(id)' }]),
      T('M10', 'pedidos', ['total', 'estado', 'notas'])
    ]
  };
}

test('El modelo estrella bi.* no genera FKs, tablas aisladas ni duplicados falsos', () => {
  const report = runPathcomWorkspaceIntelligence({ projectId: 'sihay', dataModels: redundantTablesSeed().portalDataModels });
  const dm = report.dataModelHealth;
  assert.ok(!dm.inferredMissingForeignKeys.some((f) => f.tableName.startsWith('bi.')));
  assert.ok(!dm.isolatedTables.some((t) => t.tableName.startsWith('bi.')));
  assert.ok(!dm.redundantTables.some((f) => f.redundant.tableName.startsWith('bi.') || f.canonical.tableName.startsWith('bi.')));
  assert.ok(!dm.redundantTables.some((f) => f.redundant.tableName === 'user_profiles'));
  assert.equal(dm.analyticalTablesCount, 2);

  const byRedundant = Object.fromEntries(dm.redundantTables.map((f) => [f.redundant.tableName, f]));
  assert.equal(byRedundant.businesses_old.safeToDeprecate, true);
  assert.equal(byRedundant.user.canonical.tableName, 'users');
  assert.equal(byRedundant.user.autoMigratable, true);
  assert.deepEqual(byRedundant.user.fkRepoints.map((r) => `${r.tableName}.${r.attribute}->${r.foreignKey}`), ['reviews.user_id->users(id)']);
});

test('"limpia tablas redundantes" ejecuta la limpieza (tras confirmar el riesgo) en vez de repetir la auditoría', async () => {
  const repo = createMemoryPathcomRepo(redundantTablesSeed());
  const ask = await runPathcomAgentTurn({
    message: 'Si, limpia tablas redundantes',
    actor: makeActor('admin'),
    repo,
    contextProjectId: 'sihay'
  });
  assert.deepEqual(ask.tool_executions.map((t) => t.operation), ['cleanup_redundant_tables']);
  assert.equal(ask.tool_executions[0].pending_confirmation, true);
  assert.equal(ask.tool_executions[0].data.risk_assessment.targetFound, true);

  const turn = await runPathcomAgentTurn({ message: 'confirmo', actor: makeActor('admin'), repo, contextProjectId: 'sihay' });
  assert.match(turn.reply_text, /Limpieza aplicada/);

  const snap = await repo.listPortalWorkspaceSnapshot({ projectId: 'sihay', actor: makeActor('admin') });
  const byName = Object.fromEntries(snap.dataModels.map((m) => [m.tableName, m]));
  assert.equal(byName.businesses_old.status, 'Obsoleto');
  assert.equal(byName.user.status, 'Obsoleto');
  assert.equal(byName.reviews.attributes.find((a) => a.name === 'user_id').foreignKey, 'users(id)');
  assert.notEqual(byName.users.status, 'Obsoleto');

  const after = runPathcomWorkspaceIntelligence({ projectId: 'sihay', ...snap });
  assert.equal(after.dataModelHealth.redundantTables.length, 0);
  assert.equal(after.counts.deprecatedDataModels, 2);
});

test('Fuera del equipo técnico la limpieza de tablas pasa por la Bandeja de Aprobaciones', async () => {
  const repo = createMemoryPathcomRepo(redundantTablesSeed());
  const owner = makeActor('user', 'USR-OWNER', 'owner@pyme.pe');
  const pending = await executePathcomTool({
    actor: owner,
    toolName: 'sdd_intelligence_tool',
    operation: 'cleanup_redundant_tables',
    args: { project_id: 'sihay', apply: true },
    repo
  });
  assert.equal(pending.pending_confirmation, true);
  const res = await executePathcomTool({
    actor: owner,
    toolName: 'change_risk_tool',
    operation: 'confirm_change',
    args: { decision_id: pending.data.decision_id },
    repo,
    userTurn: { message: 'confirmo' }
  });
  assert.equal(res.ok, true);
  assert.ok(res.data.queued_action);
  const before = await repo.listPortalWorkspaceSnapshot({ projectId: 'sihay', actor: makeActor('admin') });
  assert.ok(!before.dataModels.some((m) => m.status === 'Obsoleto'));

  await repo.resolveActionQueueItem({ id: res.data.queued_action.id, decision: 'APPROVED', reviewerEmail: 'admin@pyme.pe' });
  const after = await repo.listPortalWorkspaceSnapshot({ projectId: 'sihay', actor: makeActor('admin') });
  assert.deepEqual(after.dataModels.filter((m) => m.status === 'Obsoleto').map((m) => m.tableName).sort(), ['businesses_old', 'user']);
});

test('Preguntar por tablas redundantes sin pedir limpieza solo devuelve el plan', async () => {
  const repo = createMemoryPathcomRepo(redundantTablesSeed());
  const turn = await runPathcomAgentTurn({
    message: '¿Qué tablas redundantes hay?',
    actor: makeActor('admin'),
    repo,
    contextProjectId: 'sihay'
  });
  assert.equal(turn.tool_executions[0].operation, 'cleanup_redundant_tables');
  assert.match(turn.reply_text, /Plan de limpieza/);
  const snap = await repo.listPortalWorkspaceSnapshot({ projectId: 'sihay', actor: makeActor('admin') });
  assert.ok(!snap.dataModels.some((m) => m.status === 'Obsoleto'));
});
