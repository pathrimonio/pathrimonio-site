import React, { useEffect, useMemo, useState } from 'react';
import { fetchFormaliaArchive, normalizeSessionWorkspace } from '../../../services/formaliaService';
import { syncFormaliaRegistry } from '../../../services/formaliaRegistryService';
import { findFormaliaFlowRepresentation, formaliaSessionName, importableFormaliaSessions } from '../../../lib/flows/formaliaImport';
import { Button } from '../../ui';

/**
 * Trae a Procesos y Flujos los lienzos que se mapearon en Formalia, para que el proyecto tenga un solo
 * lugar de procesos. Volver a importar un lienzo actualiza su proceso en vez de duplicarlo.
 */
export default function FormaliaImportPanel({ projectId, currentUser, flows, onImported, onOpenFlow, onNotify }) {
  const [sessions, setSessions] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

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
  const register = async (session) => {
    const result = await syncFormaliaRegistry({ ...session, project_id: projectId }, { author });
    if (result.status !== 'registered') return { ...result, ok: false };
    return { ...result, ok: result.flows.length > 0 };
  };
  const processOf = (result) => result.flows.find((f) => f.kind === 'business') || result.flows[0];
  const codesOf = (result) => result.flows.map((f) => f.code).join(' y ');

  const handleImport = async (session) => {
    const name = formaliaSessionName(session) || session.session_id;
    setBusy(true);
    const result = await register(session);
    setBusy(false);
    if (!result.ok) {
      onNotify?.(`"${name}" no se registró. ${result.error || 'Ya existe un proceso con ese nombre modelado a mano.'}`);
      return;
    }
    if (String(result.project_id) !== String(projectId)) {
      onNotify?.(`${codesOf(result)} ya estaba registrado en el proyecto ${result.project_id} y se actualizó allí.`);
      return;
    }
    onNotify?.(`${codesOf(result)} al día con el lienzo "${name}".`);
    onImported?.(processOf(result));
  };

  const handleImportPending = async () => {
    setBusy(true);
    let last = null;
    const failed = [];
    // De a uno: cada registro calcula su código a partir de los que ya existen.
    for (const session of pending) {
      const result = await register(session);
      if (result.ok) last = String(result.project_id) === String(projectId) ? processOf(result) : last;
      else failed.push(formaliaSessionName(session) || session.session_id);
    }
    setBusy(false);
    const done = pending.length - failed.length;
    onNotify?.(`${done} lienzo(s) de Formalia registrados.${failed.length ? ` No se registraron: ${failed.join(', ')}.` : ''}`);
    if (last) onImported?.(last);
  };

  const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

  return (
    <section className={`flex flex-col gap-2 text-caption ${pending.length > 0 ? 'order-first rounded-lg border border-rule-strong p-3 text-ink' : 'text-muted'}`} aria-label="Lienzos de Formalia">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {pending.length > 0
            ? plural(pending.length, '1 lienzo de Formalia sin registrar', 'lienzos de Formalia sin registrar')
            : plural(candidates.length, '1 lienzo de Formalia al día', 'lienzos de Formalia al día')}
        </span>
        <span className="flex items-center gap-3">
          {pending.length > 0 && (
            <Button variant="secondary" size="sm" onClick={handleImportPending} loading={busy}>
              Registrar
            </Button>
          )}
          <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="font-semibold text-ink-2 underline underline-offset-4 hover:text-ink max-sm:min-h-11">
            {expanded ? 'Ocultar' : 'Ver'}
          </button>
        </span>
      </div>
      {expanded && (
        <ul className="flex flex-col divide-y divide-rule">
          {candidates.map((s) => {
            const match = representations.get(s.session_id);
            const imported = Boolean(match?.exact);
            const represented = Boolean(match);
            return (
              <li key={s.session_id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 text-ink">
                  <span className="line-clamp-2">{formaliaSessionName(s) || s.session_id}</span>
                  <span className="text-muted">
                    {(s.process_graph?.steps || []).length} pasos
                    {represented && !imported && ` · ya en ${match.flow.code || match.flow.name}`}
                  </span>
                </span>
                {represented && !imported ? (
                  <button type="button" onClick={() => onOpenFlow?.(match.flow)} className="shrink-0 font-semibold text-ink-2 underline underline-offset-4 hover:text-ink">
                    Abrir
                  </button>
                ) : (
                  <button type="button" onClick={() => handleImport(s)} disabled={busy} className="shrink-0 font-semibold text-ink-2 underline underline-offset-4 hover:text-ink disabled:opacity-50">
                    {imported ? 'Actualizar' : 'Registrar'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
