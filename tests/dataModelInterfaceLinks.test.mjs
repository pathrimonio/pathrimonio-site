import test from 'node:test';
import assert from 'node:assert/strict';
import { splitInterfaceLinks } from '../src/lib/dataModelInterfaceLinks.js';

test('una tabla enlazada a una interfaz del mismo lote se enlaza después', () => {
  const models = [
    { id: 'dm-1', linkedInterface: 'if-new' },
    { id: 'dm-2', linkedInterface: 'if-old' },
    { id: 'dm-3' }
  ];
  const valid = new Set(['if-new', 'if-old']);
  const { firstPassValidIds, deferred } = splitInterfaceLinks(models, [{ id: 'if-new' }], valid);
  assert.deepEqual([...firstPassValidIds], ['if-old']);
  assert.deepEqual(deferred.map((d) => [d.model.id, d.interfaceId]), [['dm-1', 'if-new']]);
});

test('un enlace a una interfaz que no es válida no se difiere', () => {
  const models = [{ id: 'dm-1', linkedInterface: 'if-x' }];
  const { deferred } = splitInterfaceLinks(models, ['if-x'], new Set(['if-y']));
  assert.equal(deferred.length, 0);
});

test('sin lista de interfaces válidas se mantiene el comportamiento abierto', () => {
  const models = [{ id: 'dm-1', linkedInterface: 'if-new' }];
  const { firstPassValidIds, deferred } = splitInterfaceLinks(models, ['if-new'], null);
  assert.equal(firstPassValidIds.has('if-new'), false);
  assert.equal(firstPassValidIds.has('if-other'), true);
  assert.equal(deferred.length, 1);
});
