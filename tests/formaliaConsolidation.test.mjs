import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchFormaliaArchive
} from '../src/services/formaliaService.js';

const ARCHIVE_KEY = 'pathrimonio_formalia_archive_v1';
const ACTIVE_KEY = 'pathrimonio_formalia_session_v1';

const graphFor = (sessionId) => ({
  session_id: sessionId,
  phase: '5_synthesis',
  business_context: { process_name: 'Producción de Catálogo Integral' },
  workspace_meta: {
    workspace_id: 'ws_proj_crearticulo',
    workspace_name: 'Crearticulo',
    project_id: 'crearticulo',
    canvas_title: 'Producción de Catálogo Integral'
  },
  actors: [],
  steps: [{ id: `stp_${sessionId}`, label: 'Paso', step_type: 'TASK' }],
  transitions: []
});

const sessionFor = (sessionId, overrides = {}) => ({
  session_id: sessionId,
  workspace_id: 'ws_proj_crearticulo',
  workspace_name: 'Crearticulo',
  project_id: 'crearticulo',
  canvas_title: 'Producción de Catálogo Integral',
  saved_to_account: true,
  updated_at: '2026-12-11T00:59:08.000Z',
  messages: [],
  process_graph: graphFor(sessionId),
  ...overrides
});

test('fetchFormaliaArchive prunes saved legacy split canvases when the server already consolidated the workspace', async () => {
  const store = new Map();
  const previousLocalStorage = globalThis.localStorage;
  const previousFetch = globalThis.fetch;

  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };

  const consolidatedMaster = sessionFor('FIA-2026-6808', {
    process_graph: {
      ...graphFor('FIA-2026-6808'),
      workspace_meta: {
        ...graphFor('FIA-2026-6808').workspace_meta,
        consolidated_at: '2026-12-11T00:59:08.000Z'
      }
    }
  });
  const savedSplit = sessionFor('FIA-2026-2625', {
    messages: [
      {
        role: 'assistant',
        content: 'Proceso conciso "Diseño y Composición" listo para revisar.'
      }
    ]
  });
  const unsavedSplit = sessionFor('FIA-2026-9999', {
    saved_to_account: false,
    messages: [
      {
        role: 'assistant',
        content: 'Proceso conciso "Maquetación y Exportación" listo para revisar.'
      }
    ]
  });

  store.set(ACTIVE_KEY, JSON.stringify(savedSplit));
  store.set(ARCHIVE_KEY, JSON.stringify([consolidatedMaster, savedSplit, unsavedSplit]));

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => ({ total: 1, sessions: [consolidatedMaster] })
  });

  try {
    const sessions = await fetchFormaliaArchive({
      userId: 'admin-id',
      userEmail: 'admin@pathrimonio.org',
      role: 'Admin'
    });
    const ids = sessions.map((session) => session.session_id).sort();

    assert.deepEqual(ids, ['FIA-2026-6808', 'FIA-2026-9999']);
    assert.equal(store.has(ACTIVE_KEY), false);

    const archived = JSON.parse(store.get(ARCHIVE_KEY));
    assert.deepEqual(
      archived.map((session) => session.session_id).sort(),
      ['FIA-2026-6808', 'FIA-2026-9999']
    );
  } finally {
    globalThis.localStorage = previousLocalStorage;
    globalThis.fetch = previousFetch;
  }
});
