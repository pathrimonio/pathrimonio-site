import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const ARCHIFY_BIN = 'C:/Users/jhan4/.agents/skills/archify/bin/archify.mjs';

const DEFAULT_ARCHIFY_SOURCES = {
  smatad: [
    'F:/SMATAD/arquitectura_implementacion.html',
    'F:/SMATAD/.archify',
    'F:/SMATAD/smatad-rn-prototype/.archify',
    'private/archify/smatad-arquitectura-implementacion.html'
  ],
  pathway: [
    'F:/Pathway/arquitectura_implementacion.html',
    'F:/Pathway/.archify',
    'private/archify/pathway-architecture.html'
  ],
  'core-hub': ['private/archify/core-hub-architecture.html'],
  'portal-admin': ['private/archify/portal-admin-architecture.html'],
  'pathrimonio-site': ['private/archify/pathrimonio-site-architecture.html']
};

function slugifyName(input) {
  return String(input || 'diagram')
    .toLowerCase()
    .replace(/\.html?$/i, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '') || 'arquitectura-implementacion';
}

function dirnameCandidateDir(entryPath, rootDir) {
  const abs = (entryPath.startsWith('public/') || entryPath.startsWith('private/')) ? resolve(rootDir, entryPath) : resolve(entryPath);
  if (existsSync(abs) && statSync(abs).isDirectory()) return abs;
  return resolve(abs, '..');
}

function collectHtmlFiles(entryPath, depth = 0, out = []) {
  if (!entryPath || depth > 3 || !existsSync(entryPath)) return out;
  const st = statSync(entryPath);
  if (st.isFile()) {
    if (/\.html?$/i.test(entryPath)) out.push(resolve(entryPath));
    return out;
  }
  if (st.isDirectory()) {
    for (const entry of readdirSync(entryPath, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      collectHtmlFiles(join(entryPath, entry.name), depth + 1, out);
    }
  }
  return out;
}

function findFirstCandidateJson(entryPath, depth = 0) {
  if (!entryPath || depth > 3 || !existsSync(entryPath)) return null;
  const st = statSync(entryPath);
  if (st.isDirectory()) {
    const entries = readdirSync(entryPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && /^candidate.*\.json$/i.test(entry.name)) {
        return join(entryPath, entry.name);
      }
    }
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name !== 'node_modules') {
        const nested = findFirstCandidateJson(join(entryPath, entry.name), depth + 1);
        if (nested) return nested;
      }
    }
  }
  return null;
}

