import handleComplaint from '../_lib/forms/complaints.js';
import handleQuote from '../_lib/forms/quotes.js';

// Cotizaciones y Libro de Reclamaciones comparten función porque el plan Hobby de Vercel admite 12.
// Las rutas públicas /api/v1/quotes y /api/v1/complaints llegan aquí por rewrites de vercel.json.
const FORM_HANDLERS = {
  quotes: handleQuote,
  complaints: handleComplaint
};

export function resolveForm(req) {
  const fromQuery = req.query?.form;
  if (fromQuery) return String(fromQuery);
  const path = String(req.url || '').split('?')[0];
  const match = path.match(/\/api\/v1\/(quotes|complaints)\/?$/);
  return match ? match[1] : null;
}

export default async function handler(req, res) {
  const form = resolveForm(req);
  const handle = FORM_HANDLERS[form];
  if (!handle) {
    return res.status(404).json({ error: 'Formulario no encontrado.' });
  }
  return handle(req, res);
}
