import { createClient } from '@supabase/supabase-js';
import { createRemoteMcpHandler } from '../mcp/remote/httpHandler.mjs';

// Cliente con la llave anon y el token del usuario: RLS ve a esa persona, nunca a service_role.
const createSupabaseClient = (config, accessToken) =>
  createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });

const handleRemoteMcp = createRemoteMcpHandler({
  createSupabaseClient,
  loadSdk: async () => {
    const [{ McpServer }, { StreamableHTTPServerTransport }] = await Promise.all([
      import('@modelcontextprotocol/sdk/server/mcp.js'),
      import('@modelcontextprotocol/sdk/server/streamableHttp.js')
    ]);
    return { McpServer, StreamableHTTPServerTransport };
  },
  loadToolRegistry: async () => {
    const { toolRegistry, SERVER_NAME, SERVER_VERSION } = await import('../mcp/pathrimonio-mcp-server.mjs');
    return { registry: toolRegistry, name: SERVER_NAME, version: SERVER_VERSION };
  }
});

export default async function handler(req, res) {
  try {
    await handleRemoteMcp(req, res);
  } catch (error) {
    console.error('[api/mcp]', error);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Error interno del servidor MCP.' }, id: null });
    }
  }
}
