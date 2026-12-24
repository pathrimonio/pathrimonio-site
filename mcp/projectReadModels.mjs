import { excludeRoutineAudit } from '../src/lib/portal/activityFeed.js';

// Lectura completa del contenido de un proyecto para agentes MCP.
// Solo lee. Quita datos personales (correos, nombres de usuarios, IPs) y,
// salvo que se pida, los cuerpos pesados (HTML, transcripciones, data URLs).

import { taskReviewState } from '../src/lib/agentTasks/qualityGates.js';

export const PROJECT_SECTIONS = [
  'project',
  'tree',
  'actors',
  'stories',
  'interfaces',
  'data_models',
  'business_flows',
  'business_rules',
  'architecture',
  'agent_tasks',
  'changes',
  'inbox',
  'files',
  'formalia',
  'implementation_requests',
  'members'
];

const SENSITIVE_KEY = /(^|_)(email|emails|ip_hash|password|token|secret|api_key|phone)(_|$)|^(user_id|user_name|reporter_name|reporter_user_id|invited_by|owner_user_id)$/i;

const HEAVY_KEYS = new Set([
  'html_content',
  'content_text',
  'content_preview',
  'data_url',
  'messages',
  'process_graph',
  'process_graph_json',
  'web_blueprint',
  'submitted_snapshot',
  'user_stories_json',
  'ui_screens_json',
  'theme_config_json',
  'image'
]);

const CLOSED_STATUS = /(done|complet|terminad|aprobad|resuelt|resolved|cerrad|closed|dismissed|cancel|rechazad|implementad)/i;

const EMAIL_IN_TEXT = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

export const maskEmails = (text) => text.replace(EMAIL_IN_TEXT, '[correo oculto]');

export function redactRow(row, { includeContent = false } = {}) {
  if (typeof row === 'string') return maskEmails(row);
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (SENSITIVE_KEY.test(key)) continue;
    if (!includeContent && HEAVY_KEYS.has(key)) {
      if (value !== null && value !== undefined && value !== '') out[`has_${key}`] = true;
      continue;
    }
    if (Array.isArray(value)) {
      out[key] = value.map((item) => redactRow(item, { includeContent }));
    } else if (value && typeof value === 'object') {
      out[key] = redactRow(value, { includeContent });
    } else if (typeof value === 'string') {
      out[key] = maskEmails(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

const labelOf = (node) => {
  if (!node || typeof node !== 'object') return typeof node === 'string' ? node : null;
  const data = node.data && typeof node.data === 'object' ? node.data : {};
  return node.label || node.name || node.title || node.text || data.label || data.name || data.title || null;
};

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value);
  return [];
};

export function summarizeProcessGraph(graph, maxLabels = 60) {
  let parsed = graph;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { parsed = {}; }
  }
  if (!parsed || typeof parsed !== 'object') parsed = {};
  const nodes = asArray(parsed.nodes || parsed.steps || parsed.activities);
  const edges = asArray(parsed.edges || parsed.transitions || parsed.links || parsed.connections || parsed.flows);
  const lanes = asArray(parsed.lanes || parsed.swimlanes || parsed.actors);
  const labels = nodes.map(labelOf).filter(Boolean);
  return {
    phase: typeof parsed.phase === 'string' ? parsed.phase : null,
    completeness_score: typeof parsed.completeness_score === 'number' ? parsed.completeness_score : null,
    manual_bottlenecks: nodes.filter((n) => n?.is_manual_bottleneck).map(labelOf).filter(Boolean),
    automation_opportunities: nodes.filter((n) => n?.automation_opportunity).length,
    node_count: nodes.length,
    edge_count: edges.length,
    lane_count: lanes.length,
    lanes: lanes.map(labelOf).filter(Boolean).slice(0, maxLabels),
    node_labels: labels.slice(0, maxLabels),
    truncated: labels.length > maxLabels
  };
}

export function summarizeBlueprint(row) {
  const stories = asArray(row?.user_stories_json);
  const screens = asArray(row?.ui_screens_json);
  return {
    story_count: stories.length,
    screen_count: screens.length,
    story_titles: stories.map((s) => labelOf(s) || s?.action || s?.id).filter(Boolean).slice(0, 60),
    screen_titles: screens.map((s) => labelOf(s) || s?.id).filter(Boolean).slice(0, 60)
  };
}

export const projectWorkspaceId = (projectId) => `ws_proj_${projectId}`;

const isOpen = (status) => !status || !CLOSED_STATUS.test(String(status));

