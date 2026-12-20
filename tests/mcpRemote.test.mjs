import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import {
  REMOTE_UNAVAILABLE_TOOLS,
  authorizeToolCall,
  isReadTool,
  restrictToolResult
} from '../mcp/remote/toolPolicy.mjs';
import { protectedResourceMetadata, readRemoteConfig, wwwAuthenticate } from '../mcp/remote/remoteConfig.mjs';
import { RemoteAuthError, bearerToken, decodeJwtPayload, resolveRemoteActor } from '../mcp/remote/remoteActor.mjs';
import { createRemoteMcpHandler } from '../mcp/remote/httpHandler.mjs';
import { createToolRegistry } from '../mcp/toolRegistry.mjs';
import { OAUTH_CONSENT_PATH, describeOAuthRequest } from '../src/lib/oauth/consentRequest.js';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

const ENV = {
  SUPABASE_URL: 'https://demo.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'no-debe-usarse'
};

const jwt = (payload) =>
  ['h', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'firma'].join('.');

const staff = { email: 'jhan@pathrimonio.site', isStaff: true, memberships: new Map(), ownedProjectIds: new Set() };
const member = {
  email: 'ana@cliente.com',
  isStaff: false,
  memberships: new Map([['sihay', 'viewer'], ['crearticulo', 'editor']]),
  ownedProjectIds: new Set(['propio'])
};

// Cliente falso de Supabase: tablas en memoria y getUser según el token.
function fakeSupabase({ users = {}, tables = {} } = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      async getUser(token) {
        const user = users[token];
        return user ? { data: { user }, error: null } : { data: { user: null }, error: new Error('invalid JWT') };
      }
    },
    from(table) {
      const filters = [];
      const state = { single: false };
      const builder = {
        select() { return builder; },
        eq(col, val) { filters.push((r) => r[col] === val); return builder; },
        ilike(col, val) { filters.push((r) => String(r[col]).toLowerCase() === String(val).toLowerCase()); return builder; },
        or(expr) {
          const parts = expr.split(',').map((p) => {
            const [col, , ...rest] = p.split('.');
            return [col, rest.join('.').replace(/^"|"$/g, '')];
          });
          filters.push((r) => parts.some(([col, val]) => r[col] === val));
          return builder;
        },
        order() { return builder; },
        limit() { return builder; },
        maybeSingle() { state.single = true; return builder; },
        then(resolve, reject) {
          calls.push(table);
          const rows = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
          return Promise.resolve({ data: state.single ? rows[0] || null : rows, error: null }).then(resolve, reject);
        }
      };
      return builder;
    }
  };
}

function fakeRes() {
  const headers = {};
  const listeners = {};
  return {
    statusCode: 200,
    headers,
    body: '',
    headersSent: false,
    setHeader(key, value) { headers[key.toLowerCase()] = value; },
    on(event, fn) { listeners[event] = fn; },
    end(body = '') { this.body = body; this.headersSent = true; listeners.close?.(); },
    json() { return JSON.parse(this.body); }
  };
}

// SDK falso: guarda las herramientas instaladas y atiende tools/call como lo haría el transporte.
function fakeSdk(log) {
  class McpServer {
    constructor(info, options) { this.info = info; this.options = options; this.tools = new Map(); log.servers.push(this); }
    registerTool(name, config, handler) { this.tools.set(name, handler); }
    async connect(transport) { transport.server = this; }
    async close() { log.closed += 1; }
  }
  class StreamableHTTPServerTransport {
    constructor(options) { log.transportOptions = options; }
    async handleRequest(_req, res, body) {
      const result = body.method === 'tools/list'
        ? { tools: [...this.server.tools.keys()] }
        : await this.server.tools.get(body.params.name)(body.params.arguments || {}, {});
      res.statusCode = 200;
      res.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }));
    }
    close() {}
  }
  return { McpServer, StreamableHTTPServerTransport };
}

