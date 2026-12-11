const DEFAULT_RESOURCE_URL = 'https://www.pathrimonio.site/api/mcp';

const firstSet = (env, names) => names.map((name) => env[name]).find((value) => value && String(value).trim()) || '';

const splitList = (value) => String(value || '').split(/[\s,]+/).map((item) => item.trim()).filter(Boolean);

export function readRemoteConfig(env = process.env) {
  const supabaseUrl = firstSet(env, ['PATHRIMONIO_SUPABASE_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL']).replace(/\/+$/, '');
  const anonKey = firstSet(env, ['PATHRIMONIO_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY']);
  // Claude exige que `resource` sea idéntico a la URL que se pega al agregar el conector.
  const resourceUrl = (env.PATHRIMONIO_MCP_RESOURCE_URL || DEFAULT_RESOURCE_URL).replace(/\/+$/, '');
  const resourceOrigin = new URL(resourceUrl).origin;
  const resourcePath = new URL(resourceUrl).pathname;
  return {
    supabaseUrl,
    anonKey,
    resourceUrl,
    authorizationServer: supabaseUrl ? `${supabaseUrl}/auth/v1` : '',
    resourceMetadataUrl: `${resourceOrigin}/.well-known/oauth-protected-resource${resourcePath === '/' ? '' : resourcePath}`,
    allowedClientIds: splitList(env.PATHRIMONIO_MCP_ALLOWED_CLIENT_IDS),
    scopes: splitList(env.PATHRIMONIO_MCP_SCOPES || 'email')
  };
}

export function missingConfig(config) {
  return [
    !config.supabaseUrl && 'PATHRIMONIO_SUPABASE_URL (o SUPABASE_URL)',
    !config.anonKey && 'PATHRIMONIO_SUPABASE_ANON_KEY (o SUPABASE_ANON_KEY)'
  ].filter(Boolean);
}

// RFC 9728: Claude lee este documento para encontrar el servidor de autorización (Supabase Auth).
export function protectedResourceMetadata(config) {
  return {
    resource: config.resourceUrl,
    authorization_servers: [config.authorizationServer],
    scopes_supported: config.scopes,
    bearer_methods_supported: ['header'],
    resource_name: 'PATHrimonio',
    resource_documentation: 'https://github.com/pathrimonio/pathrimonio-site/blob/master/docs/MCP_Remoto_Conector_Claude.md'
  };
}

export function wwwAuthenticate(config, { error, description } = {}) {
  const parts = [`resource_metadata="${config.resourceMetadataUrl}"`];
  if (config.scopes.length) parts.push(`scope="${config.scopes.join(' ')}"`);
  if (error) parts.push(`error="${error}"`);
  if (description) parts.push(`error_description="${String(description).replace(/["\\]/g, '')}"`);
  return `Bearer ${parts.join(', ')}`;
}