function parseArchifyHtmlMeta(filePath, projectId) {
  const htmlContent = readFileSync(filePath, 'utf8');
  const titleMatch = htmlContent.match(/<title>(.*?)<\/title>/i);
  const rawTitle = titleMatch ? titleMatch[1].replace(/\s*·\s*Diagrama\s*$/i, '').trim() : basename(filePath, '.html');
  const genMatch = htmlContent.match(/<meta\s+name="generator"\s+content="([^"]+)"/i);
  const generatorVersion = genMatch ? genMatch[1].trim() : 'archify 3.3.0';
  const fileBase = basename(filePath, '.html');
  const cleanSlug = fileBase.replace(new RegExp(`^${projectId}-`, 'i'), '').replace(/_/g, '-');
  let slug = slugifyName(cleanSlug || fileBase);
  if (slug === 'architecture') {
    slug = projectId === 'smatad' && filePath.includes('20261025')
      ? 'arquitectura-operativa'
      : 'arquitectura-implementacion';
  }
  return {
    projectId,
    slug,
    title: rawTitle || fileBase,
    diagramType: 'architecture',
    htmlContent,
    generatorVersion,
    sourcePath: filePath,
    sizeBytes: statSync(filePath).size,
    metadata: {
      isPrimary: slug === 'arquitectura-implementacion',
      syncedFromLocalhost: true
    }
  };
}

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        rejectBody(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolveBody(raw ? JSON.parse(raw) : {});
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

function archifyLocalDevPlugin() {
  return {
    name: 'pathrimonio-archify-dev-sync',
    configureServer(server) {
      server.middlewares.use('/api/archify/sync', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, mode: 'dev-archify-bridge', cliAvailable: existsSync(ARCHIFY_BIN) }));
            return;
          }
          next();
          return;
        }

        const remoteIp = req.socket?.remoteAddress || '';
        const isLoopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteIp);
        if (!isLoopback) {
          res.statusCode = 403;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Archify local bridge only allows loopback requests.' }));
          return;
        }

        try {
          const body = await readJsonBody(req);
          const projectId = String(body.projectId || 'pathway').trim();
          const customRepoPath = body.repoPath ? String(body.repoPath).trim() : '';
          const customHtmlPath = body.htmlPath ? String(body.htmlPath).trim() : '';
          const shouldRegenerate = Boolean(body.regenerate);

          const htmlSet = new Set();
          if (customHtmlPath && existsSync(customHtmlPath)) {
            collectHtmlFiles(customHtmlPath, 0, []).forEach((f) => htmlSet.add(f));
          }
          if (customRepoPath && existsSync(customRepoPath)) {
            collectHtmlFiles(join(customRepoPath, 'arquitectura_implementacion.html'), 0, []).forEach((f) => htmlSet.add(f));
            collectHtmlFiles(join(customRepoPath, '.archify'), 0, []).forEach((f) => htmlSet.add(f));
          }

          if (!customHtmlPath && !customRepoPath) {
            for (const candidatePath of DEFAULT_ARCHIFY_SOURCES[projectId] || []) {
              const abs = (candidatePath.startsWith('public/') || candidatePath.startsWith('private/'))
                ? resolve(server.config.root, candidatePath)
                : candidatePath;
              collectHtmlFiles(abs, 0, []).forEach((f) => htmlSet.add(f));
            }
          }

          if (htmlSet.size === 0 || shouldRegenerate) {
            const candidateDirs = [
              ...(customRepoPath ? [join(customRepoPath, '.archify')] : []),
              ...(DEFAULT_ARCHIFY_SOURCES[projectId] || [])
            ];
            if (existsSync(ARCHIFY_BIN)) {
              for (const dir of candidateDirs) {
                const candidate = findFirstCandidateJson(dir);
                if (candidate) {
                  const targetHtml = resolve(dirnameCandidateDir(dir, server.config.root), `${projectId}-arquitectura-implementacion.html`);
                  await execFileAsync('node', [ARCHIFY_BIN, 'render', 'architecture', candidate, targetHtml, '--quality', 'showcase'], {
                    timeout: 30000
                  });
                  if (existsSync(targetHtml)) htmlSet.add(targetHtml);
                  break;
                }
              }
            }
          }

          const bySlug = new Map();
          for (const htmlFile of htmlSet) {
            const parsed = parseArchifyHtmlMeta(htmlFile, projectId);
            const existing = bySlug.get(parsed.slug);
            if (!existing || parsed.metadata.isPrimary) {
              bySlug.set(parsed.slug, parsed);
            }
          }
          const artifacts = Array.from(bySlug.values());

          let supabaseSynced = false;
          if (artifacts.length > 0) {
            try {
              const { getSupabaseClient } = await import('./mcp/supabaseClient.mjs');
              const { supabase, authMode } = await getSupabaseClient();
              if (authMode === 'service_role' || authMode === 'authenticated') {
                for (const art of artifacts) {
                  await supabase.from('project_architecture_artifacts').upsert({
                    project_id: art.projectId,
                    slug: art.slug,
                    title: art.title,
                    diagram_type: art.diagramType,
                    html_content: art.htmlContent,
                    generator_version: art.generatorVersion,
                    source_path: art.sourcePath,
                    size_bytes: art.sizeBytes,
                    metadata: art.metadata
                  }, { onConflict: 'project_id,slug' });
                }
                supabaseSynced = true;
              }
            } catch (_) {
              supabaseSynced = false;
            }
          }

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            ok: true,
            projectId,
            syncedCount: artifacts.length,
            supabaseSynced,
            artifacts
          }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
      });
    }
  };
}

