import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const LOCAL_REPOS_CONFIG_FILE = 'pathcom.local.json';

const SKIPPED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'dist-ssr', 'build', '.next', '.nuxt', '.vercel', '.expo', '.gradle',
  '.idea', '.vscode', 'coverage', '.turbo', '.cache', 'Pods', 'DerivedData', '.temp', '.tmp', '__pycache__', 'venv', '.venv'
]);

// Archivos que nunca se leen aunque el usuario los pida: sus contenidos terminarían en el proveedor de IA.
const SECRET_NAME_PATTERNS = [
  /^\.env(\..*)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore|crt|cer|der|kdbx)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)/i,
  /(secret|credential|credenciales|token|password|contraseña)/i,
  /^\.npmrc$/i,
  /^\.netrc$/i,
  /google-services\.json$/i,
  /GoogleService-Info\.plist$/i,
  /service-account.*\.json$/i
];

const TEXT_EXTENSIONS = new Set([
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.md', '.mdx', '.txt', '.css', '.scss', '.html', '.htm',
  '.sql', '.yml', '.yaml', '.toml', '.xml', '.svg', '.py', '.java', '.kt', '.kts', '.swift', '.dart', '.go', '.rs',
  '.rb', '.php', '.cs', '.gradle', '.properties', '.sh', '.ps1', '.puml', '.prisma', '.graphql', '.vue', '.svelte', '.astro'
]);
const TEXT_FILENAMES = new Set(['Dockerfile', 'Makefile', 'Procfile', '.gitignore', 'README', 'LICENSE']);

const REDACTED = '[REDACTADO]';
const SECRET_VALUE_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, REDACTED],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, REDACTED],
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,}\b/g, REDACTED],
  [/\bsk-[A-Za-z0-9_-]{20,}\b/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{30,}\b/g, REDACTED],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, REDACTED],
  [/\bsbp_[A-Za-z0-9]{30,}\b/g, REDACTED],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}\b/g, REDACTED],
  // `_key` y no `key` a secas: `primaryKey: 'id_cliente'` es modelado de datos, no un secreto.
  [/([A-Za-z0-9_]*(?:api_?key|secret|password|passwd|token|service_?role|_key)\s*[:=]\s*)(['"`])[^'"`\s]{8,}\2/gi, `$1$2${REDACTED}$2`]
];

export const READ_LIMITS = { maxBytes: 24_000, maxLines: 300, treeEntries: 400, treeDepth: 3, searchFiles: 5000, searchMatches: 40 };

export class LocalRepoError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function redactSecrets(text) {
  return SECRET_VALUE_PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), String(text ?? ''));
}

export const isSecretPath = (relPath) => relPath.split(/[\\/]/).some((part) => SECRET_NAME_PATTERNS.some((p) => p.test(part)));

const isSkippedDir = (name) => SKIPPED_DIRS.has(name);

const isTextFile = (name) => TEXT_EXTENSIONS.has(extname(name).toLowerCase()) || TEXT_FILENAMES.has(name);

const toPosix = (p) => p.split(sep).join('/');

/**
 * Raíces locales por proyecto: las de pathcom.local.json (o PATHCOM_LOCAL_REPOS) y, siempre, este mismo repositorio.
 */
export function loadLocalRepoRoots({ siteRoot = process.cwd(), env = process.env } = {}) {
  const roots = { 'pathrimonio-site': siteRoot };
  const configPath = join(siteRoot, LOCAL_REPOS_CONFIG_FILE);
  const sources = [];
  if (existsSync(configPath)) {
    try {
      sources.push(JSON.parse(readFileSync(configPath, 'utf8'))?.repos);
    } catch {
      /* Un JSON roto no debe tumbar el chat: se queda solo con el repo del sitio. */
    }
  }
  if (env.PATHCOM_LOCAL_REPOS) {
    try {
      sources.push(JSON.parse(env.PATHCOM_LOCAL_REPOS));
    } catch {
      /* ídem */
    }
  }
  for (const map of sources) {
    for (const [projectId, dir] of Object.entries(map || {})) {
      if (typeof dir === 'string' && dir.trim()) roots[projectId] = resolve(dir.trim());
    }
  }
  return Object.fromEntries(Object.entries(roots).filter(([, dir]) => existsSync(dir) && statSync(dir).isDirectory()));
}

