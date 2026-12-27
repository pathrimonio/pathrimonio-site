import { createSign } from 'node:crypto';

const API = 'https://api.github.com';
const TIMEOUT_MS = 10_000;

export class GitHubError extends Error {
  constructor(status) {
    super(`GitHub respondió ${status}`);
    this.status = status;
  }
}

const base64url = (value) => Buffer.from(value).toString('base64url');

export function appJwt(appId, privateKey, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  // GitHub admite 10 minutos como máximo y el reloj puede ir adelantado.
  const body = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(
    JSON.stringify({ iat: seconds - 60, exp: seconds + 540, iss: String(appId) })
  )}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey, 'base64url')}`;
}

/** Cliente de solo lectura de la GitHub App. Devuelve null si faltan sus credenciales. */
export function createGitHubClient({ appId, privateKey, fetchImpl = globalThis.fetch } = {}) {
  if (!appId || !privateKey) return null;
  // Las variables de entorno suelen guardar el PEM en una línea, con \n escapados.
  const key = privateKey.replace(/\\n/g, '\n');
  const tokens = new Map();

  async function request(path, token, init = {}) {
    const response = await fetchImpl(`${API}${path}`, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'pathrimonio-site',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (!response.ok) throw new GitHubError(response.status);
    return response.json();
  }

  async function installationToken(fullName) {
    if (!tokens.has(fullName)) {
      const jwt = appJwt(appId, key);
      const { id } = await request(`/repos/${fullName}/installation`, jwt);
      const { token } = await request(`/app/installations/${id}/access_tokens`, jwt, {
        method: 'POST',
        body: JSON.stringify({ repositories: [fullName.split('/')[1]] })
      });
      tokens.set(fullName, token);
    }
    return tokens.get(fullName);
  }

  return {
    async get(fullName, path) {
      return request(`/repos/${fullName}${path}`, await installationToken(fullName));
    },

    /** Recorre páginas hasta que `done` diga basta. `truncated` avisa de que quedó algo sin leer. */
    async list(fullName, path, { maxPages = 5, done = () => false, field = null } = {}) {
      const items = [];
      const separator = path.includes('?') ? '&' : '?';
      for (let page = 1; page <= maxPages; page += 1) {
        const data = await this.get(fullName, `${path}${separator}per_page=100&page=${page}`);
        const batch = field ? data[field] : data;
        items.push(...batch);
        if (batch.length < 100 || done(batch, items)) return { items, truncated: false };
      }
      return { items, truncated: true };
    }
  };
}
