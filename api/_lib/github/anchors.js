import { migrationNames } from '../../../src/lib/repository/anchors.js';
import { createCoverage } from './coverage.js';

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

/**
 * Comprueba en la rama principal que cada archivo anclado siga existiendo. Un fallo de la API nunca lo da por
 * ausente: solo anota que no se pudo comprobar. El contenido se lee para buscar la función y no se guarda.
 */
export async function checkAnchors({ store, github, repo, anchors, now, outOfTime = () => false }) {
  const result = { checked: 0, failed: 0, pending: 0 };
  if (!anchors.length) return result;
  const at = new Date(now).toISOString();
  const fail = async (anchor) => {
    result.failed += 1;
    await store.saveAnchorCheck({ anchor_id: anchor.id, failed_at: at });
  };
  const fullName = repo.github_full_name;
  const branch = encodeURIComponent(repo.default_branch);
  const contents = (path) => github.get(fullName, `/contents/${encodePath(path)}?ref=${branch}`);

  let tree = null;
  try {
    tree = await github?.get(fullName, `/git/trees/${branch}?recursive=1`);
  } catch (error) {
    console.error('[github] sin árbol', repo.id, error.message);
  }
  if (!tree) {
    for (const anchor of anchors) await fail(anchor);
    return result;
  }
  const files = new Set(tree.tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path));

  async function exists(path) {
    if (files.has(path)) return true;
    // Un árbol truncado no dice que falte: se pregunta por la ruta.
    if (!tree.truncated) return false;
    try {
      return (await contents(path)).type === 'file';
    } catch (error) {
      if (error.status === 404) return false;
      throw error;
    }
  }

  async function mentions(path, symbol) {
    const file = await contents(path);
    // La API no devuelve el contenido de archivos de más de 1 MB.
    if (file.encoding !== 'base64') throw new Error('contenido no disponible');
    const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![A-Za-z0-9_$])${escaped}(?![A-Za-z0-9_$])`).test(Buffer.from(file.content, 'base64').toString('utf8'));
  }

  const commits = new Map();
  async function lastCommit(path) {
    if (!commits.has(path)) {
      const [commit] = await github.get(fullName, `/commits?sha=${branch}&path=${encodeURIComponent(path)}&per_page=1`);
      if (!commit) throw new Error('sin commit');
      commits.set(path, commit);
    }
    return commits.get(path);
  }

  const applied = anchors.some((anchor) => migrationNames(anchor.path).length) ? await store.appliedMigrations() : null;
  // Primero la que lleva más sin comprobar, para que el límite de tiempo no deje siempre fuera a la misma.
  const ordered = [...anchors].sort((a, b) => (Date.parse(a.check?.checked_at) || 0) - (Date.parse(b.check?.checked_at) || 0));
  for (const anchor of ordered) {
    if (outOfTime()) {
      result.pending += 1;
      continue;
    }
    try {
      let missing = (await exists(anchor.path)) ? null : 'file';
      if (!missing && anchor.symbol && !(await mentions(anchor.path, anchor.symbol))) missing = 'symbol';
      const commit = missing ? null : await lastCommit(anchor.path);
      const names = migrationNames(anchor.path);
      await store.saveAnchorCheck({
        anchor_id: anchor.id,
        state: missing ? 'absent' : 'present',
        missing,
        commit_sha: commit?.sha.toLowerCase() ?? null,
        committed_at: commit?.commit?.committer?.date ?? null,
        checked_at: at,
        failed_at: null,
        migration_applied: applied && names.length ? names.some((name) => applied.includes(name)) : null
      });
      result.checked += 1;
    } catch (error) {
      console.error('[github] ancla sin comprobar', repo.id, anchor.id, error.message);
      await fail(anchor);
    }
  }
  return result;
}

const SIGNAL_FIELDS = [
  'repository_id', 'type', 'dedupe_key', 'delivery_id', 'commits', 'pr_number', 'branch', 'result', 'environment', 'url',
  'plan_ids', 'task_ids', 'historical', 'occurred_at'
];

/** Un ancla creada después de la CI o del despliegue vigente: se une su commit a esas señales. */
export async function linkAnchorCommits({ store, github, repo, outOfTime = () => false }) {
  const shas = await store.anchorCommits(repo.id);
  if (!shas.length || !github) return 0;
  const covered = createCoverage(github, repo.github_full_name, { outOfTime });
  let updated = 0;
  for (const signal of await store.signalRows(repo.id)) {
    if (outOfTime()) break;
    const missing = shas.filter((sha) => !signal.commits.includes(sha));
    if (!missing.length) continue;
    const contained = await covered(signal.commits[0], missing);
    if (!contained.length) continue;
    const event = Object.fromEntries(SIGNAL_FIELDS.map((field) => [field, signal[field] ?? null]));
    await store.record({ ...event, commits: [...signal.commits, ...contained] });
    updated += 1;
  }
  return updated;
}