function resolveInsideRoot(root, requestedPath = '') {
  const clean = String(requestedPath || '').trim().replace(/^[\\/]+/, '');
  if (isAbsolute(clean)) throw new LocalRepoError('PATH_OUTSIDE_REPO', 'Usa rutas relativas a la raíz del repositorio.');
  const realRoot = realpathSync(root);
  const target = resolve(realRoot, clean || '.');
  if (!existsSync(target)) throw new LocalRepoError('NOT_FOUND', `No existe «${clean || '.'}» en el repositorio.`);
  // realpath evita que un enlace simbólico dentro del repo apunte fuera de él.
  const realTarget = realpathSync(target);
  const rel = relative(realRoot, realTarget);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new LocalRepoError('PATH_OUTSIDE_REPO', 'La ruta sale del repositorio.');
  const relPosix = toPosix(rel);
  if (relPosix && (isSecretPath(relPosix) || relPosix.split('/').some(isSkippedDir))) {
    throw new LocalRepoError('PATH_BLOCKED', `«${relPosix}» está protegido: no se leen secretos, dependencias ni carpetas generadas.`);
  }
  return { realRoot, target: realTarget, rel: relPosix };
}

export function listRepoTree(root, { path = '', depth = 2 } = {}) {
  const { target, rel } = resolveInsideRoot(root, path);
  if (!statSync(target).isDirectory()) throw new LocalRepoError('NOT_A_DIRECTORY', `«${rel}» es un archivo; usa read_file.`);
  const maxDepth = Math.min(Math.max(Number(depth) || 1, 1), READ_LIMITS.treeDepth);
  const entries = [];
  let truncated = false;
  const walk = (dir, level) => {
    let items;
    try {
      items = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    items.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    for (const item of items) {
      if (entries.length >= READ_LIMITS.treeEntries) {
        truncated = true;
        return;
      }
      const relPath = toPosix(relative(target, join(dir, item.name)));
      const fullRel = rel ? `${rel}/${relPath}` : relPath;
      if (item.isDirectory()) {
        if (isSkippedDir(item.name) || isSecretPath(item.name)) continue;
        entries.push({ path: fullRel, type: 'dir' });
        if (level < maxDepth) walk(join(dir, item.name), level + 1);
      } else if (item.isFile() && !isSecretPath(item.name)) {
        let size = null;
        try {
          size = statSync(join(dir, item.name)).size;
        } catch {
          /* archivo borrado mientras se lista */
        }
        entries.push({ path: fullRel, type: 'file', size });
      }
    }
  };
  walk(target, 1);
  return { path: rel || '.', depth: maxDepth, entries, truncated };
}

export function readRepoFile(root, { path, startLine = 1, endLine = null } = {}) {
  if (!path) throw new LocalRepoError('PATH_REQUIRED', 'Indica la ruta del archivo a leer.');
  const { target, rel } = resolveInsideRoot(root, path);
  const st = statSync(target);
  if (st.isDirectory()) throw new LocalRepoError('NOT_A_FILE', `«${rel}» es una carpeta; usa list_tree.`);
  if (!isTextFile(basename(target))) throw new LocalRepoError('NOT_TEXT', `«${rel}» no es un archivo de texto legible.`);
  if (st.size > 2_000_000) throw new LocalRepoError('FILE_TOO_LARGE', `«${rel}» pesa demasiado para leerlo en el chat.`);
  const lines = readFileSync(target, 'utf8').split(/\r?\n/);
  const from = Math.max(1, Number(startLine) || 1);
  const to = Math.min(lines.length, Number(endLine) || from + READ_LIMITS.maxLines - 1, from + READ_LIMITS.maxLines - 1);
  let content = lines.slice(from - 1, to).join('\n');
  if (Buffer.byteLength(content) > READ_LIMITS.maxBytes) content = content.slice(0, READ_LIMITS.maxBytes);
  return {
    path: rel,
    total_lines: lines.length,
    start_line: from,
    end_line: to,
    truncated: to < lines.length,
    content: redactSecrets(content)
  };
}

export function searchRepo(root, { query, path = '' } = {}) {
  const needle = String(query || '').trim();
  if (needle.length < 2) throw new LocalRepoError('QUERY_REQUIRED', 'Indica qué texto buscar (mínimo 2 caracteres).');
  const { target, rel } = resolveInsideRoot(root, path);
  const lowerNeedle = needle.toLowerCase();
  const matches = [];
  let filesScanned = 0;
  let truncated = false;
  const realRoot = realpathSync(root);
  const scanFile = (full) => {
    const name = basename(full);
    if (isSecretPath(name) || !isTextFile(name)) return;
    let text;
    try {
      if (statSync(full).size > 1_000_000) return;
      text = readFileSync(full, 'utf8');
    } catch {
      return;
    }
    filesScanned += 1;
    const relPath = toPosix(relative(realRoot, full));
    if (name.toLowerCase().includes(lowerNeedle)) matches.push({ path: relPath, line: null, text: '(coincide el nombre del archivo)' });
    if (!text.toLowerCase().includes(lowerNeedle)) return;
    text.split(/\r?\n/).forEach((line, index) => {
      if (matches.length < READ_LIMITS.searchMatches && line.toLowerCase().includes(lowerNeedle)) {
        matches.push({ path: relPath, line: index + 1, text: redactSecrets(line.trim().slice(0, 200)) });
      }
    });
  };
  const scanDir = (dir) => {
    let items;
    try {
      items = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (matches.length >= READ_LIMITS.searchMatches || filesScanned >= READ_LIMITS.searchFiles) {
        truncated = true;
        return;
      }
      const full = join(dir, item.name);
      if (item.isDirectory()) {
        if (!isSkippedDir(item.name) && !isSecretPath(item.name)) scanDir(full);
      } else if (item.isFile()) {
        scanFile(full);
      }
    }
  };
  if (statSync(target).isDirectory()) scanDir(target);
  else scanFile(target);
  return { query: needle, path: rel || '.', files_scanned: filesScanned, matches, truncated };
}

/**
 * Capacidad de lectura de repositorios locales para el repo de Pathcom. Solo se crea en el servidor de desarrollo.
 */
export function createLocalRepoReader({ roots = loadLocalRepoRoots() } = {}) {
  const rootFor = (projectId) => {
    const root = roots[projectId];
    if (!root) {
      throw new LocalRepoError(
        'REPO_NOT_CONFIGURED',
        `El proyecto «${projectId}» no tiene repositorio local configurado. Agrégalo en ${LOCAL_REPOS_CONFIG_FILE} (repos: { "${projectId}": "ruta" }).`
      );
    }
    return root;
  };
  return {
    projects: () => Object.keys(roots),
    listTree: (projectId, opts) => listRepoTree(rootFor(projectId), opts),
    readFile: (projectId, opts) => readRepoFile(rootFor(projectId), opts),
    search: (projectId, opts) => searchRepo(rootFor(projectId), opts)
  };
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// Solo el servidor de Vite marca PATHCOM_LOCAL_FILES; en Vercel nunca existe. Además se exige una conexión
// desde la propia máquina para que `vite --host` no exponga los repositorios a la red local.
export function isLocalRepoAccessAllowed(req, env = process.env) {
  if (env.PATHCOM_LOCAL_FILES !== '1' || env.VERCEL) return false;
  return LOOPBACK.has(req?.socket?.remoteAddress || '');
}
