const TOOL = 'local_repo_tool';

export const LOCAL_REPOS_UNAVAILABLE_MESSAGE =
  'La lectura de repositorios solo está disponible cuando el portal corre en localhost (npm run dev) en tu equipo.';

const fail = (operation, code, error) => ({ ok: false, code, tool_name: TOOL, operation, error });

const describeTree = (projectId, data) => {
  const files = data.entries.filter((e) => e.type === 'file').length;
  const dirs = data.entries.length - files;
  return `${projectId}/${data.path === '.' ? '' : data.path}: ${dirs} carpetas y ${files} archivos${data.truncated ? ' (lista recortada)' : ''}.`;
};

/**
 * Lectura del código de los proyectos. El repo de Pathcom solo trae `localRepos` en el servidor de desarrollo.
 */
export async function handleLocalRepoTool({ operation, args = {}, repo }) {
  const reader = repo?.localRepos;
  if (!reader) return fail(operation, 'LOCAL_REPOS_UNAVAILABLE', LOCAL_REPOS_UNAVAILABLE_MESSAGE);

  if (operation === 'list_repos') {
    const projects = reader.projects();
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary: projects.length ? `Repositorios locales disponibles: ${projects.join(', ')}.` : 'No hay repositorios locales configurados.',
      data: { projects }
    };
  }

  const projectId = args.project_id && args.project_id !== 'all' ? String(args.project_id) : null;
  if (!projectId) {
    return fail(operation, 'PROJECT_REQUIRED', `Indica de qué proyecto leer el código. Disponibles: ${reader.projects().join(', ')}.`);
  }

  try {
    if (operation === 'list_tree') {
      const data = reader.listTree(projectId, { path: args.path, depth: args.depth });
      return { ok: true, tool_name: TOOL, operation, summary: describeTree(projectId, data), data: { project_id: projectId, ...data } };
    }
    if (operation === 'read_file') {
      const data = reader.readFile(projectId, { path: args.path, startLine: args.start_line, endLine: args.end_line });
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: `Leí ${data.path} (líneas ${data.start_line}–${data.end_line} de ${data.total_lines}).`,
        data: { project_id: projectId, ...data }
      };
    }
    if (operation === 'search_code') {
      const data = reader.search(projectId, { query: args.query, path: args.path });
      const where = [...new Set(data.matches.map((m) => m.path))].slice(0, 6).join(', ');
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: data.matches.length
          ? `${data.matches.length} coincidencias de «${data.query}» en ${projectId}${data.truncated ? ' (búsqueda recortada)' : ''}: ${where}.`
          : `No encontré «${data.query}» en ${projectId} (${data.files_scanned} archivos revisados).`,
        data: { project_id: projectId, ...data }
      };
    }
  } catch (err) {
    return fail(operation, err?.code || 'LOCAL_REPO_ERROR', err?.message || 'No se pudo leer el repositorio local.');
  }

  return fail(operation, 'UNKNOWN_OPERATION', 'Operación no soportada.');
}
