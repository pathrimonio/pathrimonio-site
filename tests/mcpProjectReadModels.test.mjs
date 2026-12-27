import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_SECTIONS,
  buildPendingSummary,
  loadProjectSections,
  redactRow,
  summarizeProcessGraph
} from '../mcp/projectReadModels.mjs';

// Cliente falso: registra filtros y devuelve filas por tabla.
function fakeSupabase(tables, { failing = [] } = {}) {
  return {
    from(table) {
      const state = { table, filters: [], head: false };
      const builder = {
        select(_cols, opts) { state.head = Boolean(opts?.head); return builder; },
        eq(col, val) { state.filters.push((r) => r[col] === val); return builder; },
        neq(col, val) { state.filters.push((r) => r[col] !== val); return builder; },
        in(col, vals) { state.filters.push((r) => vals.includes(r[col])); return builder; },
        or(expr) {
          const parts = expr.split(',').map((p) => p.split('.eq.'));
          state.filters.push((r) => parts.some(([col, val]) => {
            const key = col.includes('->>') ? col.split('->>') : null;
            return key ? r[key[0]]?.[key[1]] === val : r[col] === val;
          }));
          return builder;
        },
        order() { return builder; },
        limit() { return builder; },
        maybeSingle() { state.single = true; return builder; },
        then(resolve, reject) {
          if (failing.includes(table)) return Promise.resolve({ data: null, error: new Error(`tabla ${table} no existe`) }).then(resolve, reject);
          const rows = (tables[table] || []).filter((r) => state.filters.every((f) => f(r)));
          const result = state.head
            ? { data: null, count: rows.length, error: null }
            : { data: state.single ? rows[0] || null : rows, error: null };
          return Promise.resolve(result).then(resolve, reject);
        }
      };
      return builder;
    }
  };
}

const TABLES = {
  projects: [{ id: 'demo', name: 'Demo', status: 'Fase Inicial', modules: ['General'] }],
  project_tree_nodes: [],
  file_records: [],
  actors: [{ id: 'ACT-1', project_id: 'demo', name: 'Cliente' }],
  stories: [
    { id: 'HU-1', project_id: 'demo', status: 'Pendiente', action: 'publicar artículo', image: 'data:image/png;base64,AAA', story_criteria: [{ id: 'c2', text: 'B', checked: false, position: 2 }, { id: 'c1', text: 'A', checked: true, position: 1 }] },
    { id: 'HU-2', project_id: 'demo', status: 'Completado', action: 'leer', story_criteria: [] },
    { id: 'HU-9', project_id: 'otro', status: 'Pendiente', story_criteria: [] }
  ],
  project_inbox_items: [{ id: 'IN-1', project_id: 'demo', type: 'report', title: 'Falla', severity: 'high', status: 'open', reporter_name: 'Ana', reporter_email: 'ana@x.pe' }],
  workspaces: [{ id: 'ws_proj_demo', name: 'Demo', project_id: 'demo', owner_email: 'dueno@x.pe' }],
  canvases: [{ id: 'FIA-1', workspace_id: 'ws_proj_demo', title: 'Diseño', process_graph_json: { nodes: [{ id: 'n1', data: { label: 'Redactar' } }, { id: 'n2', label: 'Publicar' }], edges: [{ source: 'n1', target: 'n2' }] } }],
  formalia_sessions: [],
  web_blueprints: [],
  system_audit_logs: [
    { id: 'AUD-0', target_id: 'demo', action_type: 'mcp_file_sync', summary: 'Sincronizó a.js', metadata: { project_id: 'demo' } },
    { id: 'AUD-1', target_id: 'demo', actor_email: 'x@y.pe', summary: 'Alta', metadata: { project_id: 'demo' } }
  ],
  agent_tasks: [{ id: 'T-1', project_id: 'demo', title: 'Hacer login', status: 'queued' }],
  project_members: [{ project_id: 'demo', role: 'owner' }, { project_id: 'demo', role: 'viewer' }]
};

