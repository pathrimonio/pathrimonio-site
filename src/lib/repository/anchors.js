// Reglas de las anclas (elemento → archivo del repositorio) que comparten el portal, el MCP y el servidor.
export const MAX_PATH_LENGTH = 400;
// GitHub recorta `commits` del aviso de push a 2048.
export const PUSH_COMMIT_LIMIT = 2048;

const SYMBOL = /^[A-Za-z_$][A-Za-z0-9_$.]{0,119}$/;
const MIGRATION = /(?:^|\/)migrations\/((?:\d+_)?([^/]+))\.sql$/i;

/** Ruta relativa con «/», sin «..». Conserva mayúsculas: GitHub las distingue. Devuelve null si no es válida. */
export function normalizePath(input) {
  const path = String(input ?? '').trim().replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
  if (!path || path.length > MAX_PATH_LENGTH || /[\u0000-\u001f]/.test(path)) return null;
  return path.split('/').every((part) => part && part !== '.' && part !== '..') ? path : null;
}

export const isValidSymbol = (symbol) => SYMBOL.test(symbol);

/** Las reglas guardan su origen como «ruta#función». */
export function parseRuleSource(source) {
  const [file, symbol] = String(source ?? '').trim().split('#');
  if (!/\.[A-Za-z0-9]{1,8}$/.test(file || '') || /\s/.test(file)) return null;
  const path = normalizePath(file);
  return path ? { path, symbol: symbol && isValidSymbol(symbol.trim()) ? symbol.trim() : '' } : null;
}

/** Nombres con los que Supabase puede haber registrado la migración de ese archivo; vacío si no es una. */
export function migrationNames(path) {
  const match = MIGRATION.exec(path || '');
  return match ? [...new Set([match[1], match[2]])] : [];
}

/** Rutas que un push dice haber tocado; `all` cuando la lista puede estar incompleta y hay que repasar todo. */
export function touchedPaths(payload) {
  const commits = payload?.commits ?? [];
  const paths = new Set(
    [...commits, payload?.head_commit].flatMap((commit) => [...(commit?.added ?? []), ...(commit?.modified ?? []), ...(commit?.removed ?? [])])
  );
  return { paths, all: Boolean(payload?.forced || payload?.created) || commits.length >= PUSH_COMMIT_LIMIT || !paths.size };
}
