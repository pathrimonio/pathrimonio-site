import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeActorRoleMapping,
  deriveSoftwareRoleFromActor,
  normalizeActorKindFields,
  suggestRoleKey,
  toggleRoleForActor
} from '../src/lib/actors/actorKinds.js';
import { analyzeRolesPillar } from '../src/lib/pathcom/intelligence/rolesPillar.js';
import { buildPriorityActions } from '../src/lib/pathcom/intelligence/priorityActions.js';

const cajero = { id: 'A1', projectId: 'P1', name: 'Cajero', usesSystem: true, softwareRoleIds: ['R1'], description: 'Cobra' };
const cliente = { id: 'A2', projectId: 'P1', name: 'Cliente', usesSystem: false, description: 'Compra' };
const supervisor = {
  id: 'A3',
  projectId: 'P1',
  name: 'Supervisor',
  usesSystem: true,
  softwareRoleIds: [],
  permissionLevel: 'Gestión',
  systemAreas: ['Caja'],
  description: 'Supervisa'
};
const rolCaja = {
  id: 'R1',
  projectId: 'P1',
  kind: 'software_role',
  name: 'Operador de caja',
  permissionLevel: 'Operación Estándar',
  systemAreas: ['Caja'],
  description: 'Acceso a caja'
};
const rolAuditor = { id: 'R2', projectId: 'P1', kind: 'software_role', name: 'Auditor', description: 'Solo lectura' };

test('suggestRoleKey quita tildes y conectores', () => {
  assert.equal(suggestRoleKey('Jefe de Atención al Cliente'), 'jefe_atencion_cliente');
});

test('normalizeActorKindFields: los registros previos quedan como actor del negocio', () => {
  const legacy = normalizeActorKindFields({ name: 'Vendedor', permissionLevel: 'Gestión' });
  assert.equal(legacy.kind, 'business');
  assert.equal(legacy.usesSystem, true);
  assert.deepEqual(legacy.softwareRoleIds, []);
  assert.equal(legacy.roleKey, null);
});

test('normalizeActorKindFields: un actor fuera del sistema pierde sus roles y un rol siempre usa el sistema', () => {
  assert.deepEqual(normalizeActorKindFields({ ...cajero, usesSystem: false }).softwareRoleIds, []);
  const role = normalizeActorKindFields({ kind: 'software_role', name: 'Jefe de Caja', usesSystem: false, softwareRoleIds: ['X'] });
  assert.equal(role.usesSystem, true);
  assert.deepEqual(role.softwareRoleIds, []);
  assert.equal(role.roleKey, 'jefe_caja');
});

test('toggleRoleForActor agrega y quita el vínculo, y marca que usa el sistema', () => {
  const linked = toggleRoleForActor({ ...cliente }, 'R2');
  assert.equal(linked.usesSystem, true);
  assert.deepEqual(linked.softwareRoleIds, ['R2']);
  assert.deepEqual(toggleRoleForActor(linked, 'R2').softwareRoleIds, []);
});

test('deriveSoftwareRoleFromActor copia los permisos del actor previo', () => {
  const role = deriveSoftwareRoleFromActor(supervisor, { id: 'R9', createdAt: '2026-12-04' });
  assert.equal(role.kind, 'software_role');
  assert.equal(role.id, 'R9');
  assert.equal(role.permissionLevel, 'Gestión');
  assert.deepEqual(role.systemAreas, ['Caja']);
  assert.equal(role.roleKey, 'supervisor');
});

test('analyzeActorRoleMapping detecta brechas entre actores, roles y pantallas', () => {
  const mapping = analyzeActorRoleMapping({
    actors: [cajero, cliente, supervisor, rolCaja, rolAuditor, { ...cliente, id: 'A4', name: 'Bodeguero', usesSystem: true, softwareRoleIds: ['R-borrado'] }],
    interfaces: [
      { id: 'I1', title: 'Caja', roles: ['Operador de caja'] },
      { id: 'I2', title: 'Reporte', role: 'Supervisor' }
    ],
    stories: [{ id: 'S1', role: 'Cliente' }]
  });
  assert.deepEqual(mapping.actorsWithoutRole.map((a) => a.id), ['A3']);
  assert.deepEqual(mapping.actorsOutsideSystem.map((a) => a.id), ['A2']);
  assert.deepEqual(mapping.rolesWithoutActor.map((r) => r.id), ['R2']);
  assert.deepEqual(mapping.rolesWithoutScreens.map((r) => r.id), ['R2']);
  assert.deepEqual(mapping.screensWithBusinessActor, [{ interfaceId: 'I2', title: 'Reporte', roleName: 'Supervisor' }]);
  assert.deepEqual(mapping.brokenLinks, [{ actorId: 'A4', actorName: 'Bodeguero', roleId: 'R-borrado' }]);
  assert.deepEqual(mapping.legacyActorsWithAccess.map((a) => a.id), ['A3']);
  assert.equal(mapping.mappedPct, 67);
  assert.equal(mapping.hasIssues, true);
});

test('rolesPillar distingue tipos: sugerencias, completitud, solapamiento y mapeo', () => {
  const report = analyzeRolesPillar({
    actors: [cajero, cliente, supervisor, rolCaja, { ...rolCaja, id: 'R3', name: 'Cajero', description: 'Rol homónimo' }],
    stories: [{ id: 'S1', projectId: 'P1', role: 'Repartidor' }],
    interfaces: [{ id: 'I1', projectId: 'P1', title: 'Panel', roles: ['Administrador'] }]
  });
  const ghosts = Object.fromEntries(report.ghostRoles.map((g) => [g.roleName, g.suggestedActor.kind]));
  assert.equal(ghosts.Repartidor, 'business');
  assert.equal(ghosts.Administrador, 'software_role');
  assert.equal(report.incompleteActors.some((a) => a.id === 'A2'), false, 'un actor del negocio no exige nivel de permiso');
  assert.equal(
    report.overlappingRoles.some((o) => [o.actorA.id, o.actorB.id].sort().join() === 'A1,R3'),
    false,
    'un actor y un rol homónimo no son duplicados'
  );
  assert.equal(report.actorRoleMapping.softwareRoles, 2);
  assert.deepEqual(report.actorRoleMapping.actorsWithoutRole.map((a) => a.id), ['A3']);

  const actions = buildPriorityActions({
    rolesGovernance: report,
    viewRedundancies: { redundantPairs: [], consolidationGroups: [] },
    dataVisibility: { unexposedImportantFields: [] },
    dataModelHealth: { inferredMissingForeignKeys: [], tablesWithoutPrimaryKey: [] },
    businessIntelligence: { uncoveredBiMetricsCount: 0, roleDashboardGaps: [] }
  });
  assert.ok(actions.some((a) => a.id === 'ACT-ACTOR-ROLE-MAPPING' && a.targetTab === 'roles'));
});
