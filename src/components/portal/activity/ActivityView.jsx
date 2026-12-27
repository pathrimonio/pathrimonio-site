import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ProjectInboxView from '../ProjectInboxView';
import EmptyState from '../../ui/EmptyState';
import TimelineTab from '../../pathcom/console/TimelineTab';
import { listProjectInboxItems, subscribeProjectInbox } from '../../../services/projectInboxService';
import { fetchPathLogs } from '../../../services/pathcomService';
import { fetchRoutineAuditLogs, fetchSystemAuditLogs } from '../../../services/platformService';
import {
  ACTIVITY_VIEWS,
  ROUTINE_AUDIT_TYPES,
  auditLogProjectId,
  buildActivityFeed,
  readActivityView,
  rememberActivityView
} from '../../../lib/portal/activityFeed';
import { activityNarration } from '../../../lib/portal/activityNarration';
import NarrationBrief from '../narration/NarrationBrief';
import Icon from '../../ui/Icon';

const AUDIT_LIMIT = 200;
const PATHWAY_SYNC_ROLES = ['partner', 'collaborator', 'admin'];

const KIND_STYLE = {
  inbox: { icon: 'inbox', className: 'text-warn bg-warn/10 border-warn/30' },
  progress: { icon: 'schedule', className: 'text-info bg-info/10 border-info/30' },
  audit: { icon: 'smart_toy', className: 'text-primary bg-primary/10 border-primary/30' }
};