export function buildPendingSummary(sections) {
  const pending = {};
  const stories = sections.stories?.items;
  if (Array.isArray(stories)) {
    const openStories = stories.filter((s) => isOpen(s.status));
    const uncheckedCriteria = stories.flatMap((s) =>
      (s.story_criteria || []).filter((c) => !c.checked).map((c) => ({ story_id: s.id, criterion: c.text }))
    );
    pending.stories_open = openStories.map((s) => ({ id: s.id, status: s.status || null, action: s.action || null }));
    pending.criteria_unchecked = uncheckedCriteria.length;
  }
  const interfaces = sections.interfaces?.items;
  if (Array.isArray(interfaces)) {
    pending.interfaces_not_approved = interfaces
      .filter((i) => isOpen(i.status))
      .map((i) => ({ id: i.id, title: i.title, status: i.status || null }));
  }
  const tasks = sections.agent_tasks?.items;
  if (Array.isArray(tasks)) {
    pending.agent_tasks_open = tasks
      .filter((t) => ['queued', 'in_progress'].includes(t.status))
      .map((t) => ({ id: t.id, title: t.title || null, status: t.status }));
    pending.agent_tasks_to_review = tasks
      .filter((t) => taskReviewState(t) === 'pending')
      .map((t) => ({ id: t.id, title: t.title || null }));
  }
  const inbox = sections.inbox?.items;
  if (Array.isArray(inbox)) {
    pending.inbox_open = inbox
      .filter((i) => ['open', 'in_review', 'planned'].includes(i.status))
      .map((i) => ({ id: i.id, type: i.type, title: i.title, severity: i.severity, status: i.status }));
  }
  const requests = sections.implementation_requests?.items;
  if (Array.isArray(requests)) {
    pending.implementation_requests_open = requests
      .filter((r) => isOpen(r.status))
      .map((r) => ({ id: r.id, title: r.title, status: r.status }));
  }
  const tree = sections.tree?.items;
  if (tree && tree.roots && tree.roots.length === 0) pending.repository_not_linked = true;
  return pending;
}

async function run(query) {
  const { data, error, count } = await query;
  if (error) throw error;
  return { data, count };
}

const byProject = (supabase, table, projectId, select = '*') =>
  supabase.from(table).select(select).eq('project_id', projectId);