function demoRegistry() {
  const registry = createToolRegistry();
  const echo = (name) => async (args) => ({ content: [{ type: 'text', text: JSON.stringify({ ok: true, tool: name, args }) }] });
  registry.registerTool('list_projects', { inputSchema: {} }, async () => ({
    content: [{ type: 'text', text: JSON.stringify({ ok: true, projects: [{ id: 'sihay' }, { id: 'otro' }, { id: 'propio' }] }) }]
  }));
  registry.registerTool('upsert_story', { inputSchema: { project_id: {} } }, echo('upsert_story'));
  registry.registerTool('record_project_change', { inputSchema: { project_id: {}, agent_name: {} } }, echo('record_project_change'));
  registry.registerTool('sync_directory_from_disk', { inputSchema: {} }, echo('sync_directory_from_disk'));
  return registry;
}

function buildHandler({ supabase, log, registry = demoRegistry(), env = ENV }) {
  return createRemoteMcpHandler({
    env,
    createSupabaseClient: (config, token) => {
      log.clientArgs = { url: config.supabaseUrl, key: config.anonKey, token };
      return supabase;
    },
    loadSdk: async () => fakeSdk(log),
    loadToolRegistry: async () => ({ registry, name: 'pathrimonio-files', version: 'test' })
  });
}

const portalTables = {
  portal_users: [
    { id: 'U-1', email: 'jhan@pathrimonio.site', name: 'Jhan', role: 'Admin' },
    { id: 'U-2', email: 'ana@cliente.com', name: 'Ana', role: 'Usuario Registrado' },
    { id: 'U-3', email: 'visita@x.com', name: 'Visita', role: 'Visitante' }
  ],
  project_members: [{ project_id: 'sihay', user_id: 'U-2', role: 'viewer' }],
  projects: [{ id: 'propio', owner_email: 'ana@cliente.com' }, { id: 'sihay' }]
};

test('la política deja todo al staff y limita a los demás a sus proyectos', () => {
  assert.equal(isReadTool('list_stories'), true);
  assert.equal(isReadTool('upsert_story'), false);
  assert.deepEqual(authorizeToolCall(staff, 'upsert_story', { project_id: 'x' }), { ok: true });

  assert.equal(authorizeToolCall(member, 'list_stories', { project_id: 'sihay' }).ok, true);
  assert.match(authorizeToolCall(member, 'upsert_story', { project_id: 'sihay' }).reason, /propietario o editor/);
  assert.equal(authorizeToolCall(member, 'upsert_story', { project_id: 'crearticulo' }).ok, true);
  assert.equal(authorizeToolCall(member, 'upsert_story', { project_id: 'propio' }).ok, true);
  assert.match(authorizeToolCall(member, 'list_stories', { project_id: 'ajeno' }).reason, /No eres miembro/);
  assert.match(authorizeToolCall(member, 'claim_agent_task', { task_id: 'T-1' }).reason, /equipo o de quien es desarrollador/);
  assert.equal(authorizeToolCall(member, 'list_projects', {}).ok, true);
});

test('el desarrollador de un proyecto edita y maneja sus tareas para agentes, solo en ese proyecto', () => {
  const developer = {
    email: 'dev@externo.com',
    isStaff: false,
    memberships: new Map([['sihay', 'developer'], ['pathway', 'viewer']]),
    ownedProjectIds: new Set()
  };
  assert.equal(authorizeToolCall(developer, 'upsert_story', { project_id: 'sihay' }).ok, true);
  assert.equal(authorizeToolCall(developer, 'list_agent_tasks', { project_id: 'sihay' }).ok, true);
  assert.equal(authorizeToolCall(developer, 'create_agent_task', { project_id: 'sihay' }).ok, true);
  assert.equal(authorizeToolCall(developer, 'claim_agent_task', { task_id: 'T-1' }).ok, true);
  assert.match(authorizeToolCall(developer, 'list_agent_tasks', { project_id: 'pathway' }).reason, /desarrollador de "pathway"/);
  assert.match(authorizeToolCall(developer, 'upsert_story', { project_id: 'pathway' }).reason, /propietario o editor/);
  assert.match(authorizeToolCall(member, 'list_agent_tasks', { project_id: 'crearticulo' }).reason, /desarrollador de "crearticulo"/);
});

