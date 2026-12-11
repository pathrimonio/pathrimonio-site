// Guarda las herramientas en vez de registrarlas en un McpServer: el servidor stdio crea uno solo,
// pero el remoto necesita uno nuevo por petición (Streamable HTTP sin estado) con permisos del usuario.
export function createToolRegistry() {
  const tools = [];
  return {
    tools,
    registerTool(name, config, handler) {
      if (tools.some((tool) => tool.name === name)) {
        throw new Error(`La herramienta "${name}" ya está registrada.`);
      }
      tools.push({ name, config, handler });
    }
  };
}

export function installTools(mcpServer, registry, { include = () => true, wrap = (tool) => tool.handler } = {}) {
  const installed = [];
  for (const tool of registry.tools) {
    if (!include(tool)) continue;
    mcpServer.registerTool(tool.name, tool.config, wrap(tool));
    installed.push(tool.name);
  }
  return installed;
}