export function buildSectionLoaders(supabase, projectId, { limit = 200, includeContent = false } = {}) {
  const clean = (rows) => (rows || []).map((r) => redactRow(r, { includeContent }));

  return {
    project: async () => {
      const { data } = await run(supabase.from('projects').select('*').eq('id', projectId).maybeSingle());
      return data ? redactRow(data, { includeContent: true }) : null;
    },

    tree: async () => {
      const [roots, files, records] = await Promise.all([
        run(supabase.from('project_tree_nodes').select('root_name').eq('project_id', projectId).eq('path', '')),
        run(supabase.from('project_tree_nodes').select('*', { count: 'exact', head: true }).eq('project_id', projectId).eq('is_directory', false)),
        run(supabase.from('file_records').select('*', { count: 'exact', head: true }).eq('project_id', projectId))
      ]);
      return {
        roots: (roots.data || []).map((r) => r.root_name),
        file_count: files.count ?? 0,
        record_count: records.count ?? 0
      };
    },

    actors: async () => clean((await run(byProject(supabase, 'actors', projectId).order('id').limit(limit))).data),

    stories: async () => {
      const { data } = await run(byProject(supabase, 'stories', projectId, '*, story_criteria(*)').order('id').limit(limit));
      return clean(data).map((s) => ({
        ...s,
        story_criteria: [...(s.story_criteria || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      }));
    },

    interfaces: async () => clean((await run(
      byProject(supabase, 'interfaces', projectId, 'id, number, title, full_name, module, status, platform, objective, rules, linked_story_id, version, ultima_fecha_modificacion, interface_roles(role_name, position), interface_data_usage(table_name, attribute_name)')
        .order('id').limit(limit)
    )).data),

    data_models: async () => {
      const { data } = await run(byProject(supabase, 'data_models', projectId, '*, data_model_attributes(*)').order('table_name').limit(limit));
      return clean(data).map((m) => ({
        ...m,
        data_model_attributes: [...(m.data_model_attributes || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      }));
    },

    business_flows: async () => clean((await run(byProject(supabase, 'business_flows', projectId).order('code').limit(limit))).data),

    business_rules: async () => clean((await run(byProject(supabase, 'business_rules', projectId).order('code').limit(limit))).data),

    architecture: async () => clean((await run(byProject(supabase, 'project_architecture_artifacts', projectId).limit(limit))).data),

    agent_tasks: async () => clean((await run(byProject(supabase, 'agent_tasks', projectId).order('created_at', { ascending: false }).limit(limit))).data),

    changes: async () => {
      const pid = projectId.replace(/,/g, '');
      const { data } = await run(
        excludeRoutineAudit(supabase.from('system_audit_logs').select('*'))
          .or(`target_id.eq.${pid},metadata->>project_id.eq.${pid}`)
          .order('created_at', { ascending: false })
          .limit(Math.min(limit, 100))
      );
      return clean(data);
    },

    inbox: async () => clean((await run(byProject(supabase, 'project_inbox_items', projectId).order('created_at', { ascending: false }).limit(limit))).data),

    files: async () => clean((await run(byProject(supabase, 'files', projectId).order('created_at', { ascending: false }).limit(limit))).data),

    formalia: async () => {
      const wsDefault = projectWorkspaceId(projectId);
      const wsFilter = `project_id.eq.${projectId.replace(/,/g, '')},id.eq.${wsDefault}`;
      const ws = await run(supabase.from('workspaces').select('*').or(wsFilter)).catch(() => ({ data: [] }));
      const workspaceRows = ws.data || [];
      const workspaceIds = [...new Set([wsDefault, ...workspaceRows.map((w) => w.id)])];

      const [canvases, sessions, blueprints] = await Promise.all([
        run(supabase.from('canvases').select('*').in('workspace_id', workspaceIds).order('updated_at', { ascending: false }).limit(limit)),
        run(supabase.from('formalia_sessions').select('*').in('workspace_id', workspaceIds).order('updated_at', { ascending: false }).limit(limit)).catch(() => ({ data: [] })),
        run(supabase.from('web_blueprints').select('*').in('workspace_id', workspaceIds)).catch(() => ({ data: [] }))
      ]);

      return {
        workspaces: workspaceRows.map((w) => redactRow(w)),
        canvases: (canvases.data || []).map((c) => ({
          ...redactRow(c, { includeContent }),
          graph_summary: summarizeProcessGraph(c.process_graph_json)
        })),
        sessions: (sessions.data || []).map((s) => ({
          ...redactRow(s, { includeContent }),
          graph_summary: summarizeProcessGraph(s.process_graph),
          message_count: Array.isArray(s.messages) ? s.messages.length : 0
        })),
        web_blueprints: (blueprints.data || []).map((b) => ({
          ...redactRow(b, { includeContent }),
          summary: summarizeBlueprint(b)
        }))
      };
    },

    implementation_requests: async () => {
      const { data } = await run(byProject(supabase, 'implementation_requests', projectId).order('updated_at', { ascending: false }).limit(limit));
      return (data || []).map((r) => ({
        ...redactRow(r, { includeContent }),
        pending_modifications_count: Array.isArray(r.pending_modifications) ? r.pending_modifications.length : 0
      }));
    },

    members: async () => {
      const { data } = await run(byProject(supabase, 'project_members', projectId, 'role'));
      const byRole = {};
      for (const m of data || []) byRole[m.role] = (byRole[m.role] || 0) + 1;
      return { total: (data || []).length, by_role: byRole };
    }
  };
}

const sizeOf = (value) => {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === 'object') {
    if (Array.isArray(value.canvases)) {
      return { workspaces: value.workspaces.length, canvases: value.canvases.length, sessions: value.sessions.length, web_blueprints: value.web_blueprints.length };
    }
    if ('file_count' in value) return value.file_count;
    if ('total' in value) return value.total;
  }
  return value ? 1 : 0;
};

export async function loadProjectSections(supabase, projectId, { sections = PROJECT_SECTIONS, limit = 200, includeContent = false } = {}) {
  const loaders = buildSectionLoaders(supabase, projectId, { limit, includeContent });
  const wanted = sections.filter((s) => loaders[s]);
  const entries = await Promise.all(wanted.map(async (name) => {
    try {
      const items = await loaders[name]();
      return [name, { ok: true, count: sizeOf(items), items }];
    } catch (error) {
      return [name, { ok: false, error: error?.message || String(error) }];
    }
  }));
  const result = Object.fromEntries(entries);
  return {
    sections: result,
    counts: Object.fromEntries(entries.map(([name, s]) => [name, s.ok ? s.count : null])),
    errors: Object.fromEntries(entries.filter(([, s]) => !s.ok).map(([name, s]) => [name, s.error])),
    pending: buildPendingSummary(result)
  };
}
