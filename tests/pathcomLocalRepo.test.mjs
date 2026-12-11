import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createLocalRepoReader,
  isLocalRepoAccessAllowed,
  listRepoTree,
  loadLocalRepoRoots,
  readRepoFile,
  redactSecrets,
  searchRepo
} from '../api/_lib/localRepoFiles.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), 'pathcom-repo-'));
  mkdirSync(join(root, 'src', 'components'), { recursive: true });
  mkdirSync(join(root, 'node_modules', 'react'), { recursive: true });
  mkdirSync(join(root, 'Credenciales'), { recursive: true });
  writeFileSync(join(root, 'src', 'components', 'Caja.jsx'), 'export default function Caja() {\n  return <div>Cierre de caja</div>;\n}\n');
  writeFileSync(join(root, 'src', 'config.js'), "export const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZSJ9.abcdefghijklmnop';\nexport const apiKey = 'super-secreto-123';\n");
  writeFileSync(join(root, '.env'), 'SUPABASE_SERVICE_ROLE_KEY=real\n');
  writeFileSync(join(root, 'Credenciales', 'tokens.txt'), 'token\n');
  writeFileSync(join(root, 'node_modules', 'react', 'index.js'), 'Cierre de caja\n');
  writeFileSync(join(root, 'logo.png'), 'binario');
  return root;
}

test('el árbol omite dependencias, secretos y carpetas de credenciales', () => {
  const root = makeRepo();
  try {
    const tree = listRepoTree(root, { depth: 3 });
    const paths = tree.entries.map((e) => e.path);
    assert.ok(paths.includes('src/components/Caja.jsx'));
    assert.ok(!paths.some((p) => p.startsWith('node_modules') || p.startsWith('Credenciales') || p === '.env'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('la lectura bloquea secretos, rutas fuera del repo y binarios, y redacta claves en el código', () => {
  const root = makeRepo();
  try {
    const file = readRepoFile(root, { path: 'src/components/Caja.jsx' });
    assert.equal(file.total_lines, 4);
    assert.match(file.content, /Cierre de caja/);

    assert.throws(() => readRepoFile(root, { path: '.env' }), { code: 'PATH_BLOCKED' });
    assert.throws(() => readRepoFile(root, { path: 'Credenciales/tokens.txt' }), { code: 'PATH_BLOCKED' });
    assert.throws(() => readRepoFile(root, { path: '../fuera.txt' }), (err) => ['PATH_OUTSIDE_REPO', 'NOT_FOUND'].includes(err.code));
    // Una ruta con letra de unidad solo es absoluta en Windows; en Linux (CI) es relativa y no existe en el repo.
    assert.throws(
      () => readRepoFile(root, { path: 'C:/Windows/win.ini' }),
      process.platform === 'win32' ? { code: 'PATH_OUTSIDE_REPO' } : (err) => ['PATH_OUTSIDE_REPO', 'NOT_FOUND'].includes(err.code)
    );
    assert.throws(() => readRepoFile(root, { path: 'logo.png' }), { code: 'NOT_TEXT' });

    const config = readRepoFile(root, { path: 'src/config.js' });
    assert.doesNotMatch(config.content, /eyJhbGci|super-secreto/);
    assert.match(config.content, /\[REDACTADO\]/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('la búsqueda encuentra el código del proyecto y no mira dentro de node_modules', () => {
  const root = makeRepo();
  try {
    const result = searchRepo(root, { query: 'cierre de caja' });
    assert.deepEqual(result.matches.map((m) => `${m.path}:${m.line}`), ['src/components/Caja.jsx:2']);
    assert.throws(() => searchRepo(root, { query: 'x' }), { code: 'QUERY_REQUIRED' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('redacta formatos de claves conocidos', () => {
  const text = redactSecrets('key=AIzaSyA1234567890abcdefghijklmnopqrstu y ghp_abcdefghijklmnopqrstuvwxyz0123456789');
  assert.doesNotMatch(text, /AIza|ghp_/);
});

test('solo el servidor de desarrollo y conexiones desde la propia máquina habilitan la lectura', () => {
  const local = { socket: { remoteAddress: '127.0.0.1' } };
  assert.equal(isLocalRepoAccessAllowed(local, { PATHCOM_LOCAL_FILES: '1' }), true);
  assert.equal(isLocalRepoAccessAllowed(local, {}), false);
  assert.equal(isLocalRepoAccessAllowed(local, { PATHCOM_LOCAL_FILES: '1', VERCEL: '1' }), false);
  assert.equal(isLocalRepoAccessAllowed({ socket: { remoteAddress: '192.168.1.20' } }, { PATHCOM_LOCAL_FILES: '1' }), false);
});

test('las raíces vienen de pathcom.local.json y se ignoran las que no existen', () => {
  const site = mkdtempSync(join(tmpdir(), 'pathcom-site-'));
  const other = makeRepo();
  try {
    writeFileSync(join(site, 'pathcom.local.json'), JSON.stringify({ repos: { pathway: other, fantasma: join(site, 'no-existe') } }));
    const roots = loadLocalRepoRoots({ siteRoot: site, env: {} });
    assert.deepEqual(Object.keys(roots).sort(), ['pathrimonio-site', 'pathway']);
  } finally {
    rmSync(site, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
  }
});

test('Pathcom lee código solo para el equipo técnico y solo con el lector local presente', async () => {
  const root = makeRepo();
  try {
    const admin = { roleCode: 'admin', userId: 'U1', userName: 'Admin' };
    const repo = { localRepos: createLocalRepoReader({ roots: { 'pathrimonio-site': root } }) };

    const search = await executePathcomTool({
      actor: admin,
      toolName: 'local_repo_tool',
      operation: 'search_code',
      args: { project_id: 'pathrimonio-site', query: 'Cierre de caja' },
      repo
    });
    assert.equal(search.ok, true);
    assert.match(search.summary, /1 coincidencias.*Caja\.jsx/);

    const unknownProject = await executePathcomTool({ actor: admin, toolName: 'local_repo_tool', operation: 'list_tree', args: { project_id: 'pathway' }, repo });
    assert.equal(unknownProject.code, 'REPO_NOT_CONFIGURED');

    const remote = await executePathcomTool({ actor: admin, toolName: 'local_repo_tool', operation: 'list_tree', args: { project_id: 'pathrimonio-site' }, repo: {} });
    assert.equal(remote.code, 'LOCAL_REPOS_UNAVAILABLE');

    const partner = await executePathcomTool({
      actor: { roleCode: 'partner', userId: 'U2' },
      toolName: 'local_repo_tool',
      operation: 'read_file',
      args: { project_id: 'pathrimonio-site', path: 'src/config.js' },
      repo
    });
    assert.equal(partner.rbac_denied, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
