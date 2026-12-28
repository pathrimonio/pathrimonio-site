import test from 'node:test';
import assert from 'node:assert/strict';
import { readProjectStatusSources } from '../api/_lib/projectStatusSources.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { parseDeterministicIntent } from '../src/lib/pathcom/agent/intentRouter.js';
import { buildSystemPrompt } from '../src/lib/pathcom/agent/systemPrompt.js';
import { findProjectInText, parseStatusQuestion, trimSentence } from '../src/lib/pathcom/projectStatus.js';
import { toolCardLabel, visibleToolCards } from '../src/lib/pathcom/toolCards.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';

const admin = { authenticated: true, roleCode: 'admin', userId: 'U1', userEmail: 'admin@demo.pe', userName: 'Ana' };
const OTHERS = /Pathway|Crearticulo|Core Hub/;

const PROJECTS = [
  { id: 'sihay', short_name: 'SiHay', name: 'SiHay', status: 'Implementado v1.1', version: 'v2.0.0' },
  { id: 'crearticulo', short_name: 'Crearticulo', name: 'Crearticulo', status: 'MVP en producción' },
  { id: 'pathway', short_name: 'Pathway', name: 'Pathway (App MVP)', status: 'En Aprobación Play Store' }
];

const ROWS = {
  stories: [
    { id: 'S1', project_id: 'sihay', action: 'publicar mi catálogo', status: 'Implementada', priority: 'Alta' },
    { id: 'S2', project_id: 'sihay', action: 'buscar un producto', status: 'Implementada', priority: 'Alta' },
    { id: 'S3', project_id: 'sihay', action: 'canjear puntos', status: 'En Progreso', priority: 'Media' },
    { id: 'S4', project_id: 'sihay', action: 'reportar a otra persona', status: 'Aprobado por PO', priority: 'Alta' },
    { id: 'S9', project_id: 'crearticulo', action: 'subir mi marca', status: 'Pendiente', priority: 'Alta' }
  ],
  tasks: [
    { id: 'T1', project_id: 'sihay', title: 'Fase 1: separar puntos', status: 'in_progress', priority: 'high' },
    { id: 'T2', project_id: 'sihay', title: 'Fase 3: pantallas', status: 'queued', priority: 'normal' },
    { id: 'T3', project_id: 'sihay', title: 'Fase 2: base de datos', status: 'queued', priority: 'high' },
    { id: 'T9', project_id: 'pathway', title: 'Tarea ajena', status: 'queued', priority: 'urgent' }
  ],
  interfaces: [{ id: 'I1', project_id: 'sihay', status: 'En Revisión' }],
  flows: [],
  plans: [],
  inbox: [{ id: 'B1', project_id: 'sihay', title: 'Permitir imagen en reportes', status: 'open' }],
  changes: [
    { target_id: 'sihay', action_type: 'sync', summary: 'Sincronizó el árbol', created_at: '2026-12-28T18:00:00Z' },
    { target_id: 'sihay', action_type: 'feature', summary: 'Secciones en el catálogo (PR #147, publicado): se agrupan. Más detalle.', created_at: '2026-12-28T15:00:00Z' }
  ],
  unreadable: []
};

const makeRepo = (overrides = {}) => ({
  listProjectStatusSources: async ({ projectId }) => (projectId === 'none' ? { projects: PROJECTS } : { projects: PROJECTS, ...ROWS, ...overrides }),
  listSiteProjects: async () => [{ id: 'core-hub', name: 'Core Hub', status: 'LIVE', is_published: true }],
  listPortalWorkspaceSnapshot: async ({ projectId }) => ({ projects: PROJECTS.filter((p) => projectId === 'all' || p.id === projectId) })
});

async function withGemini(respond, run) {
  const names = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'VITE_GEMINI_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY'];
  const previous = names.map((n) => [n, process.env[n]]);
  const previousFetch = globalThis.fetch;
  const requests = [];
  names.forEach((n) => delete process.env[n]);
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(init.body));
    const { status = 200, body } = respond(requests.length, requests.at(-1));
    return new Response(JSON.stringify(body), { status });
  };
  try {
    return await run(requests);
  } finally {
    globalThis.fetch = previousFetch;
    previous.forEach(([n, v]) => (v === undefined ? delete process.env[n] : (process.env[n] = v)));
  }
}

