import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

export const INTERFACE_CAPTURES_BUCKET = 'interface-captures';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

const EXT_BY_FORMAT = {
  png: '.png',
  jpeg: '.jpg',
  jpg: '.jpg',
  webp: '.webp',
  gif: '.gif'
};

export const VIEWPORT_PRESETS = {
  desktop: { label: 'desktop', width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
  laptop: { label: 'laptop', width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1 },
  tablet: { label: 'tablet', width: 834, height: 1112, isMobile: true, deviceScaleFactor: 1 },
  mobile: { label: 'mobile', width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 }
};

export function sanitizeSegment(value, fallback = 'item') {
  const clean = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/(^-+|-+$)/g, '');
  return clean || fallback;
}

/**
 * Parsea la columna `public.interfaces.image`, que puede contener:
 * - null / ''
 * - un string único (URL HTTPS o Data URL)
 * - un JSON array serializado de strings
 */
export function parseStoredImages(rawImage) {
  if (!rawImage) return [];
  if (Array.isArray(rawImage)) {
    return Array.from(new Set(rawImage.map((u) => String(u || '').trim()).filter(Boolean)));
  }
  const str = String(rawImage).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.map((u) => String(u || '').trim()).filter(Boolean)));
      }
    } catch (_) {}
  }
  return [str];
}

export function serializeInterfaceImages(images = []) {
  const clean = Array.from(new Set((images || []).map((u) => String(u || '').trim()).filter(Boolean)));
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean);
}

export function mergeInterfaceImages(existingRaw, incomingUrls = [], mode = 'replace') {
  const incoming = Array.from(new Set((incomingUrls || []).map((u) => String(u || '').trim()).filter(Boolean)));
  const existing = parseStoredImages(existingRaw);
  if (incoming.length === 0) return existing;
  if (mode === 'append') {
    return Array.from(new Set([...existing, ...incoming]));
  }
  return incoming;
}

/**
 * Resume imágenes de forma segura para listados MCP sin inundar contexto con Base64 largo.
 */
export function summarizeImagesForListing(rawImage) {
  const list = parseStoredImages(rawImage);
  return {
    images_count: list.length,
    images: list.map((src) =>
      src.startsWith('data:image/')
        ? `[inline-base64 len=${src.length}]`
        : src
    )
  };
}

export function inferMimeAndExt(filePath = '', explicitFormat = '') {
  const fmt = String(explicitFormat || '').trim().toLowerCase();
  if (fmt && EXT_BY_FORMAT[fmt]) {
    const ext = EXT_BY_FORMAT[fmt];
    return { ext, mimeType: MIME_BY_EXT[ext] };
  }
  const ext = extname(String(filePath || '')).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    throw new Error(`Formato de imagen no soportado "${ext || explicitFormat}". Usa .png, .jpg, .jpeg, .webp o .gif.`);
  }
  return { ext, mimeType };
}

/**
 * Extrae dimensiones reales (width, height, aspectRatio) desde el encabezado binario
 * de PNG, JPEG, GIF o WebP en memoria, sin dependencias externas.
 */
export function detectImageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return null;

  // PNG: signature + IHDR chunk (width @ 16, height @ 20)
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) {
      return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
    }
  }

  // GIF87a / GIF89a
  if (buffer.length >= 10 && buffer.toString('ascii', 0, 3) === 'GIF') {
    const width = buffer.readUInt16LE(6);
    const height = buffer.readUInt16LE(8);
    if (width > 0 && height > 0) {
      return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
    }
  }

  // WebP (RIFF....WEBP)
  if (
    buffer.length >= 30 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buffer.length >= 30) {
      const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      if (width > 0 && height > 0) {
        return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
      }
    }
    if (chunk === 'VP8 ' && buffer.length >= 30) {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      if (width > 0 && height > 0) {
        return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
      }
    }
    if (chunk === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      if (width > 0 && height > 0) {
        return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
      }
    }
  }

  // JPEG (SOF0..SOF3 / SOF5..SOF7 / SOF9..SOF11 / SOF13..SOF15)
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        offset += 2;
        continue;
      }
      const segmentLen = buffer.readUInt16BE(offset + 2);
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 9 < buffer.length) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) {
          return { width, height, aspectRatio: Number((width / height).toFixed(4)) };
        }
      }
      if (segmentLen < 2) break;
      offset += 2 + segmentLen;
    }
  }

  return null;
}

export function buildCaptureStoragePath({
  projectId,
  interfaceId,
  slotLabel = 'screen',
  ext = '.png',
  timestamp = Date.now()
}) {
  const safeProj = sanitizeSegment(projectId, 'project');
  const safeIface = sanitizeSegment(interfaceId, 'interface');
  const safeSlot = sanitizeSegment(slotLabel, 'screen');
  const cleanExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  return `${safeProj}/${safeIface}/${timestamp}-${safeSlot}${cleanExt}`;
}

