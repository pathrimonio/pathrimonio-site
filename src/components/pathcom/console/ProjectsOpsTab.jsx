import React, { useState } from 'react';
import { submitSiteProjectCms } from '../../../services/pathcomService';
import PathcomApprovalsQueue from '../PathcomApprovalsQueue';

export default function ProjectsOpsTab({
  actor,
  siteProjects,
  approvals,
  isStaff,
  currentUser,
  onResolveApproval,
  onNotify,
  onDataChanged
}) {
  const [cmsProjectId, setCmsProjectId] = useState('core-hub');
  const [cmsDraftName, setCmsDraftName] = useState('');
  const [cmsDraftStatus, setCmsDraftStatus] = useState('IN_PROGRESS');
  const [cmsDraftSummary, setCmsDraftSummary] = useState('');
  const [cmsBusy, setCmsBusy] = useState(false);

  const handleCmsAction = async (requestPublish) => {
    setCmsBusy(true);
    try {
      await submitSiteProjectCms(
        {
          project_id: cmsProjectId,
          draft_name: cmsDraftName || undefined,
          draft_status: cmsDraftStatus,
          draft_summary: cmsDraftSummary || undefined,
          request_publish: requestPublish
        },
        currentUser
      );
      onNotify?.(
        requestPublish
          ? 'Borrador enviado a Bandeja de Aprobaciones antes de publicar.'
          : 'Borrador CMS guardado en estado DRAFT.'
      );
      await onDataChanged?.();
    } catch (err) {
      onNotify?.(err?.message || 'No se pudo procesar el borrador CMS.');
    } finally {
      setCmsBusy(false);
    }
  };

  return (
      <div className="flex flex-col gap-8">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)] mb-3">
            Proyectos de Pathrimonio ({siteProjects.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {siteProjects.map((proj) => (
              <div
                key={proj.id}
                className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)]">
                      {proj.status}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {proj.cms_state === 'DRAFT' ? 'CON BORRADOR DRAFT' : 'PUBLICADO'}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">
                    {proj.name}
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {proj.public_summary}
                  </p>
                  {isStaff && proj.draft_summary && (
                    <div className="mt-3 p-2.5 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-[var(--text-primary)]">
                      <strong className="block font-mono text-[10px] text-amber-400">
                        Borrador pendiente:
                      </strong>
                      <span>{proj.draft_summary}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {isStaff && (
          <>
            <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                CMS Asistido (`site_cms_tool`) — Crear borrador DRAFT o enviar a aprobación
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={cmsProjectId}
                  onChange={(e) => setCmsProjectId(e.target.value)}
                  placeholder="ID proyecto (ej: core-hub)"
                  className="rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={cmsDraftName}
                  onChange={(e) => setCmsDraftName(e.target.value)}
                  placeholder="Título propuesto (opcional)"
                  className="rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <select
                  value={cmsDraftStatus}
                  onChange={(e) => setCmsDraftStatus(e.target.value)}
                  className="rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="DISCOVERY">DISCOVERY</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="LIVE">LIVE</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={cmsDraftSummary}
                onChange={(e) => setCmsDraftSummary(e.target.value)}
                placeholder="Resumen público propuesto para el proyecto..."
                className="w-full rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={cmsBusy}
                  onClick={() => handleCmsAction(false)}
                  className="px-4 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-page)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  Guardar solo DRAFT
                </button>
                <button
                  type="button"
                  disabled={cmsBusy}
                  onClick={() => handleCmsAction(true)}
                  className="btn-accent px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Encolar para aprobación
                </button>
              </div>
            </div>

            <PathcomApprovalsQueue
              approvals={approvals}
              actor={actor}
              onResolveApproval={onResolveApproval}
            />
          </>
        )}
      </div>

  );
}
