import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DELETABLE_ENTITIES,
  buildDeletionSnapshot,
  deleteProjectEntity,
  findEntityReferences,
  isDeleteConfirmed
} from '../mcp/entityDeletion.mjs';
import {
  DEFAULT_SYNC_MAP,
  REPO_CONFIG_FILE,
  buildRepoConfig,
  readRepoConfig,
  serializeRepoConfig,
  upsertProjectRecord
} from '../mcp/projectRegistry.mjs';
import {
  IMPLEMENTATION_STATUS_IDS,
  INBOX_STATUSES,
  buildImplementationStatusPatch,
  buildInboxStatusPatch,
  createAgentTask,
  toContextRefs,
  unknownContextRefs,
  updateImplementationRequestStatus,
  updateInboxItemStatus
} from '../mcp/workQueues.mjs';

// Base de datos en memoria con la parte del cliente de Supabase que usan los módulos.
function memorySupabase(seed) {
  const db = structuredClone(seed);
  const calls = [];
  const from = (table) => {
    const state = { table, op: 'select', filters: [], single: false, payload: null };
    const rows = () => (db[table] ||= []);
    const matches = (r) => state.filters.every((f) => f(r));
    const run = () => {
      calls.push({ table, op: state.op });
      let data;
      if (state.op === 'select') data = rows().filter(matches);
      else if (state.op === 'delete') {
        data = rows().filter(matches);
        db[table] = rows().filter((r) => !matches(r));
      } else if (state.op === 'update') {
        data = rows().filter(matches);
        for (const r of data) Object.assign(r, state.payload);
      } else if (state.op === 'insert') {
        const list = Array.isArray(state.payload) ? state.payload : [state.payload];
        rows().push(...structuredClone(list));
        data = list;
      } else if (state.op === 'upsert') {
        const found = rows().find((r) => r.id === state.payload.id);
        if (found) Object.assign(found, state.payload);
        else rows().push({ ...state.payload });
        data = [rows().find((r) => r.id === state.payload.id)];
      }
      const copy = structuredClone(data);
      return { data: state.single ? copy[0] || null : copy, error: null };
    };
    const builder = {
      select() { return builder; },
      insert(payload) { state.op = 'insert'; state.payload = payload; return builder; },
      update(payload) { state.op = 'update'; state.payload = payload; return builder; },
      upsert(payload) { state.op = 'upsert'; state.payload = payload; return builder; },
      delete() { state.op = 'delete'; return builder; },
      eq(col, val) { state.filters.push((r) => r[col] === val); return builder; },
      in(col, vals) { state.filters.push((r) => vals.includes(r[col])); return builder; },
      order() { return builder; },
      limit() { return builder; },
      maybeSingle() { state.single = true; return builder; },
      single() { state.single = true; return builder; },
      then(resolve, reject) { return Promise.resolve(run()).then(resolve, reject); }
    };
    return builder;
  };
  return { from, db, calls };
}

const P = 'demo';

const SEED = {
  projects: [{ id: P, name: 'Demo', version: 'v1.2.0', status: 'Activo', modules: ['Ventas'], icon: 'store', color: '#000' }],
  actors: [
    { id: 'ACT-1', project_id: P, name: 'Cajero' },
    { id: 'ACT-X', project_id: 'otro', name: 'Ajeno' }
  ],
  stories: [{ id: 'HU-1', project_id: P, role: 'cajero', action: 'cobrar una venta', image: 'data:image/png;base64,AAA' }],
  story_criteria: [{ story_id: 'HU-1', id: 'c1', text: 'Muestra el total', position: 0 }],
  interfaces: [{ id: 'INT-1', project_id: P, title: 'Caja', linked_story_id: 'HU-1' }],
  interface_roles: [{ interface_id: 'INT-1', role_name: 'Cajero', actor_id: 'ACT-1' }],
  data_models: [{ id: 'DM-ventas', project_id: P, table_name: 'ventas', name: 'Ventas', linked_story_id: 'HU-1', attributes: [{ id: 'a1', name: 'id' }] }],
  data_model_attributes: [{ data_model_id: 'DM-ventas', id: 'a1', name: 'id', data_type: 'uuid' }],
  interface_data_usage: [{ interface_id: 'INT-1', data_model_id: 'DM-ventas' }],
  business_flows: [
    {
      id: 'FLOW-1',
      project_id: P,
      code: 'PN-001',
      kind: 'business',
      name: 'Cobrar',
      owner_actor_id: 'ACT-1',
      linked_story_ids: ['HU-1'],
      implements_flow_id: null,
      steps: [{ id: 'ST-01', type: 'task', label: 'Cobrar', actorId: 'ACT-1', dataModelIds: ['DM-ventas'], ruleIds: ['RULE-1'], next: [] }]
    },
    { id: 'FLOW-2', project_id: P, code: 'FS-001', kind: 'software', name: 'POS', implements_flow_id: 'FLOW-1', linked_story_ids: [], steps: [] }
  ],
  business_rules: [
    { id: 'RULE-1', project_id: P, code: 'RN-001', name: 'Total sin IGV', linked_story_ids: ['HU-1'], linked_data_model_ids: ['DM-ventas'] }
  ],
  project_inbox_items: [{ id: 'IN-1', project_id: P, title: 'Falla en caja', status: 'open', reporter_email: 'ana@x.pe' }],
  implementation_requests: [
    { id: 'IMP-1', project_id: P, status: 'enviada', tech_notes: '', user_email: 'cliente@x.pe', status_history: [{ status: 'enviada', label: 'Solicitud Enviada' }] }
  ],
  agent_tasks: []
};

