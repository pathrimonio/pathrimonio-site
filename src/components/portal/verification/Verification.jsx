import React, { useState } from 'react';
import Icon from '../../ui/Icon';
import { findMerge } from '../../../lib/verification/workStatus';
import { formatDateTime as formatDate } from './formatDateTime';

const LEVEL_STYLES = {
  none: { icon: 'radio_button_unchecked', tone: 'bg-surface-container border-outline-variant text-on-surface-variant' },
  code: { icon: 'code', tone: 'bg-info/10 border-info/40 text-info' },
  tested: { icon: 'check_circle', tone: 'bg-info/10 border-info/40 text-info' },
  published: { icon: 'rocket_launch', tone: 'bg-ok/10 border-ok/40 text-ok' },
  confirmed: { icon: 'verified', tone: 'bg-ok/10 border-ok/40 text-ok' },
  notSubmitted: { icon: 'warning', tone: 'bg-warn/10 border-warn/40 text-warn' }
};

export function VerifiedBadge({ verification }) {
  if (!verification) return null;
  const { icon, tone } = LEVEL_STYLES[verification.notSubmitted ? 'notSubmitted' : verification.level] || LEVEL_STYLES.none;
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-mono ${tone}`}>
      <Icon name={icon} className="text-[13px] shrink-0" aria-hidden="true" />
      Comprobado: {verification.label}
    </span>
  );
}

/** Aviso único de la vista cuando no hay datos de GitHub: sin él, la falta de etiquetas no se entendería. */
export function VerificationNotice({ data }) {
  if (!data || data.status === 'ready') return null;
  return (
    <p role="status" className="flex items-start gap-2 rounded border border-outline-variant bg-surface-container px-3 py-2 text-xs font-inter text-on-surface-variant">
      <Icon name={data.status === 'inactive' ? 'info' : 'cloud_off'} className="text-[16px] shrink-0" />
      <span>{data.message}</span>
    </p>
  );
}

function EvidenceItem({ item, onUnlink }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await onUnlink(item.link.id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-col gap-0.5 text-xs font-inter text-ink min-w-0">
      <span className="break-words">
        {item.href ? (
          <a href={item.href} target="_blank" rel="noreferrer noopener" className="text-primary underline">
            {item.text}
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        ) : (
          item.text
        )}{' '}
        <span className="text-on-surface-variant">
          · {item.repository} · {formatDate(item.at)}
        </span>
      </span>
      {item.link && (
        <span className="flex flex-wrap items-center gap-x-2 text-on-surface-variant">
          <span>
            Enlazado a mano por {item.link.by} · {formatDate(item.link.at)}
          </span>
          {onUnlink && (
            <button type="button" disabled={busy} onClick={remove} aria-label={`Quitar el enlace a ${item.text}`} className="min-h-[44px] sm:min-h-0 underline hover:text-ink">
              Quitar enlace
            </button>
          )}
        </span>
      )}
      {error && (
        <span role="alert" className="text-error">
          {error}
        </span>
      )}
    </li>
  );
}

function ManualLinkForm({ task, data, onLink }) {
  const [value, setValue] = useState('');
  const [repositoryId, setRepositoryId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const repositories = data.repositories.filter((repository) => String(repository.project_id) === String(task.project_id));
  if (!repositories.length) return null;

  const submit = async (event) => {
    event.preventDefault();
    const found = findMerge(value, data, task.project_id, repositoryId || null);
    if (found.error) return setError(found.error);
    setSaving(true);
    setError('');
    try {
      await onLink(task.id, found.event.id);
      setValue('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const field = 'min-h-[44px] sm:min-h-0 min-w-0 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-xs font-inter text-ink focus:outline-none focus:border-primary/60';
  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5 border-t border-outline-variant pt-2.5">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 flex-1 basis-48 min-w-0">
          <span className="text-xs font-space font-medium text-on-surface-variant">Enlazar a mano: número de PR o commit</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="#12 o a1b2c3d" aria-invalid={Boolean(error)} className={field} />
        </label>
        {repositories.length > 1 && (
          <label className="flex flex-col gap-1 min-w-0 max-w-full">
            <span className="text-xs font-space font-medium text-on-surface-variant">Repositorio</span>
            <select value={repositoryId} onChange={(e) => setRepositoryId(e.target.value)} className={`${field} max-w-full`}>
              <option value="">Cualquiera</option>
              {repositories.map((repository) => (
                <option key={repository.id} value={repository.id}>
                  {repository.github_full_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="submit"
          disabled={saving || !value.trim()}
          className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-primary hover:text-ink disabled:opacity-60"
        >
          {saving ? 'Enlazando…' : 'Enlazar'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
    </form>
  );
}

function declaredDelivery(task) {
  const delivery = task?.result_details?.delivery;
  if (!delivery) return '';
  return [
    delivery.branch && `rama ${delivery.branch}`,
    delivery.commit && `commit ${delivery.commit}`,
    delivery.pull_request && `PR ${delivery.pull_request}`
  ]
    .filter(Boolean)
    .join(', ');
}

export function DifferenceLink({ difference, onOpen }) {
  if (!difference || !onOpen) return null;
  return (
    <button type="button" onClick={() => onOpen(difference.key)} className="self-start min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline">
      {difference.review ? 'Ver en Diferencias (por revisar)' : 'Ver la diferencia'}
    </button>
  );
}

export default function VerificationDetail({ declared, verification, task = null, data = null, onLink, onUnlink }) {
  if (!verification) return null;
  const delivery = declaredDelivery(task);
  return (
    <section aria-label="Declarado y comprobado" className="rounded border border-outline-variant bg-surface-container-low p-2.5 flex flex-col gap-2 min-w-0">
      <dl className="grid grid-cols-1 sm:grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs font-inter">
        <dt className="text-on-surface-variant">Declarado</dt>
        <dd className="text-ink">{declared}</dd>
        <dt className="text-on-surface-variant max-sm:mt-1">Comprobado</dt>
        <dd className="text-ink break-words min-w-0">
          <span className="font-semibold">{verification.label}.</span> {verification.reason}
          {verification.confirmedBy && ` La confirmó ${verification.confirmedBy}.`}
          {verification.summary && <span className="block">{verification.summary}.</span>}
          {verification.planNote && <span className="block text-warn">{verification.planNote}</span>}
        </dd>
        {delivery && (
          <>
            <dt className="text-on-surface-variant max-sm:mt-1">El agente dice</dt>
            <dd className="text-ink break-words min-w-0">Entregó {delivery}. Es lo que informa, sin comprobar.</dd>
          </>
        )}
      </dl>
      {verification.evidence.length > 0 && (
        <ul aria-label="Pruebas en GitHub" className="flex flex-col gap-1.5">
          {verification.evidence.map((item) => (
            <EvidenceItem key={item.key} item={item} onUnlink={onUnlink} />
          ))}
        </ul>
      )}
      {task && onLink && data?.linksAvailable && <ManualLinkForm task={task} data={data} onLink={onLink} />}
    </section>
  );
}
