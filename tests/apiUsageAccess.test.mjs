import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeApiUsageRequest, sanitizeClientUsageEvent } from '../src/lib/apiUsage/adminAccess.js';

const as = (roleCode) => ({ authenticated: true, roleCode, userId: `U-${roleCode}`, userEmail: `${roleCode}@x.pe` });

test('sin sesión no se lee ni se modifica nada', () => {
  for (const [method, action] of [['GET'], ['POST', 'probe'], ['POST', 'record_event'], ['PATCH']]) {
    assert.equal(authorizeApiUsageRequest({ method, action, actor: { authenticated: false, roleCode: 'guest' } }).status, 401);
  }
});

test('leer es de staff; probar claves y cambiar topes es solo de admin', () => {
  assert.equal(authorizeApiUsageRequest({ method: 'GET', actor: as('collaborator') }).ok, true);
  assert.equal(authorizeApiUsageRequest({ method: 'GET', actor: as('partner') }).status, 403);
  assert.equal(authorizeApiUsageRequest({ method: 'POST', action: 'probe', actor: as('collaborator') }).status, 403);
  assert.equal(authorizeApiUsageRequest({ method: 'PATCH', actor: as('collaborator') }).status, 403);
  assert.equal(authorizeApiUsageRequest({ method: 'PATCH', actor: as('admin') }).ok, true);
  assert.equal(authorizeApiUsageRequest({ method: 'POST', action: 'record_event', actor: as('user') }).ok, true);
  assert.equal(authorizeApiUsageRequest({ method: 'POST', action: 'otra', actor: as('admin') }).status, 400);
});

test('un evento del navegador no puede hacerse pasar por la clave del servidor ni por otro usuario', () => {
  const ev = sanitizeClientUsageEvent(
    { key_id: 'server_gemini', scope: 'server', source_module: 'pathcom', provider: 'gemini', total_tokens: 99, user_id: 'OTRO' },
    as('user')
  );
  assert.equal(ev.key_id, 'portal_byok_gemini');
  assert.equal(ev.scope, 'client_byok');
  assert.equal(ev.source_module, 'archifly');
  assert.equal(ev.user_id, 'U-user');
  assert.equal(ev.total_tokens, 99);
});