function formatWhen(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function FeedList({ entries, emptyText, onOpenKind }) {
  if (entries.length === 0) {
    return (
      <div role="status">
        <EmptyState compact line="amber" title={emptyText} />
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {entries.map((entry) => {
        const style = KIND_STYLE[entry.kind];
        return (
          <li key={entry.key}>
            <button
              type="button"
              onClick={onOpenKind ? () => onOpenKind(entry.kind) : undefined}
              disabled={!onOpenKind}
              className="w-full text-left p-2.5 rounded bg-surface-container-low border border-outline-variant/70 hover:border-primary/40 disabled:hover:border-outline-variant/70 flex items-start gap-2.5 transition-colors"
            >
              <Icon name={style.icon} className={`text-[16px] w-7 h-7 shrink-0 rounded border flex items-center justify-center ${style.className}`} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono text-xs uppercase tracking-wide text-on-surface-variant">{entry.tag}</span>
                  {entry.detail && <span className="font-mono text-xs text-on-surface-variant/80 truncate">{entry.detail}</span>}
                </span>
                <span className="block text-xs text-ink leading-snug mt-0.5 line-clamp-2">{entry.title}</span>
              </span>
              <span className="font-mono text-xs text-on-surface-variant shrink-0 tabular-nums">{formatWhen(entry.at)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function ActivityView({
  activeProject,
  activeProjectId,
  projects = [],
  currentUser,
  isStaff = false,
  onOpenPortal,
  onNotify
}) {
  const [view, setViewState] = useState(readActivityView);
  const setView = (next) => {
    setViewState(next);
    rememberActivityView(next);
  };

  const [inboxItems, setInboxItems] = useState([]);
  const [pathLogs, setPathLogs] = useState([]);
  const [actor, setActor] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [auditFilter, setAuditFilter] = useState('all');

  const scopeId = activeProjectId && activeProjectId !== 'all' ? activeProjectId : 'all';

  const loadInbox = useCallback(async () => {
    setInboxItems(await listProjectInboxItems(scopeId));
  }, [scopeId]);

  const loadProgress = useCallback(async () => {
    const res = await fetchPathLogs(currentUser);
    setActor(res.actor);
    setPathLogs(res.logs);
  }, [currentUser]);

  const loadAudit = useCallback(async () => {
    const [changes, fileSyncs] = await Promise.all([fetchSystemAuditLogs(AUDIT_LIMIT), fetchRoutineAuditLogs(100)]);
    setAuditLogs([...changes, ...fileSyncs]);
  }, []);

  const reloadAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadInbox(), loadProgress(), loadAudit()]);
    } finally {
      setLoading(false);
    }
  }, [loadInbox, loadProgress, loadAudit]);

  useEffect(() => {
    reloadAll();
  }, [reloadAll]);

  useEffect(() => {
    const unsubscribe = subscribeProjectInbox(scopeId, loadInbox);
    return () => unsubscribe?.();
  }, [scopeId, loadInbox]);

  const feed = useMemo(
    () => buildActivityFeed({ inboxItems, pathLogs, auditLogs, projectId: scopeId }),
    [inboxItems, pathLogs, auditLogs, scopeId]
  );

  const narration = useMemo(() => {
    const names = new Map(projects.map((p) => [String(p.id), p.shortName || p.name]));
    const changes = auditLogs.filter((log) => !ROUTINE_AUDIT_TYPES.includes(log.action_type));
    const oldest = Math.min(...changes.map((log) => new Date(log.created_at).getTime()));
    return activityNarration(buildActivityFeed({ inboxItems, pathLogs, auditLogs, projectId: scopeId, limit: Infinity }), {
      projectName: (id) => names.get(String(id)) || id,
      showProjects: scopeId === 'all',
      incomplete: changes.length >= AUDIT_LIMIT && Date.now() - oldest < 7 * 86400000
    });
  }, [inboxItems, pathLogs, auditLogs, scopeId, projects]);

  const projectAudit = useMemo(
    () => auditLogs.filter((log) => scopeId === 'all' || auditLogProjectId(log) === scopeId),
    [auditLogs, scopeId]
  );
  const auditTypes = useMemo(
    () => Array.from(new Set(projectAudit.map((log) => log.action_type).filter(Boolean))).sort(),
    [projectAudit]
  );
  const auditEntries = useMemo(
    () =>
      buildActivityFeed({
        auditLogs: auditFilter === 'all' ? projectAudit : projectAudit.filter((log) => log.action_type === auditFilter),
        projectId: scopeId,
        limit: 300,
        includeRoutineAudit: true
      }),
    [projectAudit, auditFilter, scopeId]
  );

  const counts = {
    all: feed.length,
    inbox: inboxItems.filter((i) => scopeId === 'all' || i.project_id === scopeId).length,
    progress: pathLogs.length,
    audit: projectAudit.length
  };

  const projectName = scopeId === 'all'
    ? 'Todos los proyectos'
    : (activeProject?.shortName || activeProject?.name || projects.find((p) => p.id === scopeId)?.name || scopeId);

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-x-3 min-w-0">
            <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
              <Icon name="timeline" className="text-[22px]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-h2 text-ink truncate">
                Actividad · {projectName}
              </h1>
              <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                Reportes del buzón, avances con hora y cambios registrados por agentes, en una sola línea.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={reloadAll}
            disabled={loading}
            className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-on-surface flex items-center gap-1.5 disabled:opacity-50"
          >
            <Icon name="refresh" className={`text-[16px] text-primary ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Cargando…' : 'Actualizar'}</span>
          </button>
        </div>

        <div role="tablist" aria-label="Tipo de actividad" className="flex flex-wrap gap-1.5">
          {ACTIVITY_VIEWS.map((option) => {
            const active = view === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(option.id)}
                className={`px-3 py-1.5 rounded border text-xs font-space flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-primary/15 border-primary text-ink'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
                }`}
              >
                <Icon name={option.icon} className={`text-[16px] ${active ? 'text-primary' : ''}`} />
                <span>{option.label}</span>
                <span className="font-mono text-xs text-on-surface-variant">{counts[option.id]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {view === 'all' && (
        <div className="w-full px-3 sm:px-4 lg:px-5 py-4 flex flex-col gap-3">
          {feed.length > 0 && !loading && (
            <NarrationBrief narration={narration} title="Ponme al día" groupLabel="Narración de la actividad" fullLabel="Narrar 7 días" />
          )}
          <FeedList
            entries={feed}
            onOpenKind={setView}
            emptyText={loading ? 'Cargando actividad…' : 'Todavía no hay actividad en este proyecto.'}
          />
        </div>
      )}

      {view === 'inbox' && (
        <ProjectInboxView
          activeProject={activeProject}
          activeProjectId={activeProjectId}
          projects={projects}
          currentUser={currentUser}
          isStaff={isStaff}
          onNotify={onNotify}
        />
      )}

      {view === 'progress' && actor && (
        <div className="w-full px-3 sm:px-4 lg:px-5 py-4">
          <TimelineTab
            actor={actor}
            logs={pathLogs}
            currentUser={currentUser}
            canSyncPathway={PATHWAY_SYNC_ROLES.includes(actor.roleCode)}
            onOpenPortal={onOpenPortal}
            onNotify={onNotify}
            onDataChanged={loadProgress}
          />
        </div>
      )}

      {view === 'audit' && (
        <div className="w-full px-3 sm:px-4 lg:px-5 py-4 flex flex-col gap-3">
          {auditTypes.length > 1 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Filtrar bitácora por tipo">
              {['all', ...auditTypes].map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={auditFilter === type}
                  onClick={() => setAuditFilter(type)}
                  className={`px-2.5 py-1 rounded border font-mono text-xs ${
                    auditFilter === type
                      ? 'bg-primary/15 border-primary text-ink'
                      : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
                  }`}
                >
                  {type === 'all' ? 'todos' : type}
                </button>
              ))}
            </div>
          )}
          <FeedList
            entries={auditEntries}
            emptyText={loading ? 'Cargando bitácora…' : 'Sin cambios registrados por agentes o MCP en este proyecto.'}
          />
        </div>
      )}
    </div>
  );
}
