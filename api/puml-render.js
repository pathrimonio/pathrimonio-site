import plantumlEncoder from 'plantuml-encoder';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  let pumlSource = '';
  let format = 'svg';

  if (req.method === 'GET') {
    pumlSource = req.query.puml || req.query.source || '';
    if (req.query.format) format = String(req.query.format).toLowerCase();
  } else if (req.method === 'POST') {
    if (typeof req.body === 'string') {
      try {
        const parsed = JSON.parse(req.body);
        pumlSource = parsed.puml || parsed.source || '';
        if (parsed.format) format = String(parsed.format).toLowerCase();
      } catch {
        pumlSource = req.body;
      }
    } else if (req.body && typeof req.body === 'object') {
      pumlSource = req.body.puml || req.body.source || '';
      if (req.body.format) format = String(req.body.format).toLowerCase();
    }
  }

  if (!pumlSource || !pumlSource.trim()) {
    return res.status(400).json({ error: 'Falta el código fuente PlantUML (.puml).' });
  }

  try {
    const encoded = plantumlEncoder.encode(pumlSource.trim());
    const baseUrl = 'https://www.plantuml.com/plantuml';

    if (format === 'json') {
      return res.status(200).json({
        ok: true,
        encoded,
        svgUrl: `${baseUrl}/svg/${encoded}`,
        pngUrl: `${baseUrl}/png/${encoded}`,
        epsUrl: `${baseUrl}/eps/${encoded}`,
        sourceLength: pumlSource.length
      });
    }

    const targetFormat = ['svg', 'png', 'eps'].includes(format) ? format : 'svg';
    const targetUrl = `${baseUrl}/${targetFormat}/${encoded}`;

    const upstreamRes = await fetch(targetUrl);
    if (!upstreamRes.ok) {
      return res.status(upstreamRes.status).json({
        error: `Error al procesar PlantUML desde el motor gráfico (HTTP ${upstreamRes.status})`
      });
    }

    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');

    if (targetFormat === 'svg') {
      const svgText = await upstreamRes.text();
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      return res.status(200).send(svgText);
    } else if (targetFormat === 'png') {
      const arrayBuffer = await upstreamRes.arrayBuffer();
      res.setHeader('Content-Type', 'image/png');
      return res.status(200).send(Buffer.from(arrayBuffer));
    } else {
      const arrayBuffer = await upstreamRes.arrayBuffer();
      res.setHeader('Content-Type', 'application/postscript');
      return res.status(200).send(Buffer.from(arrayBuffer));
    }
  } catch (error) {
    return res.status(500).json({
      error: 'Error interno al generar el gráfico PlantUML',
      message: error?.message || 'Error desconocido'
    });
  }
}
