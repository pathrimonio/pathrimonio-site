import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInboxStats,
  filterInboxItems,
  validateInboxPayload
} from '../src/lib/projectInbox.js';
import { DEFAULT_ROLE_DEFINITIONS, isTabAllowedForRole } from '../src/auth/permissionsConfig.js';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';

test('validateInboxPayload rechaza proyecto inválido o campos incompletos', () => {
  assert.equal(validateInboxPayload({ project_id: 'all', title: 'Test', description: 'Descripción válida', reporter_name: 'Ana' }).ok, false);
  assert.equal(validateInboxPayload({ project_id: 'pathway', title: 'Hi', description: 'Descripción válida', reporter_name: 'Ana' }).ok, false);
  assert.equal(validateInboxPayload({ project_id: 'pathway', title: 'Bug en login', description: 'corto', reporter_name: 'Ana' }).ok, false);
  assert.equal(validateInboxPayload({ project_id: 'pathway', title: 'Bug en login', description: 'Descripción suficientemente larga', reporter_name: '' }).ok, false);
});

test('validateInboxPayload normaliza un reporte y una sugerencia válidos', () => {
  const report = validateInboxPayload({
    project_id: 'pathway',
    type: 'report',
    title: 'Fallo al guardar hábito',
    description: 'Al marcar un hábito sin internet la app muestra pantalla blanca.',
    severity: 'high',
    module: 'Hábitos',
    environment: 'android',
    app_version: 'v1.0.0',
    source: 'api',
    reporter_name: 'Carlos Tester',
    reporter_email: 'carlos@test.com'
  });

  assert.equal(report.ok, true);
  assert.equal(report.value.project_id, 'pathway');
  assert.equal(report.value.type, 'report');
  assert.equal(report.value.status, 'open');
  assert.equal(report.value.source, 'api');
  assert.match(report.value.id, /^BZN-\d{4}-/);

  const suggestion = validateInboxPayload({
    project_id: 'smatad',
    type: 'suggestion',
    title: 'Exportar guías OCR en lote',
    description: 'Sería muy útil poder seleccionar varias guías y exportarlas juntas.',
    reporter_name: 'Sofía Operaciones'
  });

  assert.equal(suggestion.ok, true);
  assert.equal(suggestion.value.type, 'suggestion');
  assert.equal(suggestion.value.severity, 'medium');
});

test('filterInboxItems y computeInboxStats filtran y calculan métricas por proyecto', () => {
  const items = [
    { id: 'BZN-1', project_id: 'pathway', type: 'report', status: 'open', module: 'Metas', title: 'Error metas', description: 'Detalle 1', reporter_name: 'Ana' },
    { id: 'BZN-2', project_id: 'pathway', type: 'suggestion', status: 'resolved', module: 'Bitácora', title: 'Modo oscuro', description: 'Detalle 2', reporter_name: 'Luis' },
    { id: 'BZN-3', project_id: 'smatad', type: 'report', status: 'in_review', module: 'OCR', title: 'Lectura RUC', description: 'Detalle 3', reporter_name: 'Pedro' }
  ];

  const pathwayItems = filterInboxItems(items, { projectId: 'pathway' });
  assert.equal(pathwayItems.length, 2);
  assert.deepEqual(computeInboxStats(pathwayItems), {
    total: 2,
    open: 1,
    reports: 1,
    suggestions: 1,
    resolved: 1
  });

  const searchRes = filterInboxItems(items, { projectId: 'all', query: 'OCR' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].id, 'BZN-3');
});

test('RBAC habilita Actividad (que incluye el buzón) para todos los roles del portal', () => {
  for (const roleName of Object.keys(DEFAULT_ROLE_DEFINITIONS)) {
    assert.equal(
      isTabAllowedForRole(roleName, 'activity', DEFAULT_ROLE_DEFINITIONS),
      true,
      `El rol ${roleName} debe tener acceso al buzón`
    );
  }
});

test('Repositorio en memoria soporta crear, listar, votar, actualizar y eliminar ítems del buzón', async () => {
  const repo = createMemoryPathcomRepo();
  const created = await repo.createProjectInboxItem({
    id: 'BZN-2026-TEST01',
    project_id: 'pathway',
    type: 'suggestion',
    title: 'Recordatorio semanal',
    description: 'Enviar resumen semanal de metas completadas.',
    status: 'open',
    upvotes: 0,
    reporter_name: 'Tester'
  });

  assert.equal(created.id, 'BZN-2026-TEST01');
  const listed = await repo.listProjectInboxItems({ projectId: 'pathway' });
  assert.equal(listed.length, 1);

  const upvoted = await repo.upvoteProjectInboxItem('BZN-2026-TEST01');
  assert.equal(upvoted.upvotes, 1);

  const updated = await repo.updateProjectInboxItem('BZN-2026-TEST01', {
    status: 'planned',
    staff_response: 'Incluido en el siguiente sprint.'
  });
  assert.equal(updated.status, 'planned');
  assert.equal(updated.staff_response, 'Incluido en el siguiente sprint.');

  const deleted = await repo.deleteProjectInboxItem('BZN-2026-TEST01');
  assert.equal(deleted, true);
  assert.equal((await repo.listProjectInboxItems({ projectId: 'pathway' })).length, 0);
});