const recordAudit = (log) => async (entry) => {
  const row = { id: `AUD-${log.length + 1}`, ...entry };
  log.push(row);
  return row;
};

test('cada tipo borrable tiene su herramienta delete_*', () => {
  assert.deepEqual(Object.values(DELETABLE_ENTITIES).map((c) => c.tool), [
    'delete_actor',
    'delete_story',
    'delete_data_model',
    'delete_business_flow',
    'delete_business_rule'
  ]);
});

test('findEntityReferences encuentra quién apunta a cada entidad', () => {
  const related = {
    flows: SEED.business_flows,
    rules: SEED.business_rules,
    interfaces: SEED.interfaces,
    dataModels: SEED.data_models,
    interfaceRoles: SEED.interface_roles,
    interfaceDataUsage: SEED.interface_data_usage
  };
  const fields = (kind, entity) => findEntityReferences(kind, entity, related).map((r) => `${r.table}:${r.id}:${r.field}:${r.on_delete}`);

  assert.deepEqual(fields('actor', { id: 'ACT-1' }), [
    'business_flows:FLOW-1:owner_actor_id:dangling',
    'business_flows:FLOW-1:steps[ST-01].actorId:dangling',
    'interface_roles:INT-1:actor_id:set_null'
  ]);
  assert.deepEqual(fields('story', { id: 'HU-1' }), [
    'business_flows:FLOW-1:linked_story_ids:dangling',
    'business_rules:RULE-1:linked_story_ids:dangling',
    'interfaces:INT-1:linked_story_id:set_null',
    'data_models:DM-ventas:linked_story_id:set_null'
  ]);
  assert.deepEqual(fields('data_model', { id: 'DM-ventas' }), [
    'business_rules:RULE-1:linked_data_model_ids:dangling',
    'business_flows:FLOW-1:steps[ST-01].dataModelIds:dangling',
    'interface_data_usage:INT-1:data_model_id:set_null'
  ]);
  assert.deepEqual(fields('business_flow', { id: 'FLOW-1' }), ['business_flows:FLOW-2:implements_flow_id:set_null']);
  assert.deepEqual(fields('business_rule', { id: 'RULE-1' }), ['business_flows:FLOW-1:steps[ST-01].ruleIds:dangling']);
  assert.deepEqual(fields('business_rule', { id: 'RULE-9' }), []);
});

test('isDeleteConfirmed acepta el id o el código y rechaza cualquier otro valor', () => {
  const cfg = DELETABLE_ENTITIES.business_rule;
  const rule = SEED.business_rules[0];
  assert.equal(isDeleteConfirmed(undefined, rule, cfg), false);
  assert.equal(isDeleteConfirmed('RULE-1', rule, cfg), true);
  assert.equal(isDeleteConfirmed(' RN-001 ', rule, cfg), true);
  assert.throws(() => isDeleteConfirmed('yes', rule, cfg), /no coincide/);
  assert.throws(() => isDeleteConfirmed('RN-001', { id: 'ACT-1', name: 'x' }, DELETABLE_ENTITIES.actor), /"ACT-1"/);
});

