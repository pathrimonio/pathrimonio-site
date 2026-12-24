import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

const { default: formsHandler, resolveForm } = await import('../api/v1/forms.js');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('resolveForm toma el formulario de la query del rewrite o de la ruta pública', () => {
  assert.equal(resolveForm({ query: { form: 'quotes' }, url: '/api/v1/forms?form=quotes' }), 'quotes');
  assert.equal(resolveForm({ query: {}, url: '/api/v1/complaints' }), 'complaints');
  assert.equal(resolveForm({ query: {}, url: '/api/v1/quotes/?x=1' }), 'quotes');
  assert.equal(resolveForm({ query: {}, url: '/api/v1/forms' }), null);
});

test('un formulario desconocido responde 404', async () => {
  const res = mockRes();
  await formsHandler({ method: 'POST', query: { form: 'otro' }, url: '/api/v1/forms?form=otro', body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test('cotizaciones conserva sus validaciones al pasar por /api/v1/forms', async () => {
  const getRes = mockRes();
  await formsHandler({ method: 'GET', query: { form: 'quotes' }, url: '/api/v1/forms?form=quotes' }, getRes);
  assert.equal(getRes.statusCode, 405);

  const noConsent = mockRes();
  await formsHandler({ method: 'POST', query: { form: 'quotes' }, url: '/api/v1/forms?form=quotes', body: {} }, noConsent);
  assert.equal(noConsent.statusCode, 400);
  assert.match(noConsent.body.error, /Política de Privacidad/);
});

test('reclamaciones conserva sus validaciones al pasar por /api/v1/forms', async () => {
  const missing = mockRes();
  await formsHandler(
    { method: 'POST', query: {}, url: '/api/v1/complaints', body: { privacy_policy_accepted: true, consumer_name: 'Ana' } },
    missing
  );
  assert.equal(missing.statusCode, 400);
  assert.match(missing.body.error, /Faltan campos/);
});

test('vercel.json enruta las URLs públicas de formularios y el despliegue cabe en 12 funciones', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const rewrite = (source) => config.rewrites.find((r) => r.source === source)?.destination;
  assert.equal(rewrite('/api/v1/quotes'), '/api/v1/forms?form=quotes');
  assert.equal(rewrite('/api/v1/complaints'), '/api/v1/forms?form=complaints');

  // Vercel cuenta como función cada archivo de api/ fuera de carpetas que empiezan con "_".
  const apiDir = fileURLToPath(new URL('../api/', import.meta.url));
  const countFunctions = (dir) =>
    readdirSync(dir).reduce((total, name) => {
      if (name.startsWith('_')) return total;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return total + countFunctions(full);
      return total + (/\.(m?js|ts)$/.test(name) ? 1 : 0);
    }, 0);
  assert.ok(countFunctions(apiDir) <= 12, `Hay ${countFunctions(apiDir)} funciones en api/; el plan Hobby admite 12.`);
});
