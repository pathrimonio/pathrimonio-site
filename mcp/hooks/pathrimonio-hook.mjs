#!/usr/bin/env node
// Hook de Claude Code para registrar en PATHrimonio todo el desarrollo de software.
//
//   node pathrimonio-hook.mjs post-edit   (PostToolUse: Edit|Write|MultiEdit|NotebookEdit, async + asyncRewake)
//   node pathrimonio-hook.mjs post-mcp    (PostToolUse: mcp__.+__(record_project_change|complete_agent_task|sync_modified_file))
//   node pathrimonio-hook.mjs stop        (Stop)
//
// Solo actúa en repos con .pathrimonio.json. Sincroniza el archivo editado con la
// herramienta sync_modified_file del propio MCP (mismas reglas: solo firmas, nunca
// cuerpos), lleva la cuenta de archivos tocados por sesión y, al terminar el turno,
// recuerda una vez llamar a record_project_change si quedaron archivos sin cierre.

import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CONFIG_FILE = '.pathrimonio.json';
const SERVER_PATH = fileURLToPath(new URL('../pathrimonio-mcp-server.mjs', import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-ssr', 'dist-server', 'build', 'out', '.next', '.vercel', '.turbo', '.cache', 'coverage', '.archify-cache']);
const SKIP_FILE = /(^\.env(\..*)?$)|(\.(log|lock|map|png|jpe?g|gif|webp|ico|pdf|zip|mp4|mp3|woff2?|ttf)$)|(^package-lock\.json$)/i;

// ---------- lógica pura (probada en tests/mcpPathrimonioHook.test.mjs) ----------

export function findRepoConfig(filePath, { exists = existsSync, read = (p) => readFileSync(p, 'utf8') } = {}) {
  if (!filePath || !isAbsolute(filePath)) return null;
  let dir = dirname(resolve(filePath));
  for (;;) {
    const candidate = join(dir, CONFIG_FILE);
    if (exists(candidate)) {
      try {
        const cfg = JSON.parse(read(candidate));
        if (!cfg?.project_id) return null;
        return { repoRoot: dir, projectId: cfg.project_id, rootName: cfg.root_name || null };
      } catch {
        return null;
      }
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function relativeInRepo(repoRoot, filePath) {
  const rel = relative(repoRoot, resolve(filePath));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return null;
  return rel.split(sep).join('/');
}

export function shouldSkip(relPath) {
  const parts = relPath.split('/');
  const name = parts[parts.length - 1];
  if (parts.slice(0, -1).some((p) => SKIP_DIRS.has(p))) return true;
  if (name === CONFIG_FILE) return true;
  return SKIP_FILE.test(name);
}

// El conector de claude.ai registra las mismas herramientas con un id como nombre de servidor
// (mcp__<uuid>__record_project_change), distinto en cada cuenta: solo sirve comparar la herramienta.
export const mcpToolName = (toolName) => /^mcp__.+?__([a-z_]+)$/.exec(String(toolName || ''))?.[1] || '';

export const editedFilePath = (input) =>
  input?.tool_input?.file_path || input?.tool_input?.notebook_path || input?.tool_response?.filePath || null;

export const emptyState = () => ({ projects: {}, reminded_signature: null });

export function addPending(state, { projectId, repoRoot, rootName, relPath, ok = null, error = null }) {
  const project = (state.projects[projectId] ||= { repo_root: repoRoot, root_name: rootName, files: {} });
  project.files[relPath] = { synced: ok, error, at: new Date().toISOString() };
  return state;
}

export function clearProject(state, projectId) {
  if (projectId) delete state.projects[projectId];
  else state.projects = {};
  return state;
}

export function pendingSignature(state) {
  return Object.entries(state.projects)
    .map(([pid, p]) => `${pid}:${Object.keys(p.files).sort().join(',')}`)
    .sort()
    .join('|');
}

export function buildStopReason(state) {
  const lines = [];
  for (const [pid, p] of Object.entries(state.projects)) {
    const files = Object.entries(p.files);
    if (!files.length) continue;
    const failed = files.filter(([, f]) => f.synced === false).map(([rel]) => rel);
    lines.push(`- ${pid} (${p.repo_root}): ${files.map(([rel]) => rel).join(', ')}`);
    if (failed.length) lines.push(`  Sin sincronizar (llama sync_modified_file): ${failed.join(', ')}`);
  }
  if (!lines.length) return null;
  return [
    'PATHrimonio: hay archivos editados en esta sesión que todavía no tienen registro de cierre.',
    ...lines,
    'Si la tarea terminó, llama record_project_change (project_id, summary, files, agent_name) por cada proyecto, y update_project_metadata si cambió versión, estado o módulos.',
    'Si es solo una pausa a mitad de la tarea, dilo y sigue; este aviso no se repetirá hasta que edites otros archivos.'
  ].join('\n');
}

// ---------- estado por sesión ----------

const stateDir = () => join(process.env.PATHRIMONIO_HOOK_STATE_DIR || join(tmpdir(), 'pathrimonio-hooks'));
const statePath = (sessionId) => join(stateDir(), `${String(sessionId || 'sin-sesion').replace(/[^\w.-]/g, '_')}.json`);

function loadState(sessionId) {
  try {
    return { ...emptyState(), ...JSON.parse(readFileSync(statePath(sessionId), 'utf8')) };
  } catch {
    return emptyState();
  }
}

function saveState(sessionId, state) {
  mkdirSync(stateDir(), { recursive: true });
  const target = statePath(sessionId);
  const tmp = `${target}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  renameSync(tmp, target);
}

// ---------- llamada al MCP ----------

async function syncWithMcp({ projectId, repoRoot, rootName, filePath }) {
  if (process.env.PATHRIMONIO_HOOK_DRY_RUN === '1') return { ok: true, dryRun: true };
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const client = new Client({ name: 'pathrimonio-hook', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_PATH],
    cwd: dirname(dirname(SERVER_PATH)),
    stderr: 'ignore'
  }));
  try {
    const res = await client.callTool({
      name: 'sync_modified_file',
      arguments: { project_id: projectId, local_file_path: filePath, repo_root: repoRoot, ...(rootName ? { root_name: rootName } : {}) }
    });
    const body = JSON.parse(res.content?.[0]?.text || '{}');
    return body.ok ? { ok: true, records: body.totalRecords } : { ok: false, error: body.error || 'respuesta sin ok' };
  } finally {
    await client.close().catch(() => {});
  }
}

// ---------- eventos ----------

async function onPostEdit(input) {
  const filePath = editedFilePath(input);
  const cfg = findRepoConfig(filePath);
  if (!cfg) return 0;
  const relPath = relativeInRepo(cfg.repoRoot, filePath);
  if (!relPath || shouldSkip(relPath)) return 0;
  if (!existsSync(filePath) || !statSync(filePath).isFile()) return 0;

  let result;
  try {
    result = await syncWithMcp({ ...cfg, filePath });
  } catch (error) {
    result = { ok: false, error: error?.message || String(error) };
  }
  const state = loadState(input.session_id);
  addPending(state, { ...cfg, relPath, ok: result.ok, error: result.ok ? null : result.error });
  saveState(input.session_id, state);

  if (!result.ok) {
    // asyncRewake: el código 2 despierta al modelo con este mensaje.
    process.stderr.write(
      `PATHrimonio: no se pudo sincronizar ${relPath} (${cfg.projectId}): ${result.error}. ` +
      `Llama sync_modified_file con project_id "${cfg.projectId}", local_file_path "${filePath}" y repo_root "${cfg.repoRoot}".`
    );
    return 2;
  }
  return 0;
}

function onPostMcp(input) {
  const tool = mcpToolName(input.tool_name);
  const args = input.tool_input || {};
  const state = loadState(input.session_id);
  if (tool === 'record_project_change') {
    clearProject(state, args.project_id);
  } else if (tool === 'complete_agent_task') {
    clearProject(state, null);
  } else if (tool === 'sync_modified_file' && args.local_file_path) {
    const cfg = findRepoConfig(args.local_file_path) ||
      (args.repo_root ? { repoRoot: args.repo_root, projectId: args.project_id, rootName: args.root_name || null } : null);
    const relPath = cfg && relativeInRepo(cfg.repoRoot, args.local_file_path);
    if (relPath) addPending(state, { ...cfg, projectId: args.project_id || cfg.projectId, relPath, ok: true });
  } else {
    return 0;
  }
  saveState(input.session_id, state);
  return 0;
}

function onStop(input) {
  const state = loadState(input.session_id);
  const reason = buildStopReason(state);
  if (!reason || input.stop_hook_active) return 0;
  const signature = pendingSignature(state);
  if (state.reminded_signature === signature) return 0;
  state.reminded_signature = signature;
  saveState(input.session_id, state);
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  return 0;
}

async function readStdin() {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data ? JSON.parse(data) : {};
}

async function main() {
  const event = process.argv[2];
  let input;
  try {
    input = await readStdin();
  } catch {
    return 0;
  }
  if (event === 'post-edit') return onPostEdit(input);
  if (event === 'post-mcp') return onPostMcp(input);
  if (event === 'stop') return onStop(input);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code || 0),
    (error) => {
      // Un fallo del hook nunca debe frenar el trabajo.
      process.stderr.write(`pathrimonio-hook: ${error?.message || error}`);
      process.exit(0);
    }
  );
}
