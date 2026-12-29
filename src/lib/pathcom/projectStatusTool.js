import { STATUS_FOCUSES, buildProjectStatus, describePortfolio, describeProjectStatus, findProjectInText } from './projectStatus.js';
import { isAllProjectsScope } from './formaliaCanvasTool.js';
import { filterVisibleSiteProjects } from './rbacPolicy.js';

const TOOL = 'projects_ops_tool';
const nameOf = (project) => project?.short_name || project?.shortName || project?.name || project?.id;

const fail = (operation, code, error) => ({ ok: false, code, tool_name: TOOL, operation, error });
const done = (operation, summary, data) => ({ ok: true, tool_name: TOOL, operation, summary, data });

/** Lista de proyectos visibles y, si se pide, las filas que describen su estado. */
async function loadSources(repo, actor, projectId) {
  if (typeof repo?.listProjectStatusSources === 'function') return repo.listProjectStatusSources({ projectId, actor });
  if (typeof repo?.listPortalWorkspaceSnapshot !== 'function') return { projects: [] };
  const snapshot = (await repo.listPortalWorkspaceSnapshot({ projectId: projectId === 'none' ? 'all' : projectId, actor })) || {};
  return {
    projects: (snapshot.projects || []).filter((p) => p?.id && p.id !== 'all'),
    stories: snapshot.stories || [],
    interfaces: snapshot.interfaces || [],
    flows: snapshot.businessFlows || [],
    inbox: snapshot.inboxItems || [],
    // La copia del navegador no trae tareas, planes ni bitácora.
    unreadable: ['las tareas', 'los cambios recientes']
  };
}

export async function handleProjectStatus({ actor, operation, args = {}, repo, scopeProjectId = null }) {
  const focus = STATUS_FOCUSES.includes(args.focus) ? args.focus : 'general';
  const timeZone = args.client_timezone || 'America/Lima';
  const scoped = !isAllProjectsScope(scopeProjectId);
  // El modelo nombra el proyecto en project_id; el router sin modelo solo tiene la pregunta escrita.
  const mention = [args.project_id === 'all' ? '' : args.project_id, args.question].filter(Boolean).join(' ');

  let sources;
  try {
    sources = await loadSources(repo, actor, scoped ? String(scopeProjectId) : 'all');
    const named = findProjectInText(sources.projects, mention);
    if (scoped) {
      const active = sources.projects.find((p) => String(p.id) === String(scopeProjectId));
      if (!active) return fail(operation, 'PROJECT_NOT_FOUND', 'No encuentro el proyecto elegido entre los que puedes ver.');
      if (named && named !== active) {
        return fail(operation, 'OUT_OF_PROJECT_SCOPE', `Ahora estamos en ${nameOf(active)}. Para hablar de ${nameOf(named)}, elígelo en el selector de proyecto.`);
      }
      const status = buildProjectStatus(active, sources);
      return done(operation, describeProjectStatus(status, { focus, timeZone }), { focus, status });
    }
    if (!sources.projects.length) return fail(operation, 'PROJECT_NOT_FOUND', 'Todavía no tienes proyectos en el portal.');
    const only = named || (sources.projects.length === 1 ? sources.projects[0] : null);
    if (only) {
      const status = buildProjectStatus(only, await loadSources(repo, actor, String(only.id)));
      return done(operation, describeProjectStatus(status, { focus, timeZone }), { focus, status });
    }
  } catch {
    return fail(operation, 'READ_FAILED', 'No pude leer los datos del proyecto en este momento. Inténtalo de nuevo en unos minutos.');
  }

  const statuses = sources.projects.map((p) => buildProjectStatus(p, sources));
  return done(operation, describePortfolio(statuses), {
    focus,
    projects: statuses.map(({ project, stories, tasks }) => ({
      project,
      stories: stories && { total: stories.total, done: stories.done, in_progress: stories.in_progress, pending: stories.pending },
      tasks: tasks && { in_progress: tasks.in_progress.length, queued: tasks.queued.length }
    }))
  });
}

export async function handleListProjects({ actor, operation, repo, scopeProjectId = null }) {
  let projects = [];
  try {
    if (actor.userId) projects = (await loadSources(repo, actor, isAllProjectsScope(scopeProjectId) ? 'none' : String(scopeProjectId))).projects || [];
  } catch {
    return fail(operation, 'READ_FAILED', 'No pude leer tus proyectos en este momento. Inténtalo de nuevo en unos minutos.');
  }

  if (!isAllProjectsScope(scopeProjectId)) {
    const active = projects.find((p) => String(p.id) === String(scopeProjectId));
    const name = nameOf(active) || String(scopeProjectId);
    return done(operation, `Ahora estamos en ${name}, así que solo hablo de ese proyecto. Para ver los demás, elige «Todos los Proyectos» en el selector.`, {
      projects: active ? [{ id: active.id, name, status: active.status || null }] : []
    });
  }

  if (projects.length) {
    return done(operation, `Tienes ${projects.length} ${projects.length === 1 ? 'proyecto' : 'proyectos'} en el portal: ${projects.map(nameOf).join(', ')}.`, {
      projects: projects.map((p) => ({ id: p.id, name: nameOf(p), status: p.status || null, version: p.version || null }))
    });
  }

  const published = filterVisibleSiteProjects(await repo.listSiteProjects(), actor);
  return done(
    operation,
    published.length ? `Estos son los proyectos publicados en pathrimonio.site: ${published.map((p) => p.name).join('; ')}.` : 'Todavía no hay proyectos publicados.',
    { projects: published }
  );
}
