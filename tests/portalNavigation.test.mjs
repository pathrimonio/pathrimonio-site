import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBacklogColumns, groupNavItems, resolveRetiredTab } from '../src/lib/portal/portalNavigation.js';
import { DEFAULT_ROLE_DEFINITIONS, SYSTEM_MODULES } from '../src/auth/permissionsConfig.js';

const item = (id) => ({ id, label: id });

test('el menú del administrador queda en bloques y sin vistas retiradas', () => {
  const allowed = DEFAULT_ROLE_DEFINITIONS.Admin.allowedTabs.filter((id) => id !== 'formalia');
  const groups = groupNavItems(allowed.map(item));
  assert.deepEqual(groups.map((g) => g.id), ['work', 'spec', 'code', 'clients', 'admin']);
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), allowed.length);
  assert.ok(groups.every((g) => g.items.length > 0));
  for (const retired of ['backlog', 'sprints', 'docs']) {
    assert.ok(!SYSTEM_MODULES.some((m) => m.id === retired));
    assert.ok(Object.values(DEFAULT_ROLE_DEFINITIONS).every((role) => !role.allowedTabs.includes(retired)));
  }
});

test('un rol con pocas vistas no ve bloques vacíos y lo desconocido no se pierde', () => {
  const groups = groupNavItems(['stories', 'implementationStatus', 'nuevaVista'].map(item));
  assert.deepEqual(groups.map((g) => g.id), ['spec', 'clients', 'other']);
  assert.equal(groups.at(-1).items[0].id, 'nuevaVista');
});

test('los enlaces viejos caen en la vista que hoy cubre lo mismo', () => {
  assert.deepEqual(resolveRetiredTab('backlog'), { tab: 'stories', storyView: 'backlog' });
  assert.deepEqual(resolveRetiredTab('sprints'), { tab: 'stories', storyView: 'backlog' });
  assert.deepEqual(resolveRetiredTab('docs'), { tab: 'architecture', architectureView: 'docs' });
  assert.equal(resolveRetiredTab('stories'), null);
});

test('el backlog agrupa las historias reales por prioridad', () => {
  const stories = [
    { id: 'US-2', priority: 'Alta', criteria: [{ checked: true }] },
    { id: 'US-1', priority: 'Alta', criteria: [{ checked: false }, { checked: false }] },
    { id: 'US-3', priority: 'Baja', criteria: [] },
    { id: 'US-4', priority: 'Urgentísima', criteria: [] }
  ];
  const columns = buildBacklogColumns(stories);
  assert.deepEqual(columns.map((c) => c.priority), ['Bloqueante', 'Alta', 'Media', 'Baja', 'Sin prioridad']);
  assert.deepEqual(columns[1].stories.map((s) => s.id), ['US-1', 'US-2'], 'las de más criterios pendientes primero');
  assert.equal(columns.reduce((n, c) => n + c.stories.length, 0), stories.length);
});