test('buildDeletionSnapshot quita la imagen de la historia y guarda sus criterios', () => {
  const snap = buildDeletionSnapshot(SEED.stories[0], DELETABLE_ENTITIES.story, SEED.story_criteria);
  assert.equal(snap.image, undefined);
  assert.equal(snap.criteria.length, 1);
  assert.equal(snap.action, 'cobrar una venta');
});

test('deleteProjectEntity sin confirm no borra nada y devuelve la vista previa', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await deleteProjectEntity(sb, { kind: 'story', projectId: P, reference: 'HU-1', audit: recordAudit(log) });
  assert.equal(res.deleted, false);
  assert.equal(res.preview.name, 'Como cajero quiero cobrar una venta');
  assert.equal(res.preview.criteria_count, 1);
  assert.equal(res.preview.references.length, 4);
  assert.match(res.next_step, /confirm: "HU-1"/);
  assert.equal(sb.db.stories.length, 1);
  assert.equal(log.length, 0);
  assert.ok(!sb.calls.some((c) => c.op === 'delete'));
});

test('deleteProjectEntity con confirm borra por código y registra una copia en la bitácora', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await deleteProjectEntity(sb, { kind: 'business_rule', projectId: P, reference: 'RN-001', confirm: 'RN-001', audit: recordAudit(log) });
  assert.equal(res.deleted, true);
  assert.equal(res.entity.id, 'RULE-1');
  assert.equal(res.dangling_references.length, 1);
  assert.equal(res.audit_log_id, 'AUD-1');
  assert.equal(sb.db.business_rules.length, 0);
  assert.equal(log[0].actionType, 'mcp_business_rule_delete');
  assert.equal(log[0].metadata.rule_id, 'RULE-1');
  assert.equal(log[0].metadata.deleted_snapshot.code, 'RN-001');
  assert.match(log[0].summary, /RN-001 «Total sin IGV» \(1 referencias por corregir\)/);
});

test('deleteProjectEntity busca modelos por table_name y guarda sus atributos', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await deleteProjectEntity(sb, { kind: 'data_model', projectId: P, reference: 'ventas', confirm: 'ventas', audit: recordAudit(log) });
  assert.equal(res.deleted, true);
  assert.equal(res.entity.code, 'ventas');
  assert.equal(log[0].metadata.deleted_snapshot.attributes.length, 1);
  assert.equal(sb.db.data_models.length, 0);
});

test('deleteProjectEntity no toca filas de otro proyecto ni ids inexistentes', async () => {
  const sb = memorySupabase(SEED);
  await assert.rejects(
    deleteProjectEntity(sb, { kind: 'actor', projectId: P, reference: 'ACT-X', confirm: 'ACT-X' }),
    /pertenece al proyecto "otro"/
  );
  await assert.rejects(deleteProjectEntity(sb, { kind: 'actor', projectId: P, reference: 'ACT-404' }), /No existe actor "ACT-404"/);
  await assert.rejects(deleteProjectEntity(sb, { kind: 'actor', projectId: P, reference: 'ACT-1', confirm: 'si' }), /no coincide/);
  assert.equal(sb.db.actors.length, 2);
});

test('upsertProjectRecord conserva los campos omitidos y fusiona módulos', async () => {
  const sb = memorySupabase(SEED);
  const { saved, existing } = await upsertProjectRecord(sb, { project_id: P, status: 'En Producción', modules: ['Caja'] });
  assert.equal(existing.version, 'v1.2.0');
  assert.equal(saved.version, 'v1.2.0');
  assert.equal(saved.status, 'En Producción');
  assert.equal(saved.icon, 'store');
  assert.deepEqual(saved.modules, ['Ventas', 'Caja']);

  await assert.rejects(upsertProjectRecord(sb, { project_id: 'nuevo' }), /especifica "name"/);
  const created = await upsertProjectRecord(sb, { project_id: 'nuevo', name: 'Nuevo' });
  assert.equal(created.existing, null);
  assert.equal(created.saved.status, 'En Desarrollo');
  assert.equal(created.saved.version, 'v1.0.0');
});

