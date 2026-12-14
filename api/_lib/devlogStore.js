import { createClient } from '@supabase/supabase-js';
import { validateInboxPayload } from '../../src/lib/projectInbox.js';

// El registro automático escribe en la bitácora sin sesión de usuario, así que exige la service role.
function getServiceClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function requireClient() {
  const sb = getServiceClient();
  if (!sb) throw new Error('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el servidor.');
  return sb;
}

/** Proyectos con sus carpetas raíz registradas, para saber a qué proyecto pertenece un repositorio. */
export async function listProjectsWithRoots() {
  const sb = requireClient();
  const [{ data: projects, error }, { data: roots }] = await Promise.all([
    sb.from('projects').select('id, name'),
    sb.from('project_tree_nodes').select('project_id, root_name').eq('path', '')
  ]);
  if (error) throw error;
  return (projects || []).map((p) => ({
    ...p,
    roots: (roots || []).filter((r) => r.project_id === p.id).map((r) => r.root_name)
  }));
}

/** Historias, interfaces, modelos y flujos ya documentados (solo id y nombre) para enlazar el cambio. */
export async function loadProjectEntities(projectId, limit = 80) {
  const sb = requireClient();
  const pick = async (table, columns) => {
    try {
      const { data, error } = await sb.from(table).select(columns).eq('project_id', projectId).limit(limit);
      return error ? [] : data || [];
    } catch {
      return [];
    }
  };
  const [stories, interfaces, models, flows] = await Promise.all([
    pick('stories', 'id, module, role, action'),
    pick('interfaces', 'id, title, module'),
    pick('data_models', 'id, name, table_name'),
    pick('business_flows', 'code, name')
  ]);
  return {
    stories: stories.map((s) => ({ id: s.id, label: [s.module, s.role && `como ${s.role}`, s.action].filter(Boolean).join(' · ') })),
    interfaces: interfaces.map((i) => ({ id: i.id, label: [i.title, i.module].filter(Boolean).join(' · ') })),
    dataModels: models.map((m) => ({ id: m.id, label: [m.name, m.table_name].filter(Boolean).join(' · ') })),
    flows: flows.map((f) => ({ id: f.code, label: f.name || '' }))
  };
}

export async function changeLogExists(id) {
  const sb = requireClient();
  const { data, error } = await sb.from('system_audit_logs').select('id').eq('id', id).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function saveChangeLog(row) {
  const sb = requireClient();
  const { error } = await sb.from('system_audit_logs').upsert(row, { onConflict: 'id' });
  if (error) throw error;
  return row;
}

/** Deja en el buzón del proyecto lo que falta documentar, como sugerencia que el dueño revisa. */
export async function createDocsFollowup({ projectId, pr, text }) {
  const check = validateInboxPayload({
    project_id: projectId,
    type: 'suggestion',
    severity: 'low',
    source: 'api',
    environment: 'api',
    reporter_name: 'Registro automático',
    title: `Documentar lo que trajo el PR #${pr.number}: ${pr.title}`.slice(0, 180),
    description: `${text}\n\nPR: ${pr.url}`,
    metadata_json: { source: 'github_webhook', repo: pr.repoFullName, pr_number: pr.number }
  });
  if (!check.ok) return null;
  const sb = requireClient();
  const { error } = await sb.from('project_inbox_items').insert(check.value);
  if (error) throw error;
  return check.value;
}
