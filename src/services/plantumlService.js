import plantumlEncoder from 'plantuml-encoder';

const PLANTUML_CDN_BASE = 'https://www.plantuml.com/plantuml';

export function encodePlantUML(pumlCode = '') {
  if (!pumlCode || !pumlCode.trim()) return '';
  return plantumlEncoder.encode(pumlCode.trim());
}

export function getPlantUMLUrls(pumlCode = '') {
  const encoded = encodePlantUML(pumlCode);
  if (!encoded) {
    return { encoded: '', svgUrl: '', pngUrl: '', epsUrl: '' };
  }

  return {
    encoded,
    svgUrl: `${PLANTUML_CDN_BASE}/svg/${encoded}`,
    pngUrl: `${PLANTUML_CDN_BASE}/png/${encoded}`,
    epsUrl: `${PLANTUML_CDN_BASE}/eps/${encoded}`,
    apiProxySvgUrl: `/api/puml-render?format=svg&puml=${encodeURIComponent(pumlCode)}`
  };
}

export async function fetchPlantUMLSvg(pumlCode = '') {
  if (!pumlCode || !pumlCode.trim()) {
    throw new Error('Código PlantUML vacío');
  }

  const encoded = encodePlantUML(pumlCode);
  const directCdnUrl = `${PLANTUML_CDN_BASE}/svg/${encoded}`;

  try {
    const apiRes = await fetch('/api/puml-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ puml: pumlCode, format: 'svg' })
    });

    if (apiRes.ok) {
      const svgText = await apiRes.text();
      if (svgText && svgText.includes('<svg')) {
        return svgText;
      }
    }
  } catch {
    // API route might be unreachable in local Vite dev without Vercel CLI
  }

  const cdnRes = await fetch(directCdnUrl);
  if (!cdnRes.ok) {
    throw new Error(`Error al renderizar PlantUML (${cdnRes.status})`);
  }
  return await cdnRes.text();
}

export async function downloadPlantUMLGraphic(pumlCode = '', filenameBase = 'diagrama', format = 'svg') {
  const targetFormat = ['svg', 'png', 'eps'].includes(format) ? format : 'svg';
  const encoded = encodePlantUML(pumlCode);
  if (!encoded) return;

  const downloadUrl = `${PLANTUML_CDN_BASE}/${targetFormat}/${encoded}`;
  const filename = `${filenameBase}.${targetFormat}`;

  try {
    const response = await fetch(downloadUrl);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch (error) {
    console.error('[PlantUML] Error al descargar gráfico:', error);
    window.open(downloadUrl, '_blank');
  }
}
