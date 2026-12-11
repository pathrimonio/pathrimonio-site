import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProgressPlan, pickProgressMessage, stageAt, PROGRESS_STAGES } from '../src/lib/pathcom/progressMessages.js';

test('el avance pasa de recibido a pensando, trabajando y espera larga según el tiempo', () => {
  const plan = buildProgressPlan('hola');
  assert.deepEqual([0, 3000, 10000, 60000].map((ms) => stageAt(plan, ms).id), ['received', 'thinking', 'working', 'long']);
});

test('el pedido suma mensajes de su tema a la etapa de trabajo', () => {
  const working = (prompt) => buildProgressPlan(prompt).find((s) => s.id === 'working').messages;
  assert.ok(working('Agrega el flujo de cierre de caja').some((m) => /flujos?/i.test(m)));
  assert.ok(working('Lee el código del repo').some((m) => /código/i.test(m)));
  assert.deepEqual(working('hola'), PROGRESS_STAGES.find((s) => s.id === 'working').messages);
});

test('el mensaje elegido cambia en cada rotación y pertenece a la etapa', () => {
  const plan = buildProgressPlan('');
  const thinking = stageAt(plan, 3000).messages;
  let prev = null;
  for (let i = 0; i < 20; i += 1) {
    const next = pickProgressMessage(plan, 3000, prev, () => (i * 0.37) % 1);
    assert.ok(thinking.includes(next));
    assert.notEqual(next, prev);
    prev = next;
  }
});
