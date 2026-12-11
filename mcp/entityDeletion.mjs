// Borrado de requisitos SDD de un proyecto (actores, historias, modelos de datos, flujos y reglas).
// Sin "confirm" solo devuelve la vista previa; borrar exige repetir el id, el código o la tabla.

const storySentence = (row) =>
  [row.role && `Como ${row.role}`, row.action && `quiero ${row.action}`].filter(Boolean).join(' ') || row.id;

export const DELETABLE_ENTITIES = {
  actor: {
    tool: 'delete_actor',
    table: 'actors',
    label: 'actor',
    idKey: 'actor_id',
    actionType: 'mcp_actor_delete',
    describe: (row) => row.name || row.id
  },
  story: {
    tool: 'delete_story',
    table: 'stories',
    label: 'historia',
    idKey: 'story_id',
    actionType: 'mcp_story_delete',
    describe: storySentence,
    // Las imágenes de una historia se guardan en base64 y no caben en la bitácora.
    snapshotOmit: ['image', 'image_meta'],
    children: { table: 'story_criteria', foreignKey: 'story_id', key: 'criteria' }
  },
  data_model: {
    tool: 'delete_data_model',
    table: 'data_models',
    label: 'modelo de datos',
    idKey: 'data_model_id',
    lookupColumn: 'table_name',
    actionType: 'mcp_data_model_delete',
    describe: (row) => row.table_name || row.name || row.id,
    children: { table: 'data_model_attributes', foreignKey: 'data_model_id', key: 'attributes' }
  },
  business_flow: {
    tool: 'delete_business_flow',
    table: 'business_flows',
    label: 'flujo',
    idKey: 'flow_id',
    lookupColumn: 'code',
    actionType: 'mcp_business_flow_delete',
    describe: (row) => row.name || row.id
  },
  business_rule: {
    tool: 'delete_business_rule',
    table: 'business_rules',
    label: 'regla de negocio',
    idKey: 'rule_id',
    lookupColumn: 'code',
    actionType: 'mcp_business_rule_delete',
    describe: (row) => row.name || row.id
  }
};