const rejectedKey = () => ({ status: 401, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } });
const says = (text) => ({ body: { candidates: [{ content: { parts: [{ text }] } }] } });
const calls = (name, args) => ({ body: { candidates: [{ content: { parts: [{ functionCall: { name, args } }] } }] } });

const turn = (message, projectId, extra = {}) => {
  const project = PROJECTS.find((p) => p.id === projectId);
  return runPathcomAgentTurn({
    message,
    actor: admin,
    repo: makeRepo(),
    contextProjectId: projectId,
    contextProject: project ? { id: project.id, name: project.short_name } : null,
    ...extra
  });
};

test('con la clave de la IA rechazada, «cómo va el proyecto» resume el proyecto elegido y no nombra otros', async () => {
  await withGemini(rejectedKey, async (requests) => {
    const res = await turn('Hola, cómo va el proyecto?', 'sihay');
    assert.match(res.reply_text, /^SiHay tiene 2 de 4 historias implementadas \(50%\), con 1 en curso y 1 pendiente\./);
    assert.match(res.reply_text, /En curso: «Fase 1: separar puntos»/);
    assert.match(res.reply_text, /Lo que sigue: «Fase 2: base de datos» y 1 tarea más/);
    assert.match(res.reply_text, /Último cambio, 28 dic: Secciones en el catálogo: se agrupan\./);
    assert.doesNotMatch(res.reply_text, OTHERS);
    assert.doesNotMatch(res.reply_text, /accesible|rol admin|_tool|Tarea ajena/);
    assert.equal(requests.length, 1, 'una clave rechazada no se reintenta con los demás modelos');
    assert.match(res.engine_notice, /rechazó la clave/);
  });
});

test('la pregunta de seguimiento cambia de enfoque y el cambio de proyecto responde del nuevo', async () => {
  await withGemini(rejectedKey, async () => {
    const pending = await turn('¿Y qué falta?', 'sihay');
    assert.match(pending.reply_text, /^Esto es lo que falta en SiHay:/);
    assert.match(pending.reply_text, /«reportar a otra persona»/);
    assert.match(pending.reply_text, /«Permitir imagen en reportes»/);

    const changes = await turn('¿Qué avances hubo?', 'sihay');
    assert.match(changes.reply_text, /^Esto es lo último registrado en SiHay:/);
    assert.doesNotMatch(changes.reply_text, /Sincronizó/);

    const history = [{ sender: 'user', content: 'cómo va el proyecto?' }, { sender: 'assistant', content: pending.reply_text }];
    const other = await turn('¿y cómo va?', 'crearticulo', { history });
    assert.match(other.reply_text, /^Crearticulo figura como «MVP en producción», con 1 historia pendiente\./);
    assert.doesNotMatch(other.reply_text, /SiHay/);
  });
});

test('sin proyecto elegido da el panorama, y si lo nombran responde de ese', async () => {
  await withGemini(rejectedKey, async () => {
    for (const scope of ['all', null]) {
      const res = await turn('Hola, cómo va el proyecto?', scope);
      assert.match(res.reply_text, /^No hay un proyecto elegido/);
      assert.match(res.reply_text, /• SiHay: 2 de 4 historias implementadas, 1 tarea en curso, 2 en cola\./);
      assert.match(res.reply_text, /• Pathway: «En Aprobación Play Store», 1 en cola\./);
    }
    const named = await turn('¿cómo va Pathway?', 'all');
    assert.match(named.reply_text, /^Pathway /);
    assert.equal(named.tool_executions[0].operation, 'get_project_status');
  });
});

test('con un proyecto elegido no se listan ni se leen los demás, aunque el modelo lo pida', async () => {
  const run = (toolName, operation, args) =>
    executePathcomTool({ actor: admin, toolName, operation, args, repo: makeRepo(), scopeProjectId: 'sihay' });

  const list = await run('projects_ops_tool', 'list_projects', {});
  assert.deepEqual(list.data.projects.map((p) => p.id), ['sihay']);
  assert.doesNotMatch(JSON.stringify(list), OTHERS);

  for (const [tool, operation] of [
    ['projects_ops_tool', 'get_project_status'],
    ['sdd_intelligence_tool', 'analyze_workspace_intelligence'],
    ['flows_tool', 'list_flows']
  ]) {
    assert.equal((await run(tool, operation, { project_id: 'pathway' })).code, 'OUT_OF_PROJECT_SCOPE', operation);
  }
  const audit = await run('sdd_intelligence_tool', 'analyze_workspace_intelligence', { project_id: 'all' });
  assert.equal(audit.data.report.scopeProjectId, 'sihay');
});