function seoLocalPlugin() {
  const registerMiddlewares = (middlewares, rootDir, isPreview) => {
    middlewares.use('/robots.txt', async (req, res) => {
      const { default: robotsHandler } = await import('./api/_lib/robotsTxt.js');
      const wrappedRes = {
        statusCode: 200,
        setHeader: (k, v) => res.setHeader(k, v),
        status(code) {
          res.statusCode = code;
          return this;
        },
        send(body) {
          res.end(body);
          return this;
        }
      };
      return robotsHandler(req, wrappedRes);
    });

    middlewares.use('/sitemap.xml', async (req, res) => {
      const { default: sitemapHandler } = await import('./api/_lib/sitemapXml.js');
      const wrappedRes = {
        statusCode: 200,
        setHeader: (k, v) => res.setHeader(k, v),
        status(code) {
          res.statusCode = code;
          return this;
        },
        send(body) {
          res.end(body);
          return this;
        }
      };
      return sitemapHandler(req, wrappedRes);
    });

    if (isPreview) {
      middlewares.use((req, _res, next) => {
        const rawUrl = (req.url || '/').split('?')[0];
        if (rawUrl.startsWith('/legal/') && !rawUrl.endsWith('.html')) {
          const candidateHtml = resolve(rootDir, 'dist', `${rawUrl.replace(/^\/+/, '')}.html`);
          if (existsSync(candidateHtml)) {
            req.url = `${rawUrl}.html`;
          }
        }
        next();
      });
    }
  };

  return {
    name: 'pathrimonio-seo-local',
    configureServer(server) {
      registerMiddlewares(server.middlewares, server.config.root, false);
    },
    configurePreviewServer(server) {
      registerMiddlewares(server.middlewares, server.config.root, true);
    }
  };
}

function resolveApiV1Route(pathname) {
  if (pathname === '/api/v1/formalia/quota') {
    return { file: 'api/v1/formalia/sessions.js', params: { action: 'quota' } };
  }
  if (pathname === '/api/v1/formalia/sessions/claim') {
    return { file: 'api/v1/formalia/sessions.js', params: { action: 'claim' } };
  }
  if (pathname === '/api/v1/formalia/sessions') {
    return { file: 'api/v1/formalia/sessions.js', params: {} };
  }
  if (pathname === '/api/v1/formalia/archive') {
    return { file: 'api/v1/formalia/archive.js', params: {} };
  }
  if (pathname === '/api/v1/quotes') {
    return { file: 'api/v1/forms.js', params: { form: 'quotes' } };
  }
  if (pathname === '/api/v1/complaints') {
    return { file: 'api/v1/forms.js', params: { form: 'complaints' } };
  }
  if (pathname === '/api/v1/admin/api-usage') {
    return { file: 'api/v1/admin/api-usage.js', params: {} };
  }

  const sessSubMatch = pathname.match(/^\/api\/v1\/formalia\/sessions\/([^/]+)\/(message|artifacts|export|to-quote)$/);
  if (sessSubMatch) {
    return {
      file: `api/v1/formalia/sessions/[id]/${sessSubMatch[2]}.js`,
      params: { id: decodeURIComponent(sessSubMatch[1]) }
    };
  }

  const wsBpSubMatch = pathname.match(/^\/api\/v1\/workspaces\/([^/]+)\/blueprint(?:\/(stories|layout))?$/);
  if (wsBpSubMatch) {
    return {
      file: 'api/v1/workspaces.js',
      params: {
        id: decodeURIComponent(wsBpSubMatch[1]),
        action: wsBpSubMatch[2] || 'blueprint'
      }
    };
  }

  return null;
}

