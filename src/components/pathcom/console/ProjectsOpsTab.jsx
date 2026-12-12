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
          <h3 className="text-base font-bold text-ink mb-3">
            Proyectos de Pathrimonio ({siteProjects.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {siteProjects.map((proj) => (
              <div
                key={proj.id}
                className="p-5 rounded-lg border border-rule bg-card flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-raised text-amber-text border border-rule-strong">
                      {proj.status}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {proj.cms_state === 'DRAFT' ? 'CON BORRADOR DRAFT' : 'PUBLICADO'}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-ink mb-1">
                    {proj.name}
                  </h4>
                  <p className="text-xs text-ink-2 leading-relaxed">
                    {proj.public_summary}
                  </p>
                  {isStaff && proj.draft_summary && (
                    <div className="mt-3 p-2.5 rounded bg-warn/10 border border-warn/30 text-xs text-ink">
                      <strong className="block font-mono text-xs text-warn">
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
            <div className="p-5 rounded-lg border border-rule bg-card flex flex-col gap-3">
              <h3 className="text-sm font-bold text-ink">
                CMS Asistido (`site_cms_tool`) — Crear borrador DRAFT o enviar a aprobación
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={cmsProjectId}
                  onChange={(e) => setCmsProjectId(e.target.value)}
                  placeholder="ID proyecto (ej: core-hub)"
                  className="rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink"
                />
                <input
                  type="text"
                  value={cmsDraftName}
                  onChange={(e) => setCmsDraftName(e.target.value)}
                  placeholder="Título propuesto (opcional)"
                  className="rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink"
                />
                <select
                  value={cmsDraftStatus}
                  onChange={(e) => setCmsDraftStatus(e.target.value)}
                  className="rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink"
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
                className="w-full rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={cmsBusy}
                  onClick={() => handleCmsAction(false)}
                  className="px-4 py-2 rounded-[4px] border border-rule-strong bg-ground text-xs font-semibold text-ink cursor-pointer"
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