test('si el modelo contesta sin consultar, recibe los datos y redacta él la respuesta', async () => {
  const final = 'SiHay va bien: 2 de 4 historias listas y la fase 1 en curso.';
  await withGemini(
    (n) => (n === 1 ? says('¡Hola! ¿En qué te ayudo?') : says(final)),
    async (requests) => {
      const res = await turn('Hola, cómo va el proyecto?', 'sihay');
      assert.equal(res.reply_text, final);
      assert.equal(res.engine_source, 'gemini_tool_calling');
      assert.equal(res.engine_notice ?? null, null);
      const grounding = requests[1].contents.at(-1);
      assert.equal(grounding.role, 'user');
      assert.match(grounding.parts[0].text, /Fase 1: separar puntos/);
      assert.doesNotMatch(grounding.parts[0].text, OTHERS);
      assert.match(requests[0].system_instruction.parts[0].text, /Hay un proyecto elegido: SiHay/);
    }
  );
});

test('si el modelo consulta por su cuenta y luego se cae, la respuesta sigue siendo del proyecto', async () => {
  await withGemini(
    (n) => (n === 1 ? calls('projects_ops_tool', { operation: 'get_project_status' }) : { status: 503, body: {} }),
    async () => {
      const res = await turn('cómo va todo?', 'sihay');
      assert.match(res.reply_text, /^SiHay tiene 2 de 4/);
      assert.match(res.engine_notice, /no respondió/);
    }
  );
});

test('una pregunta libre sin IA dice que la IA no está disponible, y solo el equipo ve la causa', async () => {
  await withGemini(rejectedKey, async () => {
    const res = await turn('¿Cómo agrego un colaborador a mi negocio?', 'sihay');
    assert.match(res.reply_text, /la IA con la que converso no está disponible/);
    assert.match(res.reply_text, /estado de SiHay/);
    assert.deepEqual(res.tool_executions, []);

    const member = await turn('¿Cómo agrego un colaborador?', 'sihay', { actor: { ...admin, roleCode: 'user' } });
    assert.equal(member.engine_notice, null);
  });
});

test('un dato que no se pudo leer se avisa en vez de contarse como cero', async () => {
  const repo = makeRepo({ tasks: null, unreadable: ['las tareas'] });
  const res = await executePathcomTool({ actor: admin, toolName: 'projects_ops_tool', operation: 'get_project_status', args: {}, repo, scopeProjectId: 'sihay' });
  assert.match(res.summary, /No pude leer ahora: las tareas\./);

  const broken = { listProjectStatusSources: async () => { throw new Error('sin conexión'); } };
  const failed = await executePathcomTool({ actor: admin, toolName: 'projects_ops_tool', operation: 'get_project_status', args: {}, repo: broken, scopeProjectId: 'sihay' });
  assert.equal(failed.code, 'READ_FAILED');
});

test('las preguntas de estado se distinguen de otras y nunca registran avances', () => {
  assert.equal(parseStatusQuestion('Hola, cómo va el proyecto?'), 'general');
  assert.equal(parseStatusQuestion('y que falta'), 'pending');
  assert.equal(parseStatusQuestion('¿cuáles son los últimos cambios?'), 'changes');
  assert.equal(parseStatusQuestion('¿en qué quedó?'), 'general');
  assert.equal(parseStatusQuestion('¿cómo va a funcionar el pago?'), null);
  assert.equal(parseStatusQuestion('agrega el botón que falta en caja'), null);

  const intent = (text, project = 'sihay') => parseDeterministicIntent(text, 'America/Lima', admin, project);
  assert.equal(intent('¿Qué avances hay?').operation, 'get_project_status');
  assert.equal(intent('¿qué opinas del catálogo?'), null);
  assert.equal(intent('Registrar avance: Cierre de caja (40 min, 75%)').operation, 'create_log');
  assert.equal(intent('¿El proyecto tiene flujos de compra?').args.project_id, 'sihay');
  assert.equal(parseDeterministicIntent('cómo va el proyecto?', 'America/Lima', { roleCode: 'guest' }).operation, 'list_projects');
});

