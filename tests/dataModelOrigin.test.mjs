import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDataModelOrigin,
  countTablesByOrigin,
  groupTablesByOrigin
} from '../src/utils/dataModelOrigin.js';

test('classifyDataModelOrigin separa Formalia conceptual, Agente IA/BI y Usuario/SQL sin confundir migraciones', () => {
  const formaliaTable = {
    id: 'TBL-FIA-026_1722_sihayhay-01',
    tableName: 'producto',
    author: 'FORMALIA Studio'
  };
  const sqlUserTable = {
    id: 'DM-products',
    tableName: 'products',
    author: 'Importador SQL'
  };
  const manualUserTable = {
    id: 'TBL-9911',
    tableName: 'tb_metas',
    author: 'Carlos D.'
  };
  const formaliaMigrationSql = {
    id: 'TBL-18',
    tableName: 'formalia_versions',
    author: '20261125000200_formalia_versions.sql'
  };
  const biTable = {
    id: 'DM-bi.fact_business_ranking',
    tableName: 'bi.fact_business_ranking',
    author: 'Agente IA / MCP'
  };

  assert.equal(classifyDataModelOrigin(formaliaTable).key, 'formalia');
  assert.equal(classifyDataModelOrigin(sqlUserTable).key, 'usuario');
  assert.equal(classifyDataModelOrigin(manualUserTable).key, 'usuario');
  assert.equal(classifyDataModelOrigin(formaliaMigrationSql).key, 'usuario');
  assert.equal(classifyDataModelOrigin(biTable).key, 'ia');

  const mixed = [formaliaTable, sqlUserTable, manualUserTable, formaliaMigrationSql, biTable];
  const counts = countTablesByOrigin(mixed);
  assert.deepEqual(counts, {
    all: 5,
    usuario: 3,
    ia: 1,
    formalia: 1
  });

  const sections = groupTablesByOrigin(mixed);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].origin.key, 'usuario');
  assert.equal(sections[0].tables.length, 3);
  assert.equal(sections[1].origin.key, 'ia');
  assert.equal(sections[2].origin.key, 'formalia');
});
