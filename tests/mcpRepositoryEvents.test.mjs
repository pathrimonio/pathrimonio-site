import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

const GITHUB_TABLES = ['project_repositories', 'repository_events', 'work_event_links', 'status_decisions', 'element_anchors', 'anchor_checks'];

// Anota toda escritura y función llamada; el resto de la cadena de consultas responde vacío.
function spySupabase() {
  const writes = [];
  return {
    writes,
    async rpc(name) {
      writes.push({ rpc: name });
      return { data: null, error: new Error('sin rpc') };
    },
    storage: { from: () => ({ upload: async () => ({ error: new Error('sin storage') }), getPublicUrl: () => ({ data: {} }) }) },
    auth: { getUser: async () => ({ data: { user: null }, error: new Error('sin auth') }) },
    from(table) {
      const builder = new Proxy(
        {},
        {
          get(_target, method) {
            if (method === 'then') return (resolve) => resolve({ data: [], error: null });
            return (...args) => {
              if (['insert', 'upsert', 'update', 'delete'].includes(method)) writes.push({ table, method, args });
              return builder;
            };
          }
        }
      );
      return builder;
    }
  };
}

const ATTEMPT = {
  project_id: 'demo',
  id: 'R1',
  task_id: 'TASK-DEMO00001',
  repository_id: 'R1',
  type: 'merge',
  source: 'github',
  commits: ['a'.repeat(40)],
  result: 'success',
  title: 'Intento',
  summary: 'Intento',
  agent_name: 'Agente',
  status: 'done',
  outcome: 'done',
  last_signal_at: '2026-12-21T00:00:00Z'
};

const withTimeout = (promise) => Promise.race([promise, new Promise((resolve) => setTimeout(resolve, 2000).unref())]);

test('ninguna herramienta del MCP escribe los hechos de GitHub ni los repositorios', async () => {
  const { toolRegistry } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const { wrapToolForActor } = await import('../mcp/remote/remoteServer.mjs');
  const { runWithRequestContext } = await import('../mcp/requestContext.mjs');
  const admin = { email: 'admin@example.test', isStaff: true, memberships: new Map(), ownedProjectIds: new Set() };
  assert.ok(toolRegistry.tools.length >= 45);

  for (const tool of toolRegistry.tools) {
    for (const mode of ['local', 'remoto']) {
      const supabase = spySupabase();
      const run = mode === 'local'
        ? () => runWithRequestContext({ supabase, authMode: 'service_role' }, () => tool.handler(structuredClone(ATTEMPT), {}))
        : () => wrapToolForActor(tool, { actor: admin, supabase })(structuredClone(ATTEMPT), {});
      await withTimeout(Promise.resolve().then(run).catch(() => null));
      const forbidden = supabase.writes.filter((write) => GITHUB_TABLES.includes(write.table) || ['record_repository_event', 'resolve_status_difference'].includes(write.rpc));
      assert.deepEqual(forbidden, [], `${tool.name} (${mode})`);
    }
  }
});

test('el MCP solo propone anclas: ni las confirma ni escribe su comprobación', async () => {
  const { toolRegistry } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const { runWithRequestContext } = await import('../mcp/requestContext.mjs');
  assert.deepEqual(toolRegistry.tools.map((tool) => tool.name).filter((name) => /anchor/.test(name)), ['propose_element_anchor']);
  const tool = toolRegistry.tools.find((item) => item.name === 'propose_element_anchor');
  const calls = [];
  const supabase = {
    ...spySupabase(),
    async rpc(name, params) {
      calls.push({ name, params });
      return { data: { id: 7 }, error: null };
    }
  };
  const run = (args) => runWithRequestContext({ supabase, authMode: 'service_role' }, () => tool.handler(args, {}));
  const base = { project_id: 'demo', item_type: 'story', item_id: 'US-1', repository: 'demo-org/app', confirmed_at: 'ya' };

  const ok = await run({ ...base, path: './src\\Demo.js', agent_name: 'Agente demo' });
  assert.match(ok.content[0].text, /Propuesta, sin confirmar/);
  assert.equal(calls[0].name, 'propose_element_anchor');
  assert.equal(calls[0].params.p_path, 'src/Demo.js');
  assert.ok(!Object.keys(calls[0].params).some((key) => /confirm|state|commit/.test(key)));

  assert.equal((await run({ ...base, path: '../fuera.js' })).isError, true);
  assert.equal(calls.length, 1);
});

// El MCP lee esas tablas a través de src/lib: se revisa todo lo que importa, no solo su carpeta.
test('nada de lo que ejecuta el MCP escribe esas tablas', () => {
  const root = new URL('../mcp/', import.meta.url);
  const queue = readdirSync(root, { recursive: true })
    .filter((name) => /\.m?js$/.test(name))
    .map((name) => new URL(name.replaceAll('\\', '/'), root).href);
  const seen = new Set();
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(new URL(file), 'utf8');
    for (const [, specifier] of source.matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) queue.push(new URL(specifier, file).href);
    const name = fileURLToPath(file);
    for (const table of GITHUB_TABLES) {
      assert.doesNotMatch(source, new RegExp(`from\\(\\s*'${table}'\\s*\\)[^;]*\\.(insert|upsert|update|delete)\\(`), name);
    }
    assert.doesNotMatch(source, /rpc\(\s*'(record_repository_event|resolve_status_difference)'/, name);
  }
  assert.ok([...seen].some((file) => file.endsWith('/src/lib/verification/loadFacts.js')), 'recorre también src/lib');
});

test('el código del MCP ni menciona esas tablas', () => {
  const dir = new URL('../mcp/', import.meta.url);
  for (const file of readdirSync(dir, { recursive: true }).filter((name) => /\.m?js$/.test(name))) {
    const source = readFileSync(new URL(file.replaceAll('\\', '/'), dir), 'utf8');
    assert.doesNotMatch(source, /repository_events|record_repository_event|project_repositories|work_event_links|status_decisions|resolve_status_difference|element_anchors|anchor_checks/, file);
  }
});
