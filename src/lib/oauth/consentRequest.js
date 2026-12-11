const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function hostOf(uri) {
  try {
    return new URL(uri).host;
  } catch {
    return '';
  }
}

// La especificación de autorización de MCP pide mostrar el host al que se devolverá el código
// y advertir cuando ese destino es la propia computadora.
export function describeOAuthRequest(details = {}) {
  const redirectHost = hostOf(details.redirect_uri) || 'dirección desconocida';
  const hostname = redirectHost.replace(/:\d+$/, '');
  return {
    clientName: details.client?.name || 'Una aplicación',
    redirectHost,
    loopbackOnly: LOOPBACK_HOSTS.has(hostname),
    scopes: String(details.scope || '').split(/\s+/).filter(Boolean)
  };
}

export const OAUTH_CONSENT_PATH = '/oauth/consent';