test('el conector remoto rechaza herramientas y argumentos que leen el disco local, también para el staff', () => {
  for (const name of REMOTE_UNAVAILABLE_TOOLS.keys()) {
    assert.match(authorizeToolCall(staff, name, {}).reason, /MCP local/);
  }
  assert.match(authorizeToolCall(staff, 'publish_archify_html', { project_id: 'x', html_file_path: '/etc/passwd' }).reason, /rutas locales/);
  assert.match(authorizeToolCall(staff, 'render_puml', { file_path: '/var/task/.env' }).reason, /rutas locales/);
  assert.equal(authorizeToolCall(staff, 'render_puml', { code: '@startuml\n@enduml' }).ok, true);
});

test('list_projects se recorta a los proyectos propios o donde se es miembro', () => {
  const result = { content: [{ type: 'text', text: JSON.stringify({ ok: true, projects: [{ id: 'sihay' }, { id: 'otro' }, { id: 'propio' }] }) }] };
  const ids = JSON.parse(restrictToolResult(member, 'list_projects', result).content[0].text).projects.map((p) => p.id);
  assert.deepEqual(ids, ['sihay', 'propio']);
  assert.equal(restrictToolResult(staff, 'list_projects', result), result);
});

test('metadatos de recurso protegido apuntan a Supabase Auth y coinciden con la URL del conector', () => {
  const config = readRemoteConfig(ENV);
  assert.deepEqual(protectedResourceMetadata(config).authorization_servers, ['https://demo.supabase.co/auth/v1']);
  assert.equal(protectedResourceMetadata(config).resource, 'https://www.pathrimonio.site/api/mcp');
  assert.equal(config.resourceMetadataUrl, 'https://www.pathrimonio.site/api/mcp?resource_metadata=1');
  assert.equal(
    wwwAuthenticate(config),
    'Bearer resource_metadata="https://www.pathrimonio.site/api/mcp?resource_metadata=1", scope="email"'
  );
  const custom = readRemoteConfig({ ...ENV, PATHRIMONIO_MCP_RESOURCE_URL: 'https://mcp.ejemplo.com/', PATHRIMONIO_MCP_ALLOWED_CLIENT_IDS: 'a, b' });
  assert.equal(custom.resourceUrl, 'https://mcp.ejemplo.com');
  assert.equal(custom.resourceMetadataUrl, 'https://mcp.ejemplo.com?resource_metadata=1');
  assert.deepEqual(custom.allowedClientIds, ['a', 'b']);
});

test('lee el token Bearer y los claims del JWT', () => {
  assert.equal(bearerToken({ authorization: 'Bearer abc.def' }), 'abc.def');
  assert.equal(bearerToken({ authorization: 'Basic xyz' }), '');
  assert.equal(decodeJwtPayload(jwt({ client_id: 'claude' })).client_id, 'claude');
  assert.deepEqual(decodeJwtPayload('basura'), {});
});

test('resolveRemoteActor arma el rol del portal y los proyectos del usuario', async () => {
  const supabase = fakeSupabase({
    users: { t1: { id: 'auth-1', email: 'Jhan@Pathrimonio.site' }, t2: { id: 'auth-2', email: 'ana@cliente.com' } },
    tables: portalTables
  });
  const admin = await resolveRemoteActor({ supabase, token: 't1' });
  assert.equal(admin.roleCode, 'admin');
  assert.equal(admin.isStaff, true);

  const ana = await resolveRemoteActor({ supabase, token: 't2' });
  assert.equal(ana.isStaff, false);
  assert.equal(ana.memberships.get('sihay'), 'viewer');
  assert.deepEqual([...ana.ownedProjectIds], ['propio']);

  await assert.rejects(resolveRemoteActor({ supabase, token: 'malo' }), (e) => e instanceof RemoteAuthError && e.status === 401);
});