test('el nombre del proyecto se reconoce por palabra completa', () => {
  const projects = [{ id: 'smat', name: 'SMAT' }, { id: 'smatad', name: 'SMATAD — Transporte' }];
  assert.equal(findProjectInText(projects, '¿cómo va smatad?').id, 'smatad');
  assert.equal(findProjectInText(projects, '¿cómo va SMAT?').id, 'smat');
  assert.equal(findProjectInText(projects, '¿cómo va el proyecto?'), null);
});

test('los textos largos se cortan en una frase entera', () => {
  const text = `En el panel de Soporte el catálogo se muestra en cuadrícula, con los atributos debajo (marca, presentación, código de barras y muchas cosas más)`;
  assert.equal(trimSentence(text, 110), 'En el panel de Soporte el catálogo se muestra en cuadrícula, con los atributos debajo');
});

test('las consultas correctas no muestran tarjeta técnica; los cambios y avisos sí, con nombre legible', () => {
  const read = { ok: true, tool_name: 'projects_ops_tool', operation: 'list_projects' };
  const write = { ok: true, tool_name: 'path_log_tool', operation: 'create_log' };
  const pending = { ok: true, pending_confirmation: true, tool_name: 'flows_tool', operation: 'delete_flow' };
  const risk = { ok: true, tool_name: 'change_risk_tool', operation: 'assess_change', data: { risk_assessment: {} } };
  const failed = { ok: false, tool_name: 'flows_tool', operation: 'list_flows' };
  assert.deepEqual(visibleToolCards([read, write, pending, risk, failed]), [write, pending, risk, failed]);
  assert.deepEqual(visibleToolCards(null), []);
  assert.equal(toolCardLabel(write), 'Registro Cronológico de Rutas');
});

test('el modelo recibe la regla de no salir del proyecto elegido', () => {
  assert.match(buildSystemPrompt(admin, 'America/Lima', 'sihay', { name: 'SiHay' }), /no menciones, listes ni compares otros/);
  assert.match(buildSystemPrompt(admin, 'America/Lima', 'all'), /No hay un proyecto elegido/);
});

function fakeSupabase(tables, failing = []) {
  const queried = [];
  const client = {
    from(table) {
      queried.push(table);
      let rows = tables[table] || [];
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        not: () => query,
        eq: (column, value) => ((rows = rows.filter((r) => r[column] === value)), query),
        in: (column, values) => ((rows = rows.filter((r) => values.includes(r[column]))), query),
        then: (resolve) => resolve(failing.includes(table) ? { data: null, error: { message: 'caída' } } : { data: rows, error: null })
      };
      return query;
    }
  };
  return { client, queried };
}

test('fuera del equipo solo se leen proyectos propios, sin tareas ni planes', async () => {
  const tables = {
    projects: PROJECTS,
    project_members: [{ project_id: 'sihay', user_id: 'U2', role: 'editor' }],
    stories: ROWS.stories,
    agent_tasks: ROWS.tasks,
    system_audit_logs: ROWS.changes
  };
  const member = { roleCode: 'user', userId: 'U2', userEmail: 'socio@demo.pe' };

  const own = fakeSupabase(tables);
  const sources = await readProjectStatusSources(own.client, { projectId: 'sihay', actor: member });
  assert.deepEqual(sources.projects.map((p) => p.id), ['sihay']);
  assert.equal(sources.stories.length, 4);
  assert.equal(sources.tasks, null);
  assert.ok(!own.queried.includes('agent_tasks') && !own.queried.includes('development_plans'));

  const foreign = fakeSupabase(tables);
  const denied = await readProjectStatusSources(foreign.client, { projectId: 'pathway', actor: member });
  assert.equal(denied.stories, undefined);
  assert.ok(!foreign.queried.includes('stories'));

  const partial = await readProjectStatusSources(fakeSupabase(tables, ['agent_tasks']).client, { projectId: 'sihay', actor: admin });
  assert.equal(partial.tasks, null);
  assert.deepEqual(partial.unreadable, ['las tareas']);
});
