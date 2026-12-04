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
