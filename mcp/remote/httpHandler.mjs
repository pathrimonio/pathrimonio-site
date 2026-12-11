import { markRemoteRuntime } from '../requestContext.mjs';
import { RemoteAuthError, bearerToken, resolveRemoteActor } from './remoteActor.mjs';
import { missingConfig, protectedResourceMetadata, readRemoteConfig, wwwAuthenticate } from './remoteConfig.mjs';
import { buildRemoteMcpServer } from './remoteServer.mjs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id'
};

function sendJson(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [key, value] of Object.entries({ ...CORS_HEADERS, ...headers, 'Content-Type': 'application/json; charset=utf-8' })) {
    res.setHeader(key, value);
  }
  res.end(JSON.stringify(body));
}

const jsonRpcError = (code, message) => ({ jsonrpc: '2.0', error: { code, message }, id: null });

function wantsMetadata(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams.has('resource_metadata') || url.pathname.startsWith('/.well-known/oauth-protected-resource');
}

/**
 * Punto de entrada HTTP del MCP (Streamable HTTP sin estado): cada POST valida el token OAuth,
 * arma un McpServer nuevo con los permisos de esa persona y lo descarta al terminar.
 * Las dependencias pesadas se cargan solo después de autenticar, y se inyectan en las pruebas.
 */
export function createRemoteMcpHandler({
  env = process.env,
  createSupabaseClient,
  loadSdk,
  loadToolRegistry
}) {
  markRemoteRuntime();

  return async function handleRemoteMcp(req, res) {
    const config = readRemoteConfig(env);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      for (const [key, value] of Object.entries(CORS_HEADERS)) res.setHeader(key, value);
      return res.end();
    }

    if (req.method === 'GET' && wantsMetadata(req)) {
      return sendJson(res, 200, protectedResourceMetadata(config), { 'Cache-Control': 'public, max-age=3600' });
    }

    const missing = missingConfig(config);
    if (missing.length) {
      return sendJson(res, 500, jsonRpcError(-32603, `Falta configurar ${missing.join(' y ')} en el despliegue.`));
    }

    const token = bearerToken(req.headers);
    if (!token) {
      return sendJson(res, 401, jsonRpcError(-32001, 'Inicia sesión en PATHrimonio para usar este conector.'), {
        'WWW-Authenticate': wwwAuthenticate(config)
      });
    }

    // El modo sin estado no mantiene flujos SSE abiertos ni sesiones que cerrar.
    if (req.method !== 'POST') {
      return sendJson(res, 405, jsonRpcError(-32000, 'Este servidor MCP solo acepta POST.'), { Allow: 'POST, OPTIONS' });
    }

    const supabase = createSupabaseClient(config, token);
    let actor;
    try {
      actor = await resolveRemoteActor({ supabase, token, allowedClientIds: config.allowedClientIds });
    } catch (error) {
      if (error instanceof RemoteAuthError) {
        return sendJson(res, error.status, jsonRpcError(-32001, error.message), {
          'WWW-Authenticate': wwwAuthenticate(config, { error: error.code, description: error.message })
        });
      }
      return sendJson(res, 502, jsonRpcError(-32603, error.message));
    }

    const [{ McpServer, StreamableHTTPServerTransport }, { registry, name, version }] = await Promise.all([loadSdk(), loadToolRegistry()]);
    const mcpServer = buildRemoteMcpServer({ McpServer, registry, actor, supabase, name, version });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      transport.close();
      mcpServer.close();
    });
    for (const [key, value] of Object.entries(CORS_HEADERS)) res.setHeader(key, value);
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  };
}
