import React, { useEffect, useMemo, useState } from 'react';
import {
  INBOX_ENVIRONMENTS,
  INBOX_SEVERITIES,
  INBOX_STATUSES,
  INBOX_TYPES
} from '../../lib/projectInbox';
import {
  createProjectInboxItem,
  listProjectInboxItems,
  upvoteProjectInboxItem
} from '../../services/projectInboxService';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

export default function PublicProjectInboxPage({
  projects = [],
  initialProjectId = '',
  currentUser = null,
  onNavigateHome,
  onOpenPortal
}) {
  const cleanInitialId = String(initialProjectId || '').trim();
  const [remoteProjects, setRemoteProjects] = useState([]);
  const [projectId, setProjectId] = useState(cleanInitialId || projects[0]?.id || 'pathway');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [type, setType] = useState('suggestion');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [moduleName, setModuleName] = useState('');
  const [environment, setEnvironment] = useState('web');
  const [reporterName, setReporterName] = useState(currentUser?.name || '');
  const [reporterEmail, setReporterEmail] = useState(currentUser?.email || '');

  useEffect(() => {
    if (cleanInitialId) {
      setProjectId(cleanInitialId);
    }
  }, [cleanInitialId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;
    supabase
      .from('projects')
      .select('id, name, short_name, subtitle, description, status, version')
      .order('name')
      .then(({ data, error }) => {
        if (active && !error && Array.isArray(data)) {
          setRemoteProjects(
            data.map((row) => ({
              id: row.id,
              name: row.name,
              shortName: row.short_name || row.name,
              subtitle: row.subtitle || '',
              description: row.description || '',
              status: row.status || '',
              version: row.version || ''
            }))
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const mergedProjects = useMemo(() => {
    const byId = new Map();
    for (const p of projects) {
      if (p?.id) byId.set(p.id, p);
    }
    for (const p of remoteProjects) {
      if (p?.id) byId.set(p.id, { ...(byId.get(p.id) || {}), ...p });
    }
    if (projectId && !byId.has(projectId)) {
      byId.set(projectId, {
        id: projectId,
        name: projectId,
        shortName: projectId,
        description: 'Proyecto en desarrollo gestionado dentro de Pathrimonio.'
      });
    }
    return Array.from(byId.values());
  }, [projects, remoteProjects, projectId]);

  const activeProject = useMemo(
    () => mergedProjects.find((p) => p.id === projectId) || mergedProjects[0],
    [mergedProjects, projectId]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    listProjectInboxItems(projectId)
      .then((rows) => {
        if (active) setItems(rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');
    setSubmitting(true);
    try {
      const created = await createProjectInboxItem({
        project_id: projectId,
        type,
        title,
        description,
        severity,
        module: moduleName,
        environment,
        app_version: activeProject?.version || '',
        source: 'public_form',
        reporter_user_id: currentUser?.id || null,
        reporter_name: reporterName,
        reporter_email: reporterEmail,
        reporter_role: currentUser?.role || 'external_user'
      });
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setTitle('');
      setDescription('');
      setModuleName('');
      setFeedbackMsg(`¡Gracias! Tu registro ${created.id} fue enviado al buzón de ${activeProject?.shortName || projectId}.`);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo enviar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (item) => {
    const updated = await upvoteProjectInboxItem(item);
    if (updated) {
      setItems((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
    }
  };

  return (
    <div className="min-h-screen bg-surface-container-lowest text-on-surface flex flex-col">
      <header className="border-b border-outline-variant bg-surface-container-low px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onNavigateHome}
            className="flex items-center gap-2 text-left group"
          >
            <img src="/assets/images/logo.png" alt="Pathrimonio" className="w-7 h-7 object-contain" />
            <span className="font-space text-sm font-bold text-white group-hover:text-primary transition-colors">
              Pathrimonio · Buzón de Proyectos
            </span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNavigateHome}
            className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-xs font-space text-on-surface hover:text-white"
          >
            Volver al inicio
          </button>
          <button
            type="button"
            onClick={() => onOpenPortal?.(projectId)}
            className="px-3 py-1.5 rounded bg-primary text-surface-container-lowest text-xs font-space font-bold"
          >
            Abrir en Portal
          </button>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
              Feedback directo de usuarios en desarrollo
            </span>
            <h1 className="font-space text-xl font-bold text-white">
              Reportes y Sugerencias · {activeProject?.name || projectId}
            </h1>
            <p className="font-inter text-xs text-on-surface-variant">
              {activeProject?.description || 'Cuéntanos cualquier falla encontrada o idea para mejorar este proyecto.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Proyecto</label>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white"
                >
                  {mergedProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Tipo de envío</label>
                <div className="grid grid-cols-2 gap-2">
                  {INBOX_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setType(t.id)}
                      className={`px-2.5 py-2 rounded border text-xs font-space flex items-center justify-center gap-1 ${
                        type === t.id
                          ? t.badgeClass + ' font-semibold'
                          : 'bg-surface-container border-outline-variant text-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">{t.icon}</span>
                      <span>{t.id === 'report' ? 'Reporte' : 'Sugerencia'}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-space text-on-surface-variant mb-1">Título *</label>
              <input
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Resumen breve del reporte o sugerencia"
                className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white focus:border-primary outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-space text-on-surface-variant mb-1">Descripción *</label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalla qué estabas haciendo, qué esperabas y qué ocurrió..."
                className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white focus:border-primary outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Módulo (opcional)</label>
                <input
                  type="text"
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  placeholder="Ej. Inicio, Pagos..."
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Plataforma</label>
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white"
                >
                  {INBOX_ENVIRONMENTS.map((env) => (
                    <option key={env.id} value={env.id}>{env.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Prioridad</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white"
                >
                  {INBOX_SEVERITIES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Tu nombre o alias *</label>
                <input
                  type="text"
                  required
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Ej. Ana Torres"
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-space text-on-surface-variant mb-1">Correo (opcional para seguimiento)</label>
                <input
                  type="email"
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  placeholder="nombre@correo.com"
                  className="w-full bg-surface-container border border-outline-variant rounded px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}
            {feedbackMsg && (
              <div className="px-3 py-2 rounded bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200">
                {feedbackMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 px-4 py-2.5 rounded bg-primary hover:bg-primary/90 text-surface-container-lowest font-space text-xs font-bold disabled:opacity-60"
            >
              {submitting ? 'Enviando...' : 'Enviar al Buzón del Proyecto'}
            </button>
          </form>
        </section>

        <aside className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-space text-sm font-semibold text-white">
              Últimos envíos ({items.length})
            </h2>
            <span className="text-[11px] font-mono text-on-surface-variant">
              {activeProject?.shortName || projectId}
            </span>
          </div>

          {loading ? (
            <div className="bg-surface-container-low border border-outline-variant rounded-xl p-6 text-center text-xs text-on-surface-variant">
              Cargando historial...
            </div>
          ) : items.length === 0 ? (
            <div className="bg-surface-container-low border border-outline-variant rounded-xl p-6 text-center text-xs text-on-surface-variant">
              Aún no hay reportes o sugerencias públicas para este proyecto. ¡Sé el primero en aportar!
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 max-h-[620px] overflow-y-auto pr-1">
              {items.slice(0, 15).map((item) => {
                const typeMeta = INBOX_TYPES.find((t) => t.id === item.type) || INBOX_TYPES[0];
                const statusMeta = INBOX_STATUSES.find((s) => s.id === item.status) || INBOX_STATUSES[0];
                return (
                  <div
                    key={item.id}
                    className="bg-surface-container-low border border-outline-variant rounded-lg p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-space font-semibold ${typeMeta.badgeClass}`}>
                          {item.type === 'report' ? 'Reporte' : 'Sugerencia'}
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-space ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUpvote(item)}
                        className="px-2 py-0.5 rounded bg-surface-container border border-outline-variant text-[11px] font-space text-white flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[13px] text-primary">thumb_up</span>
                        {item.upvotes || 0}
                      </button>
                    </div>
                    <h3 className="font-space text-xs font-semibold text-white">{item.title}</h3>
                    <p className="font-inter text-[11px] text-on-surface-variant line-clamp-3">
                      {item.description}
                    </p>
                    {item.staff_response && (
                      <div className="bg-surface-container border-l-2 border-primary px-2.5 py-1.5 rounded text-[11px] text-white/90">
                        <strong className="text-primary">Equipo:</strong> {item.staff_response}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}
