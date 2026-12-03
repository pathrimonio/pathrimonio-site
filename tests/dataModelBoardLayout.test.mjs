import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRelationalBoardLayout,
  extractKeyAttributes,
  parseForeignKeyRef,
  resolveTableRelationships
} from '../src/utils/dataModelBoardLayout.js';
import { PATHRIMONIO_SITE_DATA_MODELS } from '../src/data/pathrimonioSiteData.js';

test('parseForeignKeyRef parses standard, schema-qualified, dotted and cascade FK formats', () => {
  assert.deepEqual(parseForeignKeyRef('users(id)'), { sourceTable: 'users', sourceCol: 'id' });
  assert.deepEqual(parseForeignKeyRef('auth.users(id) ON DELETE CASCADE'), { sourceTable: 'auth.users', sourceCol: 'id' });
  assert.deepEqual(parseForeignKeyRef('nucleo.tb_servicio.servicio_id'), { sourceTable: 'nucleo.tb_servicio', sourceCol: 'servicio_id' });
  assert.deepEqual(parseForeignKeyRef('tb_ventas.id'), { sourceTable: 'tb_ventas', sourceCol: 'id' });
});

test('extractKeyAttributes returns only PK and FK columns with PKs prioritized', () => {
  const sample = {
    id: 't1',
    tableName: 'metas',
    attributes: [
      { id: 'c1', name: 'titulo', type: 'TEXT', isPrimary: false, foreignKey: null },
      { id: 'c2', name: 'user_id', type: 'UUID', isPrimary: false, foreignKey: 'users(id)' },
      { id: 'c3', name: 'id', type: 'UUID', isPrimary: true, foreignKey: null },
      { id: 'c4', name: 'estado', type: 'TEXT', isPrimary: false, foreignKey: null }
    ]
  };
  const { keyAttrs, nonKeyAttrs, primaryKeysCount, foreignKeysCount } = extractKeyAttributes(sample);
  assert.equal(primaryKeysCount, 1);
  assert.equal(foreignKeysCount, 1);
  assert.deepEqual(keyAttrs.map((a) => a.name), ['id', 'user_id']);
  assert.deepEqual(nonKeyAttrs.map((a) => a.name), ['titulo', 'estado']);
});

test('resolveTableRelationships prioritizes same-project matches across multi-project datasets', () => {
  const tables = [
    {
      id: 'pw_users',
      projectId: 'pathway',
      tableName: 'users',
      attributes: [{ id: 'a1', name: 'id', type: 'BIGINT', isPrimary: true }]
    },
    {
      id: 'sm_users',
      projectId: 'smatad',
      tableName: 'users',
      attributes: [{ id: 'a1', name: 'id', type: 'UUID', isPrimary: true }]
    },
    {
      id: 'pw_metas',
      projectId: 'pathway',
      tableName: 'metas',
      attributes: [
        { id: 'a1', name: 'id', type: 'BIGINT', isPrimary: true },
        { id: 'a2', name: 'user_id', type: 'BIGINT', isPrimary: false, foreignKey: 'users(id)' }
      ]
    },
    {
      id: 'sm_alerts',
      projectId: 'smatad',
      tableName: 'alerts',
      attributes: [
        { id: 'a1', name: 'id', type: 'UUID', isPrimary: true },
        { id: 'a2', name: 'user_id', type: 'UUID', isPrimary: false, foreignKey: 'users(id)' }
      ]
    }
  ];

  const rels = resolveTableRelationships(tables);
  assert.equal(rels.length, 2);

  const pwRel = rels.find((r) => r.targetTableId === 'pw_metas');
  assert.equal(pwRel.sourceTableId, 'pw_users');
  assert.equal(pwRel.sourceCol, 'id');
  assert.equal(pwRel.fkAttrName, 'user_id');

  const smRel = rels.find((r) => r.targetTableId === 'sm_alerts');
  assert.equal(smRel.sourceTableId, 'sm_users');
});

test('computeRelationalBoardLayout lays out clusters and Pathrimonio Site relations without coordinate overlap', () => {
  const rels = resolveTableRelationships(PATHRIMONIO_SITE_DATA_MODELS);
  assert.ok(rels.length >= 15, `Expected >= 15 relationships, got ${rels.length}`);

  const layout = computeRelationalBoardLayout(PATHRIMONIO_SITE_DATA_MODELS, rels);
  assert.equal(layout.positionsById.size, PATHRIMONIO_SITE_DATA_MODELS.length);
  assert.ok(layout.clustersCount >= 1);

  const coords = Array.from(layout.positionsById.values());
  const uniqueKeys = new Set(coords.map((p) => `${p.x}:${p.y}`));
  assert.equal(uniqueKeys.size, coords.length, 'Every table card on the board must occupy distinct coordinates');
});
