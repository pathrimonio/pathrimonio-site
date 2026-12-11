import robotsHandler from './_lib/robotsTxt.js';
import sitemapHandler from './_lib/sitemapXml.js';

// robots.txt y sitemap.xml comparten función para no pasar el límite de 12 funciones de Vercel Hobby.
export default function handler(req, res) {
  const file = new URL(req.url || '/', 'http://localhost').searchParams.get('file');
  if (file === 'sitemap') return sitemapHandler(req, res);
  return robotsHandler(req, res);
}
