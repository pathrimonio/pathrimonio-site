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
            className="p-5 rounded-lg border border-rule bg-card flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink">
                Nuevo Registro de Ruta
              </h3>
              <span className="text-xs font-mono text-ok">
                Hora sellada en servidor
              </span>
            </div>

            <input
              type="text"
              required
              value={logTitle}
              onChange={(e) => setLogTitle(e.target.value)}
              placeholder="Ej: Configuración de arqueo ciego en Caja"
              className="w-full rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
            />

            <textarea
              rows={3}
              value={logContent}
              onChange={(e) => setLogContent(e.target.value)}
              placeholder="Detalle de lo ejecutado, validación o aprendizaje del paso..."
              className="w-full rounded-[4px] bg-ground border border-rule px-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-ink-2 mb-1">
                  Duración (min)
                </label>
                <input
                  type="number"
                  min={0}
                  value={logDuration}
                  onChange={(e) => setLogDuration(e.target.value)}
                  className="w-full rounded-[4px] bg-ground border border-rule px-3 py-1.5 text-xs font-mono tabular-nums text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-ink-2 mb-1">
                  Avance (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={logProgress}
                  onChange={(e) => setLogProgress(e.target.value)}
                  className="w-full rounded-[4px] bg-ground border border-rule px-3 py-1.5 text-xs font-mono tabular-nums text-ink"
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

          <div className="p-5 rounded-lg border border-rule bg-card flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <Smartphone size={14} className="text-info" />
              <span>Puente con Pathway App</span>
            </div>
            <p className="text-xs text-ink-2 leading-relaxed">
              Importa tus metas completadas desde Pathway conservando sus marcas de tiempo originales sin duplicados.
            </p>
            <button
              type="button"
              disabled={syncBusy || !canSyncPathway}
              onClick={handlePathwaySync}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-rule-strong bg-ground text-xs font-semibold text-ink hover:border-info cursor-pointer disabled:opacity-50"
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
