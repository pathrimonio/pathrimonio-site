import React, { useId, useRef, useState } from 'react';
import Icon from '../../ui/Icon';
import { fieldClass, quietButton } from './DifferenceActions';
import { formatDateTime } from '../verification/formatDateTime';
import { DEPLOY_SIGNALS, emptyRepository, repositoryForm, validateRepository } from '../../../lib/repository/config';
import { isRecent } from '../../../lib/verification/workStatus';
import { STALE_AFTER_DAYS } from '../../../lib/verification/verifiedLevel';
import { saveRepository } from '../../../services/verificationService';

function Field({ label, hint, error, children }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="text-xs font-space font-medium text-on-surface-variant">
        {label}
      </label>
      {React.cloneElement(children, { id, 'aria-invalid': Boolean(error), 'aria-describedby': `${id}-hint`, className: fieldClass })}
      <span id={`${id}-hint`} className={`text-xs font-inter ${error ? 'text-error' : 'text-on-surface-variant'}`}>
        {error || hint}
      </span>
    </div>
  );
}

function RepositoryForm({ repository, projectId, projects, onClose, onSaved }) {
  const [form, setForm] = useState(() => (repository ? repositoryForm(repository) : emptyRepository(projectId)));
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  const title = repository ? `Editar ${repository.github_full_name}` : 'Registrar un repositorio';

  const submit = async (event) => {
    event.preventDefault();
    const { value, errors: found } = validateRepository(form);
    setErrors(found);
    setFailure('');
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await saveRepository(repository?.id ?? null, value);
      await onSaved(value);
    } catch (err) {
      setFailure(err.message);
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      aria-label={title}
      className="rounded-lg border border-outline-variant bg-surface-container p-3 grid gap-3 sm:grid-cols-2 min-w-0"
    >
      <h3 className="text-xs font-space font-semibold text-ink sm:col-span-2 break-words">{title}</h3>
      <Field label="Proyecto" error={errors.project_id}>
        {/* Cambiarlo de proyecto dejaría sus anclas apuntando al anterior. */}
        <select value={form.project_id} onChange={set('project_id')} disabled={Boolean(repository)} autoFocus={!repository}>
          <option value="">Elige un proyecto</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.shortName || project.name || project.id}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Repositorio" hint="organizacion/nombre" error={errors.github_full_name}>
        <input value={form.github_full_name} onChange={set('github_full_name')} autoFocus={Boolean(repository)} />
      </Field>
      <Field label="Rama principal" error={errors.default_branch}>
        <input value={form.default_branch} onChange={set('default_branch')} />
      </Field>
      <Field label="Raíz en el portal (opcional)" hint="Nombre de la raíz del árbol de archivos">
        <input value={form.root_name} onChange={set('root_name')} />
      </Field>
      <Field label="Flujos de CI" hint="Un nombre por línea, exacto. Vacío: nada cuenta como probado.">
        <textarea rows={3} value={form.ci_workflows} onChange={set('ci_workflows')} />
      </Field>
      <div className="flex flex-col gap-2 text-xs font-inter text-ink">
        <label className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
          <input type="checkbox" checked={form.deploys} onChange={set('deploys')} />
          Se publica en producción
        </label>
        <label className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
          <input type="checkbox" checked={form.active} onChange={set('active')} />
          Activo (desactívalo en vez de borrarlo)
        </label>
      </div>
      {form.deploys && (
        <>
          <Field label="Cómo se reconoce la publicación" error={errors.deploy_signal}>
            <select value={form.deploy_signal} onChange={set('deploy_signal')}>
              {Object.entries(DEPLOY_SIGNALS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {form.deploy_signal === 'deployment_status' && (
            <Field label="Entornos de producción" hint="Uno por línea, como los llama GitHub" error={errors.deploy_environments}>
              <textarea rows={2} value={form.deploy_environments} onChange={set('deploy_environments')} />
            </Field>
          )}
          {form.deploy_signal === 'workflow_run' && (
            <Field label="Flujos que publican" hint="Un nombre por línea, exacto" error={errors.deploy_workflows}>
              <textarea rows={2} value={form.deploy_workflows} onChange={set('deploy_workflows')} />
            </Field>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button type="submit" disabled={saving} className={quietButton}>
          {saving ? 'Guardando…' : 'Guardar repositorio'}
        </button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancelar
        </button>
      </div>
      {failure && (
        <p role="alert" className="text-xs font-inter text-error sm:col-span-2">
          {failure}
        </p>
      )}
    </form>
  );
}

export default function RepositoryStatus({ repositories, projects, projectId, projectLabel, now, canManage, onSaved }) {
  const [editing, setEditing] = useState(null);
  const triggers = useRef({});
  const close = () => {
    const key = editing;
    setEditing(null);
    setTimeout(() => triggers.current[key]?.focus(), 0);
  };
  const trigger = (key) => (node) => {
    triggers.current[key] = node;
  };

  return (
    <section aria-labelledby="differences-repos" className="flex flex-col gap-2">
      <h2 id="differences-repos" className="text-sm font-space font-semibold text-ink">
        Repositorios
      </h2>
      {repositories.length === 0 ? (
        <p className="text-xs font-inter text-on-surface-variant">No hay repositorios registrados.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {repositories.map((repository) => (
            <li key={repository.id} className="rounded border border-outline-variant bg-surface-container-low px-3 py-2 flex flex-col gap-0.5 min-w-0">
              <span className="text-xs font-space font-semibold text-ink break-words">{repository.github_full_name}</span>
              <span className="text-xs font-inter text-on-surface-variant">
                {projectLabel(repository.project_id)} · {repository.last_signal_at ? `Última señal: ${formatDateTime(repository.last_signal_at)}` : 'Sin ninguna señal'}
              </span>
              {!repository.active && <span className="text-xs font-inter text-on-surface-variant">Inactivo</span>}
              {repository.active && !isRecent(repository, now) && (
                <span className="inline-flex items-center gap-1 text-xs font-inter text-warn">
                  <Icon name="warning" className="text-[13px]" />
                  Más de {STALE_AFTER_DAYS} días sin señal
                </span>
              )}
              {canManage && (
                <button
                  type="button"
                  ref={trigger(repository.id)}
                  onClick={() => setEditing(repository.id)}
                  aria-label={`Editar ${repository.github_full_name}`}
                  className="self-start min-h-[44px] sm:min-h-0 text-xs font-space text-primary underline"
                >
                  Editar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && editing === null && (
        <button type="button" ref={trigger('new')} onClick={() => setEditing('new')} className={`${quietButton} self-start`}>
          Registrar repositorio
        </button>
      )}
      {canManage && editing !== null && (
        <RepositoryForm
          key={editing}
          repository={repositories.find((repo) => repo.id === editing) || null}
          projectId={projectId}
          projects={projects}
          onClose={close}
          onSaved={async (value) => {
            await onSaved(value);
            close();
          }}
        />
      )}
    </section>
  );
}
