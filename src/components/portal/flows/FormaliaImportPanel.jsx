import React, { useEffect, useMemo, useState } from 'react';
import { fetchFormaliaArchive, normalizeSessionWorkspace } from '../../../services/formaliaService';
import { findFormaliaFlowRepresentation, formaliaSessionName, formaliaSessionToFlow, importableFormaliaSessions } from '../../../lib/flows/formaliaImport';
import Icon from '../../ui/Icon';

/**
 * Trae a Procesos y Flujos los lienzos que se mapearon en Formalia, para que el proyecto tenga un solo
 * lugar de procesos. Volver a importar un lienzo actualiza su proceso en vez de duplicarlo.
 */
export default function FormaliaImportPanel({ projectId, currentUser, flows, actors, saveFlow, onImported, onOpenFlow, onNotify }) {
  const [sessions, setSessions] = useState([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchFormaliaArchive({ userId: currentUser?.id, userEmail: currentUser?.email, role: currentUser?.role })
      .then((list) => {
        if (!cancelled) setSessions((list || []).map(normalizeSessionWorkspace));
      })
      .catch(() => {
        if (!cancelled) setSessions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.email, currentUser?.role]);

  const candidates = useMemo(() => importableFormaliaSessions(sessions, projectId, currentUser), [sessions, projectId, currentUser]);
  const representations = useMemo(() => {
    const map = new Map();
    candidates.forEach((s) => map.set(s.session_id, findFormaliaFlowRepresentation(s, flows)));
    return map;
  }, [candidates, flows]);
  const pending = candidates.filter((s) => !representations.get(s.session_id));

  if (candidates.length === 0) return null;

  const author = currentUser?.email || currentUser?.name || null;
  const importOne = (session, currentFlows) => {
    const flow = formaliaSessionToFlow(session, { projectId, flows: currentFlows, actors, author });
    return flow ? saveFlow(flow) : null;
  };

  const handleImport = (session) => {
    const alreadyImported = Boolean(representations.get(session.session_id)?.exact);
    if (alreadyImported && !window.confirm('Se reemplazarán los pasos del proceso con los del lienzo de Formalia. ¿Continuar?')) return;
    const saved = importOne(session, flows);
    if (!saved) return;
    onNotify?.(`${saved.code} "${saved.name}" ${alreadyImported ? 'actualizado' : 'importado'} desde Formalia.`);
    onImported?.(saved);
  };

  const handleImportPending = () => {
    let current = flows;
    let last = null;
    pending.forEach((session) => {
      const saved = importOne(session, current);
      if (saved) {
        current = [...current, saved];
        last = saved;
      }
    });
    onNotify?.(`${pending.length} lienzo(s) de Formalia importados como procesos de negocio.`);
    if (last) onImported?.(last);
  };

  return (
    <div className="px-3 py-2.5 rounded-lg border border-primary/30 bg-primary/5 text-xs text-on-surface flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <Icon name="auto_awesome" className="text-[15px] align-middle mr-1 text-primary" />
          {pending.length > 0
            ? `${pending.length} lienzo(s) de Formalia aún no están en Procesos y Flujos.`
            : `Los ${candidates.length} lienzo(s) de Formalia ya están en Procesos y Flujos.`}
        </span>
        <div className="flex gap-2">
          {pending.length > 0 && (
            <button type="button" onClick={handleImportPending} className="px-2.5 py-1 rounded-lg bg-primary text-on-primary font-semibold cursor-pointer">
              Importar {pending.length > 1 ? 'todos' : ''}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="px-2.5 py-1 rounded-lg border border-outline-variant text-ink hover:border-primary cursor-pointer"
          >
            {expanded ? 'Ocultar' : 'Ver lienzos'}
          </button>
        </div>
      </div>
      {expanded && (
        <ul className="flex flex-col gap-1">
          {candidates.map((s) => {
            const match = representations.get(s.session_id);
            const imported = Boolean(match?.exact);
            const represented = Boolean(match);
            return (
              <li key={s.session_id} className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-surface-container">
                <span className="truncate text-ink">
                  {formaliaSessionName(s) || s.session_id}
                  <span className="text-on-surface-variant"> · {(s.process_graph?.steps || []).length} pasos</span>
                  {represented && !imported && (
                    <span className="text-primary"> · ya en {match.flow.code || match.flow.name}</span>
                  )}
                </span>
                {represented && !imported ? (
                  <button type="button" onClick={() => onOpenFlow?.(match.flow)} className="shrink-0 text-primary hover:underline cursor-pointer">
                    Abrir flujo
                  </button>
                ) : (
                  <button type="button" onClick={() => handleImport(s)} className="shrink-0 text-primary hover:underline cursor-pointer">
                    {imported ? 'Actualizar desde Formalia' : 'Importar'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