test('resolveRemoteActor rechaza invitados, cuentas sin perfil y clientes OAuth no permitidos', async () => {
  const supabase = fakeSupabase({
    users: {
      [jwt({ client_id: 'otro' })]: { id: 'a', email: 'jhan@pathrimonio.site' },
      [jwt({ client_id: 'claude' })]: { id: 'a', email: 'jhan@pathrimonio.site' },
      sinperfil: { id: 'b', email: 'nadie@x.com' },
      invitado: { id: 'c', email: 'visita@x.com' }
    },
    tables: portalTables
  });
  await assert.rejects(resolveRemoteActor({ supabase, token: jwt({ client_id: 'otro' }), allowedClientIds: ['claude'] }), /no fue emitido/);
  const ok = await resolveRemoteActor({ supabase, token: jwt({ client_id: 'claude' }), allowedClientIds: ['claude'] });
  assert.equal(ok.clientId, 'claude');
  await assert.rejects(resolveRemoteActor({ supabase, token: 'sinperfil' }), (e) => e.status === 403);
  await assert.rejects(resolveRemoteActor({ supabase, token: 'invitado' }), (e) => e.status === 403);
});

test('HTTP: sin token responde 401 con el puntero a los metadatos, y publica los metadatos por GET', async () => {
  const log = { servers: [], closed: 0 };
  const handler = buildHandler({ supabase: fakeSupabase(), log });

  const res = fakeRes();
  await handler({ method: 'POST', url: '/api/mcp', headers: {}, body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } }, res);
  assert.equal(res.statusCode, 401);
  assert.match(res.headers['www-authenticate'], /resource_metadata="https:\/\/www\.pathrimonio\.site\/api\/mcp\?resource_metadata=1"/);
  assert.equal(log.servers.length, 0);

  const meta = fakeRes();
  await handler({ method: 'GET', url: '/api/mcp?resource_metadata=1', headers: {} }, meta);
  assert.equal(meta.statusCode, 200);
  assert.equal(meta.json().resource, 'https://www.pathrimonio.site/api/mcp');

  const invalid = fakeRes();
  await handler({ method: 'POST', url: '/api/mcp', headers: { authorization: 'Bearer malo' }, body: {} }, invalid);
  assert.equal(invalid.statusCode, 401);
  assert.match(invalid.headers['www-authenticate'], /error="invalid_token"/);
});

test('HTTP: el cliente de Supabase usa la llave anon con el token del usuario, nunca service_role', async () => {
  const log = { servers: [], closed: 0 };
  const supabase = fakeSupabase({ users: { t1: { id: 'auth-1', email: 'jhan@pathrimonio.site' } }, tables: portalTables });
  const handler = buildHandler({ supabase, log });
  const res = fakeRes();
  await handler({ method: 'POST', url: '/api/mcp', headers: { authorization: 'Bearer t1' }, body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } }, res);
  assert.deepEqual(log.clientArgs, { url: 'https://demo.supabase.co', key: 'anon-key', token: 't1' });
  assert.deepEqual(res.json().result.tools, ['list_projects', 'upsert_story', 'record_project_change']);
  assert.deepEqual(log.transportOptions, { sessionIdGenerator: undefined, enableJsonResponse: true });
  assert.equal(log.closed, 1);
});

test('HTTP: las herramientas aplican los permisos y atribuyen la bitácora a quien autorizó', async () => {
  const log = { servers: [], closed: 0 };
  const supabase = fakeSupabase({ users: { t2: { id: 'auth-2', email: 'ana@cliente.com' } }, tables: portalTables });
  const handler = buildHandler({ supabase, log });
  const call = async (name, args) => {
    const res = fakeRes();
    await handler({ method: 'POST', url: '/api/mcp', headers: { authorization: 'Bearer t2' }, body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } } }, res);
    return res.json().result;
  };

  const denied = await call('upsert_story', { project_id: 'sihay' });
  assert.equal(denied.isError, true);

  const listed = await call('list_projects', {});
  assert.deepEqual(JSON.parse(listed.content[0].text).projects.map((p) => p.id), ['sihay', 'propio']);

  const logged = await call('record_project_change', { project_id: 'propio', summary: 'x' });
  assert.equal(JSON.parse(logged.content[0].text).args.agent_name, 'ana@cliente.com');
});

