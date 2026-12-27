import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addPending,
  buildStopReason,
  clearProject,
  emptyState,
  findRepoConfig,
  mcpToolName,
  pendingSignature,
  relativeInRepo,
  shouldSkip
} from '../mcp/hooks/pathrimonio-hook.mjs';

// Las pruebas corren el hook en modo simulado (PATHRIMONIO_HOOK_DRY_RUN=1): no tocan Supabase.
const HOOK = fileURLToPath(new URL('../mcp/hooks/pathrimonio-hook.mjs', import.meta.url));

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'pth-repo-'));
  writeFileSync(join(root, '.pathrimonio.json'), JSON.stringify({ project_id: 'demo', root_name: 'demo-root' }));
  mkdirSync(join(root, 'src', 'lib'), { recursive: true });
  writeFileSync(join(root, 'src', 'lib', 'a.ts'), 'export const a = 1;\n');
  mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'x', 'i.js'), '');
  return root;
}

function runHook(event, input, stateDir) {
  const res = spawnSync(process.execPath, [HOOK, event], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, PATHRIMONIO_HOOK_DRY_RUN: '1', PATHRIMONIO_HOOK_STATE_DIR: stateDir }
  });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

test('findRepoConfig sube hasta el .pathrimonio.json', () => {
  const root = makeRepo();
  const cfg = findRepoConfig(join(root, 'src', 'lib', 'a.ts'));
  assert.deepEqual(cfg, { repoRoot: root, projectId: 'demo', rootName: 'demo-root' });
  assert.equal(findRepoConfig(join(tmpdir(), 'no-existe', 'x.ts')), null);
  assert.equal(findRepoConfig('relativo/x.ts'), null);
});

test('relativeInRepo y shouldSkip', () => {
  const root = makeRepo();
  assert.equal(relativeInRepo(root, join(root, 'src', 'lib', 'a.ts')), 'src/lib/a.ts');
  assert.equal(relativeInRepo(root, join(tmpdir(), 'fuera.ts')), null);
  assert.equal(shouldSkip('src/lib/a.ts'), false);
  assert.equal(shouldSkip('node_modules/x/i.js'), true);
  assert.equal(shouldSkip('.env.local'), true);
  assert.equal(shouldSkip('public/logo.png'), true);
  assert.equal(shouldSkip('.pathrimonio.json'), true);
});

test('estado: pendientes, cierre por proyecto y mensaje de Stop', () => {
  const s = emptyState();
  addPending(s, { projectId: 'demo', repoRoot: 'F:\\demo', relPath: 'src/a.ts', ok: true });
  addPending(s, { projectId: 'demo', repoRoot: 'F:\\demo', relPath: 'src/b.ts', ok: false, error: 'x' });
  addPending(s, { projectId: 'otro', repoRoot: 'F:\\otro', relPath: 'x.js', ok: true });
  const reason = buildStopReason(s);
  assert.match(reason, /demo .*src\/a\.ts, src\/b\.ts/);
  assert.match(reason, /Sin sincronizar.*src\/b\.ts/);
  assert.match(reason, /record_project_change/);
  const sig = pendingSignature(s);
  clearProject(s, 'demo');
  assert.notEqual(pendingSignature(s), sig);
  assert.doesNotMatch(buildStopReason(s), /demo/);
  clearProject(s, null);
  assert.equal(buildStopReason(s), null);
});

test('flujo completo del hook: editar, Stop recuerda una vez, record_project_change limpia', () => {
  const root = makeRepo();
  const stateDir = mkdtempSync(join(tmpdir(), 'pth-state-'));
  const session = { session_id: 'ses-1' };
  const file = join(root, 'src', 'lib', 'a.ts');

  // Archivo fuera de repos enlazados o en node_modules: no hace nada.
  assert.equal(runHook('post-edit', { ...session, tool_name: 'Edit', tool_input: { file_path: join(root, 'node_modules', 'x', 'i.js') } }, stateDir).code, 0);
  assert.equal(runHook('stop', session, stateDir).stdout, '');

  assert.equal(runHook('post-edit', { ...session, tool_name: 'Write', tool_input: { file_path: file } }, stateDir).code, 0);
  const state = JSON.parse(readFileSync(join(stateDir, 'ses-1.json'), 'utf8'));
  assert.equal(state.projects.demo.files['src/lib/a.ts'].synced, true);

  const first = runHook('stop', { ...session, stop_hook_active: false }, stateDir);
  const out = JSON.parse(first.stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /src\/lib\/a\.ts/);

  // Mismo conjunto de archivos: no insiste.
  assert.equal(runHook('stop', { ...session, stop_hook_active: false }, stateDir).stdout, '');
  // Nunca bloquea si ya viene de un bloqueo.
  assert.equal(runHook('stop', { ...session, stop_hook_active: true }, stateDir).stdout, '');

  runHook('post-mcp', { ...session, tool_name: 'mcp__pathrimonio-files__record_project_change', tool_input: { project_id: 'demo', summary: 'x' } }, stateDir);
  assert.equal(runHook('stop', { ...session, stop_hook_active: false }, stateDir).stdout, '');
});

test('un cierre registrado por el conector de claude.ai también limpia los pendientes', () => {
  const root = makeRepo();
  const stateDir = mkdtempSync(join(tmpdir(), 'pth-state-'));
  const session = { session_id: 'ses-remota' };
  const connector = 'mcp__0a1b2c3d-1111-2222-3333-444455556666__';
  runHook('post-edit', { ...session, tool_name: 'Edit', tool_input: { file_path: join(root, 'src', 'lib', 'a.ts') } }, stateDir);

  runHook('post-mcp', { ...session, tool_name: `${connector}list_projects`, tool_input: {} }, stateDir);
  assert.match(JSON.parse(runHook('stop', session, stateDir).stdout).reason, /a\.ts/);

  runHook('post-edit', { ...session, tool_name: 'Edit', tool_input: { file_path: join(root, 'src', 'lib', 'a.ts') } }, stateDir);
  runHook('post-mcp', { ...session, tool_name: `${connector}record_project_change`, tool_input: { project_id: 'demo', summary: 'x' } }, stateDir);
  const state = JSON.parse(readFileSync(join(stateDir, 'ses-remota.json'), 'utf8'));
  assert.deepEqual(state.projects, {});
});

test('mcpToolName ignora lo que no es una herramienta MCP', () => {
  assert.equal(mcpToolName('mcp__pathrimonio-files__record_project_change'), 'record_project_change');
  assert.equal(mcpToolName('Edit'), '');
  assert.equal(mcpToolName(undefined), '');
});

test('una sincronización manual también cuenta como pendiente de cierre', () => {
  const root = makeRepo();
  const stateDir = mkdtempSync(join(tmpdir(), 'pth-state-'));
  runHook('post-mcp', {
    session_id: 'ses-2',
    tool_name: 'mcp__pathrimonio-files__sync_modified_file',
    tool_input: { project_id: 'demo', local_file_path: join(root, 'src', 'lib', 'a.ts'), repo_root: root }
  }, stateDir);
  const out = JSON.parse(runHook('stop', { session_id: 'ses-2' }, stateDir).stdout);
  assert.match(out.reason, /demo .*src\/lib\/a\.ts/);
});

test('entrada inválida nunca rompe ni bloquea', () => {
  const res = spawnSync(process.execPath, [HOOK, 'stop'], { input: 'no-json', encoding: 'utf8' });
  assert.equal(res.status, 0);
  assert.equal(res.stdout, '');
});
