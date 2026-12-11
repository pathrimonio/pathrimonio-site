import React, { useState } from 'react';
import { Plus, Smartphone } from 'lucide-react';
import { createManualPathLog, syncPathwayLogs } from '../../../services/pathcomService';
import PathTimeline from '../PathTimeline';

export default function TimelineTab({
  actor,
  logs,
  currentUser,
  canSyncPathway,
  onOpenPortal,
  onNotify,
  onDataChanged
}) {
  const [logTitle, setLogTitle] = useState('');
  const [logContent, setLogContent] = useState('');
  const [logDuration, setLogDuration] = useState(30);
  const [logProgress, setLogProgress] = useState(50);
  const [logBusy, setLogBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);

  const handleManualLogSubmit = async (e) => {
    e.preventDefault();
    if (!actor.authenticated) {
      onOpenPortal?.();
      return;
    }
    if (!logTitle.trim()) return;
    setLogBusy(true);
    try {
      const created = await createManualPathLog(
        {
          title: logTitle,
          content: logContent || logTitle,
          duration_minutes: Number(logDuration) || 0,
          progress_percent: Number(logProgress) || 0
        },
        currentUser
      );
      setLogTitle('');
      setLogContent('');
      onNotify?.(`Avance "${created.title}" sellado por el servidor.`);
      await onDataChanged?.();
    } catch (err) {
      onNotify?.(err?.message || 'Error al registrar avance.');
    } finally {
      setLogBusy(false);
    }
  };

  const handlePathwaySync = async () => {
    if (!actor.authenticated) {
      onOpenPortal?.();
      return;
    }
    setSyncBusy(true);
    try {
      const res = await syncPathwayLogs(currentUser);
      const count = res?.imported_logs?.length || 0;
      onNotify?.(
        count > 0
          ? `${count} hito(s) importado(s) desde Pathway con su hora original.`
          : 'Tus metas de Pathway ya estaban al día.'
      );
      await onDataChanged?.();
    } catch (err) {
      onNotify?.(err?.message || 'El puente con Pathway requiere perfil Socio o Técnico.');
    } finally {
      setSyncBusy(false);
    }
  };

  return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 flex flex-col gap-4">
          <form
            onSubmit={handleManualLogSubmit}
            className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Nuevo Registro de Ruta
              </h3>
              <span className="text-[10px] font-mono text-emerald-500">
                Hora sellada en servidor
              </span>
            </div>

            <input
              type="text"
              required
              value={logTitle}
              onChange={(e) => setLogTitle(e.target.value)}
              placeholder="Ej: Configuración de arqueo ciego en Caja"
              className="w-full rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />

            <textarea
              rows={3}
              value={logContent}
              onChange={(e) => setLogContent(e.target.value)}
              placeholder="Detalle de lo ejecutado, validación o aprendizaje del paso..."
              className="w-full rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-[var(--text-secondary)] mb-1">
                  Duración (min)
                </label>
                <input
                  type="number"
                  min={0}
                  value={logDuration}
                  onChange={(e) => setLogDuration(e.target.value)}
                  className="w-full rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-mono tabular-nums text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[var(--text-secondary)] mb-1">
                  Avance (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={logProgress}
                  onChange={(e) => setLogProgress(e.target.value)}
                  className="w-full rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-mono tabular-nums text-[var(--text-primary)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={logBusy}
              className="btn-accent inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Plus size={14} />
              <span>
                {actor.authenticated
                  ? logBusy
                    ? 'Registrando...'
                    : 'Registrar con hora verificada'
                  : 'Inicia sesión para registrar'}
              </span>
            </button>
          </form>

          <div className="p-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Smartphone size={14} className="text-sky-400" />
              <span>Puente con Pathway App</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Importa tus metas completadas desde Pathway conservando sus marcas de tiempo originales sin duplicados.
            </p>
            <button
              type="button"
              disabled={syncBusy || !canSyncPathway}
              onClick={handlePathwaySync}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-page)] text-xs font-semibold text-[var(--text-primary)] hover:border-sky-400 cursor-pointer disabled:opacity-50"
            >
              <span>
                {canSyncPathway
                  ? syncBusy
                    ? 'Sincronizando...'
                    : 'Importar hitos de Pathway'
                  : 'Disponible desde rol Socio / Equipo'}
              </span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7">
          <PathTimeline
            logs={logs}
            emptyText="Registra tu primer avance para iniciar tu línea de tiempo con fecha y hora exacta."
          />
        </div>
      </div>

  );
}
