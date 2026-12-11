import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const REPO_CONFIG_FILE = '.pathrimonio.json';

// Mismo mapa que usa el .pathrimonio.json de este repo; la skill pathrimonio-sync lo lee.
export const DEFAULT_SYNC_MAP = {
  code: 'sync_modified_file',
  tree: 'sync_directory_from_disk',
  interfaces: 'capture_interface_screenshot',
  architecture: 'publish_archify_html',
  metadata: 'update_project_metadata',
  changelog: 'record_project_change'
};

/** Crea o actualiza public.projects conservando los campos que no se envían. */
export async function upsertProjectRecord(supabase, input) {
  const { project_id: projectId, modules, modules_mode: modulesMode = 'merge' } = input;
  const { data: existing, error: fetchErr } = await supabase.from('projects').select('*').eq('id', projectId).maybeSingle();
  if (fetchErr) throw fetchErr;

  const resolvedName = input.name || existing?.name;
  if (!resolvedName) {
    throw new Error(`El proyecto "${projectId}" no existe aún; especifica "name" para registrarlo.`);
  }

  const existingModules = Array.isArray(existing?.modules) ? existing.modules : [];
  const nextModules = Array.isArray(modules)
    ? (modulesMode === 'replace' ? modules : Array.from(new Set([...existingModules, ...modules.filter(Boolean)])))
    : existingModules;

  const keep = (field, fallback) => (input[field] !== undefined ? input[field] : (existing?.[field] ?? fallback));
  const payload = {
    id: projectId,
    name: resolvedName,
    short_name: keep('short_name', null),
    subtitle: keep('subtitle', null),
    description: keep('description', null),
    category: keep('category', null),
    icon: existing?.icon ?? 'deployed_code',
    color: existing?.color ?? '#F5A623',
    status: keep('status', 'En Desarrollo'),
    client: keep('client', null),
    version: keep('version', 'v1.0.0'),
    modules: nextModules
  };

  const { data: saved, error: upErr } = await supabase.from('projects').upsert(payload, { onConflict: 'id' }).select('*').single();
  if (upErr) throw upErr;
  return { saved, existing: existing || null };
}

export function readRepoConfig(directory, { exists = existsSync, read = (p) => readFileSync(p, 'utf8') } = {}) {
  const path = join(directory, REPO_CONFIG_FILE);
  if (!exists(path)) return null;
  try {
    const parsed = JSON.parse(read(path));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    throw new Error(`${path} no es un JSON válido; corrígelo o bórralo antes de registrar el repositorio.`);
  }
}

/**
 * Arma el .pathrimonio.json conservando las claves que ya tenga el repo.
 * Un repo ya ligado a otro proyecto no se reasigna sin overwrite, porque el hook sincronizaría ahí cada edición.
 */
export function buildRepoConfig({ existing = null, projectId, rootName, liveUrl, versionSource, overwrite = false }) {
  if (existing?.project_id && existing.project_id !== projectId && !overwrite) {
    throw new Error(
      `Este repositorio ya está ligado al proyecto "${existing.project_id}" en ${REPO_CONFIG_FILE}. Usa overwrite_config: true solo si quieres moverlo a "${projectId}".`
    );
  }
  const config = {
    ...(existing || {}),
    project_id: projectId,
    root_name: rootName
  };
  if (liveUrl !== undefined) config.live_url = liveUrl;
  if (versionSource !== undefined) config.version_source = versionSource;
  config.sync = { ...DEFAULT_SYNC_MAP, ...(existing?.sync && typeof existing.sync === 'object' ? existing.sync : {}) };
  return config;
}

export const serializeRepoConfig = (config) => `${JSON.stringify(config, null, 2)}\n`;
