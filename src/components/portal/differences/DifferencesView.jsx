import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../ui/Icon';
import SectionInfoPopover from '../SectionInfoPopover';
import NarrationBrief from '../narration/NarrationBrief';
import { VerificationNotice } from '../verification/Verification';
import ElementAnchors from '../verification/ElementAnchors';
import { formatDateTime } from '../verification/formatDateTime';
import useDifferences from './useDifferences';
import DifferenceActions, { fieldClass, quietButton } from './DifferenceActions';
import {
  DIFFERENCE_KINDS,
  countDifferences,
  decisionPayload,
  findDifferences,
  unplannedDifference
} from '../../../lib/verification/differences';
import { differencesNarration } from '../../../lib/verification/differenceNarration';
import { isRecent } from '../../../lib/verification/workStatus';
import { STALE_AFTER_DAYS } from '../../../lib/verification/verifiedLevel';
import { ELEMENT_TYPES } from '../../../lib/verification/elements';
import { auditManualLink, resolveDifference } from '../../../services/differenceService';
import { linkTaskEvent } from '../../../services/verificationService';

const UNPLANNED_PAGE = 20;
const ITEM_LABELS = { task: 'Tarea', plan: 'Plan', ...Object.fromEntries(Object.entries(ELEMENT_TYPES).map(([type, config]) => [type, config.label])) };

const findElement = (inputs, type, id) => inputs.elements?.[type]?.find((item) => item.id === id);

function AnchorToggle({ type, item, data, onChanged, label }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${item.title}`}
        onClick={() => setOpen(!open)}
        className="self-start min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline"
      >
        {label}
      </button>
      {open && <ElementAnchors type={type} item={item} data={data} onChanged={onChanged} />}
    </div>
  );
}

function GapGroup({ group, data, projectLabel, onChanged }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(UNPLANNED_PAGE);
  const config = ELEMENT_TYPES[group.type];
  const count = group.items.length;
  return (
    <li className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 flex flex-col gap-2 min-w-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-[44px] sm:min-h-0 flex items-start gap-1.5 text-left min-w-0">
        <Icon name={open ? 'expand_less' : 'expand_more'} className="text-[16px] shrink-0 text-on-surface-variant" />
        <span className="text-xs font-inter text-ink break-words min-w-0">
          <span className="font-space font-semibold">
            {projectLabel(group.projectId)} · {count} {count === 1 ? config.label.toLowerCase() : config.plural} sin ancla
          </span>
          {group.proposed > 0 && <span className="text-warn"> ({group.proposed} con propuesta sin confirmar)</span>}
        </span>
      </button>
      {open && (
        <>
          <ul className="flex flex-col gap-2">
            {group.items.slice(0, shown).map((item) => (
              <li key={item.id} className="border-t border-outline-variant pt-2 flex flex-col gap-1 min-w-0">
                <span className="text-xs font-inter text-ink break-words">{item.title}</span>
                <AnchorToggle type={group.type} item={item} data={data} onChanged={onChanged} label={item.proposed ? 'Revisar propuesta' : 'Anclar'} />
              </li>
            ))}
          </ul>
          {count > shown && (
            <button type="button" onClick={() => setShown(shown + UNPLANNED_PAGE)} className={`${quietButton} self-start`}>
              Mostrar más ({count - shown})
            </button>
          )}
        </>
      )}
    </li>
  );
}

function ProofList({ entries }) {
  if (!entries.length) return <p className="text-xs font-inter text-on-surface-variant">Sin prueba enlazable en GitHub.</p>;
  return (
    <ul aria-label="Pruebas en GitHub" className="flex flex-col gap-1">
      {entries.map((entry) => (
        <li key={entry.key} className="text-xs font-inter text-ink break-words">
          {entry.href ? (
            <a href={entry.href} target="_blank" rel="noreferrer noopener" className="text-primary underline">
              {entry.text}
              <span className="sr-only"> (se abre en otra pestaña)</span>
            </a>
          ) : (
            entry.text
          )}{' '}
          <span className="text-on-surface-variant">
            · {entry.repository}
            {entry.at ? ` · ${formatDateTime(entry.at)}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DifferenceCard({ difference, projectLabel, canDecide, focused, onSubmit, onOpenPlan, onOpenFlow, element, data, onChanged }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!focused) return;
    ref.current?.scrollIntoView({ block: 'start' });
    ref.current?.focus();
  }, [focused]);

  const actions = [
    difference.proposal && 'accepted',
    difference.choices.length > 0 && 'corrected',
    'justified'
  ].filter(Boolean);

  return (
    <li
      ref={ref}
      tabIndex={-1}
      className={`rounded-lg border p-3 flex flex-col gap-2 min-w-0 scroll-mt-20 ${
        difference.review ? 'border-outline-variant bg-surface-container-low' : 'border-warn/40 bg-surface-container-lowest'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-mono ${
            difference.review ? 'border-outline-variant text-on-surface-variant' : 'border-warn/40 bg-warn/10 text-warn'
          }`}
        >
          <Icon name={difference.review ? 'rate_review' : 'warning'} className="text-[13px]" />
          {DIFFERENCE_KINDS[difference.kind]}
        </span>
        <h3 className="text-xs font-space font-semibold text-ink break-words min-w-0">{difference.title}</h3>
      </div>
      <p className="text-xs font-mono text-on-surface-variant break-words">
        {ITEM_LABELS[difference.itemType]} {difference.itemId} · {projectLabel(difference.projectId)}
      </p>
      <p className="text-xs font-inter text-ink">{difference.sentence}</p>
      <ProofList entries={difference.evidence} />
      {difference.itemType === 'plan' && onOpenPlan && (
        <button type="button" onClick={() => onOpenPlan(difference.itemId)} className="self-start min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline">
          Abrir el plan
        </button>
      )}
      {element && <AnchorToggle type={difference.itemType} item={element} data={data} onChanged={onChanged} label="Ver anclas" />}
      {difference.itemType === 'flow' && onOpenFlow && (
        <button type="button" onClick={() => onOpenFlow(difference.itemId)} className="self-start min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline">
          Abrir en Procesos
        </button>
      )}
      {canDecide && <DifferenceActions difference={difference} actions={actions} onSubmit={(values) => onSubmit(difference, values)} />}
    </li>
  );
}