test('redactRow quita datos personales y cuerpos pesados', () => {
  const row = redactRow({ id: 1, user_email: 'a@b.pe', reporter_name: 'Ana', ip_hash: 'h', html_content: '<p>', nested: { owner_email: 'x' } });
  assert.deepEqual(row, { id: 1, has_html_content: true, nested: {} });
  assert.equal(redactRow({ html_content: '<p>' }, { includeContent: true }).html_content, '<p>');
  assert.equal(redactRow({ user_email: 'a' }, { includeContent: true }).user_email, undefined);
  assert.equal(redactRow({ author: 'Ana <ana@empresa.pe>' }).author, 'Ana <[correo oculto]>');
  assert.deepEqual(redactRow({ tags: ['x@y.pe', 'ok'] }).tags, ['[correo oculto]', 'ok']);
});

test('summarizeProcessGraph cuenta nodos y etiquetas en varias formas', () => {
  const s = summarizeProcessGraph('{"nodes":[{"label":"A"},{"data":{"name":"B"}}],"links":[1]}');
  assert.equal(s.node_count, 2);
  assert.equal(s.edge_count, 1);
  assert.deepEqual(s.node_labels, ['A', 'B']);
  assert.equal(summarizeProcessGraph(null).node_count, 0);

  // Forma real de FormalIA: steps / actors / transitions
  const f = summarizeProcessGraph({
    phase: 'discovery',
    completeness_score: 92,
    steps: [{ id: 's1', label: 'Ingresa datos', is_manual_bottleneck: true }, { id: 's2', label: 'Genera PDF', automation_opportunity: 'IA' }],
    actors: [{ id: 'a1', name: 'Dueño' }],
    transitions: [{ from: 's1', to: 's2' }]
  });
  assert.equal(f.edge_count, 1);
  assert.deepEqual(f.lanes, ['Dueño']);
  assert.deepEqual(f.manual_bottlenecks, ['Ingresa datos']);
  assert.equal(f.automation_opportunities, 1);
  assert.equal(f.completeness_score, 92);
});

test('loadProjectSections trae todo el proyecto sin datos personales', async () => {
  const res = await loadProjectSections(fakeSupabase(TABLES), 'demo');
  assert.deepEqual(Object.keys(res.sections).sort(), [...PROJECT_SECTIONS].sort());

  const stories = res.sections.stories.items;
  assert.equal(stories.length, 2);
  assert.deepEqual(stories[0].story_criteria.map((c) => c.id), ['c1', 'c2']);
  assert.equal(stories[0].image, undefined);
  assert.equal(stories[0].has_image, true);

  const inbox = res.sections.inbox.items[0];
  assert.equal(inbox.reporter_email, undefined);
  assert.equal(inbox.reporter_name, undefined);

  const formalia = res.sections.formalia.items;
  assert.equal(formalia.workspaces[0].owner_email, undefined);
  assert.equal(formalia.canvases[0].process_graph_json, undefined);
  assert.deepEqual(formalia.canvases[0].graph_summary.node_labels, ['Redactar', 'Publicar']);

  assert.deepEqual(res.sections.members.items, { total: 2, by_role: { owner: 1, viewer: 1 } });
  assert.deepEqual(res.sections.changes.items.map((row) => row.id), ['AUD-1']);
  assert.equal(res.sections.changes.items[0].actor_email, undefined);

  assert.deepEqual(res.pending.stories_open.map((s) => s.id), ['HU-1']);
  assert.equal(res.pending.criteria_unchecked, 1);
  assert.deepEqual(res.pending.agent_tasks_open.map((t) => t.id), ['T-1']);
  assert.equal(res.pending.inbox_open.length, 1);
  assert.equal(res.pending.repository_not_linked, true);
});

test('include_content devuelve el grafo completo del lienzo', async () => {
  const res = await loadProjectSections(fakeSupabase(TABLES), 'demo', { sections: ['formalia'], includeContent: true });
  assert.equal(res.sections.formalia.items.canvases[0].process_graph_json.nodes.length, 2);
});

test('una tabla que falla no tumba el resto', async () => {
  const res = await loadProjectSections(fakeSupabase(TABLES, { failing: ['business_rules'] }), 'demo', { sections: ['actors', 'business_rules'] });
  assert.equal(res.sections.actors.ok, true);
  assert.equal(res.sections.business_rules.ok, false);
  assert.match(res.errors.business_rules, /no existe/);
  assert.equal(res.counts.business_rules, null);
});

test('buildPendingSummary ignora secciones ausentes', () => {
  assert.deepEqual(buildPendingSummary({}), {});
});
