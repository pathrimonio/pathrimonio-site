import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyRepository, repositoryForm, validateRepository } from '../src/lib/repository/config.js';

test('normaliza la dirección, separa las listas y exige lo que la señal necesita', () => {
  const { value, errors } = validateRepository({
    ...emptyRepository('demo'),
    github_full_name: 'https://github.com/demo-org/demo.git',
    ci_workflows: 'CI, Pruebas\nCI\n',
    deploy_environments: ' Production '
  });
  assert.deepEqual(errors, {});
  assert.equal(value.github_full_name, 'demo-org/demo');
  assert.deepEqual(value.ci_workflows, ['CI', 'Pruebas']);
  assert.deepEqual(value.deploy_environments, ['Production']);
  assert.equal(value.root_name, null);
  assert.ok(!('last_signal_at' in value) && !('id' in value));
});

test('rechaza datos incompletos', () => {
  const bad = validateRepository({ ...emptyRepository(), github_full_name: 'sin-barra', default_branch: 'a b', deploy_environments: '' });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['default_branch', 'deploy_environments', 'github_full_name', 'project_id']);
  const flow = validateRepository({ ...emptyRepository('demo'), github_full_name: 'a/b', deploy_signal: 'workflow_run' });
  assert.ok(flow.errors.deploy_workflows);
});

test('lo que no se publica queda sin señal, y editar no arrastra campos del servidor', () => {
  const { value, errors } = validateRepository({ ...emptyRepository('demo'), github_full_name: 'a/b', deploys: false });
  assert.deepEqual(errors, {});
  assert.equal(value.deploy_signal, 'none');
  const edited = validateRepository(repositoryForm({ id: 'R1', project_id: 'demo', github_full_name: 'a/b', last_signal_at: 'x', ci_workflows: ['CI'] }));
  assert.deepEqual(edited.value.ci_workflows, ['CI']);
  assert.ok(!('last_signal_at' in edited.value));
});
