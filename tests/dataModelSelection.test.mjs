import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBulkDDL,
  computeSelectedIdsInMarquee,
  normalizeMarqueeRect,
  rectsIntersect
} from '../src/utils/dataModelSelection.js';

test('normalizeMarqueeRect normaliza coordenadas en cualquier dirección de arrastre', () => {
  const rect = normalizeMarqueeRect({ x: 300, y: 240 }, { x: 100, y: 80 });
  assert.deepEqual(rect, {
    left: 100,
    top: 80,
    right: 300,
    bottom: 240,
    width: 200,
    height: 160
  });
});

test('rectsIntersect y computeSelectedIdsInMarquee detectan cards dentro del área', () => {
  const marquee = normalizeMarqueeRect({ x: 50, y: 50 }, { x: 250, y: 300 });
  const cards = [
    { id: 'TBL-1', rect: { left: 20, top: 20, right: 120, bottom: 120 } },
    { id: 'TBL-2', rect: { left: 100, top: 180, right: 320, bottom: 280 } },
    { id: 'TBL-3', rect: { left: 300, top: 350, right: 500, bottom: 450 } }
  ];

  assert.equal(rectsIntersect(marquee, cards[0].rect), true);
  assert.equal(rectsIntersect(marquee, cards[2].rect), false);
  assert.deepEqual(computeSelectedIdsInMarquee(marquee, cards), ['TBL-1', 'TBL-2']);
});

test('buildBulkDDL concatena DDL de múltiples tablas seleccionadas', () => {
  const tables = [
    { id: '1', tableName: 'users' },
    { id: '2', tableName: 'metas' }
  ];
  const ddl = buildBulkDDL(tables, (t) => `CREATE TABLE ${t.tableName} ();`);
  assert.equal(ddl, 'CREATE TABLE users ();\n\nCREATE TABLE metas ();');
  assert.equal(buildBulkDDL([], () => ''), '');
});
