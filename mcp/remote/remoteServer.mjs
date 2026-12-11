import { installTools } from '../toolRegistry.mjs';
import { runWithRequestContext } from '../requestContext.mjs';
import { authorizeToolCall, isRemoteAvailable, restrictToolResult } from './toolPolicy.mjs';

const denied = (reason) => ({
  content: [{ type: 'text', text: JSON.stringify({ ok: false, error: reason }, null, 2) }],
  isError: true
});

// Sin nombre explícito, la bitácora atribuye el cambio a la persona que autorizó el conector.
function withDefaultAgentName(tool, args, actor) {
  if (!tool.config?.inputSchema || !('agent_name' in tool.config.inputSchema) || args?.agent_name) return args;
  return { ...args, agent_name: actor.email };
}

export function wrapToolForActor(tool, { actor, supabase }) {
  const context = { supabase, authMode: `oauth:${actor.email}`, actor };
  return async (args = {}, extra) => {
    const decision = authorizeToolCall(actor, tool.name, args);
    if (!decision.ok) return denied(decision.reason);
    const result = await runWithRequestContext(context, () => tool.handler(withDefaultAgentName(tool, args, actor), extra));
    return restrictToolResult(actor, tool.name, result);
  };
}

export function remoteToolNames(registry) {
  return registry.tools.filter((tool) => isRemoteAvailable(tool.name)).map((tool) => tool.name);
}

export function buildRemoteMcpServer({ McpServer, registry, actor, supabase, name, version }) {
  const mcpServer = new McpServer(
    { name, version },
    {
      instructions:
        'Conector remoto de PATHrimonio. Lee y actualiza proyectos, historias, interfaces, modelos de datos, flujos y bitácora con los permisos de la cuenta que lo autorizó. ' +
        'Las herramientas que leen el disco local (sync_modified_file, sync_directory_from_disk, upload_interface_image, capture_interface_screenshot, register_repository) solo existen en el MCP local.'
    }
  );
  installTools(mcpServer, registry, {
    include: (tool) => isRemoteAvailable(tool.name),
    wrap: (tool) => wrapToolForActor(tool, { actor, supabase })
  });
  return mcpServer;
}