function UnplannedGroup({ group, tasks, projectLabel, canDecide, canLink, onSubmit }) {
  const [shown, setShown] = useState(UNPLANNED_PAGE);
  const historical = group.changes.filter((change) => change.historical).length;
  const projectTasks = useMemo(() => tasks.filter((task) => task.project_id === group.projectId), [tasks, group.projectId]);
  const actions = [canLink && 'link', canDecide && 'justified'].filter(Boolean);

  return (
    <li className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 flex flex-col gap-2 min-w-0">
      <h3 className="text-xs font-space font-semibold text-ink break-words">
        {group.repository} · {group.changes.length} sin plan
        <span className="font-inter font-normal text-on-surface-variant">
          {' '}
          ({projectLabel(group.projectId)}
          {historical > 0 ? `, ${historical} de la carga histórica` : ''})
        </span>
      </h3>
      <ul className="flex flex-col gap-3">
        {group.changes.slice(0, shown).map((change) => (
          <li key={change.id} className="flex flex-col gap-1.5 border-t border-outline-variant pt-2 min-w-0">
            <ProofList entries={[change]} />
            {change.historical && (
              <span className="self-start px-1.5 py-0.5 rounded border border-outline-variant text-xs font-mono text-on-surface-variant">Histórico</span>
            )}
            {actions.length > 0 && (
              <DifferenceActions
                difference={unplannedDifference(group, change)}
                actions={actions}
                tasks={projectTasks}
                onSubmit={(values) => onSubmit(unplannedDifference(group, change), values)}
              />
            )}
          </li>
        ))}
      </ul>
      {group.changes.length > shown && (
        <button type="button" onClick={() => setShown(shown + UNPLANNED_PAGE)} className={`${quietButton} self-start`}>
          Mostrar más ({group.changes.length - shown})
        </button>
      )}
    </li>
  );
}

