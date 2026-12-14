import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isPathcomStaffRole } from '../../src/lib/pathcom/rbacPolicy.js';

// Los diagramas de arquitectura ya no se sirven desde public/: viven en private/archify y solo los entrega
// la API a quien inició sesión y puede leer el proyecto (dueño, miembro o equipo del portal).
export const ARCHIFY_PRIVATE_DIR = join('private', 'archify');

export function readArchifyManifest(root = process.cwd()) {
  const file = join(root, ARCHIFY_PRIVATE_DIR, 'manifest.json');
  if (!existsSync(file)) return [];
  try {
    const items = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

/** Nombre de archivo del diagrama, solo si figura en el manifiesto (nunca una ruta que mande el navegador). */
export function archifyFileName(item) {
  const raw = String(item?.privateFile || item?.publicUrl || '').split('?')[0];
  const name = raw.split('/').pop() || '';
  return /^[a-z0-9][a-z0-9._-]*\.html$/i.test(name) ? name : null;
}

export function findArchifyEntry(manifest, projectId, slug) {
  return manifest.find((item) => item.projectId === projectId && item.slug === slug) || null;
}

export function readArchifyHtml(item, root = process.cwd()) {
  const name = archifyFileName(item);
  if (!name) return null;
  const file = join(root, ARCHIFY_PRIVATE_DIR, name);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

/** Misma regla que can_read_project en Supabase: dueño del proyecto, miembro, o equipo del portal. */
export async function canReadArchifyProject(actor, projectId, sb) {
  if (!actor?.authenticated || !projectId) return false;
  if (isPathcomStaffRole(actor.roleCode)) return true;
  if (!sb) return false;
  const email = String(actor.userEmail || '').toLowerCase();
  try {
    const { data: project } = await sb
      .from('projects')
      .select('id, owner_email, owner_user_id')
      .eq('id', projectId)
      .maybeSingle();
    if (project) {
      if (email && String(project.owner_email || '').toLowerCase() === email) return true;
      if (actor.userId && String(project.owner_user_id || '') === String(actor.userId)) return true;
    }
    if (!actor.userId) return false;
    const { data: member } = await sb
      .from('project_members')
      .select('project_id')
      .eq('project_id', projectId)
      .eq('user_id', String(actor.userId))
      .maybeSingle();
    return Boolean(member);
  } catch {
    return false;
  }
}

/** Entradas del manifiesto que este usuario puede ver, sin rutas públicas. */
export async function listReadableArchifyEntries(actor, sb, root = process.cwd()) {
  const manifest = readArchifyManifest(root);
  const allowed = new Map();
  const out = [];
  for (const item of manifest) {
    if (!allowed.has(item.projectId)) allowed.set(item.projectId, await canReadArchifyProject(actor, item.projectId, sb));
    if (!allowed.get(item.projectId)) continue;
    const { publicUrl, privateFile, ...rest } = item;
    out.push({ ...rest, privateFile: true });
  }
  return out;
}
