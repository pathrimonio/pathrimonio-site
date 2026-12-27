import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

for (const name of ['VITE_SUPABASE_URL', 'SUPABASE_URL']) delete process.env[name];

const { saveComplaintRecord, saveQuoteWithHandoff } = await import('../api/_lib/store.js');
const { default: formsHandler } = await import('../api/v1/forms.js');

function fakeSupabase({ insertErrors = [] } = {}) {
  const calls = [];
  return {
    calls,
    from: (table) => ({
      insert: async (row) => {
        calls.push({ op: 'insert', table, row });
        const message = insertErrors.shift();
        return { error: message ? { message } : null };
      },
      update: (row) => ({
        eq: async (_column, id) => {
          calls.push({ op: 'update', table, row, id });
          return { error: null };
        }
      })
    })
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

const complaint = {
  complaint_code: 'LR-2026-000001',
  consumer_name: 'Ana',
  document_number: '00000000',
  email: 'ana@example.com',
  detail: 'Detalle',
  consumer_request: 'Pedido',
  privacy_policy_accepted: true
};

test('un reclamo que la base rechaza no se da por guardado', async () => {
  assert.deepEqual(await saveComplaintRecord(complaint, { sb: fakeSupabase() }), { saved: true });
  assert.deepEqual(await saveComplaintRecord(complaint, { sb: fakeSupabase({ insertErrors: ['sin conexión'] }) }), {
    saved: false,
    error: 'sin conexión'
  });
});

test('la API responde 503 y sin código cuando la hoja no quedó registrada', async (t) => {
  t.mock.method(console, 'error', () => {});
  const res = mockRes();
  await formsHandler({ method: 'POST', query: { form: 'complaints' }, url: '/api/v1/complaints', body: complaint }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.complaint_code, undefined);
});

test('la cotización se guarda aunque su lienzo no exista en la base', async () => {
  const sb = fakeSupabase({ insertErrors: ['violates foreign key constraint'] });
  const result = await saveQuoteWithHandoff({ quote_id: 'Q-1', formalia_session_id: 'FIA-NO-EXISTE' }, { sb });
  assert.deepEqual(result, { saved: true });
  const inserts = sb.calls.filter((c) => c.op === 'insert');
  assert.equal(inserts.length, 2);
  assert.equal(inserts[1].row.formalia_session_id, null);
  assert.equal(sb.calls.some((c) => c.op === 'update'), false);
});

test('la cotización guardada queda vinculada a su lienzo', async () => {
  const sb = fakeSupabase();
  await saveQuoteWithHandoff({ quote_id: 'Q-2', formalia_session_id: 'FIA-1' }, { sb });
  assert.deepEqual(sb.calls.at(-1), {
    op: 'update',
    table: 'formalia_sessions',
    row: { linked_quote_id: 'Q-2' },
    id: 'FIA-1'
  });
});

test('App solo pide al paquete del portal vistas que existen', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const views = readFileSync(new URL('../src/components/portal/portalViews.js', import.meta.url), 'utf8');
  const requested = app
    .match(/const \{([^}]+)\} = portalViews \|\| \{\};/)[1]
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const exported = [...views.matchAll(/default as (\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...requested].sort(), [...exported].sort());
});