export function normalizeViewports(viewportsInput) {
  if (!Array.isArray(viewportsInput) || viewportsInput.length === 0) {
    return [{ ...VIEWPORT_PRESETS.desktop, fullPage: false }];
  }
  return viewportsInput.map((entry, idx) => {
    if (typeof entry === 'string') {
      const key = entry.trim().toLowerCase();
      const preset = VIEWPORT_PRESETS[key];
      if (!preset) {
        throw new Error(`Viewport preset desconocido "${entry}". Usa desktop, laptop, tablet o mobile.`);
      }
      return { ...preset, fullPage: false };
    }
    const base = VIEWPORT_PRESETS[String(entry?.preset || '').toLowerCase()] || VIEWPORT_PRESETS.desktop;
    const width = Number(entry?.width || base.width);
    const height = Number(entry?.height || base.height);
    if (!Number.isFinite(width) || width < 240 || !Number.isFinite(height) || height < 240) {
      throw new Error(`Dimensiones de viewport inválidas en índice ${idx}: ${width}x${height}`);
    }
    return {
      label: sanitizeSegment(entry?.label || (width < 600 ? 'mobile' : 'desktop'), `view-${idx + 1}`),
      width: Math.round(width),
      height: Math.round(height),
      isMobile: typeof entry?.is_mobile === 'boolean' ? entry.is_mobile : width < 768,
      deviceScaleFactor: Number(entry?.device_scale_factor || (width < 600 ? 2 : 1)),
      fullPage: typeof entry?.full_page === 'boolean' ? entry.full_page : undefined
    };
  });
}

/**
 * Encuentra el ejecutable de Chromium/Chrome/Edge disponible localmente para Playwright.
 */
export function resolveBrowserExecutablePath(customPath = '') {
  const explicit = String(customPath || process.env.PATHRIMONIO_CHROME_PATH || '').trim();
  if (explicit && existsSync(explicit)) return explicit;

  try {
    const pwDefault = chromium.executablePath();
    if (pwDefault && existsSync(pwDefault)) return pwDefault;
  } catch (_) {}

  const pwCacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : '',
    process.env.HOME ? join(process.env.HOME, '.cache', 'ms-playwright') : ''
  ].filter(Boolean);

  for (const cacheRoot of pwCacheDirs) {
    if (!existsSync(cacheRoot)) continue;
    let entries = [];
    try {
      entries = readdirSync(cacheRoot).sort().reverse();
    } catch (_) {
      continue;
    }

    const candidates = [
      { prefix: 'chromium_headless_shell-', subs: ['chrome-headless-shell-win64/chrome-headless-shell.exe', 'chrome-headless-shell-linux/chrome-headless-shell', 'chrome-linux/headless_shell'] },
      { prefix: 'chromium-', subs: ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'] }
    ];

    for (const group of candidates) {
      for (const dirName of entries) {
        if (!dirName.startsWith(group.prefix)) continue;
        for (const sub of group.subs) {
          const full = join(cacheRoot, dirName, sub);
          if (existsSync(full)) return full;
        }
      }
    }
  }

  const systemCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];

  for (const candidate of systemCandidates) {
    if (existsSync(candidate)) return candidate;
  }

  throw new Error(
    'No se encontró Chromium/Chrome/Edge local para Playwright. Instala navegadores con `npx playwright install chromium` o define PATHRIMONIO_CHROME_PATH.'
  );
}

/**
 * Captura screenshots con Playwright desde una URL local o remota sin dejar instancias abiertas.
 */
