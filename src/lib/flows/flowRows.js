export const flowFromRow = (row) => ({
  id: row.id,
  projectId: row.project_id,
  code: row.code,
  kind: row.kind,
  name: row.name,
  objective: row.objective,
  module: row.module,
  triggerEvent: row.trigger_event,
  expectedOutcome: row.expected_outcome,
  ownerActorId: row.owner_actor_id,
  status: row.status,
  implementsFlowId: row.implements_flow_id,
  linkedStoryIds: row.linked_story_ids || [],
  steps: Array.isArray(row.steps) ? row.steps : [],
  author: row.author,
  version: row.version,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export const ruleFromRow = (row) => ({
  id: row.id,
  projectId: row.project_id,
  code: row.code,
  name: row.name,
  statement: row.statement,
  category: row.category,
  status: row.status,
  source: row.source,
  linkedStoryIds: row.linked_story_ids || [],
  linkedInterfaceIds: row.linked_interface_ids || [],
  linkedDataModelIds: row.linked_data_model_ids || [],
  author: row.author,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const orNull = (value) => (value === undefined || value === '' ? null : value);

// Sin columna version: solo la cambia adopt_business_flow_version al adoptar una propuesta.
export const flowToRow = (flow) => ({
  id: flow.id,
  project_id: flow.projectId,
  code: flow.code,
  kind: flow.kind,
  name: flow.name,
  objective: flow.objective || '',
  module: flow.module || 'General',
  trigger_event: flow.triggerEvent || '',
  expected_outcome: flow.expectedOutcome || '',
  owner_actor_id: orNull(flow.ownerActorId),
  status: flow.status,
  implements_flow_id: orNull(flow.implementsFlowId),
  linked_story_ids: flow.linkedStoryIds || [],
  steps: flow.steps || [],
  author: orNull(flow.author)
});

export const ruleToRow = (rule) => ({
  id: rule.id,
  project_id: rule.projectId,
  code: rule.code,
  name: rule.name,
  statement: rule.statement || '',
  category: rule.category,
  status: rule.status,
  source: rule.source || '',
  linked_story_ids: rule.linkedStoryIds || [],
  linked_interface_ids: rule.linkedInterfaceIds || [],
  linked_data_model_ids: rule.linkedDataModelIds || [],
  author: orNull(rule.author)
});