// Mismas reescrituras que Vercel: sin ellas, en localhost Pathcom (chat, consumo, historial, memoria...)
// caía al HTML de la SPA y el chat trabajaba solo en el navegador, sin servidor ni medición de tokens.
let vercelApiRewrites = null;
function loadVercelApiRewrites(rootDir) {
  if (vercelApiRewrites) return vercelApiRewrites;
  try {
    const config = JSON.parse(readFileSync(resolve(rootDir, 'vercel.json'), 'utf8'));
    vercelApiRewrites = (config.rewrites || [])
      .filter((rule) => rule.source?.startsWith('/api/') && rule.destination?.startsWith('/api/'))
      .map((rule) => {
        const names = [];
        const pattern = rule.source.replace(/:(\w+)/g, (_, name) => {
          names.push(name);
          return '([^/]+)';
        });
        return { regex: new RegExp(`^${pattern}$`), names, destination: rule.destination };
      });
  } catch {
    vercelApiRewrites = [];
  }
  return vercelApiRewrites;
}

function resolveVercelApiRoute(pathname, rootDir) {
  for (const rule of loadVercelApiRewrites(rootDir)) {
    const match = pathname.match(rule.regex);
    if (!match) continue;
    let destination = rule.destination;
    rule.names.forEach((name, index) => {
      destination = destination.split(`:${name}`).join(match[index + 1]);
    });
    const [destPath, destQuery = ''] = destination.split('?');
    return { file: `${destPath.slice(1)}.js`, params: Object.fromEntries(new URLSearchParams(destQuery)) };
  }
  if (!/^\/api\/v1\/[\w/-]+$/.test(pathname)) return null;
  const directFile = `${pathname.slice(1)}.js`;
  return existsSync(resolve(rootDir, directFile)) ? { file: directFile, params: {} } : null;
}

function apiV1LocalPlugin() {
  return {
    name: 'pathrimonio-vercel-api-local',
    configureServer(server) {
      // Habilita local_repo_tool de Pathcom: solo el servidor de desarrollo puede leer los repositorios del equipo.
      process.env.PATHCOM_LOCAL_FILES = '1';
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        const parsedUrl = new URL(rawUrl, 'http://localhost');
        if (!parsedUrl.pathname.startsWith('/api/v1/')) {
          return next();
        }

        const matched =
          resolveApiV1Route(parsedUrl.pathname) || resolveVercelApiRoute(parsedUrl.pathname, server.config.root);
        if (!matched) {
          return next();
        }

        const absHandler = resolve(server.config.root, matched.file);
        if (!existsSync(absHandler)) {
          return next();
        }

        try {
          const query = {};
          parsedUrl.searchParams.forEach((v, k) => {
            query[k] = v;
          });
          req.query = { ...query, ...matched.params };

          if (req.method !== 'GET' && req.method !== 'HEAD' && req.body === undefined) {
            req.body = await readJsonBody(req).catch(() => ({}));
          }

          let ended = false;
          const wrappedRes = {
            statusCode: 200,
            setHeader: (k, v) => res.setHeader(k, v),
            status(code) {
              res.statusCode = code;
              this.statusCode = code;
              return this;
            },
            json(payload) {
              if (ended) return this;
              ended = true;
              if (!res.getHeader('Content-Type')) {
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
              }
              res.end(JSON.stringify(payload));
              return this;
            },
            send(body) {
              if (ended) return this;
              ended = true;
              if (typeof body === 'object' && body !== null && !Buffer.isBuffer(body)) {
                if (!res.getHeader('Content-Type')) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                }
                res.end(JSON.stringify(body));
              } else {
                res.end(body ?? '');
              }
              return this;
            }
          };

          const mod = await import(pathToFileURL(absHandler).href);
          if (typeof mod?.default === 'function') {
            await mod.default(req, wrappedRes);
            if (!ended && !res.writableEnded) {
              res.end();
            }
            return;
          }
          return next();
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err?.message || 'Local API bridge error' }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const rootDir = process.cwd();
  const loaded = loadEnv(mode, rootDir, '');
  Object.entries(loaded).forEach(([k, v]) => {
    if (process.env[k] === undefined && v !== undefined) {
      process.env[k] = v;
    }
  });

  return {
    plugins: [react(), archifyLocalDevPlugin(), seoLocalPlugin(), apiV1LocalPlugin()],
    server: {
      port: 3000,
      open: false
    }
  };
});
