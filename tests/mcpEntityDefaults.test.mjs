import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_STATUS, buildStoryCriteriaRows } from '../mcp/entityDefaults.mjs';
import { declaredState } from '../src/lib/verification/declaredState.js';

test('lo que se registra sin estado queda pendiente y sin aprobar', () => {
  for (const [kind, status] of [['story', DEFAULT_STATUS.story], ['data_model', DEFAULT_STATUS.dataModel], ['interface', DEFAULT_STATUS.interface]]) {
    const { state, approved } = declaredState(kind, status);
    assert.deepEqual([state, approved], ['pending', false], kind);
  }
});

test('el servidor MCP no da nada por implementado ni aprobado por defecto', () => {
  const server = readFileSync(new URL('../mcp/pathrimonio-mcp-server.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(server, /status\s*(\?\?|\|\|)\s*'(Implementad|Aplicad|Aprobad)/);
});

test('un criterio nuevo queda sin marcar y uno existente conserva su marca', () => {
  const existing = [{ id: 'crit-1', text: 'Guarda', checked: true }, { id: 'c2', text: 'Avisa', checked: true }];
  const rows = buildStoryCriteriaRows('HU-1', [{ text: 'Nuevo' }, { text: 'Guarda' }, { id: 'c2', text: 'Avisa por correo' }, { text: 'Avisa', checked: false }, { text: 'Exporta', checked: true }], existing);
  assert.deepEqual(rows.map((row) => row.checked), [false, true, true, false, true]);
  assert.deepEqual(rows.map((row) => row.position), [0, 1, 2, 3, 4]);
});