function RepositoryStatus({ repositories, projectLabel, now }) {
  return (
    <section aria-labelledby="differences-repos" className="flex flex-col gap-2">
      <h2 id="differences-repos" className="text-sm font-space font-semibold text-ink">
        Repositorios
      </h2>
      {repositories.length === 0 ? (
        <p className="text-xs font-inter text-on-surface-variant">No hay repositorios registrados.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {repositories.map((repository) => {
            const silent = !isRecent(repository, now);
            return (
              <li key={repository.id} className="rounded border border-outline-variant bg-surface-container-low px-3 py-2 flex flex-col gap-0.5 min-w-0">
                <span className="text-xs font-space font-semibold text-ink break-words">{repository.github_full_name}</span>
                <span className="text-xs font-inter text-on-surface-variant">
                  {projectLabel(repository.project_id)} · {repository.last_signal_at ? `Última señal: ${formatDateTime(repository.last_signal_at)}` : 'Sin ninguna señal'}
                </span>
                {!repository.active && <span className="text-xs font-inter text-on-surface-variant">Inactivo</span>}
                {silent && (
                  <span className="inline-flex items-center gap-1 text-xs font-inter text-warn">
                    <Icon name="warning" className="text-[13px]" />
                    Más de {STALE_AFTER_DAYS} días sin señal
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function DifferencesView({
  activeProject,
  activeProjectId,
  projects = [],
  currentUser,
  isStaff = false,
  focusKey = null,
  onFocusHandled,
  onOpenPlan,
  onOpenFlow,
  onCountChange,
  onNotify
}) {
  const scopeId = activeProjectId || 'all';
  const { inputs, error, reload } = useDifferences(scopeId, { enabled: isStaff });
  const [projectFilter, setProjectFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [message, setMessage] = useState('');
  const statusRef = useRef(null);
  const now = useMemo(() => Date.now(), [inputs]);
  const result = useMemo(() => (inputs ? findDifferences({ ...inputs, now }) : null), [inputs, now]);

  useEffect(() => {
    if (result) onCountChange?.(countDifferences(result));
  }, [result, onCountChange]);
  useEffect(() => {
    if (focusKey && result) onFocusHandled?.();
  }, [focusKey, result, onFocusHandled]);
  const [focused, setFocused] = useState(focusKey);
  useEffect(() => {
    if (focusKey) setFocused(focusKey);
  }, [focusKey]);

  const projectLabel = (id) => {
    const p = projects.find((x) => String(x.id) === String(id));
    return p?.shortName || p?.name || id;
  };

  const data = inputs?.data;
  const canDecide = data?.decisionsAvailable === true;
  const inProject = (entry) => projectFilter === 'all' || String(entry.projectId ?? entry.project_id) === projectFilter;
  const items = (result?.items || []).filter((item) => inProject(item) && (typeFilter === 'all' || item.kind === typeFilter));
  const unplanned = (result?.unplanned || []).filter((group) => inProject(group) && ['all', 'unplanned_merge'].includes(typeFilter));
  const unverifiable = (result?.unverifiable || []).filter(inProject);
  const gaps = typeFilter === 'all' ? (result?.gaps || []).filter(inProject) : [];
  const projectIds = result
    ? [...new Set([...result.items, ...result.unplanned, ...result.unverifiable, ...result.gaps].map((entry) => String(entry.projectId)))]
    : [];
  const kinds = result ? [...new Set([...result.items.map((item) => item.kind), ...(result.unplanned.length ? ['unplanned_merge'] : [])])] : [];

  const submit = async (difference, { action, status, reason, taskId }) => {
    if (action === 'link') {
      const eventId = Number(difference.itemId);
      await linkTaskEvent(taskId, eventId);
      await auditManualLink(currentUser, difference.projectId, taskId, eventId);
      setMessage(`Cambio enlazado con ${taskId}.`);
    } else {
      try {
        await resolveDifference(difference, decisionPayload(difference, action, { status, reason }), currentUser);
      } catch (err) {
        // Si el estado cambió mientras se miraba, se recarga para mostrar el actual.
        if (/cambió desde que se mostró/.test(err.message)) {
          onNotify?.(err.message, 7000);
          await reload();
        }
        throw err;
      }
      setMessage(`Decisión guardada: ${difference.title}.`);
    }
    await reload();
    statusRef.current?.focus();
  };

  return (
    <div className="w-full flex flex-col">
      <section className="w-full bg-surface-container-lowest border-b border-outline-variant px-3 sm:px-4 lg:px-5 py-4">
        <div className="flex items-center gap-x-3.5 min-w-0">
          <div className="w-10 h-10 rounded-[4px] bg-raised border border-rule flex items-center justify-center text-ink-2 shrink-0">
            <Icon name="difference" className="text-[22px]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-x-2 flex-wrap">
              <h1 className="text-h2 text-ink break-words">
                Diferencias · {scopeId === 'all' ? 'Todos los Proyectos' : activeProject?.shortName || activeProject?.name || scopeId}
              </h1>
              <SectionInfoPopover
                title="Diferencias"
                description="Cada choque entre el estado declarado y lo que demuestra GitHub. Una persona lo acepta, lo corrige o lo justifica, y queda quién, cuándo y con qué prueba. Las diferencias se calculan cada vez; solo se guardan las decisiones."
              />
            </div>
            <p className="font-inter text-xs text-on-surface-variant mt-0.5">Lo declarado frente a lo comprobado en GitHub.</p>
          </div>
        </div>
      </section>

      <div className="w-full px-3 sm:px-4 lg:px-5 py-4 sm:py-5 flex flex-col gap-4 min-w-0">
        <p ref={statusRef} tabIndex={-1} role="status" className={message ? 'text-xs font-inter text-ok' : 'sr-only'}>
          {message}
        </p>
        {error && (
          <div role="alert" className="rounded border border-error/40 bg-error/5 px-3 py-2 text-xs font-inter text-error flex flex-wrap items-center gap-2">
            <span>No se pudo comprobar: {error}</span>
            <button type="button" onClick={reload} className={quietButton}>
              Reintentar
            </button>
          </div>
        )}
        <VerificationNotice data={data} />
        {data && data.status !== 'ready' && (
          <div className="rounded-lg border border-dashed border-outline-variant p-6 text-center flex flex-col items-center gap-2">
            <p className="text-xs font-inter text-ink font-semibold">No se pudo comprobar</p>
            <button type="button" onClick={reload} className={quietButton}>
              Reintentar
            </button>
          </div>
        )}
        {!inputs && !error && <p className="text-xs font-inter text-on-surface-variant">Comprobando…</p>}

        {result && (
          <>
            {!canDecide && (
              <p role="status" className="rounded border border-warn/40 bg-warn/5 px-3 py-2 text-xs font-inter text-ink">
                Se pueden ver las diferencias, pero aún no guardar decisiones: falta aplicar la migración de decisiones.
              </p>
            )}
            <NarrationBrief narration={differencesNarration(result, projectLabel)} groupLabel="Narración de las diferencias" />

            <div className="flex flex-wrap gap-2">
              <label className="flex flex-col gap-1 min-w-0 flex-1 sm:flex-none sm:w-64">
                <span className="text-xs font-space font-medium text-on-surface-variant">Proyecto</span>
                <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={fieldClass}>
                  <option value="all">Todos</option>
                  {projectIds.map((id) => (
                    <option key={id} value={id}>
                      {projectLabel(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 min-w-0 flex-1 sm:flex-none sm:w-64">
                <span className="text-xs font-space font-medium text-on-surface-variant">Tipo</span>
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={fieldClass}>
                  <option value="all">Todos</option>
                  {kinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {DIFFERENCE_KINDS[kind]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {unverifiable.length > 0 && (
              <section aria-labelledby="differences-blind" className="rounded border border-warn/40 bg-warn/5 px-3 py-2 flex flex-col gap-1">
                <h2 id="differences-blind" className="text-xs font-space font-semibold text-ink">
                  No se pudo comprobar
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {unverifiable.map((entry) => (
                    <li key={entry.projectId} className="text-xs font-inter text-ink break-words">
                      {projectLabel(entry.projectId)}: {entry.reason}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {items.length === 0 && unplanned.length === 0 ? (
              <div className="rounded-lg border border-dashed border-outline-variant p-6 text-center flex flex-col items-center gap-2">
                <Icon name="check_circle" className="text-[28px] text-on-surface-variant" />
                <p className="text-xs font-inter text-ink">
                  {typeFilter !== 'all'
                    ? 'No hay diferencias con este filtro.'
                    : unverifiable.length
                      ? 'No se encontraron diferencias en lo que se pudo comprobar.'
                      : 'No hay diferencias.'}
                </p>
              </div>
            ) : (
              <>
                {items.length > 0 && (
                  <ul aria-label="Diferencias" className="flex flex-col gap-3">
                    {items.map((item) => (
                      <DifferenceCard
                        key={item.key}
                        difference={item}
                        projectLabel={projectLabel}
                        canDecide={canDecide}
                        focused={focused === item.key}
                        onSubmit={submit}
                        onOpenPlan={onOpenPlan}
                        onOpenFlow={onOpenFlow}
                        element={findElement(inputs, item.itemType, item.itemId)}
                        data={data}
                        onChanged={reload}
                      />
                    ))}
                  </ul>
                )}
                {unplanned.length > 0 && (
                  <section aria-labelledby="differences-unplanned" className="flex flex-col gap-2">
                    <h2 id="differences-unplanned" className="text-sm font-space font-semibold text-ink">
                      PR sin plan
                    </h2>
                    <ul className="flex flex-col gap-3">
                      {unplanned.map((group) => (
                        <UnplannedGroup
                          key={group.repositoryId}
                          group={group}
                          tasks={inputs.tasks}
                          projectLabel={projectLabel}
                          canDecide={canDecide}
                          canLink={data.linksAvailable}
                          onSubmit={submit}
                        />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
            {gaps.length > 0 && (
              <section aria-labelledby="differences-gaps" className="flex flex-col gap-2">
                <h2 id="differences-gaps" className="text-sm font-space font-semibold text-ink">
                  Sin prueba
                </h2>
                <p className="text-xs font-inter text-on-surface-variant">
                  Declarados como hechos sin ningún ancla confirmada. No cuentan como diferencias.
                </p>
                <ul className="flex flex-col gap-2">
                  {gaps.map((group) => (
                    <GapGroup key={group.key} group={group} data={data} projectLabel={projectLabel} onChanged={reload} />
                  ))}
                </ul>
              </section>
            )}
            {!data.anchorsAvailable && (
              <p role="status" className="text-xs font-inter text-on-surface-variant">
                Historias, procesos, reglas y tablas no se comparan todavía: falta aplicar la migración de anclas.
              </p>
            )}
            {result.justified > 0 && (
              <p className="text-xs font-inter text-on-surface-variant">
                {result.justified === 1 ? '1 diferencia justificada no se muestra.' : `${result.justified} diferencias justificadas no se muestran.`} Vuelven a avisar si aparece un hecho nuevo.
              </p>
            )}
            <RepositoryStatus repositories={data.repositories.filter(inProject)} projectLabel={projectLabel} now={now} />
          </>
        )}
      </div>
    </div>
  );
}