test('HTTP: solo POST con estado nulo, y avisa si falta configuración', async () => {
  const log = { servers: [], closed: 0 };
  const res = fakeRes();
  await buildHandler({ supabase: fakeSupabase(), log })({ method: 'GET', url: '/api/mcp', headers: { authorization: 'Bearer t1' } }, res);
  assert.equal(res.statusCode, 405);

  const broken = fakeRes();
  await buildHandler({ supabase: fakeSupabase(), log, env: {} })({ method: 'POST', url: '/api/mcp', headers: {}, body: {} }, broken);
  assert.equal(broken.statusCode, 500);
  assert.match(broken.json().error.message, /SUPABASE_URL/);
});

test('el registro real del servidor MCP se comparte: stdio no arranca al importarlo y el remoto excluye lo local', async () => {
  const { toolRegistry, SERVER_NAME } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const { remoteToolNames, wrapToolForActor } = await import('../mcp/remote/remoteServer.mjs');
  assert.equal(SERVER_NAME, 'pathrimonio-files');

  const names = toolRegistry.tools.map((t) => t.name);
  assert.ok(names.length >= 39, `se esperaban al menos 39 herramientas, hay ${names.length}`);
  for (const local of ['sync_modified_file', 'sync_directory_from_disk', 'upload_interface_image', 'capture_interface_screenshot']) {
    assert.ok(names.includes(local), `${local} debería seguir en el MCP local`);
  }
  const remote = remoteToolNames(toolRegistry);
  assert.ok(remote.includes('get_project_overview') && remote.includes('upsert_story'));
  assert.ok(remote.every((name) => !REMOTE_UNAVAILABLE_TOOLS.has(name)));

  // La herramienta real usa el cliente de la petición (contexto), no las variables service_role.
  const supabase = fakeSupabase({ tables: { projects: [{ id: 'sihay', name: 'SiHay' }], project_tree_nodes: [], file_records: [] } });
  const listProjects = toolRegistry.tools.find((t) => t.name === 'list_projects');
  const result = await wrapToolForActor(listProjects, { actor: staff, supabase })({});
  const payload = JSON.parse(result.content[0].text);
  assert.equal(payload.ok, true, result.content[0].text);
  assert.equal(payload.authMode, 'oauth:jhan@pathrimonio.site');
  assert.deepEqual(payload.projects.map((p) => p.id), ['sihay']);
  assert.ok(supabase.calls.includes('projects'));
});

test('la pantalla de consentimiento muestra el host de retorno y avisa si es la propia computadora', () => {
  const claude = describeOAuthRequest({ client: { name: 'Claude' }, redirect_uri: 'https://claude.ai/api/mcp/auth_callback', scope: 'email' });
  assert.deepEqual(claude, { clientName: 'Claude', redirectHost: 'claude.ai', loopbackOnly: false, scopes: ['email'] });
  assert.equal(describeOAuthRequest({ redirect_uri: 'http://localhost:3118/callback' }).loopbackOnly, true);
});

test('Vercel sube la carpeta mcp/ que importa api/mcp.js', () => {
  const ignored = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^\/+|\/+$/g, ''))
    .filter((line) => line && !line.startsWith('#'));
  for (const needed of ['mcp', 'mcp/remote', 'src', 'src/auth']) {
    assert.ok(!ignored.includes(needed), `.vercelignore no debe excluir ${needed}`);
  }
});

// Con cleanUrls, reescribir a /index.html da el 404 de Vercel: las rutas del SPA apuntan a "/" (como /buzon).
test('Vercel sirve la página de consentimiento OAuth del SPA', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const index = config.rewrites.findIndex((r) => r.source === OAUTH_CONSENT_PATH);
  assert.ok(index >= 0, 'falta la reescritura de /oauth/consent');
  assert.equal(config.rewrites[index].destination, '/');
  const catchAll = config.rewrites.findIndex((r) => r.destination === '/index.html');
  assert.ok(catchAll === -1 || index < catchAll);
});
