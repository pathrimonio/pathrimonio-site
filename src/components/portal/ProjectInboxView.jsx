import React, { useEffect, useMemo, useState } from 'react';
import {
  INBOX_ENVIRONMENTS,
  INBOX_SEVERITIES,
  INBOX_SOURCES,
  INBOX_STATUSES,
  INBOX_TYPES,
  computeInboxStats,
  filterInboxItems
} from '../../lib/projectInbox';
import {
  createProjectInboxItem,
  deleteProjectInboxItem,
  listProjectInboxItems,
  subscribeProjectInbox,
  updateProjectInboxItem,
  upvoteProjectInboxItem
} from '../../services/projectInboxService';
import SectionInfoPopover from './SectionInfoPopover';
import Icon from '../ui/Icon';

function formatDateTime(iso) {
  if (!iso) return 'Reciente';
  try {
    return new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ProjectInboxView({
  activeProject,
  activeProjectId,
  projects = [],
  currentUser,
  isStaff = false,
  onNotify
}) {
  const effectiveProjectId = activeProjectId && activeProjectId !== 'all'
    ? activeProjectId
    : (activeProject?.id || projects[0]?.id || 'pathway');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [showApiSnippet, setShowApiSnippet] = useState(false);

  const [formType, setFormType] = useState('report');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSeverity, setFormSeverity] = useState('medium');
  const [formModule, setFormModule] = useState('');
  const [formEnvironment, setFormEnvironment] = useState('web');
  const [formAppVersion, setFormAppVersion] = useState(activeProject?.version || '');
  const [formProjectId, setFormProjectId] = useState(effectiveProjectId);

  const [editingId, setEditingId] = useState(null);
  const [editStatus, setEditStatus] = useState('open');
  const [editResponse, setEditResponse] = useState('');

  useEffect(() => {
    setFormProjectId(effectiveProjectId);
    setFormAppVersion(activeProject?.version || '');
  }, [effectiveProjectId, activeProject?.version]);

  const loadInbox = async () => {
    setLoading(true);
    try {
      const data = await listProjectInboxItems(activeProjectId === 'all' ? 'all' : effectiveProjectId);
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox();
    const unsubscribe = subscribeProjectInbox(
      activeProjectId === 'all' ? 'all' : effectiveProjectId,
      () => {
        loadInbox();
      }
    );
    return () => unsubscribe?.();
  }, [activeProjectId, effectiveProjectId]);

  const availableModules = useMemo(() => {
    const projectModules = Array.isArray(activeProject?.modules) ? activeProject.modules : [];
    const itemModules = items.map((i) => i.module).filter(Boolean);
    return Array.from(new Set([...projectModules, ...itemModules]));
  }, [activeProject?.modules, items]);

  const filteredItems = useMemo(
    () =>
      filterInboxItems(items, {
        projectId: activeProjectId === 'all' ? 'all' : effectiveProjectId,
        type: typeFilter,
        status: statusFilter,
        module: moduleFilter,
        query: searchQuery
      }),
    [items, activeProjectId, effectiveProjectId, typeFilter, statusFilter, moduleFilter, searchQuery]
  );

  const stats = useMemo(() => computeInboxStats(items), [items]);

  const publicShareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.pathrimonio.site';
    return `${origin}/buzon/${encodeURIComponent(effectiveProjectId)}`;
  }, [effectiveProjectId]);

  const apiSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          project_id: effectiveProjectId,
          type: 'report',
          title: 'Error al guardar paso en modo offline',
          description: 'Al perder conexión en Android, el botón de guardar no muestra confirmación.',
          severity: 'high',
          module: availableModules[0] || 'General',
          environment: 'android',
          app_version: activeProject?.version || 'v1.0.0',
          source: 'api',
          reporter_name: 'Usuario Beta',
          reporter_email: 'usuario@ejemplo.com'
        },
        null,
        2
      ),
    [effectiveProjectId, availableModules, activeProject?.version]
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createProjectInboxItem({
        project_id: activeProjectId === 'all' ? formProjectId : effectiveProjectId,
        type: formType,
        title: formTitle,
        description: formDescription,
        severity: formSeverity,
        module: formModule,
        environment: formEnvironment,
        app_version: formAppVersion,
        source: 'portal',
        reporter_user_id: currentUser?.id || currentUser?.email || null,
        reporter_name: currentUser?.name || currentUser?.email || 'Usuario Portal',
        reporter_email: currentUser?.email || null,
        reporter_role: currentUser?.role || 'Usuario Registrado'
      });
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setFormTitle('');
      setFormDescription('');
      setFormModule('');
      setIsComposerOpen(false);
      onNotify?.('Registro enviado al buzón del proyecto.');
    } catch (err) {
      onNotify?.(err?.message || 'No se pudo enviar el registro al buzón.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveStaffReview = async (item) => {
    try {
      const updated = await updateProjectInboxItem(item.id, {
        status: editStatus,
        staff_response: editResponse.trim() || null,
        reviewed_by: currentUser?.name || currentUser?.email || 'Equipo Pathrimonio',
        reviewed_at: new Date().toISOString()
      });
      if (updated) {
        setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      }
      setEditingId(null);
      onNotify?.(`Estado de ${item.id} actualizado.`);
    } catch {
      onNotify?.('No se pudo actualizar el estado del registro.');
    }
  };

  const handleUpvote = async (item) => {
    try {
      const updated = await upvoteProjectInboxItem(item);
      if (updated) {
        setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      }
    } catch (err) {
      onNotify?.(err?.message || 'No se pudo registrar el voto.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteProjectInboxItem(id);
      setItems((prev) => prev.filter((row) => row.id !== id));
      onNotify?.(`Registro ${id} eliminado del buzón.`);
    } catch (err) {
      onNotify?.(err?.message || 'No se pudo eliminar el registro.');
    }
  };

  const handleCopy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(`${label} copiado al portapapeles.`);
    } catch {
      onNotify?.(`Copia manual: ${text}`);
    }
  };

  const getProjectName = (projectId) => {
    const found = projects.find((p) => p.id === projectId);
    return found?.shortName || found?.name || projectId;
  };

  return (
    <div className="w-full flex flex-col">
      {/* Header del Buzón */}
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
        <div className="w-full flex flex-col gap-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-x-3.5 min-w-0">
              <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
                <Icon name="inbox" className="text-[22px]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-x-2 flex-wrap">
                  <h1 className="text-h2 text-ink truncate">
                    Buzón de Proyecto · {activeProjectId === 'all' ? 'Todos los Proyectos' : (activeProject?.shortName || activeProject?.name || effectiveProjectId)}
                  </h1>
                  <SectionInfoPopover
                    title="Buzón de Reportes y Sugerencias"
                    description="Recopila reportes de errores, incidencias en pruebas y sugerencias de mejora directamente de los usuarios de cada proyecto en desarrollo."
                  />
                  {activeProject?.status && activeProjectId !== 'all' && (
                    <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-primary font-space text-xs font-medium">
                      {activeProject.status}
                    </span>
                  )}
                </div>
                <p className="font-inter text-xs text-on-surface-variant mt-0.5">
                  Canal centralizado por proyecto para reportes de usuarios, beta testers y sugerencias de producto.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleCopy(publicShareUrl, 'Enlace público del buzón')}
                className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-on-surface flex items-center gap-1.5 transition-colors"
                title={publicShareUrl}
              >
                <Icon name="share" className="text-[16px] text-primary" />
                <span>Copiar enlace público</span>
              </button>

              {isStaff && (
                <button
                  type="button"
                  onClick={() => setShowApiSnippet((v) => !v)}
                  className="px-3 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-on-surface flex items-center gap-1.5 transition-colors"
                >
                  <Icon name="api" className="text-[16px] text-info" />
                  <span>Integración API</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsComposerOpen((v) => !v)}
                className="px-3.5 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Icon name={isComposerOpen ? 'close' : 'add_comment'} className="text-[17px]" />
                <span>{isComposerOpen ? 'Cerrar formulario' : 'Nuevo Reporte / Sugerencia'}</span>
              </button>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
              <span className="text-xs font-mono uppercase tracking-wider text-on-surface-variant">Total Buzón</span>
              <div className="text-lg font-space font-bold text-ink">{stats.total}</div>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
              <span className="text-xs font-mono uppercase tracking-wider text-warn">Pendientes</span>
              <div className="text-lg font-space font-bold text-warn">{stats.open}</div>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
              <span className="text-xs font-mono uppercase tracking-wider text-error">Reportes / Bugs</span>
              <div className="text-lg font-space font-bold text-error">{stats.reports}</div>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2">
              <span className="text-xs font-mono uppercase tracking-wider text-ok">Sugerencias</span>
              <div className="text-lg font-space font-bold text-ok">{stats.suggestions}</div>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2 col-span-2 sm:col-span-1">
              <span className="text-xs font-mono uppercase tracking-wider text-info">Resueltos</span>
              <div className="text-lg font-space font-bold text-info">{stats.resolved}</div>
            </div>
          </div>

          {showApiSnippet && isStaff && (
            <div className="bg-surface-container border border-info/30 rounded-lg p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Icon name="webhook" className="text-[18px] text-info" />
                  <span className="font-space text-xs font-semibold text-ink">
                    Endpoint para apps en desarrollo: <code className="text-info">POST /api/v1/project-inbox</code>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(apiSnippet, 'Payload JSON')}
                    className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-space text-info hover:text-ink"
                  >
                    Copiar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(publicShareUrl, 'URL pública')}
                    className="px-2.5 py-1 rounded bg-surface-container-high border border-outline-variant text-xs font-space text-primary hover:text-ink"
                  >
                    Copiar URL: /buzon/{effectiveProjectId}
                  </button>
                </div>
              </div>
              <pre className="text-xs font-mono text-ink bg-surface-container-lowest border border-outline-variant rounded p-2.5 overflow-x-auto">
                {apiSnippet}
              </pre>
            </div>
          )}
        </div>
      </section>

      <div className="w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5 flex flex-col gap-5">
        {/* Formulario de creación */}
        {isComposerOpen && (
          <form
            onSubmit={handleCreate}
            className="bg-surface-container-low border border-primary/35 rounded-lg p-4 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-space text-sm font-semibold text-ink flex items-center gap-2">
                <Icon name="edit_note" className="text-[18px] text-primary" />
                Enviar Reporte o Sugerencia
              </h2>
              <div className="flex items-center gap-2">
                {INBOX_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFormType(t.id)}
                    className={`px-3 py-1 rounded border font-space text-xs flex items-center gap-1.5 transition-colors ${
                      formType === t.id
                        ? t.badgeClass + ' font-semibold'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-ink'
                    }`}
                  >
                    <Icon name={t.icon} className="text-[15px]" />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeProjectId === 'all' && (
                <div>
                  <label className="block text-xs font-space text-on-surface-variant mb-1">Proyecto destino</label>
                  <select
                    value={formProjectId}
                    onChange={(e) => setFormProjectId(e.target.value)}
                    className="w-full bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-xs text-ink"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={activeProjectId === 'all' ? 'md:col-span-2' : 'md:col-span-2'}>
                <label className="block text-xs font-space text-on-surface-variant mb-1">Título resumen *</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={
                    formType === 'report'
                      ? 'Ej. Al guardar una meta sin conexión se cierra la pantalla'
                      : 'Ej. Permitir filtrar el historial por semana'
                  }
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-1.5 text-xs text-ink focus:border-primary outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-space text-on-surface-variant mb-1">Prioridad / Severidad</label>
                <select
                  value={formSeverity}
                  onChange={(e) => setFormSeverity(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-xs text-ink"
                >
                  {INBOX_SEVERITIES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-space text-on-surface-variant mb-1">Descripción detallada *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Describe qué ocurrió, pasos para reproducirlo o el detalle de tu sugerencia..."
                className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-ink focus:border-primary outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-space text-on-surface-variant mb-1">Módulo / Pantalla</label>
                <input
                  type="text"
                  list="project-inbox-modules"
                  value={formModule}
                  onChange={(e) => setFormModule(e.target.value)}
                  placeholder="Ej. Autenticación, Bitácora..."
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-1.5 text-xs text-ink focus:border-primary outline-none"
                />
                <datalist id="project-inbox-modules">
                  {availableModules.map((mod) => (
                    <option key={mod} value={mod} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-space text-on-surface-variant mb-1">Plataforma / Entorno</label>
                <select
                  value={formEnvironment}
                  onChange={(e) => setFormEnvironment(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded px-2.5 py-1.5 text-xs text-ink"
                >
                  {INBOX_ENVIRONMENTS.map((env) => (
                    <option key={env.id} value={env.id}>{env.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-space text-on-surface-variant mb-1">Versión del proyecto</label>
                <input
                  type="text"
                  value={formAppVersion}
                  onChange={(e) => setFormAppVersion(e.target.value)}
                  placeholder="Ej. v1.0.0"
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-1.5 text-xs text-ink focus:border-primary outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 rounded bg-primary hover:bg-primary/90 text-amber-on font-space text-xs font-bold disabled:opacity-60"
              >
                {submitting ? 'Enviando...' : 'Publicar en Buzón'}
              </button>
            </div>
          </form>
        )}

        {/* Barra de Filtros */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low border border-outline-variant rounded-lg p-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'report', label: 'Reportes' },
              { id: 'suggestion', label: 'Sugerencias' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-2.5 py-1 rounded font-space text-xs transition-colors ${
                  typeFilter === tab.id
                    ? 'bg-primary/20 text-primary border border-primary/40 font-semibold'
                    : 'bg-surface-container text-on-surface-variant border border-outline-variant hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-surface-container border border-outline-variant rounded px-2.5 py-1 text-xs text-ink font-space"
            >
              <option value="all">Todos los estados</option>
              {INBOX_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>

            {availableModules.length > 0 && (
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="bg-surface-container border border-outline-variant rounded px-2.5 py-1 text-xs text-ink font-space"
              >
                <option value="all">Todos los módulos</option>
                {availableModules.map((mod) => (
                  <option key={mod} value={mod}>{mod}</option>
                ))}
              </select>
            )}
          </div>

          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Icon name="search" className="text-[16px] text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por título, ID, autor o detalle..."
              className="w-full bg-surface-container border border-outline-variant rounded pl-8 pr-3 py-1 text-xs text-ink focus:border-primary outline-none"
            />
          </div>
        </div>

        {/* Lista de reportes y sugerencias */}
        {loading ? (
          <div className="py-12 text-center text-xs font-space text-on-surface-variant">
            Cargando buzón del proyecto...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-surface-container-low border border-dashed border-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-2.5">
            <Icon name="mark_email_read" className="text-[36px] text-on-surface-variant/60" />
            <h3 className="font-space text-sm font-semibold text-ink">
              Sin registros en este buzón
            </h3>
            <p className="font-inter text-xs text-on-surface-variant max-w-md">
              Aún no hay reportes o sugerencias que coincidan con los filtros actuales. Puedes crear el primero o compartir el enlace público del buzón con tus usuarios.
            </p>
            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="mt-1 px-3.5 py-1.5 rounded bg-primary text-amber-on font-space text-xs font-bold"
            >
              Crear primer reporte / sugerencia
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredItems.map((item) => {
              const typeMeta = INBOX_TYPES.find((t) => t.id === item.type) || INBOX_TYPES[0];
              const statusMeta = INBOX_STATUSES.find((s) => s.id === item.status) || INBOX_STATUSES[0];
              const severityMeta = INBOX_SEVERITIES.find((s) => s.id === item.severity) || INBOX_SEVERITIES[1];
              const isEditing = editingId === item.id;

              return (
                <article
                  key={item.id}
                  className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-3 hover:border-primary/40 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs text-on-surface-variant bg-surface-container px-1.5 py-0.5 rounded border border-outline-variant">
                          {item.id}
                        </span>
                        {activeProjectId === 'all' && (
                          <span className="font-space text-xs text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/30">
                            {getProjectName(item.project_id)}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded border font-space text-xs font-semibold flex items-center gap-1 ${typeMeta.badgeClass}`}>
                          <Icon name={typeMeta.icon} className="text-caption" />
                          {typeMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded border font-space text-xs font-semibold ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded border font-space text-xs ${severityMeta.badgeClass}`}>
                          Prioridad: {severityMeta.label}
                        </span>
                        {item.module && (
                          <span className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant font-space text-xs text-on-surface">
                            {item.module}
                          </span>
                        )}
                      </div>

                      <h3 className="font-space text-sm font-semibold text-ink">
                        {item.title}
                      </h3>
                      <p className="font-inter text-xs text-on-surface-variant whitespace-pre-line leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpvote(item)}
                        className="px-2.5 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-ink flex items-center gap-1 transition-colors"
                        title="Apoyar / confirmar reporte o sugerencia"
                      >
                        <Icon name="thumb_up" className="text-[15px] text-primary" />
                        <span>{item.upvotes || 0}</span>
                      </button>

                      {isStaff && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingId(null);
                              } else {
                                setEditingId(item.id);
                                setEditStatus(item.status || 'open');
                                setEditResponse(item.staff_response || '');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-space text-info flex items-center gap-1"
                          >
                            <Icon name="rate_review" className="text-[15px]" />
                            <span>Gestionar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded bg-surface-container hover:bg-error/20 border border-outline-variant text-on-surface-variant hover:text-error transition-colors"
                            title="Eliminar registro"
                          >
                            <Icon name="delete" className="text-[15px]" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {item.staff_response && !isEditing && (
                    <div className="bg-surface-container border-l-2 border-primary rounded px-3 py-2 flex flex-col gap-0.5">
                      <span className="font-space text-xs font-semibold text-primary uppercase tracking-wider">
                        Respuesta del equipo {item.reviewed_by ? `· ${item.reviewed_by}` : ''}
                      </span>
                      <p className="font-inter text-xs text-ink whitespace-pre-line">
                        {item.staff_response}
                      </p>
                    </div>
                  )}

                  {isEditing && isStaff && (
                    <div className="bg-surface-container border border-info/35 rounded p-3 flex flex-col gap-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-xs font-space text-on-surface-variant mb-1">Estado</label>
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value)}
                            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-xs text-ink"
                          >
                            {INBOX_STATUSES.map((s) => (
                              <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-space text-on-surface-variant mb-1">Nota o respuesta oficial al usuario</label>
                          <input
                            type="text"
                            value={editResponse}
                            onChange={(e) => setEditResponse(e.target.value)}
                            placeholder="Ej. Validado en Sprint actual, se corregirá en v1.0.1"
                            className="w-full bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-xs text-ink outline-none focus:border-primary"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant text-xs font-space text-on-surface-variant"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveStaffReview(item)}
                          className="px-3 py-1 rounded bg-primary text-amber-on font-space text-xs font-bold"
                        >
                          Guardar gestión
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/60 text-xs font-inter text-on-surface-variant">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex items-center gap-1">
                        <Icon name="person" className="text-sm" />
                        {item.reporter_name}
                      </span>
                      <span>Origen: {INBOX_SOURCES[item.source] || item.source}</span>
                      <span>Entorno: {item.environment || 'web'}{item.app_version ? ` (${item.app_version})` : ''}</span>
                    </div>
                    <span>{formatDateTime(item.created_at)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
