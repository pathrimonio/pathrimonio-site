// Lo que se puede registrar de un repositorio desde el portal. Refleja las comprobaciones de la base.
export const DEPLOY_SIGNALS = {
  deployment_status: 'GitHub Deployments (Vercel y similares)',
  workflow_run: 'Un flujo de Actions que publica',
  none: 'No se puede reconocer'
};

const FULL_NAME = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

const toList = (value) =>
  [...new Set((Array.isArray(value) ? value : String(value ?? '').split(/[\n,]/)).map((entry) => entry.trim()).filter(Boolean))];

export const emptyRepository = (projectId = '') => ({
  project_id: projectId,
  github_full_name: '',
  default_branch: 'main',
  root_name: '',
  deploys: true,
  ci_workflows: '',
  deploy_signal: 'deployment_status',
  deploy_environments: 'production',
  deploy_workflows: '',
  active: true
});

export const repositoryForm = (repo) => ({
  ...emptyRepository(),
  ...repo,
  root_name: repo.root_name || '',
  ci_workflows: (repo.ci_workflows || []).join('\n'),
  deploy_environments: (repo.deploy_environments || []).join('\n'),
  deploy_workflows: (repo.deploy_workflows || []).join('\n')
});

/** Devuelve la fila a guardar y los errores por campo. */
export function validateRepository(form) {
  const deploys = Boolean(form.deploys);
  const value = {
    project_id: String(form.project_id || '').trim(),
    github_full_name: String(form.github_full_name || '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, ''),
    default_branch: String(form.default_branch || '').trim(),
    root_name: String(form.root_name || '').trim() || null,
    deploys,
    ci_workflows: toList(form.ci_workflows),
    deploy_signal: deploys ? form.deploy_signal : 'none',
    deploy_environments: toList(form.deploy_environments),
    deploy_workflows: toList(form.deploy_workflows),
    active: Boolean(form.active)
  };
  const errors = {};
  if (!value.project_id || value.project_id === 'all') errors.project_id = 'Elige un proyecto.';
  if (!FULL_NAME.test(value.github_full_name)) errors.github_full_name = 'Escribe «organizacion/nombre».';
  if (!value.default_branch || /\s/.test(value.default_branch)) errors.default_branch = 'Escribe el nombre de la rama principal, sin espacios.';
  if (!Object.hasOwn(DEPLOY_SIGNALS, value.deploy_signal)) errors.deploy_signal = 'Elige cómo se reconoce la publicación.';
  if (deploys && value.deploy_signal === 'deployment_status' && !value.deploy_environments.length) {
    errors.deploy_environments = 'Escribe el nombre del entorno de producción.';
  }
  if (deploys && value.deploy_signal === 'workflow_run' && !value.deploy_workflows.length) {
    errors.deploy_workflows = 'Escribe el nombre del flujo que publica.';
  }
  return { value, errors };
}