const asArray = (value) => (Array.isArray(value) ? value : []);
const parseSteps = (steps) => {
  if (Array.isArray(steps)) return steps;
  if (typeof steps === 'string') {
    try {
      const parsed = JSON.parse(steps);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const ref = (table, row, field, onDelete) => ({
  table,
  id: row.id,
  ...(row.code ? { code: row.code } : {}),
  ...(row.name || row.title ? { name: row.name || row.title } : {}),
  field,
  on_delete: onDelete
});

/**
 * Lista quién apunta a la entidad que se va a borrar. "set_null" lo resuelve la base de datos (FK);
 * "dangling" queda como id suelto en un texto o arreglo y conviene corregirlo con upsert_*.
 */
export function findEntityReferences(kind, entity, related = {}) {
  const id = entity.id;
  const flows = asArray(related.flows);
  const rules = asArray(related.rules);
  const refs = [];

  const stepRefs = (pick, label) => {
    for (const flow of flows) {
      for (const step of parseSteps(flow.steps)) {
        if (pick(step)) refs.push(ref('business_flows', flow, `steps[${step.id}].${label}`, 'dangling'));
      }
    }
  };

  switch (kind) {
    case 'actor':
      for (const flow of flows) {
        if (flow.owner_actor_id === id) refs.push(ref('business_flows', flow, 'owner_actor_id', 'dangling'));
      }
      stepRefs((s) => (s.actorId ?? s.actor_id) === id, 'actorId');
      for (const role of asArray(related.interfaceRoles)) {
        refs.push({ table: 'interface_roles', id: role.interface_id, name: role.role_name, field: 'actor_id', on_delete: 'set_null' });
      }
      break;
    case 'story':
      for (const flow of flows) {
        if (asArray(flow.linked_story_ids).includes(id)) refs.push(ref('business_flows', flow, 'linked_story_ids', 'dangling'));
      }
      for (const rule of rules) {
        if (asArray(rule.linked_story_ids).includes(id)) refs.push(ref('business_rules', rule, 'linked_story_ids', 'dangling'));
      }
      for (const iface of asArray(related.interfaces)) {
        if (iface.linked_story_id === id) refs.push(ref('interfaces', iface, 'linked_story_id', 'set_null'));
      }
      for (const model of asArray(related.dataModels)) {
        if (model.linked_story_id === id) refs.push(ref('data_models', model, 'linked_story_id', 'set_null'));
      }
      break;
    case 'data_model':
      for (const rule of rules) {
        if (asArray(rule.linked_data_model_ids).includes(id)) refs.push(ref('business_rules', rule, 'linked_data_model_ids', 'dangling'));
      }
      stepRefs((s) => asArray(s.dataModelIds ?? s.data_model_ids).includes(id), 'dataModelIds');
      for (const usage of asArray(related.interfaceDataUsage)) {
        refs.push({ table: 'interface_data_usage', id: usage.interface_id, field: 'data_model_id', on_delete: 'set_null' });
      }
      break;
    case 'business_flow':
      for (const flow of flows) {
        if (flow.id !== id && flow.implements_flow_id === id) refs.push(ref('business_flows', flow, 'implements_flow_id', 'set_null'));
      }
      break;
    case 'business_rule':
      stepRefs((s) => asArray(s.ruleIds ?? s.rule_ids).includes(id), 'ruleIds');
      break;
    default:
      throw new Error(`Tipo de entidad no soportado: ${kind}`);
  }
  return refs;
}

export function isDeleteConfirmed(confirm, entity, config) {
  if (confirm === undefined || confirm === null || confirm === '') return false;
  const value = String(confirm).trim();
  const accepted = [entity.id, config.lookupColumn ? entity[config.lookupColumn] : null].filter(Boolean).map(String);
  if (!accepted.includes(value)) {
    throw new Error(`"confirm" no coincide: escribe exactamente ${accepted.map((v) => `"${v}"`).join(' o ')} para borrar.`);
  }
  return true;
}

export function buildDeletionSnapshot(entity, config, children = null) {
  const snapshot = { ...entity };
  for (const key of config.snapshotOmit || []) delete snapshot[key];
  if (config.children && children) snapshot[config.children.key] = children;
  return snapshot;
}

async function findEntityRow(supabase, config, projectId, reference) {
  const { data: byId, error } = await supabase.from(config.table).select('*').eq('id', reference).maybeSingle();
  if (error) throw error;
  if (byId) {
    if (byId.project_id !== projectId) {
      throw new Error(`${config.label} ${reference} pertenece al proyecto "${byId.project_id}", no a "${projectId}".`);
    }
    return byId;
  }
  if (config.lookupColumn) {
    const { data, error: lookupErr } = await supabase
      .from(config.table)
      .select('*')
      .eq('project_id', projectId)
      .eq(config.lookupColumn, reference)
      .maybeSingle();
    if (lookupErr) throw lookupErr;
    if (data) return data;
  }
  throw new Error(`No existe ${config.label} "${reference}" en el proyecto "${projectId}".`);
}

async function selectRows(supabase, table, columns, filters) {
  let query = supabase.from(table).select(columns);
  for (const [column, value] of filters) query = query.eq(column, value);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function loadRelated(supabase, kind, projectId, id) {
  const related = {
    flows: await selectRows(supabase, 'business_flows', 'id, code, name, owner_actor_id, implements_flow_id, linked_story_ids, steps', [['project_id', projectId]])
  };
  if (kind === 'story' || kind === 'data_model') {
    related.rules = await selectRows(supabase, 'business_rules', 'id, code, name, linked_story_ids, linked_data_model_ids', [['project_id', projectId]]);
  }
  if (kind === 'story') {
    related.interfaces = await selectRows(supabase, 'interfaces', 'id, title, linked_story_id', [['project_id', projectId], ['linked_story_id', id]]);
    related.dataModels = await selectRows(supabase, 'data_models', 'id, name, linked_story_id', [['project_id', projectId], ['linked_story_id', id]]);
  }
  if (kind === 'actor') {
    related.interfaceRoles = await selectRows(supabase, 'interface_roles', 'interface_id, role_name, actor_id', [['actor_id', id]]);
  }
  if (kind === 'data_model') {
    related.interfaceDataUsage = await selectRows(supabase, 'interface_data_usage', 'interface_id, data_model_id', [['data_model_id', id]]);
  }
  return related;
}

/**
 * Sin confirm devuelve qué se borraría y quién quedaría apuntando a la entidad.
 * Con confirm borra la fila (las hijas caen en cascada) y deja una copia en la bitácora para poder recrearla.
 */
export async function deleteProjectEntity(supabase, { kind, projectId, reference, confirm, audit = async () => null }) {
  const config = DELETABLE_ENTITIES[kind];
  if (!config) throw new Error(`Tipo de entidad no soportado: ${kind}`);
  const cleanRef = String(reference || '').trim();
  if (!cleanRef) throw new Error('Indica el id de lo que quieres borrar.');

  const entity = await findEntityRow(supabase, config, projectId, cleanRef);
  const references = findEntityReferences(kind, entity, await loadRelated(supabase, kind, projectId, entity.id));
  const children = config.children
    ? await selectRows(supabase, config.children.table, '*', [[config.children.foreignKey, entity.id]])
    : null;
  const summaryCode = entity.code || (kind === 'data_model' ? entity.table_name : null);
  const preview = {
    kind,
    id: entity.id,
    ...(summaryCode ? { code: summaryCode } : {}),
    name: config.describe(entity),
    ...(config.children ? { [`${config.children.key}_count`]: children.length } : {}),
    references
  };

  if (!isDeleteConfirmed(confirm, entity, config)) {
    return {
      deleted: false,
      preview,
      next_step: `Nada se borró. Para borrar ${config.label} ${entity.id}, vuelve a llamar ${config.tool} con confirm: "${entity.id}".`
    };
  }

  const { data, error } = await supabase
    .from(config.table)
    .delete()
    .eq('id', entity.id)
    .eq('project_id', projectId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(`No se pudo borrar ${config.label} ${entity.id}; puede que ya no exista.`);

  const dangling = references.filter((r) => r.on_delete === 'dangling');
  const auditRow = await audit({
    projectId,
    actionType: config.actionType,
    targetId: projectId,
    summary: `Eliminó ${config.label} ${summaryCode || entity.id} «${preview.name}»${dangling.length ? ` (${dangling.length} referencias por corregir)` : ''}.`,
    metadata: {
      project_id: projectId,
      [config.idKey]: entity.id,
      ...(summaryCode ? { code: summaryCode } : {}),
      references,
      deleted_snapshot: buildDeletionSnapshot(entity, config, children)
    }
  });

  return {
    deleted: true,
    entity: preview,
    dangling_references: dangling,
    audit_log_id: auditRow?.id || null
  };
}