test('buildRepoConfig conserva claves, completa el mapa de sync y no reasigna sin overwrite', () => {
  const fresh = buildRepoConfig({ projectId: 'sihay', rootName: 'SiHay' });
  assert.deepEqual(fresh, { project_id: 'sihay', root_name: 'SiHay', sync: DEFAULT_SYNC_MAP });

  const existing = { project_id: 'sihay', root_name: 'Viejo', archify_dir: '.archify', sync: { code: 'otra_herramienta' } };
  const merged = buildRepoConfig({ existing, projectId: 'sihay', rootName: 'SiHay', liveUrl: 'https://sihay.pe' });
  assert.equal(merged.archify_dir, '.archify');
  assert.equal(merged.root_name, 'SiHay');
  assert.equal(merged.live_url, 'https://sihay.pe');
  assert.equal(merged.sync.code, 'otra_herramienta');
  assert.equal(merged.sync.changelog, 'record_project_change');

  assert.throws(() => buildRepoConfig({ existing, projectId: 'crearticulo', rootName: 'x' }), /ya está ligado al proyecto "sihay"/);
  assert.equal(buildRepoConfig({ existing, projectId: 'crearticulo', rootName: 'x', overwrite: true }).project_id, 'crearticulo');
});

test('readRepoConfig lee el .pathrimonio.json, tolera su ausencia y rechaza JSON roto', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pathrimonio-repo-'));
  try {
    assert.equal(readRepoConfig(dir), null);
    writeFileSync(join(dir, REPO_CONFIG_FILE), serializeRepoConfig({ project_id: 'demo', root_name: 'Demo' }));
    assert.deepEqual(readRepoConfig(dir), { project_id: 'demo', root_name: 'Demo' });
    assert.ok(readFileSync(join(dir, REPO_CONFIG_FILE), 'utf8').endsWith('}\n'));
    writeFileSync(join(dir, REPO_CONFIG_FILE), '{ roto');
    assert.throws(() => readRepoConfig(dir), /no es un JSON válido/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los estados de solicitudes coinciden con los del portal', () => {
  const source = readFileSync(join(process.cwd(), 'src', 'services', 'platformService.js'), 'utf8');
  const block = source.slice(source.indexOf('IMPLEMENTATION_STATUS_STEPS = ['), source.indexOf('];', source.indexOf('IMPLEMENTATION_STATUS_STEPS = [')));
  const portalIds = [...block.matchAll(/id: '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(IMPLEMENTATION_STATUS_IDS, portalIds);
});

test('los estados del buzón coinciden con el CHECK de la migración', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase', 'migrations', '20261202000100_project_inbox.sql'), 'utf8');
  const check = sql.match(/status in \(([^)]+)\)/)[1];
  assert.deepEqual(INBOX_STATUSES, [...check.matchAll(/'([^']+)'/g)].map((m) => m[1]));
});

test('buildInboxStatusPatch y buildImplementationStatusPatch validan el estado y arman el historial', () => {
  const now = new Date('2026-12-11T10:00:00Z');
  assert.throws(() => buildInboxStatusPatch({}, { status: 'cerrado' }), /no válido/);
  assert.deepEqual(buildInboxStatusPatch({}, { status: 'planned', reviewedBy: 'Claude', now }), {
    status: 'planned',
    reviewed_by: 'Claude',
    reviewed_at: '2026-12-11T10:00:00.000Z',
    updated_at: '2026-12-11T10:00:00.000Z'
  });

  assert.throws(() => buildImplementationStatusPatch({}, { status: 'pagada' }), /no válido/);
  const { patch, entry } = buildImplementationStatusPatch(SEED.implementation_requests[0], { status: 'en_revision', now });
  assert.equal(entry.label, 'En Revisión Técnica');
  assert.equal(entry.by, 'Agente IA / MCP');
  assert.match(entry.note, /En Revisión Técnica/);
  assert.equal(patch.status_history.length, 2);
  assert.equal(patch.tech_notes, '');
});

test('updateInboxItemStatus cambia el estado, guarda la respuesta y deja huella en la bitácora', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await updateInboxItemStatus(sb, { id: 'IN-1', projectId: P, status: 'resolved', staffResponse: 'Corregido en v1.2.1', agentName: 'Claude', audit: recordAudit(log) });
  assert.equal(res.previous_status, 'open');
  assert.equal(sb.db.project_inbox_items[0].status, 'resolved');
  assert.equal(sb.db.project_inbox_items[0].staff_response, 'Corregido en v1.2.1');
  assert.equal(log[0].actionType, 'mcp_inbox_status_update');
  await assert.rejects(updateInboxItemStatus(sb, { id: 'IN-1', projectId: 'otro', status: 'open' }), /pertenece al proyecto "demo"/);
  await assert.rejects(updateInboxItemStatus(sb, { id: 'IN-9', status: 'open' }), /No existe/);
});

test('updateImplementationRequestStatus agrega la entrada al historial', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await updateImplementationRequestStatus(sb, { id: 'IMP-1', status: 'en_desarrollo', note: 'Sprint 3', audit: recordAudit(log) });
  assert.equal(res.history_entry.label, 'Solución en Desarrollo');
  const stored = sb.db.implementation_requests[0];
  assert.equal(stored.status, 'en_desarrollo');
  assert.equal(stored.tech_notes, 'Sprint 3');
  assert.equal(stored.status_history.length, 2);
  assert.equal(log[0].metadata.previous_status, 'enviada');
});

