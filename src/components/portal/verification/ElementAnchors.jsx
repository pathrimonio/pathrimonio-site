import React, { useEffect, useId, useRef, useState } from 'react';
import Icon from '../../ui/Icon';
import VerificationDetail, { VerificationNotice, VerifiedBadge } from './Verification';
import { ANCHOR_LIMIT, elementStatusLabel, elementVerification } from '../../../lib/verification/elements';
import { isValidSymbol, normalizePath, parseRuleSource } from '../../../lib/repository/anchors';
import { addElementAnchor, listProjectPaths, updateElementAnchor } from '../../../services/verificationService';

const field =
  'w-full min-h-[44px] sm:min-h-0 min-w-0 bg-surface-container-lowest border border-outline-variant rounded px-2.5 py-1.5 text-xs font-inter text-ink focus:outline-none focus:border-primary/60';
const button =
  'min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-primary hover:text-ink disabled:opacity-60';

function AnchorRow({ anchor, busy, onChange }) {
  return (
    <li className="rounded border border-outline-variant bg-surface-container px-2.5 py-2 flex flex-col gap-1 min-w-0">
      <div className="text-xs font-mono text-ink break-all">
        {anchor.href ? (
          <a href={anchor.href} target="_blank" rel="noreferrer noopener" className="text-primary underline">
            {anchor.file}
            <span className="sr-only"> (se abre en GitHub, en otra pestaña)</span>
          </a>
        ) : (
          anchor.file
        )}
      </div>
      <p className="text-xs font-inter text-on-surface-variant break-words">
        {anchor.repository} · {anchor.detail}
        {anchor.confirmed
          ? ` · La confirmó ${anchor.confirmed_by_name || 'el equipo'}`
          : ` · La propuso ${anchor.proposed_by_name || 'un agente'}`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {!anchor.confirmed && (
          <>
            <span className="px-1.5 py-0.5 rounded border border-warn/40 bg-warn/10 text-warn text-xs font-mono">Propuesta, sin confirmar</span>
            <button type="button" disabled={busy} onClick={() => onChange(anchor, 'confirm')} className={button} aria-label={`Confirmar el ancla ${anchor.file}`}>
              Confirmar
            </button>
          </>
        )}
        <button type="button" disabled={busy} onClick={() => onChange(anchor, 'remove')} className={button} aria-label={`Quitar el ancla ${anchor.file}`}>
          Quitar
        </button>
      </div>
    </li>
  );
}

function AnchorForm({ type, item, data, onAdded }) {
  const repositories = data.repositories.filter((repo) => repo.active && String(repo.project_id) === String(item.project_id));
  const source = type === 'rule' ? parseRuleSource(item.source) : null;
  const [repositoryId, setRepositoryId] = useState('');
  const [path, setPath] = useState('');
  const [symbol, setSymbol] = useState('');
  const [paths, setPaths] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const listId = useId();

  useEffect(() => {
    let active = true;
    listProjectPaths(item.project_id)
      .then((next) => active && setPaths(next))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [item.project_id]);

  if (!repositories.length) {
    return <p className="text-xs font-inter text-on-surface-variant">Este proyecto no tiene un repositorio registrado: no se puede anclar.</p>;
  }
  const repository = repositoryId || (repositories.length === 1 ? repositories[0].id : '');

  const submit = async () => {
    const file = normalizePath(path);
    if (!repository) return setError('Elige el repositorio.');
    if (!file) return setError('Escribe la ruta relativa al repositorio, sin «..».');
    if (symbol.trim() && !isValidSymbol(symbol.trim())) return setError('La función solo admite letras, números, «_», «$» y «.».');
    setSaving(true);
    setError('');
    try {
      await addElementAnchor({
        project_id: item.project_id,
        item_type: type,
        item_id: String(item.id),
        repository_id: repository,
        path: file,
        symbol: symbol.trim() || null
      });
      setPath('');
      setSymbol('');
      await onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  // Sin <form>: el editor vive dentro de modales que ya tienen el suyo.
  const onEnter = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    submit();
  };

  return (
    <div role="group" aria-label="Nueva ancla" className="flex flex-col gap-2 min-w-0">
      {source && (
        <button
          type="button"
          onClick={() => {
            setPath(source.path);
            setSymbol(source.symbol);
          }}
          className={`${button} self-start break-all text-left`}
        >
          Usar el origen de la regla: {item.source}
        </button>
      )}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]">
        {repositories.length > 1 && (
          <label className="flex flex-col gap-1 min-w-0 sm:col-span-3">
            <span className="text-xs font-space text-on-surface-variant">Repositorio</span>
            <select value={repository} onChange={(e) => setRepositoryId(e.target.value)} className={field}>
              <option value="">Elige un repositorio</option>
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.github_full_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 min-w-0 sm:col-span-2">
          <span className="text-xs font-space text-on-surface-variant">Archivo (ruta en el repositorio)</span>
          <input value={path} onChange={(e) => setPath(e.target.value)} onKeyDown={onEnter} list={listId} placeholder="src/modulo/archivo.js" className={field} />
          <datalist id={listId}>
            {paths.map((entry) => (
              <option key={entry} value={entry} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-xs font-space text-on-surface-variant">Función (opcional)</span>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} onKeyDown={onEnter} className={field} />
        </label>
      </div>
      <button type="button" onClick={submit} disabled={saving || !path.trim()} className={`${button} self-start`}>
        {saving ? 'Guardando…' : 'Anclar y confirmar'}
      </button>
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * «Declarado» y «Comprobado» de una historia, proceso, regla o tabla, con sus anclas. `data` lo carga la vista
 * una sola vez y `onChanged` la vuelve a leer.
 */
export default function ElementAnchors({ type, item, data, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const messageRef = useRef(null);
  if (!data) return null;
  if (data.status !== 'ready') return <VerificationNotice data={data} />;
  if (!data.anchorsAvailable) {
    return (
      <p role="status" className="rounded border border-outline-variant bg-surface-container px-3 py-2 text-xs font-inter text-on-surface-variant">
        Las anclas aún no están disponibles: falta aplicar la migración de anclas.
      </p>
    );
  }
  const verification = elementVerification(type, item, data);

  const change = async (anchor, action) => {
    setBusy(true);
    setError('');
    try {
      await updateElementAnchor(anchor.id, action);
      await onChanged();
      // El botón pulsado desaparece: el foco pasa al aviso y no al principio de la página.
      setMessage(`Ancla ${action === 'remove' ? 'quitada' : 'confirmada'}: ${anchor.file}.`);
      setTimeout(() => messageRef.current?.focus(), 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 min-w-0">
      <p ref={messageRef} tabIndex={-1} role="status" className={message ? 'text-xs font-inter text-ok break-words' : 'sr-only'}>
        {message}
      </p>
      <VerificationDetail declared={elementStatusLabel(type, item.status)} verification={verification} />
      <p className="flex items-start gap-1.5 text-xs font-inter text-on-surface-variant">
        <Icon name="info" className="text-[14px] shrink-0" />
        {ANCHOR_LIMIT}
      </p>
      {verification.anchors.length > 0 && (
        <ul aria-label="Anclas" className="flex flex-col gap-1.5">
          {verification.anchors.map((anchor) => (
            <AnchorRow key={anchor.id} anchor={anchor} busy={busy} onChange={change} />
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-xs font-inter text-error">
          {error}
        </p>
      )}
      <AnchorForm type={type} item={item} data={data} onAdded={onChanged} />
    </div>
  );
}

export function ElementBadge({ type, item, data }) {
  return <VerifiedBadge verification={data ? elementVerification(type, item, data) : null} />;
}
