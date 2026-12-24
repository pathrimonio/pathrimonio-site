import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivityFeed, excludeRoutineAudit } from '../src/lib/portal/activityFeed.js';
import { dropDormantTabs, resolveRetiredTab } from '../src/lib/portal/portalNavigation.js';
import { loadRoleDefinitions, ROLE_PERMISSIONS_STORAGE_KEY } from '../src/auth/permissionsConfig.js';

const inboxItems = [
  { id: 'BZN-1', project_id: 'pathway', type: 'report', title: 'Falla el login', created_at: '2026-12-01T10:00:00Z' },
  { id: 'BZN-2', project_id: 'smatad', type: 'suggestion', title: 'Modo oscuro', created_at: '2026-12-03T10:00:00Z' }
];
const pathLogs = [{ id: 'LOG-1', title: 'Avance de rutas', recorded_at: '2026-12-02T10:00:00Z', source: 'PATHWAY', progress_percent: 40 }];
const auditLogs = [
  { id: 'AUD-1', action_type: 'release', summary: 'Despliegue', target_id: 'pathrimonio-site', metadata: { project_id: 'pathway' }, created_at: '2026-12-04T10:00:00Z' },
  { id: 'AUD-2', action_type: 'bugfix', summary: 'Arreglo SMATAD', target_id: 'smatad', metadata: {}, created_at: '2026-11-30T10:00:00Z' }
];

test('Actividad junta buzón, avances y bitácora del proyecto, de lo más reciente a lo más antiguo', () => {
  const feed = buildActivityFeed({ inboxItems, pathLogs, auditLogs, projectId: 'pathway' });
  assert.deepEqual(feed.map((e) => e.key), ['audit:AUD-1', 'progress:LOG-1', 'inbox:BZN-1']);
  assert.equal(feed[1].tag, 'Pathway');
  assert.equal(feed[1].detail, '40%');
});

test('con «todos los proyectos» no se filtra nada y el límite se respeta', () => {
  const feed = buildActivityFeed({ inboxItems, pathLogs, auditLogs, projectId: 'all' });
  assert.equal(feed.length, 5);
  assert.equal(buildActivityFeed({ inboxItems, pathLogs, auditLogs, limit: 2 }).length, 2);
});

test('las sincronizaciones de archivos quedan fuera de la línea general pero no de la bitácora', () => {
  const logs = [...auditLogs, { id: 'AUD-3', action_type: 'mcp_file_sync', summary: 'Sidebar.jsx', target_id: 'pathway', created_at: '2026-12-05T10:00:00Z' }];
  assert.ok(!buildActivityFeed({ auditLogs: logs, projectId: 'pathway' }).some((e) => e.key === 'audit:AUD-3'));
  assert.ok(buildActivityFeed({ auditLogs: logs, projectId: 'pathway', includeRoutineAudit: true }).some((e) => e.key === 'audit:AUD-3'));
});

test('los enlaces al buzón abren Actividad en la vista Buzón', () => {
  assert.deepEqual(resolveRetiredTab('inbox'), { tab: 'activity', activityView: 'inbox' });
});

test('Preventa y Estado & Diffs se ocultan con Formalia en pausa solo si no hay solicitudes', () => {
  const items = ['implementationStatus', 'presalesReview', 'partnerPanel'].map((id) => ({ id }));
  assert.deepEqual(dropDormantTabs(items, { formaliaEnabled: false }).map((i) => i.id), ['partnerPanel']);
  assert.equal(dropDormantTabs(items, { formaliaEnabled: false, implementationRequestCount: 2 }).length, 3);
  assert.equal(dropDormantTabs(items, { formaliaEnabled: true }).length, 3);
});

test('un rol guardado con el Buzón pasa a tener Actividad, y uno que lo había quitado no lo recupera', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const seen = ['actors', 'stories', 'inbox', 'flows', 'agentTasks'];
    store.set(ROLE_PERMISSIONS_STORAGE_KEY, JSON.stringify({
      Admin: { allowedTabs: ['stories', 'inbox'], seenTabs: seen },
      'Socio / Cliente': { allowedTabs: ['stories'], seenTabs: seen }
    }));
    const defs = loadRoleDefinitions();
    assert.ok(defs.Admin.allowedTabs.includes('activity'));
    assert.ok(!defs.Admin.allowedTabs.includes('inbox'));
    assert.ok(!defs['Socio / Cliente'].allowedTabs.includes('activity'));
  } finally {
    delete globalThis.localStorage;
  }
});

test('la consulta de la bitácora excluye las sincronizaciones antes de aplicar el tope de filas', () => {
  const excluded = [];
  const query = { neq(column, value) { excluded.push([column, value]); return query; } };
  assert.equal(excludeRoutineAudit(query), query);
  assert.deepEqual(excluded, [['action_type', 'mcp_file_sync']]);
});
