import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStoredProjectId } from '../api/_lib/store.js';

function fakeProjects(ids, { failing = false } = {}) {
  return {
    from(table) {
      assert.equal(table, 'projects');
      let wanted = null;
      const query = {
        select: () => query,
        eq: (_col, value) => { wanted = value; return query; },
        maybeSingle: async () => (failing
          ? { data: null, error: { message: 'caída' } }
          : { data: ids.includes(wanted) ? { id: wanted } : null, error: null })
      };
      return query;
    }
  };
}

test('un proyecto que existe se guarda tal cual', async () => {
  assert.equal(await resolveStoredProjectId(fakeProjects(['pathway']), 'pathway'), 'pathway');
});

test('un proyecto que no existe (cli-…) se guarda como null para no romper la llave foránea', async () => {
  assert.equal(await resolveStoredProjectId(fakeProjects(['pathway']), 'cli-transportes-norte'), null);
});

test('sin proyecto no consulta la base', async () => {
  assert.equal(await resolveStoredProjectId(null, null), null);
});

test('si la consulta falla conserva el proyecto y deja decidir a la base', async () => {
  assert.equal(await resolveStoredProjectId(fakeProjects([], { failing: true }), 'pathway'), 'pathway');
});
