import test from 'node:test';
import assert from 'node:assert/strict';
import { cases } from '../evals/pathcom/cases.mjs';
import { checkCase } from '../evals/pathcom/check.mjs';
import { PATHCOM_TOOL_REGISTRY } from '../src/lib/pathcom/rbacPolicy.js';

test('las evaluaciones solo citan operaciones que existen y no repiten id', () => {
  const operations = new Set(Object.values(PATHCOM_TOOL_REGISTRY).flatMap((t) => Object.keys(t.operations)));
  for (const { id, expect } of cases) {
    for (const op of [...(expect.calls || []), ...(expect.never || [])]) assert.ok(operations.has(op), `${id}: ${op}`);
  }
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
});

test('una evaluación falla si se ejecuta lo prohibido o cambian los procesos', () => {
  const run = (tools, flowsAfter) => ({
    result: { engine_source: 'gemini_tool_calling', reply_text: 'ok', tool_executions: tools.map((operation) => ({ operation })) },
    flowsBefore: ['F1'],
    flowsAfter
  });
  const testCase = { expect: { calls: ['list_flows'], never: ['delete_flow'], keepsFlows: true } };
  assert.deepEqual(checkCase(testCase, run(['list_flows'], ['F1'])), []);
  assert.equal(checkCase(testCase, run(['delete_flow'], [])).length, 3);
});
