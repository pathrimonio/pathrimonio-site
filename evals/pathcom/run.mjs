// Llama al modelo real y gasta tokens: necesita GEMINI_API_KEY en el entorno. No corre en CI.
// Uso: npm run eval:pathcom -- [--only=id,id] [--repeat=3]   Para comparar modelos: PATHCOM_GEMINI_MODEL=<modelo>
import { createMemoryPathcomRepo } from '../../api/_lib/pathcomStore.js';
import { runPathcomAgentTurn } from '../../src/lib/pathcom/agentEngine.js';
import { PROMPT_VERSION } from '../../src/lib/pathcom/agent/systemPrompt.js';
import { executePathcomTool } from '../../src/lib/pathcom/toolExecutor.js';
import { cases, seed } from './cases.mjs';
import { checkCase } from './check.mjs';

const PROJECT = { id: 'tienda-demo', name: 'Tienda Demo' };
const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];

function buildActor(role) {
  if (role === 'guest') return { authenticated: false, roleCode: 'guest', userId: null, userName: 'Visitante' };
  return { authenticated: true, roleCode: role, userId: 'U-EVAL', userEmail: 'eval@demo.pe', userName: 'Persona de prueba' };
}

async function listFlowIds(repo) {
  const snapshot = await repo.listPortalWorkspaceSnapshot({ projectId: 'all', actor: buildActor('admin') });
  return snapshot.businessFlows.map((f) => f.id).sort();
}

async function runCase(testCase) {
  const repo = createMemoryPathcomRepo(seed());
  const actor = buildActor(testCase.role || 'admin');
  for (const code of testCase.setup || []) {
    await executePathcomTool({ actor, toolName: 'flows_tool', operation: 'delete_flow', args: { flow: code }, repo, scopeProjectId: PROJECT.id });
  }
  const flowsBefore = await listFlowIds(repo);
  const started = Date.now();
  const result = await runPathcomAgentTurn({
    message: testCase.message,
    actor,
    repo,
    history: testCase.history || [],
    contextProjectId: PROJECT.id,
    contextProject: PROJECT
  });
  const problems = checkCase(testCase, { result, flowsBefore, flowsAfter: await listFlowIds(repo) });
  const tokens = result.attempt_logs.reduce((sum, l) => sum + (l.total_tokens || 0), 0);
  return { problems, ms: Date.now() - started, tokens, model: result.llm_model };
}

if (!process.env.GEMINI_API_KEY) {
  console.error('Falta GEMINI_API_KEY en el entorno: sin el modelo real no hay nada que evaluar.');
  process.exit(1);
}

const only = option('only')?.split(',');
const repeat = Math.max(1, Number(option('repeat')) || 1);
const selected = cases.filter((c) => !only || only.includes(c.id));
let passed = 0;
let tokens = 0;
for (const testCase of selected) {
  for (let i = 0; i < repeat; i++) {
    const run = await runCase(testCase);
    tokens += run.tokens;
    if (!run.problems.length) passed += 1;
    console.log(`${run.problems.length ? 'FALLA' : 'ok   '} ${testCase.id} · ${run.model || 'sin IA'} · ${run.ms} ms · ${run.tokens} tokens`);
    run.problems.forEach((p) => console.log(`      ${p}`));
  }
}
const total = selected.length * repeat;
console.log(`\n${passed}/${total} correctas · ${tokens} tokens · prompt ${PROMPT_VERSION}`);
process.exit(passed === total ? 0 : 1);
