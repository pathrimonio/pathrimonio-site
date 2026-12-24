import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DUE_SOON_BUSINESS_DAYS,
  PERU_HOLIDAYS,
  addBusinessDays,
  businessDaysRemaining,
  complaintDueDate,
  complaintUrgency,
  describeRemaining,
  limaDateKey,
  sortComplaintsByUrgency,
  summarizeComplaints
} from '../src/lib/complaints/complaintDeadline.js';
import { COMPLAINT_LIST_COLUMNS, buildComplaintResponsePatch } from '../src/lib/complaints/complaintResponse.js';
import {
  DEFAULT_ROLE_DEFINITIONS,
  isTabAllowedForRole,
  loadRoleDefinitions
} from '../src/auth/permissionsConfig.js';

// Todas las fechas y códigos son inventados. El 18-12-2026 es viernes.
const FRIDAY_NOON_LIMA = '2026-12-18T17:00:00Z';

test('el día se toma en hora de Lima, no en UTC', () => {
  assert.equal(limaDateKey('2026-12-18T03:00:00Z'), '2026-12-17', 'las 10 p. m. del jueves en Lima ya son viernes en UTC');
  assert.equal(limaDateKey('2026-12-18T05:00:00Z'), '2026-12-18');
  assert.equal(complaintDueDate('2026-12-18T03:00:00Z'), '2027-01-07');
});

test('el plazo de 15 días hábiles salta los fines de semana y cruza el cambio de año', () => {
  assert.equal(complaintDueDate(FRIDAY_NOON_LIMA), '2027-01-08');
  assert.equal(complaintDueDate('2026-12-19T15:00:00Z'), '2027-01-08', 'una hoja del sábado empieza a contar el lunes');
  assert.equal(complaintDueDate('2026-12-20T15:00:00Z'), '2027-01-08', 'una hoja del domingo empieza a contar el lunes');
  assert.equal(addBusinessDays('2026-12-31', 1, []), '2027-01-01');
  assert.equal(addBusinessDays('2027-01-01', 1, []), '2027-01-04', 'del viernes salta al lunes');
});

test('un feriado de la lista no cuenta para el plazo', () => {
  assert.equal(complaintDueDate(FRIDAY_NOON_LIMA, { holidays: ['2026-12-25'] }), '2027-01-11');
  assert.equal(complaintDueDate(FRIDAY_NOON_LIMA, { holidays: ['2026-12-25', '2027-01-01'] }), '2027-01-12');
  assert.equal(
    businessDaysRemaining(FRIDAY_NOON_LIMA, new Date('2026-12-24T17:00:00Z'), { holidays: ['2026-12-25'] }),
    11
  );
});

test('la lista de feriados está vacía hasta que alguien la confirme', () => {
  assert.deepEqual(PERU_HOLIDAYS, []);
});

test('días hábiles restantes: con plazo, vence hoy y vencida', () => {
  assert.equal(businessDaysRemaining(FRIDAY_NOON_LIMA, new Date('2026-12-24T17:00:00Z')), 11);
  assert.equal(businessDaysRemaining(FRIDAY_NOON_LIMA, new Date('2027-01-08T20:00:00Z')), 0);
  assert.equal(businessDaysRemaining(FRIDAY_NOON_LIMA, new Date('2027-01-11T15:00:00Z')), -1);
  assert.equal(businessDaysRemaining(FRIDAY_NOON_LIMA, new Date('2027-01-09T15:00:00Z')), -1, 'un sábado después del vencimiento ya está vencida');
  assert.equal(businessDaysRemaining('2026-12-01T15:00:00Z', new Date('2026-12-24T17:00:00Z')), -2);
  assert.equal(describeRemaining(-2), 'Vencida hace 2 días hábiles');
  assert.equal(describeRemaining(0), 'Vence hoy');
  assert.equal(describeRemaining(1), '1 día hábil');
});

test('urgencia: vencida, por vencer en 3 días hábiles o menos, a tiempo y respondida', () => {
  const now = new Date('2027-01-05T15:00:00Z');
  assert.equal(complaintUrgency({ created_at: FRIDAY_NOON_LIMA, status: 'registrado' }, now).level, 'due_soon');
  assert.equal(complaintUrgency({ created_at: FRIDAY_NOON_LIMA, status: 'registrado' }, now).remaining, DUE_SOON_BUSINESS_DAYS);
  assert.equal(complaintUrgency({ created_at: '2026-12-01T15:00:00Z', status: 'en_revision' }, now).level, 'overdue');
  assert.equal(complaintUrgency({ created_at: '2027-01-04T15:00:00Z', status: 'registrado' }, now).level, 'on_time');
  assert.equal(complaintUrgency({ created_at: '2026-12-01T15:00:00Z', status: 'respondido' }, now).level, 'answered');
});

