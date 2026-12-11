import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeFormaliaArchive, ownerFieldsFor } from '../src/lib/formalia/archiveAccess.js';

const ana = { authenticated: true, roleCode: 'partner', userId: 'U-ANA', userEmail: 'Ana@x.pe', userName: 'Ana' };
const admin = { authenticated: true, roleCode: 'admin', userId: 'U-ADM', userEmail: 'admin@x.pe' };
const guest = { authenticated: false, roleCode: 'guest' };

test('sin sesión no se lista, cambia ni borra ningún lienzo', () => {
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    assert.equal(authorizeFormaliaArchive({ method, actor: guest }).status, 401);
    assert.equal(authorizeFormaliaArchive({ method, actor: null }).status, 401);
  }
});

test('staff revisa todos los lienzos; el resto solo los suyos', () => {
  assert.equal(authorizeFormaliaArchive({ method: 'GET', actor: admin }).scope, 'all');
  assert.equal(authorizeFormaliaArchive({ method: 'GET', actor: ana }).scope, 'mine');
});

test('solo el dueño o staff cambia o borra un lienzo; uno anónimo se puede guardar pero no borrar', () => {
  const mine = { session_id: 'S1', user_email: 'ana@x.pe' };
  const other = { session_id: 'S2', user_id: 'U-OTRO' };
  const anonymous = { session_id: 'S3' };
  assert.equal(authorizeFormaliaArchive({ method: 'PATCH', actor: ana, session: mine }).ok, true);
  assert.equal(authorizeFormaliaArchive({ method: 'PATCH', actor: ana, session: other }).status, 403);
  assert.equal(authorizeFormaliaArchive({ method: 'PATCH', actor: ana, session: anonymous }).ok, true);
  assert.equal(authorizeFormaliaArchive({ method: 'DELETE', actor: ana, session: mine }).ok, true);
  assert.equal(authorizeFormaliaArchive({ method: 'DELETE', actor: ana, session: other }).status, 403);
  assert.equal(authorizeFormaliaArchive({ method: 'DELETE', actor: ana, session: anonymous }).status, 403);
  assert.equal(authorizeFormaliaArchive({ method: 'DELETE', actor: admin, session: other }).ok, true);
});

test('quien no es staff no puede asignar el lienzo a otra cuenta', () => {
  assert.deepEqual(ownerFieldsFor(ana, { user_email: 'victima@x.pe', user_id: 'U-V' }), {
    user_id: 'U-ANA',
    user_email: 'Ana@x.pe',
    user_name: 'Ana'
  });
  assert.deepEqual(ownerFieldsFor(admin, { user_email: 'cliente@x.pe' }), { user_email: 'cliente@x.pe' });
});