test('toContextRefs y unknownContextRefs traducen y validan las referencias de una tarea', () => {
  const refs = toContextRefs({ story_ids: ['HU-1', 'HU-1', 'HU-7'], rule_ids: [] });
  assert.deepEqual(refs, { storyIds: ['HU-1', 'HU-7'] });
  assert.deepEqual(unknownContextRefs(refs, { stories: [{ id: 'HU-1' }] }), { story_ids: ['HU-7'] });
});

test('createAgentTask encola una tarea con el prompt del portal y la registra', async () => {
  const sb = memorySupabase(SEED);
  const log = [];
  const res = await createAgentTask(sb, {
    input: {
      project_id: P,
      title: 'Mostrar el vuelto en caja',
      instructions: 'Agrega el cálculo del vuelto en la pantalla de caja.',
      acceptance_criteria: ['Muestra el vuelto', ''],
      context_refs: { story_ids: ['HU-1', 'HU-404'], interface_ids: ['INT-1'] },
      priority: 'high'
    },
    audit: recordAudit(log),
    now: new Date('2026-12-11T10:00:00Z')
  });
  assert.equal(res.created, true);
  const task = sb.db.agent_tasks[0];
  assert.equal(task.status, 'queued');
  assert.equal(task.priority, 'high');
  assert.equal(task.created_by_name, 'Agente IA / MCP');
  assert.deepEqual(task.acceptance_criteria, ['Muestra el vuelto']);
  assert.deepEqual(task.context_refs, {
    storyIds: ['HU-1', 'HU-404'],
    interfaceIds: ['INT-1'],
    qualityGates: ['criterios', 'pruebas', 'decision', 'usuario']
  });
  assert.match(task.prompt, /complete_agent_task/);
  assert.match(task.prompt, /HU-1: Como cajero quiero cobrar una venta/);
  assert.deepEqual(res.unknown_references, { story_ids: ['HU-404'] });
  assert.equal(log[0].actionType, 'mcp_agent_task_create');
});

test('createAgentTask no crea una tarea riesgosa sin risk_confirmed', async () => {
  const sb = memorySupabase(SEED);
  const input = {
    project_id: P,
    title: 'Limpieza de ventas',
    instructions: 'Elimina la tabla ventas, ya no se usa.',
    acceptance_criteria: ['Ninguna pantalla consulta ventas']
  };
  const first = await createAgentTask(sb, { input });
  assert.equal(first.created, false);
  assert.equal(first.risk.requires_confirmation, true);
  assert.match(first.next_step, /risk_confirmed: true/);
  assert.equal(sb.db.agent_tasks.length, 0);

  const second = await createAgentTask(sb, { input: { ...input, risk_confirmed: true } });
  assert.equal(second.created, true);
  assert.equal(sb.db.agent_tasks[0].risk_confirmed, true);
});

test('createAgentTask valida el borrador y el proyecto', async () => {
  const sb = memorySupabase(SEED);
  await assert.rejects(createAgentTask(sb, { input: { project_id: P, title: 'x', instructions: 'corta' } }), /título|Describe/);
  await assert.rejects(
    createAgentTask(sb, { input: { project_id: 'nada', title: 'Tarea válida', instructions: 'Instrucciones suficientemente largas.', acceptance_criteria: ['Se comprueba'] } }),
    /no existe/
  );
});