test('la lista pone primero las vencidas y por vencer, y al final las respondidas', () => {
  const now = new Date('2027-01-05T15:00:00Z');
  const complaints = [
    { complaint_code: 'LR-A', created_at: '2027-01-04T15:00:00Z', status: 'registrado' },
    { complaint_code: 'LR-B', created_at: '2026-12-01T15:00:00Z', status: 'respondido', responded_at: '2026-12-10T15:00:00Z' },
    { complaint_code: 'LR-C', created_at: FRIDAY_NOON_LIMA, status: 'en_revision' },
    { complaint_code: 'LR-D', created_at: '2026-12-01T15:00:00Z', status: 'registrado' }
  ];
  assert.deepEqual(sortComplaintsByUrgency(complaints, now).map((c) => c.complaint_code), ['LR-D', 'LR-C', 'LR-A', 'LR-B']);
  assert.deepEqual(summarizeComplaints(complaints, now), {
    pending: 3,
    overdue: 1,
    dueSoon: 1,
    nextDueCode: 'LR-D',
    nextRemaining: complaintUrgency(complaints[3], now).remaining
  });
});

test('registrar la respuesta: valida estado, texto y fecha', () => {
  const now = new Date('2026-12-24T17:00:00Z');
  const base = { createdAt: FRIDAY_NOON_LIMA, now };
  assert.match(buildComplaintResponsePatch({ ...base, status: 'cerrado' }).error, /estado/);
  assert.match(buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: '   ' }).error, /respuesta/);
  assert.match(buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: 'ok', respondedOn: '2026-12-26' }).error, /futuro/);
  assert.match(buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: 'ok', respondedOn: '2026-12-17' }).error, /anterior/);
  assert.match(buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: 'x'.repeat(4001) }).error, /4000/);

  assert.deepEqual(buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: ' Respuesta inventada ', respondedOn: '2026-12-22' }), {
    patch: { status: 'respondido', response_text: 'Respuesta inventada', responded_at: '2026-12-22T12:00:00-05:00' }
  });
  assert.equal(
    buildComplaintResponsePatch({ ...base, status: 'respondido', responseText: 'Hoy', respondedOn: '2026-12-24' }).patch.responded_at,
    now.toISOString()
  );
  assert.deepEqual(buildComplaintResponsePatch({ ...base, status: 'en_revision', responseText: '' }), {
    patch: { status: 'en_revision', response_text: null, responded_at: null }
  });
});

test('la lista de reclamos no pide datos personales del consumidor', () => {
  const columns = COMPLAINT_LIST_COLUMNS.split(',').map((c) => c.trim());
  for (const personal of ['document_number', 'document_type', 'address', 'phone', 'email', 'consumer_name', 'guardian_name']) {
    assert.ok(!columns.includes(personal), `la lista lee ${personal}`);
  }
  assert.ok(!columns.includes('*'));
});

test('la vista y el servicio de reclamos no escriben en la consola', () => {
  for (const file of ['src/components/portal/complaints/ComplaintsView.jsx', 'src/services/complaintsService.js', 'src/lib/complaints/complaintResponse.js']) {
    assert.ok(!/console\./.test(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')), `${file} usa console`);
  }
});

test('solo el administrador ve Reclamos, aunque se edite la matriz de roles', () => {
  assert.ok(isTabAllowedForRole('Admin', 'complaints'));
  for (const role of ['Colaborador', 'Socio / Cliente', 'Usuario Registrado', 'Visitante']) {
    assert.ok(!isTabAllowedForRole(role, 'complaints'), `${role} ve Reclamos`);
  }
  const edited = {
    ...DEFAULT_ROLE_DEFINITIONS,
    Colaborador: { ...DEFAULT_ROLE_DEFINITIONS.Colaborador, allowedTabs: [...DEFAULT_ROLE_DEFINITIONS.Colaborador.allowedTabs, 'complaints'] }
  };
  assert.ok(!isTabAllowedForRole('Colaborador', 'complaints', edited));
});

test('un administrador con roles guardados antes de Reclamos recibe la vista nueva', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const savedAdmin = {
      ...DEFAULT_ROLE_DEFINITIONS.Admin,
      allowedTabs: DEFAULT_ROLE_DEFINITIONS.Admin.allowedTabs.filter((t) => t !== 'complaints'),
      seenTabs: DEFAULT_ROLE_DEFINITIONS.Admin.allowedTabs.filter((t) => t !== 'complaints')
    };
    store.set('pathrimonio_role_permissions_v3', JSON.stringify({ Admin: savedAdmin }));
    assert.ok(loadRoleDefinitions().Admin.allowedTabs.includes('complaints'));
  } finally {
    delete globalThis.localStorage;
  }
});

test('la migración de reclamos es repetible y dice cómo se revierte', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261224000200_reclamos_respuesta.sql', import.meta.url), 'utf8');
  assert.match(sql, /Cómo se revierte/);
  assert.match(sql, /add column if not exists response_text/);
  assert.match(sql, /drop constraint if exists complaints_status_check/);
  assert.match(sql, /drop trigger if exists complaints_guard_update/);
  assert.match(sql, /drop policy if exists "complaints_admin_update"/);
  assert.match(sql, /grant update \(status, response_text, responded_at\) on public\.complaints to authenticated/);
  assert.match(sql, /using \(public\.is_portal_admin\(\)\)/);
});
