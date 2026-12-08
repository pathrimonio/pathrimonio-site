import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { isSecretPath, redactSecrets } from './localRepoFiles.js';

export const DOCS_DIR = 'docs';
export const DOC_MAX_BYTES = 200_000;
const MAX_DOCS = 200;

const toPosix = (p) => p.split(sep).join('/');
const isMarkdown = (name) => /\.mdx?$/i.test(name);

function firstHeading(text) {
  const match = String(text).match(/^#{1,3}\s+(.+)$/m);
  return match ? match[1].replace(/[*_`]/g, '').trim() : null;
}

function walkMarkdown(dir, root, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (out.length >= MAX_DOCS) return;
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full, root, out);
    else if (entry.isFile() && isMarkdown(entry.name)) {
      const relPath = toPosix(relative(root, full));
      if (!isSecretPath(relPath)) out.push(relPath);
    }
  }
}

export const hasDocsDir = (root) => existsSync(join(root, DOCS_DIR));

/** Documentos Markdown de docs/ con su título, tamaño y fecha; sin contenido. */
export function listRepoDocs(root) {
  const docsRoot = join(root, DOCS_DIR);
  if (!existsSync(docsRoot)) return [];
  const paths = [];
  walkMarkdown(docsRoot, root, paths);
  return paths
    .map((path) => {
      const full = join(root, path);
      const stats = statSync(full);
      const head = readFileSync(full, 'utf8').slice(0, 4000);
      return {
        path,
        title: firstHeading(head) || path.split('/').pop().replace(/\.mdx?$/i, '').replace(/[_-]+/g, ' '),
        bytes: stats.size,
        updated_at: stats.mtime.toISOString()
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Lee un documento solo si está en la lista de docs/: así una ruta pedida por el cliente
 * nunca sale de esa carpeta (../, rutas absolutas o archivos de secretos).
 */
export function readRepoDoc(root, path) {
  const wanted = String(path || '').replace(/\\/g, '/');
  const doc = listRepoDocs(root).find((d) => d.path === wanted);
  if (!doc) return null;
  const raw = readFileSync(join(root, doc.path), 'utf8');
  const truncated = Buffer.byteLength(raw, 'utf8') > DOC_MAX_BYTES;
  return {
    ...doc,
    truncated,
    content: redactSecrets(truncated ? raw.slice(0, DOC_MAX_BYTES) : raw)
  };
}