export async function captureScreenshotsWithPlaywright({
  url,
  viewports,
  wait_for_selector,
  wait_ms = 600,
  full_page = false,
  fill_steps = [],
  click_selectors = [],
  init_local_storage = null,
  route_mocks = [],
  format = 'png',
  quality = 90,
  executable_path = '',
  save_local_dir = '',
  interface_id = 'screen'
}) {
  const cleanUrl = String(url || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error(`La URL "${url}" debe iniciar con http:// o https://`);
  }

  const screenshotType = String(format || 'png').toLowerCase() === 'jpeg' || String(format || '').toLowerCase() === 'jpg'
    ? 'jpeg'
    : 'png';
  const ext = screenshotType === 'jpeg' ? '.jpg' : '.png';
  const mimeType = MIME_BY_EXT[ext];
  const settleMs = Math.max(0, Math.min(Number(wait_ms ?? 600), 15000));
  const normalizedViewports = normalizeViewports(viewports);
  const resolvedExecutable = resolveBrowserExecutablePath(executable_path);

  const browser = await chromium.launch({
    headless: true,
    executablePath: resolvedExecutable,
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });

  const captures = [];
  try {
    for (const vp of normalizedViewports) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        deviceScaleFactor: vp.deviceScaleFactor || 1
      });

      if (init_local_storage && typeof init_local_storage === 'object') {
        const entries = Object.entries(init_local_storage).map(([k, v]) => [String(k), String(v)]);
        await context.addInitScript((pairs) => {
          try {
            for (const [k, v] of pairs) window.localStorage.setItem(k, v);
          } catch (_) {}
        }, entries);
      }

      if (Array.isArray(route_mocks) && route_mocks.length > 0) {
        for (const mock of route_mocks) {
          if (!mock?.url_pattern) continue;
          const status = Number(mock.status || 200);
          const contentType = mock.content_type || 'application/json; charset=utf-8';
          const bodyStr = typeof mock.body === 'string'
            ? mock.body
            : JSON.stringify(mock.body ?? {});
          await context.route(mock.url_pattern, (route) =>
            route.fulfill({
              status,
              contentType,
              headers: { 'Access-Control-Allow-Origin': '*' },
              body: bodyStr
            })
          );
        }
      }

      const page = await context.newPage();
      try {
        await page.goto(cleanUrl, { waitUntil: 'load', timeout: 30000 });
        await page.waitForLoadState('networkidle', { timeout: 2500 }).catch(() => {});

        if (Array.isArray(fill_steps)) {
          for (const step of fill_steps) {
            if (!step?.selector) continue;
            await page.locator(step.selector).first().fill(String(step.value ?? ''), { timeout: 10000 });
          }
        }

        if (Array.isArray(click_selectors)) {
          for (const sel of click_selectors) {
            if (!sel) continue;
            await page.locator(sel).first().click({ timeout: 10000 });
          }
        }

        if (wait_for_selector) {
          await page.locator(wait_for_selector).first().waitFor({ state: 'visible', timeout: 15000 });
        }

        if (settleMs > 0) {
          await page.waitForTimeout(settleMs);
        }

        const useFullPage = typeof vp.fullPage === 'boolean' ? vp.fullPage : Boolean(full_page);
        const buffer = await page.screenshot({
          type: screenshotType,
          fullPage: useFullPage,
          ...(screenshotType === 'jpeg' ? { quality: Math.max(20, Math.min(Number(quality || 90), 100)) } : {})
        });

        const dims = detectImageDimensions(buffer);
        let localFilePath = null;
        if (save_local_dir) {
          const targetDir = resolve(save_local_dir);
          mkdirSync(targetDir, { recursive: true });
          localFilePath = join(targetDir, `${sanitizeSegment(interface_id)}-${vp.label}${ext}`);
          writeFileSync(localFilePath, buffer);
        }

        captures.push({
          label: vp.label,
          width: dims?.width || vp.width,
          height: dims?.height || vp.height,
          aspectRatio: dims?.aspectRatio || Number((vp.width / vp.height).toFixed(4)),
          buffer,
          mimeType,
          ext,
          localFilePath
        });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  return captures;
}

export async function ensureInterfaceCapturesBucket(supabase) {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (!error && Array.isArray(buckets) && buckets.some((b) => b.id === INTERFACE_CAPTURES_BUCKET)) {
    return;
  }
  const { error: createErr } = await supabase.storage.createBucket(INTERFACE_CAPTURES_BUCKET, {
    public: true,
    fileSizeLimit: 10485760,
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
  });
  if (createErr && !/already exists/i.test(createErr.message || '')) {
    throw createErr;
  }
}

export async function uploadCaptureItemToStorage(supabase, {
  projectId,
  interfaceId,
  slotLabel,
  buffer,
  mimeType,
  ext,
  timestamp = Date.now()
}) {
  await ensureInterfaceCapturesBucket(supabase);
  const storagePath = buildCaptureStoragePath({ projectId, interfaceId, slotLabel, ext, timestamp });

  const { error: uploadErr } = await supabase.storage
    .from(INTERFACE_CAPTURES_BUCKET)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      cacheControl: '3600',
      upsert: true
    });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage
    .from(INTERFACE_CAPTURES_BUCKET)
    .getPublicUrl(storagePath);

  if (!urlData?.publicUrl) {
    throw new Error(`No se pudo resolver publicUrl para "${storagePath}".`);
  }

  return {
    storagePath,
    publicUrl: urlData.publicUrl
  };
}

export function readLocalImageFile(filePath, repoRoot = '') {
  const rawPath = String(filePath || '').trim();
  if (!rawPath) throw new Error('Debes indicar file_path de la imagen local.');
  const resolved = repoRoot ? resolve(repoRoot, rawPath) : resolve(rawPath);
  if (!existsSync(resolved)) {
    throw new Error(`No existe el archivo de imagen local: "${resolved}"`);
  }
  const { ext, mimeType } = inferMimeAndExt(resolved);
  const buffer = readFileSync(resolved);
  if (!buffer || buffer.length === 0) {
    throw new Error(`El archivo "${resolved}" está vacío.`);
  }
  const dims = detectImageDimensions(buffer);
  return {
    resolvedPath: resolved,
    ext,
    mimeType,
    buffer,
    width: dims?.width || null,
    height: dims?.height || null,
    aspectRatio: dims?.aspectRatio || null
  };
}
