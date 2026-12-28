#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import plantumlEncoder from 'plantuml-encoder';
import { getSupabaseClient } from './supabaseClient.mjs';
import {
  captureScreenshotsWithPlaywright,
  mergeInterfaceImages,
  parseStoredImages,
  readLocalImageFile,
  serializeInterfaceImages,
  summarizeImagesForListing,
  uploadCaptureItemToStorage
} from './interfaceCapture.mjs';
import {
  buildNodePayloadsForPath,
  extractAbstractRecordsFromFile,
  getExtension,
  normalizeRelPath,
  scanLocalDirectory
} from './abstractExtractor.mjs';
import {
  MAX_RULE_SOURCE_LENGTH,
  buildBusinessFlowRow,
  buildBusinessRuleRow,
  flowReferenceIds,
  missingReferences,
  ruleReferenceIds
} from './businessFlowsPayload.mjs';
import { PROJECT_SECTIONS, loadProjectSections, redactRow } from './projectReadModels.mjs';
import { excludeRoutineAudit } from '../src/lib/portal/activityFeed.js';
import { DEFAULT_STATUS, buildStoryCriteriaRows } from './entityDefaults.mjs';
import { sortAgentTaskQueue } from '../src/lib/agentTasks/agentTaskModel.js';
import { DELETABLE_ENTITIES, deleteProjectEntity } from './entityDeletion.mjs';
import {
  REPO_CONFIG_FILE,
  buildRepoConfig,
  readRepoConfig,
  serializeRepoConfig,
  upsertProjectRecord
} from './projectRegistry.mjs';
import {
  AGENT_TARGET_KEYS,
  AGENT_TASK_PRIORITY_KEYS,
  IMPLEMENTATION_STATUS_IDS,
  INBOX_STATUSES,
  claimedTaskGuide,
  completeAgentTask,
  createAgentTask,
  updateImplementationRequestStatus,
  updateInboxItemStatus
} from './workQueues.mjs';
import { AGENT_GATE_IDS, EVIDENCE_STATUSES } from '../src/lib/agentTasks/qualityGates.js';
import {
  PLAN_STATUS_IDS,
  createPlan,
  createTasksFromPlan,
  getPlan,
  listPlans,
  planBlockForTask,
  submitPlanForReview,
  updatePlan
} from './developmentPlans.mjs';
import { RISK_LEVELS } from '../src/lib/plans/planModel.js';

import { createToolRegistry, installTools } from './toolRegistry.mjs';
import { buildFlowVersionRow, buildProjectAnalysisRow } from './projectAnalysisPayload.mjs';
import { isValidSymbol, normalizePath } from '../src/lib/repository/anchors.js';
import { developmentStatus, statusReport } from '../src/lib/verification/status.js';
import { loadStatusInputs } from '../src/lib/verification/loadStatus.js';

export const SERVER_NAME = 'pathrimonio-files';
export const SERVER_VERSION = '1.9.0';

const okResult = (payload) => ({
  content: [{ type: 'text', text: JSON.stringify({ ok: true, ...payload }, null, 2) }]
});

const errResult = (error) => ({
  content: [{
    type: 'text',
    text: JSON.stringify({ ok: false, error: error?.message || String(error) }, null, 2)
  }],
  isError: true
});

async function safeAppendProjectAuditLog(supabase, {
  projectId,
  actorEmail = 'agente-mcp@pathrimonio.site',
  actorRole = 'Agente IA / MCP',
  actionType = 'agent_change',
  targetId = null,
  summary,
  metadata = {}
}) {
  if (!supabase || !summary) return null;
  const row = {
    id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    actor_email: actorEmail,
    actor_role: actorRole,
    action_type: actionType,
    target_id: targetId || projectId || null,
    summary,
    metadata: {
      ...(projectId ? { project_id: projectId } : {}),
      ...(metadata || {})
    },
    created_at: new Date().toISOString()
  };
  try {
    const { error } = await supabase.from('system_audit_logs').insert(row);
    return error ? null : row;
  } catch {
    return null;
  }
}

async function listRootsForProject(supabase, projectId) {
  const { data, error } = await supabase
    .from('project_tree_nodes')
    .select('root_name')
    .eq('project_id', projectId)
    .eq('path', '');
  if (error) throw error;
  return (data || []).map((row) => row.root_name);
}

async function resolveTargetFileContext(supabase, {
  projectId,
  rootName,
  filePath,
  repoRoot
}) {
  let cleanPath = filePath || '';
  let resolvedRepoRoot = repoRoot ? resolve(repoRoot) : null;

  if (resolvedRepoRoot && isAbsolute(cleanPath)) {
    const rel = relative(resolvedRepoRoot, resolve(cleanPath));
    if (rel.startsWith('..') || isAbsolute(rel)) {
      throw new Error(`El archivo "${filePath}" está fuera de repo_root "${repoRoot}".`);
    }
    cleanPath = rel;
  }
  cleanPath = normalizeRelPath(cleanPath);

  const existingRoots = await listRootsForProject(supabase, projectId);
  let resolvedRoot = (rootName || '').trim();

  if (!resolvedRoot && resolvedRepoRoot) {
    const base = basename(resolvedRepoRoot);
    if (existingRoots.includes(base) || existingRoots.length === 0) {
      resolvedRoot = base;
    }
  }

  if (!resolvedRoot && cleanPath) {
    const firstSeg = cleanPath.split('/')[0];
    const matchedPrefixRoot = existingRoots.find((r) => r === firstSeg);
    if (matchedPrefixRoot && cleanPath.includes('/')) {
      resolvedRoot = matchedPrefixRoot;
      cleanPath = cleanPath.slice(matchedPrefixRoot.length + 1);
    }
  }

  if (!resolvedRoot) {
    if (existingRoots.length === 1) {
      resolvedRoot = existingRoots[0];
    } else if (existingRoots.length > 1 && cleanPath) {
      const { data: candidates } = await supabase
        .from('project_tree_nodes')
        .select('root_name')
        .eq('project_id', projectId)
        .eq('path', cleanPath);
      if (candidates && candidates.length === 1) {
        resolvedRoot = candidates[0].root_name;
      } else {
        throw new Error(
          `El proyecto "${projectId}" tiene múltiples raíces (${existingRoots.join(', ')}). Especifica root_name.`
        );
      }
    } else {
      resolvedRoot = resolvedRepoRoot ? basename(resolvedRepoRoot) : projectId;
    }
  } else if (cleanPath.startsWith(`${resolvedRoot}/`)) {
    cleanPath = cleanPath.slice(resolvedRoot.length + 1);
  }

  return {
    rootName: resolvedRoot,
    relPath: cleanPath
  };
}

async function upsertNodesBatch(supabase, projectId, rootName, nodes) {
  const chunkSize = 500;
  const returned = [];

  for (let i = 0; i < nodes.length; i += chunkSize) {
    const slice = nodes.slice(i, i + chunkSize);
    const { data, error } = await supabase.rpc('upsert_project_tree_nodes', {
      target_project_id: projectId,
      target_root_name: rootName,
      nodes: slice
    });
    if (error) throw error;
    if (Array.isArray(data)) returned.push(...data);
  }

  return returned;
}

async function ensureNodeWithAncestors(supabase, {
  projectId,
  rootName,
  relPath,
  isDirectory = false,
  sizeBytes = null,
  source = 'mcp-agent'
}) {
  const payloads = buildNodePayloadsForPath({
    relPath,
    isDirectory,
    sizeBytes,
    rootName,
    source
  });
  const rows = await upsertNodesBatch(supabase, projectId, rootName, payloads);
  const target = rows.find((r) => r.path === relPath);
  if (target) return target;

  const { data, error } = await supabase
    .from('project_tree_nodes')
    .select('*')
    .eq('project_id', projectId)
    .eq('root_name', rootName)
    .eq('path', relPath)
    .single();
  if (error) throw error;
  return data;
}

async function resolveNodeByInput(supabase, {
  nodeId,
  projectId,
  rootName,
  path,
  autoCreate = false,
  source = 'mcp-agent'
}) {
  if (nodeId) {
    const { data, error } = await supabase
      .from('project_tree_nodes')
      .select('*')
      .eq('id', nodeId)
      .single();
    if (error || !data) throw new Error(`No existe ningún nodo con id=${nodeId}.`);
    return data;
  }

  if (!projectId || path === undefined || path === null) {
    throw new Error('Debes indicar node_id o bien project_id + path.');
  }

  const ctx = await resolveTargetFileContext(supabase, {
    projectId,
    rootName,
    filePath: path
  });

  const { data: found, error } = await supabase
    .from('project_tree_nodes')
    .select('*')
    .eq('project_id', projectId)
    .eq('root_name', ctx.rootName)
    .eq('path', ctx.relPath)
    .maybeSingle();

  if (error) throw error;
  if (found) return found;

  if (!autoCreate) {
    throw new Error(
      `Archivo no encontrado en Supabase (${projectId}/${ctx.rootName}/${ctx.relPath}). Usa upsert_file_node o pasa auto_create_node: true.`
    );
  }

  return ensureNodeWithAncestors(supabase, {
    projectId,
    rootName: ctx.rootName,
    relPath: ctx.relPath,
    isDirectory: false,
    source
  });
}

function recordMatchKey(rec) {
  const type = String(rec.record_type ?? rec.recordType ?? 'record').trim().toLowerCase();
  const name = String(rec.name ?? '').trim();
  return `${type}\u0000${name}`;
}

async function syncRecordsForNode(supabase, {
  node,
  incomingRecords = [],
  replaceExistingForFile = false,
  sourceTag = 'mcp-agent'
}) {
  const { data: existingRows, error: fetchErr } = await supabase
    .from('file_records')
    .select('*')
    .eq('node_id', node.id);
  if (fetchErr) throw fetchErr;

  const existingById = new Map((existingRows || []).map((r) => [r.id, r]));
  const existingByKey = new Map();
  for (const row of existingRows || []) {
    const key = recordMatchKey(row);
    if (!existingByKey.has(key)) existingByKey.set(key, []);
    existingByKey.get(key).push(row);
  }

  const matchedExistingIds = new Set();
  const toInsert = [];
  const updates = [];
  let unchanged = 0;

  for (const item of incomingRecords) {
    const recordType = String(item.record_type ?? item.recordType ?? 'method').trim();
    const name = String(item.name ?? '').trim();
    if (!name) continue;

    const signature = item.signature ?? null;
    const description = item.description ?? null;
    const lineNumber = item.line_number ?? item.lineNumber ?? null;

    let existing = null;
    if (item.id && existingById.has(item.id)) {
      existing = existingById.get(item.id);
    } else {
      const candidates = existingByKey.get(recordMatchKey({ record_type: recordType, name })) || [];
      const cls = item.metadata?.className;
      existing = (cls
        ? candidates.find((c) => !matchedExistingIds.has(c.id) && c.metadata?.className === cls)
        : null) || candidates.find((c) => !matchedExistingIds.has(c.id)) || null;
    }

    if (existing) {
      matchedExistingIds.add(existing.id);
      const mergedMetadata = { ...(existing.metadata || {}), ...(item.metadata || {}), syncedBy: sourceTag };
      const changed =
        existing.record_type !== recordType ||
        existing.name !== name ||
        (existing.signature ?? null) !== signature ||
        (existing.description ?? null) !== description ||
        (existing.line_number ?? null) !== lineNumber ||
        JSON.stringify(existing.metadata || {}) !== JSON.stringify(mergedMetadata);

      if (changed) {
        updates.push({
          id: existing.id,
          record_type: recordType,
          name,
          signature,
          description,
          line_number: lineNumber,
          metadata: mergedMetadata
        });
      } else {
        unchanged += 1;
      }
    } else {
      const metadata = { ...(item.metadata || {}), syncedBy: sourceTag };
      toInsert.push({
        node_id: node.id,
        project_id: node.project_id,
        record_type: recordType,
        name,
        signature,
        description,
        line_number: lineNumber,
        metadata
      });
    }
  }

  let deletedCount = 0;
  if (replaceExistingForFile) {
    const obsoleteIds = (existingRows || [])
      .map((r) => r.id)
      .filter((id) => !matchedExistingIds.has(id));

    if (obsoleteIds.length > 0) {
      for (let i = 0; i < obsoleteIds.length; i += 200) {
        const chunk = obsoleteIds.slice(i, i + 200);
        const { error: delErr } = await supabase
          .from('file_records')
          .delete()
          .in('id', chunk);
        if (delErr) throw delErr;
      }
      deletedCount = obsoleteIds.length;
    }
  }

  let insertedRows = [];
  if (toInsert.length > 0) {
    for (let i = 0; i < toInsert.length; i += 200) {
      const chunk = toInsert.slice(i, i + 200);
      const { data: insData, error: insErr } = await supabase
        .from('file_records')
        .insert(chunk)
        .select();
      if (insErr) throw insErr;
      if (insData) insertedRows.push(...insData);
    }
  }

  for (const upd of updates) {
    const { id, ...fields } = upd;
    const { error: updErr } = await supabase
      .from('file_records')
      .update(fields)
      .eq('id', id);
    if (updErr) throw updErr;
  }

  const { data: finalRows, error: finalErr } = await supabase
    .from('file_records')
    .select('*')
    .eq('node_id', node.id)
    .order('line_number', { ascending: true, nullsFirst: false })
    .order('name', { ascending: true });
  if (finalErr) throw finalErr;

  const exactCount = (finalRows || []).length;
  await supabase
    .from('project_tree_nodes')
    .update({ record_count: exactCount, source: sourceTag })
    .eq('id', node.id);

  return {
    inserted: insertedRows.length,
    updated: updates.length,
    deleted: deletedCount,
    unchanged,
    totalRecords: exactCount,
    records: (finalRows || []).map((r) => ({
      id: r.id,
      recordType: r.record_type,
      name: r.name,
      signature: r.signature,
      description: r.description,
      lineNumber: r.line_number,
      metadata: r.metadata
    }))
  };
}

// ── Herramientas del servidor MCP (las comparten stdio y el servidor remoto) ──
const server = createToolRegistry();
export const toolRegistry = server;

// 1. list_projects
server.registerTool(
  'list_projects',
  {
    title: 'Listar proyectos de Pathrimonio',
    description: 'Lista los proyectos de software registrados en Pathrimonio junto con sus raíces de repositorio y estadísticas de archivos y registros.',
    inputSchema: {}
  },
  async () => {
    try {
      const { supabase, authMode } = await getSupabaseClient();
      const { data: projects, error } = await supabase
        .from('projects')
        .select('id, name, short_name, category, status, version, modules')
        .order('name', { ascending: true });
      if (error) throw error;

      const { data: roots, error: rootErr } = await supabase
        .from('project_tree_nodes')
        .select('project_id, root_name')
        .eq('path', '');
      if (rootErr) throw rootErr;

      const enriched = await Promise.all((projects || []).map(async (p) => {
        const [{ count: fileCount }, { count: recordCount }] = await Promise.all([
          supabase.from('project_tree_nodes').select('*', { count: 'exact', head: true }).eq('project_id', p.id).eq('is_directory', false),
          supabase.from('file_records').select('*', { count: 'exact', head: true }).eq('project_id', p.id)
        ]);
        return {
          ...p,
          roots: (roots || []).filter((r) => r.project_id === p.id).map((r) => r.root_name),
          fileCount: fileCount ?? 0,
          recordCount: recordCount ?? 0
        };
      }));

      return okResult({ authMode, projects: enriched });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 2. get_project_tree
server.registerTool(
  'get_project_tree',
  {
    title: 'Consultar árbol de archivos del proyecto',
    description: 'Obtiene archivos y carpetas registrados en project_tree_nodes para un proyecto, con filtros por raíz, prefijo de ruta, búsqueda y presencia de métodos.',
    inputSchema: {
      project_id: z.string().describe('ID del proyecto (ej. pathway, smatad, core-hub, portal-admin)'),
      root_name: z.string().optional().describe('Nombre de la carpeta raíz (opcional si el proyecto tiene una sola raíz)'),
      path_prefix: z.string().optional().describe('Filtrar nodos cuya ruta empiece por este prefijo (ej. src/services)'),
      search: z.string().optional().describe('Subcadena en nombre o ruta'),
      only_files: z.boolean().optional().describe('Si true, excluye carpetas'),
      only_with_records: z.boolean().optional().describe('Si true, solo retorna archivos con record_count > 0'),
      limit: z.number().int().min(1).max(2000).optional().describe('Máximo de nodos a retornar (default 250)')
    }
  },
  async ({ project_id, root_name, path_prefix, search, only_files, only_with_records, limit = 250 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let query = supabase
        .from('project_tree_nodes')
        .select('id, project_id, root_name, path, parent_path, name, extension, is_directory, size_bytes, depth, record_count, source, updated_at')
        .eq('project_id', project_id)
        .order('root_name', { ascending: true })
        .order('path', { ascending: true })
        .limit(limit);

      if (root_name) query = query.eq('root_name', root_name);
      if (only_files) query = query.eq('is_directory', false);
      if (only_with_records) query = query.gt('record_count', 0);
      if (path_prefix) query = query.ilike('path', `${normalizeRelPath(path_prefix)}%`);
      if (search) query = query.or(`name.ilike.%${search}%,path.ilike.%${search}%`);

      const { data, error } = await query;
      if (error) throw error;
      return okResult({ count: (data || []).length, nodes: data || [] });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 3. upsert_file_node
server.registerTool(
  'upsert_file_node',
  {
    title: 'Crear o actualizar nodo de archivo/carpeta',
    description: 'Crea o actualiza un archivo o carpeta en project_tree_nodes (creando automáticamente las carpetas intermedias) SIN borrar los métodos/registros abstractos ya asociados.',
    inputSchema: {
      project_id: z.string().describe('ID del proyecto en Pathrimonio'),
      path: z.string().describe('Ruta relativa desde la raíz del proyecto (ej. src/services/AuthService.ts)'),
      root_name: z.string().optional().describe('Nombre de la carpeta raíz (opcional si existe una única raíz)'),
      is_directory: z.boolean().optional().describe('false para archivos (default), true para carpetas'),
      size_bytes: z.number().int().nonnegative().optional().describe('Tamaño del archivo en bytes'),
      local_file_path: z.string().optional().describe('Opcional: ruta absoluta local para leer size_bytes del disco'),
      source: z.string().optional().describe('Etiqueta de origen (default mcp-agent)')
    }
  },
  async ({ project_id, path, root_name, is_directory = false, size_bytes, local_file_path, source = 'mcp-agent' }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const ctx = await resolveTargetFileContext(supabase, {
        projectId: project_id,
        rootName: root_name,
        filePath: path
      });

      let computedSize = size_bytes ?? null;
      if (computedSize === null && !is_directory && local_file_path && existsSync(local_file_path)) {
        const st = statSync(local_file_path);
        if (st.isFile()) computedSize = st.size;
      }

      const node = await ensureNodeWithAncestors(supabase, {
        projectId: project_id,
        rootName: ctx.rootName,
        relPath: ctx.relPath,
        isDirectory: is_directory,
        sizeBytes: computedSize,
        source
      });

      return okResult({ node });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 4. rename_or_move_file_node
server.registerTool(
  'rename_or_move_file_node',
  {
    title: 'Renombrar o mover archivo/carpeta',
    description: 'Cambia la ruta o nombre de un archivo (o carpeta y todo su subárbol) preservando los IDs de nodo y todos los métodos/registros asociados.',
    inputSchema: {
      project_id: z.string(),
      old_path: z.string().describe('Ruta relativa actual'),
      new_path: z.string().describe('Nueva ruta relativa'),
      root_name: z.string().optional()
    }
  },
  async ({ project_id, old_path, new_path, root_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const oldCtx = await resolveTargetFileContext(supabase, { projectId: project_id, rootName: root_name, filePath: old_path });
      const newRel = normalizeRelPath(new_path);

      const { data: existing, error } = await supabase
        .from('project_tree_nodes')
        .select('*')
        .eq('project_id', project_id)
        .eq('root_name', oldCtx.rootName)
        .eq('path', oldCtx.relPath)
        .single();
      if (error || !existing) {
        throw new Error(`No existe la ruta origen: ${project_id}/${oldCtx.rootName}/${oldCtx.relPath}`);
      }

      // Asegurar nuevas carpetas padre para el destino
      const newDirSegments = newRel.split('/').slice(0, -1);
      if (newDirSegments.length > 0) {
        await ensureNodeWithAncestors(supabase, {
          projectId: project_id,
          rootName: oldCtx.rootName,
          relPath: newDirSegments.join('/'),
          isDirectory: true,
          source: 'mcp-agent'
        });
      }

      if (!existing.is_directory) {
        const newName = newRel.split('/').pop();
        const newParent = newRel.includes('/') ? newRel.slice(0, newRel.lastIndexOf('/')) : '';
        const newExt = getExtension(newName) || null;
        const newDepth = newRel.split('/').filter(Boolean).length;

        const { data: updated, error: updErr } = await supabase
          .from('project_tree_nodes')
          .update({
            path: newRel,
            parent_path: newParent,
            name: newName,
            extension: newExt,
            depth: newDepth,
            source: 'mcp-agent'
          })
          .eq('id', existing.id)
          .select()
          .single();
        if (updErr) throw updErr;

        return okResult({ movedNodes: 1, node: updated });
      }

      // Si es carpeta, actualizar la carpeta y sus descendientes preservando IDs y file_records
      const escapedOldPath = oldCtx.relPath.replace(/"/g, '\\"');
      const { data: subtree, error: subErr } = await supabase
        .from('project_tree_nodes')
        .select('*')
        .eq('project_id', project_id)
        .eq('root_name', oldCtx.rootName)
        .or(`path.eq."${escapedOldPath}",path.like."${escapedOldPath}/%"`);
      if (subErr) throw subErr;

      let updatedCount = 0;
      for (const item of subtree || []) {
        const suffix = item.path === oldCtx.relPath ? '' : item.path.slice(oldCtx.relPath.length);
        const targetPath = `${newRel}${suffix}`;
        const targetParent = targetPath.includes('/') ? targetPath.slice(0, targetPath.lastIndexOf('/')) : '';
        const targetName = targetPath.split('/').pop();
        const targetDepth = targetPath.split('/').filter(Boolean).length;

        const { error: itemUpdErr } = await supabase
          .from('project_tree_nodes')
          .update({
            path: targetPath,
            parent_path: targetParent,
            name: targetName,
            depth: targetDepth,
            source: 'mcp-agent'
          })
          .eq('id', item.id);
        if (itemUpdErr) throw itemUpdErr;
        updatedCount += 1;
      }

      return okResult({ movedNodes: updatedCount, oldPath: oldCtx.relPath, newPath: newRel });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 5. delete_file_node
server.registerTool(
  'delete_file_node',
  {
    title: 'Eliminar archivo o carpeta del árbol',
    description: 'Elimina un nodo de archivo (o recursivamente una carpeta y sus hijos si recursive=true) junto con sus file_records por cascada.',
    inputSchema: {
      node_id: z.string().optional(),
      project_id: z.string().optional(),
      root_name: z.string().optional(),
      path: z.string().optional(),
      recursive: z.boolean().optional().describe('Si true y es carpeta, elimina también todo su contenido')
    }
  },
  async ({ node_id, project_id, root_name, path, recursive = false }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const node = await resolveNodeByInput(supabase, {
        nodeId: node_id,
        projectId: project_id,
        rootName: root_name,
        path,
        autoCreate: false
      });

      if (node.is_directory && recursive) {
        let delQuery = supabase
          .from('project_tree_nodes')
          .delete()
          .eq('project_id', node.project_id)
          .eq('root_name', node.root_name);

        if (node.path) {
          const escapedPath = node.path.replace(/"/g, '\\"');
          delQuery = delQuery.or(`path.eq."${escapedPath}",path.like."${escapedPath}/%"`);
        }

        const { data: deleted, error } = await delQuery.select('id');
        if (error) throw error;
        return okResult({ deletedCount: (deleted || []).length, path: node.path });
      }

      const { error } = await supabase
        .from('project_tree_nodes')
        .delete()
        .eq('id', node.id);
      if (error) throw error;
      return okResult({ deletedCount: 1, id: node.id, path: node.path });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 6. list_file_records
server.registerTool(
  'list_file_records',
  {
    title: 'Listar métodos y registros abstractos',
    description: 'Lista métodos, funciones, clases, hooks, componentes, tablas o contratos registrados en file_records para un archivo específico o buscando en todo un proyecto.',
    inputSchema: {
      node_id: z.string().optional().describe('UUID del nodo de archivo (opcional si das project_id + path)'),
      project_id: z.string().optional().describe('ID del proyecto'),
      root_name: z.string().optional(),
      path: z.string().optional().describe('Ruta relativa del archivo dentro del proyecto'),
      record_type: z.string().optional().describe('Filtrar por tipo (method, function, class, component, hook, table, etc.)'),
      search: z.string().optional().describe('Buscar por nombre o firma')
    }
  },
  async ({ node_id, project_id, root_name, path, record_type, search }) => {
    try {
      const { supabase } = await getSupabaseClient();

      if (node_id || path) {
        const node = await resolveNodeByInput(supabase, {
          nodeId: node_id,
          projectId: project_id,
          rootName: root_name,
          path,
          autoCreate: false
        });

        let q = supabase
          .from('file_records')
          .select('*')
          .eq('node_id', node.id)
          .order('line_number', { ascending: true, nullsFirst: false })
          .order('name', { ascending: true });
        if (record_type) q = q.eq('record_type', record_type);
        if (search) q = q.or(`name.ilike.%${search}%,signature.ilike.%${search}%`);

        const { data, error } = await q;
        if (error) throw error;
        return okResult({
          node: { id: node.id, projectId: node.project_id, rootName: node.root_name, path: node.path },
          count: (data || []).length,
          records: data || []
        });
      }

      if (!project_id) {
        throw new Error('Proporciona node_id, o project_id + path, o al menos project_id para buscar en el proyecto.');
      }

      let q = supabase
        .from('file_records')
        .select('*, node:project_tree_nodes(path, root_name, name)')
        .eq('project_id', project_id)
        .order('created_at', { ascending: false })
        .limit(250);
      if (record_type) q = q.eq('record_type', record_type);
      if (search) q = q.or(`name.ilike.%${search}%,signature.ilike.%${search}%`);

      const { data, error } = await q;
      if (error) throw error;
      return okResult({ count: (data || []).length, records: data || [] });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 7. upsert_file_records
const recordItemSchema = z.object({
  id: z.string().optional().describe('UUID del registro existente si se desea actualizar por ID exacto'),
  record_type: z.string().describe('Tipo: method, function, class, component, hook, interface, type, variable, constant, table, route, etc.'),
  name: z.string().describe('Nombre o identificador (ej. QuoteService.calculateTotal o createGoal)'),
  signature: z.string().optional().describe('Firma abstracta tipada sin implementación (ej. public async createGoal(cmd: CreateGoalCmd): Promise<string>)'),
  description: z.string().optional().describe('Resumen del contrato o responsabilidad'),
  line_number: z.number().int().positive().optional().describe('Número de línea aproximado en el archivo real'),
  metadata: z.record(z.unknown()).optional().describe('Metadatos extra: visibility, isAsync, className, layer, etc.')
});

server.registerTool(
  'upsert_file_records',
  {
    title: 'Crear o actualizar métodos/registros en un archivo',
    description: 'Inserta o actualiza métodos, funciones, clases u otros registros abstractos dentro de un archivo. Empareja automáticamente por id o por (record_type, name, className). Si replace_existing_for_file=true, elimina los registros obsoletos del archivo.',
    inputSchema: {
      node_id: z.string().optional(),
      project_id: z.string().optional(),
      root_name: z.string().optional(),
      path: z.string().optional(),
      auto_create_node: z.boolean().optional().describe('Si true, crea el nodo del archivo si aún no existe en Supabase'),
      replace_existing_for_file: z.boolean().optional().describe('Si true, reemplaza la lista completa de registros del archivo sincronizando bajas'),
      records: z.array(recordItemSchema).describe('Lista de métodos o registros abstractos')
    }
  },
  async ({
    node_id,
    project_id,
    root_name,
    path,
    auto_create_node = true,
    replace_existing_for_file = false,
    records
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const node = await resolveNodeByInput(supabase, {
        nodeId: node_id,
        projectId: project_id,
        rootName: root_name,
        path,
        autoCreate: auto_create_node
      });

      const result = await syncRecordsForNode(supabase, {
        node,
        incomingRecords: records,
        replaceExistingForFile: replace_existing_for_file
      });

      return okResult({
        node: { id: node.id, projectId: node.project_id, rootName: node.root_name, path: node.path },
        ...result
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 8. delete_file_record
server.registerTool(
  'delete_file_record',
  {
    title: 'Eliminar método o registro abstracto',
    description: 'Elimina un registro abstracto específico de file_records por su record_id o por (project_id, path, name).',
    inputSchema: {
      record_id: z.string().optional(),
      project_id: z.string().optional(),
      root_name: z.string().optional(),
      path: z.string().optional(),
      name: z.string().optional(),
      record_type: z.string().optional()
    }
  },
  async ({ record_id, project_id, root_name, path, name, record_type }) => {
    try {
      const { supabase } = await getSupabaseClient();

      if (record_id) {
        const { data: deleted, error } = await supabase
          .from('file_records')
          .delete()
          .eq('id', record_id)
          .select();
        if (error) throw error;
        return okResult({ deletedCount: (deleted || []).length, deleted });
      }

      if (!project_id || !path || !name) {
        throw new Error('Proporciona record_id o bien project_id + path + name.');
      }

      const node = await resolveNodeByInput(supabase, {
        projectId: project_id,
        rootName: root_name,
        path,
        autoCreate: false
      });

      let q = supabase
        .from('file_records')
        .delete()
        .eq('node_id', node.id)
        .eq('name', name);
      if (record_type) q = q.eq('record_type', record_type);

      const { data: deleted, error } = await q.select();
      if (error) throw error;
      return okResult({ deletedCount: (deleted || []).length, deleted });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 9. sync_modified_file (one-shot local AST extraction + node + records sync)
server.registerTool(
  'sync_modified_file',
  {
    title: 'Sincronizar archivo real modificado con la web',
    description: 'Herramienta principal para agentes tras editar un archivo real: lee el archivo desde el disco local, extrae únicamente sus métodos/firmas abstractas (Zero-Code Leakage, sin cuerpo de implementación), asegura el nodo en project_tree_nodes y sincroniza file_records en Supabase en una sola llamada.',
    inputSchema: {
      project_id: z.string().describe('ID del proyecto en Pathrimonio (ej. pathway, smatad, core-hub, portal-admin)'),
      local_file_path: z.string().describe('Ruta absoluta del archivo real modificado en disco'),
      repo_root: z.string().optional().describe('Ruta absoluta de la carpeta raíz local del proyecto para derivar path relativo'),
      root_name: z.string().optional().describe('Nombre de la raíz en Pathrimonio (ej. Pathway, smatad-rn-prototype)'),
      relative_path: z.string().optional().describe('Ruta relativa explícita si no se pasa repo_root'),
      records: z.array(recordItemSchema).optional().describe('Opcional: sobrescribir registros manualmente en lugar de extraerlos automáticamente')
    }
  },
  async ({ project_id, local_file_path, repo_root, root_name, relative_path, records }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const absFile = resolve(local_file_path);

      const extraction = extractAbstractRecordsFromFile(absFile);
      const ctx = await resolveTargetFileContext(supabase, {
        projectId: project_id,
        rootName: root_name,
        filePath: relative_path || absFile,
        repoRoot: repo_root
      });

      const node = await ensureNodeWithAncestors(supabase, {
        projectId: project_id,
        rootName: ctx.rootName,
        relPath: ctx.relPath,
        isDirectory: false,
        sizeBytes: extraction.sizeBytes,
        source: 'mcp-agent'
      });

      const targetRecords = Array.isArray(records) ? records : extraction.records;
      const syncSummary = await syncRecordsForNode(supabase, {
        node,
        incomingRecords: targetRecords,
        replaceExistingForFile: true,
        sourceTag: 'mcp-agent'
      });

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_file_sync',
        targetId: project_id,
        summary: `Sincronizó ${ctx.relPath} (${syncSummary.totalRecords} firma(s) abstracta(s)).`,
        metadata: {
          project_id,
          root_name: ctx.rootName,
          path: ctx.relPath,
          total_records: syncSummary.totalRecords
        }
      });

      return okResult({
        projectId: project_id,
        rootName: ctx.rootName,
        path: ctx.relPath,
        nodeId: node.id,
        sizeBytes: extraction.sizeBytes,
        extractedAutomatically: !Array.isArray(records),
        ...syncSummary
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

async function syncDirectoryFromDisk(supabase, {
  project_id,
  directory_path,
  root_name,
  path_filter = '',
  extract_abstract_signatures = false,
  prune_deleted = false
}) {
  const scan = scanLocalDirectory({
    directoryPath: directory_path,
    rootName: root_name,
    extractSignatures: extract_abstract_signatures,
    pathFilter: path_filter
  });

  const upsertedRows = await upsertNodesBatch(supabase, project_id, scan.rootName, scan.nodes);

  let prunedCount = 0;
  if (prune_deleted) {
    const scannedPaths = new Set(scan.nodes.map((n) => n.path));
    const filterNorm = normalizeRelPath(path_filter);
    const pageSize = 1000;
    let from = 0;
    const staleIds = [];

    while (true) {
      let q = supabase
        .from('project_tree_nodes')
        .select('id, path')
        .eq('project_id', project_id)
        .eq('root_name', scan.rootName)
        .range(from, from + pageSize - 1);
      if (filterNorm) q = q.like('path', `${filterNorm}%`);

      const { data, error } = await q;
      if (error) throw error;
      for (const row of data || []) {
        if (row.path !== '' && !scannedPaths.has(row.path)) {
          staleIds.push(row.id);
        }
      }
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }

    for (let i = 0; i < staleIds.length; i += 200) {
      const chunk = staleIds.slice(i, i + 200);
      const { error: delErr } = await supabase
        .from('project_tree_nodes')
        .delete()
        .in('id', chunk);
      if (delErr) throw delErr;
    }
    prunedCount = staleIds.length;
  }

  let syncedFilesWithRecords = 0;
  let totalRecordsSynced = 0;
  if (extract_abstract_signatures && scan.extractedByPath.size > 0) {
    const nodeByPath = new Map(upsertedRows.map((row) => [row.path, row]));
    const entries = Array.from(scan.extractedByPath.entries());
    const concurrency = 3;

    for (let i = 0; i < entries.length; i += concurrency) {
      const batch = entries.slice(i, i + concurrency);
      const results = await Promise.all(batch.map(async ([relPath, records]) => {
        let node = nodeByPath.get(relPath);
        if (!node) {
          const { data } = await supabase
            .from('project_tree_nodes')
            .select('*')
            .eq('project_id', project_id)
            .eq('root_name', scan.rootName)
            .eq('path', relPath)
            .maybeSingle();
          node = data;
        }
        if (!node) return null;
        return syncRecordsForNode(supabase, {
          node,
          incomingRecords: records,
          replaceExistingForFile: true,
          sourceTag: 'mcp-agent'
        });
      }));

      for (const summary of results) {
        if (!summary) continue;
        syncedFilesWithRecords += 1;
        totalRecordsSynced += summary.totalRecords;
      }
    }
  }

  const filesCount = scan.nodes.filter((n) => !n.isDirectory).length;
  const foldersCount = scan.nodes.filter((n) => n.isDirectory).length;

  await safeAppendProjectAuditLog(supabase, {
    projectId: project_id,
    actionType: 'mcp_tree_sync',
    targetId: project_id,
    summary: `Sincronizó árbol ${scan.rootName} (${filesCount} archivos, ${totalRecordsSynced} firmas, ${prunedCount} podados).`,
    metadata: {
      project_id,
      root_name: scan.rootName,
      path_filter: path_filter || null,
      files_count: filesCount,
      total_records: totalRecordsSynced,
      pruned_count: prunedCount
    }
  });

  return {
    projectId: project_id,
    rootName: scan.rootName,
    totalNodesSynced: scan.nodes.length,
    filesCount,
    foldersCount,
    prunedCount,
    truncated: scan.truncated,
    syncedFilesWithRecords,
    totalRecordsSynced
  };
}

// 10. sync_directory_from_disk
server.registerTool(
  'sync_directory_from_disk',
  {
    title: 'Sincronizar carpeta de proyecto desde disco',
    description: 'Sincroniza incrementalmente el árbol de un repositorio local hacia project_tree_nodes (preservando node_ids y registros manuales existentes). Opcionalmente extrae firmas abstractas de los archivos soportados y poda archivos eliminados.',
    inputSchema: {
      project_id: z.string().describe('ID del proyecto en Pathrimonio'),
      directory_path: z.string().describe('Ruta absoluta de la carpeta raíz del proyecto real'),
      root_name: z.string().optional().describe('Nombre raíz a usar en Supabase (default: nombre de la carpeta)'),
      path_filter: z.string().optional().describe('Subcarpeta relativa opcional para sincronización parcial (ej. src/services)'),
      extract_abstract_signatures: z.boolean().optional().describe('Si true, extrae automáticamente métodos/clases/funciones de archivos de código hacia file_records (default false)'),
      prune_deleted: z.boolean().optional().describe('Si true (solo sin path_filter o dentro del prefijo), elimina de Supabase archivos que ya no existen en disco (default false)')
    }
  },
  async (args) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await syncDirectoryFromDisk(supabase, args));
    } catch (error) {
      return errResult(error);
    }
  }
);

// 11. list_archify_artifacts
server.registerTool(
  'list_archify_artifacts',
  {
    description:
      'Lista los diagramas interactivos HTML generados por la skill archify y publicados en Supabase para un proyecto.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto (ej. "pathway", "smatad", "core-hub", "portal-admin").'),
      include_html: z.boolean().optional().default(false).describe('Si es true, devuelve también html_content completo.')
    }
  },
  async ({ project_id, include_html }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const columns = include_html
        ? 'id, project_id, slug, title, diagram_type, generator_version, source_path, size_bytes, metadata, created_at, updated_at, html_content'
        : 'id, project_id, slug, title, diagram_type, generator_version, source_path, size_bytes, metadata, created_at, updated_at';
      const { data, error } = await supabase
        .from('project_architecture_artifacts')
        .select(columns)
        .eq('project_id', project_id)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return okResult({
        projectId: project_id,
        total: (data || []).length,
        artifacts: data || []
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 12. publish_archify_html
server.registerTool(
  'publish_archify_html',
  {
    description:
      'Publica un archivo .html generado por la skill archify (ej. arquitectura_implementacion.html o .archify/*.html) en Supabase para que se renderice al instante en la subvista Arquitectura de Software del portal web.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto destino en Pathrimonio.'),
      slug: z.string().optional().describe('Identificador único del diagrama dentro del proyecto (por defecto derivado del archivo o "arquitectura-implementacion").'),
      title: z.string().optional().describe('Título visible del diagrama en el visor web.'),
      diagram_type: z.enum(['architecture', 'workflow', 'sequence', 'dataflow', 'lifecycle']).optional().default('architecture'),
      html_file_path: z.string().optional().describe('Ruta absoluta en disco al archivo .html generado por archify.'),
      html_content: z.string().optional().describe('Contenido HTML completo si no se indica html_file_path.'),
      is_primary: z.boolean().optional().default(true).describe('Marcar como diagrama principal por defecto al abrir Arquitectura de Software.')
    }
  },
  async ({ project_id, slug, title, diagram_type, html_file_path, html_content, is_primary }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let rawHtml = html_content || '';
      let resolvedSource = html_file_path || null;

      if (!rawHtml && html_file_path) {
        const abs = resolve(html_file_path);
        if (!existsSync(abs)) {
          throw new Error(`No existe el archivo HTML en disco: ${abs}`);
        }
        rawHtml = readFileSync(abs, 'utf8');
        resolvedSource = abs;
      }

      if (!rawHtml.trim()) {
        throw new Error('Debes proporcionar html_file_path o html_content.');
      }

      const titleMatch = rawHtml.match(/<title>(.*?)<\/title>/i);
      const parsedTitle = titleMatch
        ? titleMatch[1].replace(/\s*·\s*Diagrama\s*$/i, '').trim()
        : '';
      const genMatch = rawHtml.match(/<meta\s+name="generator"\s+content="([^"]+)"/i);
      const generatorVersion = genMatch ? genMatch[1].trim() : 'archify 3.3.0';

      const baseSlug = (slug || (resolvedSource ? basename(resolvedSource, '.html') : 'arquitectura-implementacion'))
        .toLowerCase()
        .replace(new RegExp(`^${project_id}-`, 'i'), '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^[-_]+|[-_]+$/g, '') || 'arquitectura-implementacion';

      const sizeBytes = Buffer.byteLength(rawHtml, 'utf8');

      const { data, error } = await supabase
        .from('project_architecture_artifacts')
        .upsert({
          project_id,
          slug: baseSlug,
          title: title || parsedTitle || baseSlug,
          diagram_type: diagram_type || 'architecture',
          html_content: rawHtml,
          generator_version: generatorVersion,
          source_path: resolvedSource,
          size_bytes: sizeBytes,
          metadata: {
            isPrimary: Boolean(is_primary),
            publishedVia: 'mcp-archify-bridge'
          }
        }, { onConflict: 'project_id,slug' })
        .select('id, project_id, slug, title, diagram_type, generator_version, source_path, size_bytes, updated_at')
        .single();

      if (error) throw error;

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_architecture_publish',
        targetId: project_id,
        summary: `Publicó diagrama Archify "${data.title}" (${baseSlug}).`,
        metadata: {
          project_id,
          slug: baseSlug,
          diagram_type: diagram_type || 'architecture'
        }
      });

      return okResult({
        published: data
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// Helper compartido para crear/actualizar interfaces preservando campos omitidos (imágenes, roles, uso de datos)
async function saveInterfaceRecord(supabase, params) {
  const {
    id,
    project_id,
    number,
    title,
    full_name,
    module,
    status,
    platform,
    image,
    images,
    image_mode = 'replace',
    image_placeholder,
    image_aspect,
    objective,
    content,
    rules,
    details,
    linked_story_id,
    roles,
    data_usage,
    author,
    reviewed_by,
    approved_at,
    version,
    ultima_fecha_modificacion,
    existingRow: preloadedExisting
  } = params;

  const existingRow = preloadedExisting !== undefined
    ? preloadedExisting
    : (await supabase.from('interfaces').select('*').eq('id', id).maybeSingle()).data;

  const hasExplicitImages = image !== undefined || Array.isArray(images);
  const incomingList = [
    ...(Array.isArray(images) ? images : []),
    ...(typeof image === 'string' && image.trim() ? [image.trim()] : [])
  ];
  const resolvedImages = hasExplicitImages
    ? (image === null && (!Array.isArray(images) || images.length === 0)
        ? []
        : mergeInterfaceImages(existingRow?.image, incomingList, image_mode))
    : parseStoredImages(existingRow?.image);

  const serializedImage = hasExplicitImages
    ? serializeInterfaceImages(resolvedImages)
    : (existingRow?.image ?? null);

  const resolvedTitle = title || existingRow?.title;
  if (!resolvedTitle) {
    throw new Error(`La interfaz "${id}" no existe aún; especifica "title" para crearla.`);
  }

  const resolvedNumber = number !== undefined ? number : (existingRow?.number ?? null);
  const titleUpdated = title !== undefined && title !== existingRow?.title;
  const resolvedFullName =
    full_name !== undefined
      ? full_name
      : (titleUpdated || !existingRow?.full_name
          ? (resolvedNumber ? `${resolvedNumber}. ${resolvedTitle}` : resolvedTitle)
          : existingRow.full_name);

  const nowIso = ultima_fecha_modificacion || new Date().toISOString();

  const payload = {
    id,
    project_id,
    number: resolvedNumber,
    title: resolvedTitle,
    full_name: resolvedFullName,
    module: module !== undefined ? module : (existingRow?.module ?? null),
    status: status !== undefined ? status : (existingRow?.status || DEFAULT_STATUS.interface),
    platform: platform !== undefined ? platform : (existingRow?.platform || 'Web & Mobile'),
    image: serializedImage,
    image_placeholder: image_placeholder !== undefined ? image_placeholder : (existingRow?.image_placeholder ?? null),
    image_aspect: image_aspect !== undefined ? image_aspect : (existingRow?.image_aspect ?? null),
    objective: objective !== undefined ? objective : (existingRow?.objective ?? null),
    content: content !== undefined ? content : (existingRow?.content ?? null),
    rules: rules !== undefined ? rules : (existingRow?.rules ?? null),
    details: details !== undefined ? details : (existingRow?.details ?? null),
    linked_story_id: linked_story_id !== undefined ? linked_story_id : (existingRow?.linked_story_id ?? null),
    author: author !== undefined ? author : (existingRow?.author || 'Agente IA / MCP'),
    reviewed_by: reviewed_by !== undefined ? reviewed_by : (existingRow?.reviewed_by ?? null),
    approved_at: approved_at !== undefined ? approved_at : (existingRow?.approved_at ?? null),
    version: version !== undefined ? version : (existingRow?.version || 'v1.1'),
    ultima_fecha_modificacion: nowIso
  };

  const { data: savedRow, error: upErr } = await supabase
    .from('interfaces')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();
  if (upErr) throw upErr;

  if (Array.isArray(roles)) {
    const { data: projectActors } = await supabase
      .from('actors')
      .select('id, name')
      .eq('project_id', project_id);
    const actorByName = new Map((projectActors || []).map((a) => [a.name, a.id]));

    await supabase.from('interface_roles').delete().eq('interface_id', id);
    if (roles.length > 0) {
      const roleRows = roles.map((r, idx) => ({
        interface_id: id,
        role_name: String(r),
        actor_id: actorByName.get(String(r)) || null,
        position: idx
      }));
      const { error: roleErr } = await supabase.from('interface_roles').insert(roleRows);
      if (roleErr) throw roleErr;
    }
  }

  if (Array.isArray(data_usage)) {
    await supabase.from('interface_data_usage').delete().eq('interface_id', id);
    if (data_usage.length > 0) {
      const usageRows = data_usage.map((ref, idx) => ({
        interface_id: id,
        data_model_id: ref.data_model_id ?? null,
        attribute_id: ref.attribute_id || ref.attribute_name,
        schema_name: ref.schema_name || 'public',
        table_name: ref.table_name,
        table_label: ref.table_label ?? null,
        attribute_name: ref.attribute_name,
        data_type: ref.data_type ?? null,
        is_primary: Boolean(ref.is_primary),
        foreign_key: ref.foreign_key ?? null,
        position: idx
      }));
      const { error: usageErr } = await supabase.from('interface_data_usage').insert(usageRows);
      if (usageErr) throw usageErr;
    }
  }

  return {
    savedRow,
    galleryUrls: parseStoredImages(savedRow?.image)
  };
}

// Helper compartido para subir capturas a Supabase Storage y asociarlas a la ficha en public.interfaces
async function uploadAndAttachInterfaceCaptures(supabase, {
  project_id,
  interface_id,
  captures,
  mode = 'replace',
  image_aspect,
  metadata = {}
}) {
  const { data: existingRow, error: fetchErr } = await supabase
    .from('interfaces')
    .select('*')
    .eq('id', interface_id)
    .maybeSingle();
  if (fetchErr) throw fetchErr;

  if (!existingRow && !metadata.title) {
    throw new Error(
      `La interfaz "${interface_id}" no existe en public.interfaces. Pasa "title" para crearla automáticamente o regístrala antes con upsert_interface.`
    );
  }

  const baseTs = Date.now();
  const uploaded = [];
  for (let i = 0; i < captures.length; i += 1) {
    const cap = captures[i];
    const slotLabel = cap.label || `screen-${i + 1}`;
    const stored = await uploadCaptureItemToStorage(supabase, {
      projectId: project_id,
      interfaceId: interface_id,
      slotLabel,
      buffer: cap.buffer,
      mimeType: cap.mimeType,
      ext: cap.ext,
      timestamp: baseTs + i
    });
    uploaded.push({
      slot: slotLabel,
      width: cap.width,
      height: cap.height,
      aspectRatio: cap.aspectRatio,
      storagePath: stored.storagePath,
      publicUrl: stored.publicUrl,
      ...(cap.localFilePath ? { localFilePath: cap.localFilePath } : {})
    });
  }

  const hadPreviousImages = parseStoredImages(existingRow?.image).length > 0;
  const resolvedAspect =
    image_aspect !== undefined
      ? image_aspect
      : (mode === 'append' && hadPreviousImages && existingRow?.image_aspect != null
          ? existingRow.image_aspect
          : (captures[0]?.aspectRatio ?? existingRow?.image_aspect ?? null));

  const { savedRow, galleryUrls } = await saveInterfaceRecord(supabase, {
    ...metadata,
    id: interface_id,
    project_id,
    images: uploaded.map((u) => u.publicUrl),
    image_mode: mode,
    image_aspect: resolvedAspect,
    existingRow
  });

  return {
    projectId: project_id,
    interfaceId: interface_id,
    mode,
    imageAspect: resolvedAspect,
    uploaded,
    galleryUrls,
    interface: {
      ...savedRow,
      ...summarizeImagesForListing(savedRow?.image)
    }
  };
}

// 13. list_interfaces
server.registerTool(
  'list_interfaces',
  {
    title: 'Listar interfaces UI/UX del proyecto',
    description: 'Lista las fichas de interfaces registradas para un proyecto con roles, consumo de datos, resumen de imágenes alojadas y ultima_fecha_modificacion, con ordenamiento por últimas modificadas.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto en Pathrimonio (ej. pathrimonio-site)'),
      module: z.string().optional().describe('Filtrar por módulo funcional'),
      status: z.string().optional().describe('Filtrar por estado'),
      order_by: z.enum(['last_modified', 'id', 'number']).optional().default('last_modified').describe('Criterio de ordenamiento (default last_modified)')
    }
  },
  async ({ project_id, module, status, order_by = 'last_modified' }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let q = supabase
        .from('interfaces')
        .select('id, project_id, number, title, full_name, module, status, platform, image, image_placeholder, image_aspect, linked_story_id, author, reviewed_by, approved_at, version, created_at, updated_at, ultima_fecha_modificacion, interface_roles(role_name, position), interface_data_usage(table_name, attribute_name)')
        .eq('project_id', project_id);

      if (module) q = q.eq('module', module);
      if (status) q = q.eq('status', status);

      if (order_by === 'last_modified') {
        q = q.order('ultima_fecha_modificacion', { ascending: false }).order('id', { ascending: true });
      } else if (order_by === 'number') {
        q = q.order('number', { ascending: true }).order('id', { ascending: true });
      } else {
        q = q.order('id', { ascending: true });
      }

      const { data, error } = await q;
      if (error) throw error;
      const normalized = (data || []).map((row) => {
        const { image: rawImg, ...rest } = row;
        return {
          ...rest,
          ...summarizeImagesForListing(rawImg)
        };
      });
      return okResult({
        projectId: project_id,
        orderBy: order_by,
        total: normalized.length,
        interfaces: normalized
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 14. upsert_interface
server.registerTool(
  'upsert_interface',
  {
    title: 'Crear o actualizar una interfaz UI/UX',
    description: 'Inserta o actualiza una especificación de interfaz en public.interfaces junto con roles, consumo de datos e imágenes/URLs de captura, actualizando ultima_fecha_modificacion (se refleja en Realtime en Pathrimonio.site).',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().min(1),
      number: z.string().optional(),
      title: z.string().min(1),
      full_name: z.string().optional(),
      module: z.string().optional(),
      status: z.string().optional().describe('Estado: Borrador, En Revisión, Aprobado por Cliente, Rechazado'),
      platform: z.string().optional().describe('Plataforma (ej. Web, Web & Mobile, Mobile)'),
      image: z.string().nullable().optional().describe('URL pública o Data URL principal; usar null para limpiar imágenes'),
      images: z.array(z.string()).optional().describe('Lista ordenada de URLs de capturas para la galería de la interfaz'),
      image_mode: z.enum(['replace', 'append']).optional().default('replace').describe('replace reemplaza galería; append agrega sin duplicar'),
      image_placeholder: z.string().optional(),
      image_aspect: z.number().nullable().optional().describe('Relación ancho/alto (ej. 1.6 desktop, 0.46 mobile)'),
      objective: z.string().optional(),
      content: z.string().optional(),
      rules: z.string().optional(),
      details: z.string().optional(),
      linked_story_id: z.string().nullable().optional(),
      roles: z.array(z.string()).optional().describe('Solo se reemplaza interface_roles si se envía explícitamente'),
      data_usage: z.array(z.object({
        data_model_id: z.string().optional().nullable(),
        attribute_id: z.string().optional(),
        schema_name: z.string().optional().default('public'),
        table_name: z.string(),
        table_label: z.string().optional().nullable(),
        attribute_name: z.string(),
        data_type: z.string().optional().nullable(),
        is_primary: z.boolean().optional().default(false),
        foreign_key: z.string().optional().nullable()
      })).optional().describe('Solo se reemplaza interface_data_usage si se envía explícitamente'),
      author: z.string().optional(),
      reviewed_by: z.string().optional().nullable(),
      approved_at: z.string().optional().nullable(),
      version: z.string().optional(),
      ultima_fecha_modificacion: z.string().optional()
    }
  },
  async (args) => {
    try {
      const { supabase } = await getSupabaseClient();
      const { savedRow, galleryUrls } = await saveInterfaceRecord(supabase, args);
      await safeAppendProjectAuditLog(supabase, {
        projectId: args.project_id,
        actionType: 'mcp_interface_upsert',
        targetId: args.project_id,
        summary: `Actualizó interfaz ${args.id} (${savedRow?.title || args.title}).`,
        metadata: {
          project_id: args.project_id,
          interface_id: args.id,
          version: savedRow?.version || null
        }
      });
      return okResult({
        galleryUrls,
        interface: {
          ...savedRow,
          ...summarizeImagesForListing(savedRow?.image)
        }
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 15. delete_interface
server.registerTool(
  'delete_interface',
  {
    title: 'Eliminar una interfaz obsoleta o retirada',
    description: 'Elimina una interfaz de public.interfaces (con cascada en roles y uso de datos) cuando deja de formar parte del proyecto.',
    inputSchema: {
      id: z.string().min(1).describe('ID de la interfaz a eliminar (ej. INT-PS-XX)'),
      project_id: z.string().optional().describe('Opcional: restringir borrado al proyecto indicado')
    }
  },
  async ({ id, project_id }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let q = supabase.from('interfaces').delete().eq('id', id);
      if (project_id) q = q.eq('project_id', project_id);
      const { data, error } = await q.select('id, project_id, title');
      if (error) throw error;
      if ((data || []).length > 0) {
        const pid = data[0]?.project_id || project_id;
        await safeAppendProjectAuditLog(supabase, {
          projectId: pid,
          actionType: 'mcp_interface_delete',
          targetId: pid || id,
          summary: `Eliminó interfaz ${id} (${data[0]?.title || ''}).`,
          metadata: { project_id: pid || null, interface_id: id }
        });
      }
      return okResult({ deletedCount: (data || []).length, deleted: data || [] });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 16. upload_interface_image
server.registerTool(
  'upload_interface_image',
  {
    title: 'Subir captura local y alojarla en una interfaz de Pathrimonio.site',
    description: 'Lee una imagen local (.png/.jpg/.webp/.gif) generada por el agente o Playwright, la sube al bucket público interface-captures en Supabase Storage, detecta su relación de aspecto y actualiza la galería de la interfaz en public.interfaces.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto (ej. pathrimonio-site, smat, pathway)'),
      interface_id: z.string().min(1).describe('ID de la interfaz (ej. INT-PS-01)'),
      file_path: z.string().min(1).describe('Ruta local de la imagen (absoluta o relativa a repo_root)'),
      repo_root: z.string().optional().describe('Directorio raíz opcional del proyecto local para resolver rutas relativas'),
      mode: z.enum(['replace', 'append']).optional().default('replace').describe('replace reemplaza la galería; append agrega sin borrar capturas previas'),
      slot_label: z.string().optional().default('screen').describe('Etiqueta del archivo en Storage (ej. desktop, mobile, modal)'),
      image_aspect: z.number().nullable().optional().describe('Opcional: override numérico de ancho/alto; si se omite se calcula automáticamente'),
      // Metadatos opcionales por si se crea/actualiza la ficha en el mismo paso
      title: z.string().optional(),
      full_name: z.string().optional(),
      number: z.string().optional(),
      module: z.string().optional(),
      status: z.string().optional(),
      platform: z.string().optional(),
      linked_story_id: z.string().nullable().optional(),
      roles: z.array(z.string()).optional(),
      objective: z.string().optional(),
      content: z.string().optional(),
      rules: z.string().optional(),
      details: z.string().optional(),
      author: z.string().optional(),
      version: z.string().optional()
    }
  },
  async ({
    project_id,
    interface_id,
    file_path,
    repo_root = '',
    mode = 'replace',
    slot_label = 'screen',
    image_aspect,
    ...metadata
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const localImg = readLocalImageFile(file_path, repo_root);
      const result = await uploadAndAttachInterfaceCaptures(supabase, {
        project_id,
        interface_id,
        captures: [{
          label: slot_label,
          buffer: localImg.buffer,
          mimeType: localImg.mimeType,
          ext: localImg.ext,
          width: localImg.width,
          height: localImg.height,
          aspectRatio: localImg.aspectRatio,
          localFilePath: localImg.resolvedPath
        }],
        mode,
        image_aspect,
        metadata
      });
      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_ui_upload',
        targetId: project_id,
        summary: `Subió captura (${slot_label}) para interfaz ${interface_id}.`,
        metadata: { project_id, interface_id, slot_label, mode }
      });
      return okResult(result);
    } catch (error) {
      return errResult(error);
    }
  }
);

// 17. capture_interface_screenshot
server.registerTool(
  'capture_interface_screenshot',
  {
    title: 'Capturar pantalla con Playwright y alojarla en una interfaz',
    description: 'Abre una URL local o remota con Playwright Chromium headless, captura uno o varios viewports (ej. desktop y mobile), sube los PNG/JPG al bucket interface-captures en Supabase Storage y actualiza la interfaz en Pathrimonio.site en tiempo real.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto en Pathrimonio (ej. pathrimonio-site, smat, pathway)'),
      interface_id: z.string().min(1).describe('ID de la interfaz a actualizar o crear (ej. INT-PS-17)'),
      url: z.string().min(1).describe('URL local o remota de la pantalla (ej. http://localhost:5173/#portal)'),
      viewports: z.array(z.union([
        z.enum(['desktop', 'laptop', 'tablet', 'mobile']),
        z.object({
          label: z.string().optional(),
          preset: z.enum(['desktop', 'laptop', 'tablet', 'mobile']).optional(),
          width: z.number().int().min(240),
          height: z.number().int().min(240),
          is_mobile: z.boolean().optional(),
          device_scale_factor: z.number().optional(),
          full_page: z.boolean().optional()
        })
      ])).optional().describe('Presets o dimensiones a capturar en una sola ejecución (default ["desktop"])'),
      wait_for_selector: z.string().optional().describe('Selector CSS/Playwright a esperar antes de tomar la captura'),
      wait_ms: z.number().int().min(0).max(15000).optional().default(600).describe('Milisegundos de espera tras carga/interacciones antes del screenshot'),
      full_page: z.boolean().optional().default(false).describe('Capturar scroll completo vertical de la pantalla'),
      fill_steps: z.array(z.object({
        selector: z.string().min(1),
        value: z.string()
      })).optional().describe('Pasos opcionales para rellenar formularios locales antes de la captura'),
      click_selectors: z.array(z.string().min(1)).optional().describe('Selectores opcionales a clicar (ej. abrir una pestaña o modal) antes de la captura'),
      init_local_storage: z.record(z.string(), z.string()).optional().describe('Claves de localStorage iniciales previas a navegar'),
      route_mocks: z.array(z.object({
        url_pattern: z.string().min(1),
        status: z.number().int().optional(),
        body: z.any().optional(),
        content_type: z.string().optional()
      })).optional().describe('Respuestas simuladas opcionales para endpoints API durante vistas previas locales sin token'),
      format: z.enum(['png', 'jpeg']).optional().default('png').describe('Formato de captura Playwright'),
      quality: z.number().int().min(20).max(100).optional().default(90).describe('Calidad JPEG (solo si format="jpeg")'),
      mode: z.enum(['replace', 'append']).optional().default('replace').describe('replace reemplaza la galería con estas capturas; append las agrega'),
      save_local_dir: z.string().optional().describe('Opcional: directorio local donde guardar además una copia PNG/JPG'),
      executable_path: z.string().optional().describe('Opcional: ruta explícita de Chrome/Chromium local'),
      image_aspect: z.number().nullable().optional().describe('Opcional: override numérico de ancho/alto'),
      // Metadatos opcionales por si también se crea/actualiza la especificación de la pantalla
      title: z.string().optional(),
      full_name: z.string().optional(),
      number: z.string().optional(),
      module: z.string().optional(),
      status: z.string().optional(),
      platform: z.string().optional(),
      linked_story_id: z.string().nullable().optional(),
      roles: z.array(z.string()).optional(),
      objective: z.string().optional(),
      content: z.string().optional(),
      rules: z.string().optional(),
      details: z.string().optional(),
      author: z.string().optional(),
      version: z.string().optional()
    }
  },
  async ({
    project_id,
    interface_id,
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
    mode = 'replace',
    save_local_dir = '',
    executable_path = '',
    image_aspect,
    ...metadata
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const captures = await captureScreenshotsWithPlaywright({
        url,
        viewports,
        wait_for_selector,
        wait_ms,
        full_page,
        fill_steps,
        click_selectors,
        init_local_storage,
        route_mocks,
        format,
        quality,
        executable_path,
        save_local_dir,
        interface_id
      });

      const result = await uploadAndAttachInterfaceCaptures(supabase, {
        project_id,
        interface_id,
        captures,
        mode,
        image_aspect,
        metadata
      });

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_ui_capture',
        targetId: project_id,
        summary: `Capturó ${result.uploaded.length} vista(s) Playwright para ${interface_id} (${result.interface?.title || interface_id}).`,
        metadata: {
          project_id,
          interface_id,
          slots: result.uploaded.map((u) => u.slot),
          captured_url: url
        }
      });

      return okResult({
        capturedUrl: url,
        ...result
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 18. update_project_metadata
server.registerTool(
  'update_project_metadata',
  {
    title: 'Actualizar versión, estado y módulos de un proyecto',
    description: 'Actualiza versión, estado, descripción o módulos de un proyecto registrado en public.projects (preservando campos omitidos) y registra el evento en system_audit_logs.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto en Pathrimonio (ej. pathway, smatad, pathrimonio-site)'),
      name: z.string().optional().describe('Nombre completo (obligatorio solo si el proyecto es nuevo)'),
      short_name: z.string().optional(),
      subtitle: z.string().optional(),
      description: z.string().optional(),
      category: z.string().optional(),
      status: z.string().optional().describe('Ej. En Producción (v1.3), Sprint 4 Activo, En Revisión'),
      client: z.string().optional(),
      version: z.string().optional().describe('Nueva versión semántica (ej. v1.0.14, v1.2.1)'),
      modules: z.array(z.string()).optional().describe('Lista de módulos del proyecto'),
      modules_mode: z.enum(['merge', 'replace']).optional().default('merge').describe('merge conserva módulos existentes y añade nuevos; replace sustituye la lista'),
      changelog_summary: z.string().optional().describe('Nota del cambio o release para la bitácora de auditoría'),
      agent_name: z.string().optional().describe('Identificador del agente o autor que registra la actualización')
    }
  },
  async (input) => {
    const { project_id, changelog_summary, agent_name } = input;
    try {
      const { supabase } = await getSupabaseClient();
      const { saved, existing } = await upsertProjectRecord(supabase, input);

      const summary = changelog_summary || `Actualizó proyecto ${project_id} a ${saved.version} (${saved.status || 'sin estado'}).`;
      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actorEmail: agent_name || 'agente-mcp@pathrimonio.site',
        actionType: 'project_release_update',
        targetId: project_id,
        summary,
        metadata: {
          project_id,
          previous_version: existing?.version || null,
          version: saved.version,
          status: saved.status
        }
      });

      return okResult({ project: saved });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 19. record_project_change
server.registerTool(
  'record_project_change',
  {
    title: 'Registrar cambio o hito de agente en bitácora',
    description: 'Registra explícitamente un resumen legible de cambios implementados por el agente en public.system_audit_logs vinculado al proyecto, visible en la Auditoría y Manejo de Proyectos de Pathrimonio.site.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto en Pathrimonio'),
      summary: z.string().min(1).describe('Resumen claro del cambio realizado (qué se modificó, corrigió o añadió)'),
      action_type: z.string().optional().default('agent_change').describe('Categoría: agent_change, feature, bugfix, refactor, schema_update, release, ui_update'),
      entity_id: z.string().optional().describe('ID específico de historia, interfaz o tabla relacionada'),
      files: z.array(z.string()).optional().describe('Rutas relativas de archivos tocados en el cambio'),
      version: z.string().optional().describe('Versión asociada al cambio'),
      agent_name: z.string().optional().describe('Nombre del agente o desarrollador'),
      details: z.record(z.unknown()).optional().describe('Metadatos extra (tests ejecutados, commit SHA, notas)')
    }
  },
  async ({
    project_id,
    summary,
    action_type = 'agent_change',
    entity_id,
    files = [],
    version,
    agent_name,
    details = {}
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const row = {
        id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        actor_email: agent_name || 'agente-mcp@pathrimonio.site',
        actor_role: 'Agente IA / MCP',
        action_type,
        target_id: project_id,
        summary,
        metadata: {
          project_id,
          ...(entity_id ? { entity_id } : {}),
          ...(Array.isArray(files) && files.length > 0 ? { files } : {}),
          ...(version ? { version } : {}),
          ...(details || {})
        },
        created_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('system_audit_logs')
        .insert(row)
        .select('*')
        .single();
      if (error) throw error;

      return okResult({ logged: data });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 20. list_project_changes
server.registerTool(
  'list_project_changes',
  {
    title: 'Listar historial de cambios y auditoría',
    description: 'Consulta la bitácora reciente de cambios registrados en public.system_audit_logs filtrada opcionalmente por project_id o tipo de acción.',
    inputSchema: {
      project_id: z.string().optional().describe('Filtrar eventos asociados a este project_id'),
      action_type: z.string().optional().describe('Filtrar por action_type'),
      include_file_syncs: z.boolean().optional().default(false).describe('Incluir la fila que deja cada archivo sincronizado (mcp_file_sync); por defecto se omiten para que se vean los cambios'),
      limit: z.number().int().min(1).max(100).optional().default(30)
    }
  },
  async ({ project_id, action_type, include_file_syncs = false, limit = 30 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const base = supabase.from('system_audit_logs').select('*');
      let q = (include_file_syncs || action_type ? base : excludeRoutineAudit(base))
        .order('created_at', { ascending: false })
        .limit(limit);

      if (project_id) {
        const cleanPid = project_id.replace(/,/g, '');
        q = q.or(`target_id.eq.${cleanPid},metadata->>project_id.eq.${cleanPid}`);
      }
      if (action_type) {
        q = q.eq('action_type', action_type);
      }

      const { data, error } = await q;
      if (error) throw error;
      return okResult({
        projectId: project_id || 'all',
        count: (data || []).length,
        changes: data || []
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 21. upsert_actor
server.registerTool(
  'upsert_actor',
  {
    title: 'Crear o actualizar un actor o rol del sistema',
    description: 'Inserta o actualiza un actor/rol de negocio en public.actors para un proyecto y registra el cambio en system_audit_logs.',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().min(1).describe('ID único del actor (ej. ACT-PW-01)'),
      name: z.string().min(1).describe('Nombre del rol o actor'),
      category: z.string().optional(),
      avatar_icon: z.string().optional(),
      color: z.string().optional(),
      description: z.string().optional(),
      permission_level: z.string().optional(),
      system_areas: z.array(z.string()).optional(),
      status: z.string().optional(),
      is_primary_role: z.boolean().optional()
    }
  },
  async ({
    project_id,
    id,
    name,
    category,
    avatar_icon,
    color,
    description,
    permission_level,
    system_areas,
    status,
    is_primary_role
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const { data: existing, error: fetchErr } = await supabase
        .from('actors')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;

      const payload = {
        id,
        project_id,
        name,
        category: category !== undefined ? category : (existing?.category ?? 'Operación / Negocio'),
        avatar_icon: avatar_icon !== undefined ? avatar_icon : (existing?.avatar_icon ?? 'person'),
        color: color !== undefined ? color : (existing?.color ?? '#F5A623'),
        description: description !== undefined ? description : (existing?.description ?? null),
        permission_level: permission_level !== undefined ? permission_level : (existing?.permission_level ?? 'Estándar'),
        system_areas: Array.isArray(system_areas) ? system_areas : (existing?.system_areas || []),
        status: status !== undefined ? status : (existing?.status ?? 'Activo'),
        is_primary_role: is_primary_role !== undefined ? Boolean(is_primary_role) : Boolean(existing?.is_primary_role)
      };

      const { data: saved, error: upErr } = await supabase
        .from('actors')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_actor_upsert',
        targetId: project_id,
        summary: `Actualizó actor/rol ${id} (${saved.name}).`,
        metadata: { project_id, actor_id: id, name: saved.name }
      });

      return okResult({ actor: saved });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 22. upsert_story
server.registerTool(
  'upsert_story',
  {
    title: 'Crear o actualizar una historia de usuario y criterios',
    description: 'Inserta o actualiza una historia de usuario en public.stories junto con sus criterios en public.story_criteria (si se envían).',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().min(1).describe('ID de la historia (ej. HU-01, HU-PW-12)'),
      module: z.string().optional(),
      priority: z.string().optional().describe('Alta, Media, Baja, Crítica'),
      status: z.string().optional().describe('Pendiente, En Progreso, Implementada, Aprobada'),
      role: z.string().optional().describe('Actor / Como...'),
      action: z.string().optional().describe('Quiero...'),
      benefit: z.string().optional().describe('Para...'),
      author: z.string().optional(),
      criteria: z.array(z.object({
        id: z.string().optional(),
        text: z.string().min(1),
        checked: z.boolean().optional().describe('Cumplido y comprobado. Sin enviarlo conserva el valor anterior; un criterio nuevo queda sin marcar')
      })).optional().describe('Solo reemplaza story_criteria si se envía explícitamente')
    }
  },
  async ({
    project_id,
    id,
    module,
    priority,
    status,
    role,
    action,
    benefit,
    author,
    criteria
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const { data: existing, error: fetchErr } = await supabase
        .from('stories')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;

      if (!existing && (!role || !action)) {
        throw new Error(`La historia "${id}" no existe aún; especifica "role" y "action" para crearla.`);
      }

      const payload = {
        id,
        project_id,
        module: module !== undefined ? module : (existing?.module ?? 'General'),
        priority: priority !== undefined ? priority : (existing?.priority ?? 'Alta'),
        status: status !== undefined ? status : (existing?.status ?? DEFAULT_STATUS.story),
        role: role !== undefined ? role : existing.role,
        action: action !== undefined ? action : existing.action,
        benefit: benefit !== undefined ? benefit : (existing?.benefit ?? null),
        author: author !== undefined ? author : (existing?.author || 'Agente IA / MCP'),
        created_at_label: existing?.created_at_label || new Date().toISOString().slice(0, 10)
      };

      const { data: saved, error: upErr } = await supabase
        .from('stories')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      let savedCriteriaCount = null;
      if (Array.isArray(criteria)) {
        const { data: previous, error: readErr } = await supabase.from('story_criteria').select('id, text, checked').eq('story_id', id);
        if (readErr) throw readErr;
        const { error: delErr } = await supabase.from('story_criteria').delete().eq('story_id', id);
        if (delErr) throw delErr;
        if (criteria.length > 0) {
          const rows = buildStoryCriteriaRows(id, criteria, previous || []);
          const { error: insErr } = await supabase.from('story_criteria').insert(rows);
          if (insErr) throw insErr;
        }
        savedCriteriaCount = criteria.length;
      }

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_story_upsert',
        targetId: project_id,
        summary: `Actualizó historia ${id} [${saved.status || 'Sin estado'}] (${saved.role}).`,
        metadata: { project_id, story_id: id, module: saved.module, criteria_count: savedCriteriaCount }
      });

      return okResult({ story: saved, criteriaCount: savedCriteriaCount });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 23. upsert_data_model
server.registerTool(
  'upsert_data_model',
  {
    title: 'Crear o actualizar un modelo de datos (tabla SQL)',
    description: 'Inserta o actualiza una entidad/tabla en public.data_models y opcionalmente sus columnas en public.data_model_attributes.',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().optional().describe('ID lógico (opcional; si la tabla ya existe por table_name en el proyecto, se reutiliza)'),
      table_name: z.string().min(1).describe('Nombre real de la tabla SQL (ej. system_audit_logs)'),
      name: z.string().min(1).describe('Nombre legible del modelo'),
      module: z.string().optional(),
      storage_target: z.string().optional().describe('PostgreSQL (Supabase), SQLite Local, Hybrid Offline-First, etc.'),
      storage_location: z.string().optional(),
      sync_strategy: z.string().optional(),
      status: z.string().optional(),
      description: z.string().optional(),
      linked_story_id: z.string().nullable().optional(),
      linked_interface_id: z.string().nullable().optional(),
      author: z.string().optional(),
      version: z.string().optional(),
      attributes: z.array(z.object({
        id: z.string().optional(),
        name: z.string().min(1),
        type: z.string().optional().default('TEXT'),
        is_primary: z.boolean().optional().default(false),
        is_nullable: z.boolean().optional().default(true),
        is_unique: z.boolean().optional().default(false),
        foreign_key: z.string().nullable().optional(),
        default_value: z.string().nullable().optional(),
        description: z.string().nullable().optional()
      })).optional().describe('Solo reemplaza data_model_attributes si se envía explícitamente')
    }
  },
  async ({
    project_id,
    id,
    table_name,
    name,
    module,
    storage_target,
    storage_location,
    sync_strategy,
    status,
    description,
    linked_story_id,
    linked_interface_id,
    author,
    version,
    attributes
  }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const { data: existingByTable } = await supabase
        .from('data_models')
        .select('*')
        .eq('project_id', project_id)
        .eq('table_name', table_name)
        .maybeSingle();

      let targetId = existingByTable?.id || id || `DM-${table_name}`;
      if (!existingByTable && targetId) {
        const { data: idOwner } = await supabase
          .from('data_models')
          .select('id, project_id')
          .eq('id', targetId)
          .maybeSingle();
        if (idOwner?.id && idOwner.project_id !== project_id) {
          const tag = project_id.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(-6) || 'proj';
          targetId = `${targetId}-${tag}`;
        }
      }

      const existing = existingByTable || (await supabase.from('data_models').select('*').eq('id', targetId).maybeSingle()).data;

      const payload = {
        id: targetId,
        project_id,
        table_name,
        name,
        module: module !== undefined ? module : (existing?.module ?? 'Core / Base de Datos'),
        storage_target: storage_target !== undefined ? storage_target : (existing?.storage_target ?? 'PostgreSQL (Supabase)'),
        storage_location: storage_location !== undefined ? storage_location : (existing?.storage_location ?? `public.${table_name}`),
        sync_strategy: sync_strategy !== undefined ? sync_strategy : (existing?.sync_strategy ?? 'CRUD REST + Supabase Realtime'),
        status: status !== undefined ? status : (existing?.status ?? DEFAULT_STATUS.dataModel),
        description: description !== undefined ? description : (existing?.description ?? null),
        linked_story_id: linked_story_id !== undefined ? linked_story_id : (existing?.linked_story_id ?? null),
        linked_interface_id: linked_interface_id !== undefined ? linked_interface_id : (existing?.linked_interface_id ?? null),
        author: author !== undefined ? author : (existing?.author || 'Agente IA / MCP'),
        version: version !== undefined ? version : (existing?.version || 'v1.0')
      };

      const { data: saved, error: upErr } = await supabase
        .from('data_models')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      let savedAttributesCount = null;
      if (Array.isArray(attributes)) {
        const { error: delErr } = await supabase.from('data_model_attributes').delete().eq('data_model_id', targetId);
        if (delErr) throw delErr;
        if (attributes.length > 0) {
          const rows = attributes.map((attr, idx) => ({
            data_model_id: targetId,
            id: String(attr.id || `attr-${idx + 1}`),
            name: attr.name,
            data_type: attr.type || 'TEXT',
            is_primary: Boolean(attr.is_primary),
            is_nullable: attr.is_nullable !== false,
            is_unique: Boolean(attr.is_unique),
            foreign_key: attr.foreign_key || null,
            default_value: attr.default_value || null,
            description: attr.description || null,
            position: idx
          }));
          const { error: insErr } = await supabase.from('data_model_attributes').insert(rows);
          if (insErr) throw insErr;
        }
        savedAttributesCount = attributes.length;
      }

      await safeAppendProjectAuditLog(supabase, {
        projectId: project_id,
        actionType: 'mcp_data_model_upsert',
        targetId: project_id,
        summary: `Actualizó modelo de datos ${table_name} (${saved.name}).`,
        metadata: { project_id, data_model_id: targetId, table_name, attributes_count: savedAttributesCount }
      });

      return okResult({ dataModel: saved, attributesCount: savedAttributesCount });
    } catch (error) {
      return errResult(error);
    }
  }
);

async function assertProjectExists(supabase, projectId) {
  const { data, error } = await supabase.from('projects').select('id').eq('id', projectId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`El proyecto "${projectId}" no existe; revisa list_projects.`);
}

// Los ids de business_flows/business_rules son globales: una fila de otro proyecto no se pisa.
async function findProjectRowByIdOrCode(supabase, table, { projectId, id, code, label }) {
  if (id) {
    const { data, error } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (data && data.project_id !== projectId) {
      throw new Error(`${label} ${id} pertenece al proyecto "${data.project_id}", no a "${projectId}".`);
    }
    if (data) return data;
  }
  if (code) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('project_id', projectId)
      .eq('code', code)
      .maybeSingle();
    if (error) throw error;
    if (data && id && data.id !== id) {
      throw new Error(`El código ${code} ya lo usa ${data.id} en "${projectId}"; omite "id" para actualizarlo o elige otro código.`);
    }
    return data;
  }
  return null;
}

async function findMissingReferences(supabase, projectId, refs) {
  const foundByTable = {};
  for (const [table, ids] of Object.entries(refs)) {
    if (!ids.length) continue;
    const { data, error } = await supabase.from(table).select('id').eq('project_id', projectId).in('id', ids);
    if (error) throw error;
    foundByTable[table] = new Set((data || []).map((row) => row.id));
  }
  return missingReferences(refs, foundByTable);
}

const flowStepSchema = z.object({
  id: z.string().min(1).describe('ID estable del paso (ej. ST-01); las flechas "next" lo referencian'),
  type: z.enum(['start', 'task', 'system', 'decision', 'end']),
  label: z.string().min(1),
  description: z.string().max(1000).optional(),
  actor_id: z.string().nullable().optional().describe('Actor responsable (ej. ACT-PS-10)'),
  interface_id: z.string().nullable().optional().describe('Pantalla donde ocurre (ej. INT-PS-20)'),
  data_model_ids: z.array(z.string()).optional().describe('IDs de data_models que el paso lee o escribe'),
  rule_ids: z.array(z.string()).optional().describe('IDs de business_rules que aplica el paso'),
  next: z.array(z.object({ to: z.string().min(1), label: z.string().optional() })).optional()
});

// 28. upsert_business_flow
server.registerTool(
  'upsert_business_flow',
  {
    title: 'Crear o actualizar un proceso de negocio (PN) o flujo de software (FS)',
    description: 'Inserta o actualiza un flujo en public.business_flows: proceso de negocio (kind business, código PN-###) o flujo de software que lo implementa (kind software, código FS-###). Busca por id o por código dentro del proyecto; si no se da código, numera el siguiente. Valida el proyecto, el grafo de pasos y que actores, interfaces, tablas, reglas e historias existan en el proyecto, y registra el cambio en system_audit_logs. Los campos omitidos se conservan; "steps" solo se reemplaza si se envía.',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().optional().describe('ID del flujo; si se omite se busca por code o se genera'),
      code: z.string().optional().describe('PN-001 para negocio, FS-001 para software'),
      kind: z.enum(['business', 'software']).optional().describe('Por defecto business al crear'),
      name: z.string().optional().describe('Obligatorio al crear'),
      objective: z.string().optional(),
      module: z.string().optional().describe('Módulo exacto del proyecto (ej. Tareas para Agentes & Cola MCP)'),
      trigger_event: z.string().optional(),
      expected_outcome: z.string().optional(),
      owner_actor_id: z.string().nullable().optional(),
      status: z.enum(['draft', 'validated', 'implemented', 'obsolete']).optional(),
      implements_flow_id: z.string().nullable().optional().describe('Solo FS: id del PN que implementa'),
      linked_story_ids: z.array(z.string()).optional(),
      steps: z.array(flowStepSchema).optional().describe('Pasos del flujo; reemplaza los existentes si se envía'),
      author: z.string().optional()
    }
  },
  async (input) => {
    try {
      const { supabase } = await getSupabaseClient();
      const projectId = input.project_id;
      await assertProjectExists(supabase, projectId);

      const existing = await findProjectRowByIdOrCode(supabase, 'business_flows', {
        projectId,
        id: input.id,
        code: input.code,
        label: 'El flujo'
      });
      let siblings = [];
      if (!existing && !input.code) {
        const { data, error } = await supabase.from('business_flows').select('code, kind').eq('project_id', projectId);
        if (error) throw error;
        siblings = data || [];
      }

      const { row, flow, issues } = buildBusinessFlowRow({ input, existing, siblings });

      if (row.implements_flow_id) {
        const { data: target, error } = await supabase
          .from('business_flows')
          .select('id, project_id, kind')
          .eq('id', row.implements_flow_id)
          .maybeSingle();
        if (error) throw error;
        if (!target || target.project_id !== projectId || target.kind !== 'business') {
          throw new Error(`implements_flow_id "${row.implements_flow_id}" no es un proceso de negocio de "${projectId}".`);
        }
      }

      const unknownReferences = await findMissingReferences(supabase, projectId, flowReferenceIds(flow));

      const { data: saved, error: upErr } = await supabase
        .from('business_flows')
        .upsert(row, { onConflict: 'id' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      await safeAppendProjectAuditLog(supabase, {
        projectId,
        actionType: 'mcp_business_flow_upsert',
        targetId: projectId,
        summary: `${existing ? 'Actualizó' : 'Creó'} ${saved.code} «${saved.name}» (${saved.kind === 'software' ? 'flujo de software' : 'proceso de negocio'}, ${saved.steps.length} pasos).`,
        metadata: {
          project_id: projectId,
          flow_id: saved.id,
          code: saved.code,
          kind: saved.kind,
          module: saved.module,
          steps_count: saved.steps.length,
          implements_flow_id: saved.implements_flow_id
        }
      });

      return okResult({
        flow: saved,
        created: !existing,
        issues,
        unknown_references: unknownReferences
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 29. upsert_business_rule
server.registerTool(
  'upsert_business_rule',
  {
    title: 'Crear o actualizar una regla de negocio (RN)',
    description: 'Inserta o actualiza una regla en public.business_rules (código RN-###) con su enunciado, categoría y la referencia del archivo donde vive en el código (ruta#símbolo, sin cuerpo). Busca por id o por código dentro del proyecto; si no se da código, numera la siguiente. Valida el proyecto y que historias, interfaces y tablas enlazadas existan, y registra el cambio en system_audit_logs. Los campos omitidos se conservan.',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().optional().describe('ID de la regla; si se omite se busca por code o se genera'),
      code: z.string().optional().describe('RN-001, RN-002…'),
      name: z.string().optional().describe('Obligatorio al crear'),
      statement: z.string().max(2000).optional().describe('Enunciado de la regla; obligatorio al crear'),
      category: z.enum(['validation', 'calculation', 'permission', 'constraint', 'policy', 'automation']).optional(),
      status: z.enum(['draft', 'active', 'deprecated']).optional(),
      source: z
        .string()
        .max(MAX_RULE_SOURCE_LENGTH)
        .regex(/^[^\r\n]*$/, 'source debe ser una sola línea')
        .optional()
        .describe('Dónde vive en el código: ruta relativa y símbolo (ej. src/lib/agentTasks/agentTaskModel.js#validateDraft)'),
      linked_story_ids: z.array(z.string()).optional(),
      linked_interface_ids: z.array(z.string()).optional(),
      linked_data_model_ids: z.array(z.string()).optional(),
      author: z.string().optional()
    }
  },
  async (input) => {
    try {
      const { supabase } = await getSupabaseClient();
      const projectId = input.project_id;
      await assertProjectExists(supabase, projectId);

      const existing = await findProjectRowByIdOrCode(supabase, 'business_rules', {
        projectId,
        id: input.id,
        code: input.code,
        label: 'La regla'
      });
      let siblings = [];
      if (!existing && !input.code) {
        const { data, error } = await supabase.from('business_rules').select('code').eq('project_id', projectId);
        if (error) throw error;
        siblings = data || [];
      }

      const { row, rule } = buildBusinessRuleRow({ input, existing, siblings });
      const unknownReferences = await findMissingReferences(supabase, projectId, ruleReferenceIds(rule));

      const { data: saved, error: upErr } = await supabase
        .from('business_rules')
        .upsert(row, { onConflict: 'id' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      await safeAppendProjectAuditLog(supabase, {
        projectId,
        actionType: 'mcp_business_rule_upsert',
        targetId: projectId,
        summary: `${existing ? 'Actualizó' : 'Creó'} ${saved.code} «${saved.name}» (${saved.category}).`,
        metadata: { project_id: projectId, rule_id: saved.id, code: saved.code, category: saved.category, source: saved.source }
      });

      return okResult({ rule: saved, created: !existing, unknown_references: unknownReferences });
    } catch (error) {
      return errResult(error);
    }
  }
);

// 25-27. Cola de tareas para agentes: el portal despacha, el agente toma, ejecuta y cierra.
server.registerTool(
  'list_agent_tasks',
  {
    title: 'Listar tareas despachadas desde PATHrimonio',
    description: 'Devuelve las tareas que el equipo envió desde el portal (Tareas para Agentes), ordenadas por prioridad, con el prompt completo, criterios de aceptación y riesgo evaluado. Úsala al empezar a trabajar o cuando el usuario diga "toma la siguiente tarea".',
    inputSchema: {
      project_id: z.string().optional().describe('Filtrar por proyecto (ej. pathrimonio-site)'),
      status: z.enum(['queued', 'in_progress', 'done', 'failed', 'cancelled', 'all']).optional().default('queued'),
      task_id: z.string().optional().describe('Leer una tarea concreta'),
      agent: z.string().optional().default('claude-code').describe('Agente destino; también incluye las tareas para "any"'),
      limit: z.number().int().min(1).max(50).optional().default(10)
    }
  },
  async ({ project_id, status = 'queued', task_id, agent = 'claude-code', limit = 10 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let query = supabase.from('agent_tasks').select('*').order('created_at', { ascending: true }).limit(200);
      if (task_id) query = query.eq('id', task_id);
      else {
        if (project_id) query = query.eq('project_id', project_id);
        if (status !== 'all') query = query.eq('status', status);
        if (agent) query = query.in('target_agent', [agent, 'any']);
      }
      const { data, error } = await query;
      if (error) throw error;
      const tasks = sortAgentTaskQueue(data || []).slice(0, limit);
      return okResult({
        count: tasks.length,
        tasks,
        next_step: tasks.length
          ? 'Toma la tarea con claim_agent_task antes de editar archivos; ciérrala con complete_agent_task.'
          : 'No hay tareas con ese filtro.'
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'claim_agent_task',
  {
    title: 'Tomar una tarea de la cola',
    description: 'Marca una tarea en cola como "en curso" a nombre del agente. Falla si otro agente ya la tomó o si fue cancelada, para que dos agentes nunca trabajen la misma tarea.',
    inputSchema: {
      task_id: z.string().min(1),
      agent_name: z.string().min(1).describe('Nombre del agente (ej. Claude Code (Opus 5.5))')
    }
  },
  async ({ task_id, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      // La base también lo bloquea; esto solo da el mensaje claro antes de intentar el cambio.
      const blocked = await planBlockForTask(supabase, task_id);
      if (blocked) throw new Error(blocked);
      const { data: claimed, error } = await supabase
        .from('agent_tasks')
        .update({ status: 'in_progress', claimed_by: agent_name, claimed_at: new Date().toISOString() })
        .eq('id', task_id)
        .eq('status', 'queued')
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!claimed) {
        const { data: current } = await supabase.from('agent_tasks').select('id, status, claimed_by').eq('id', task_id).maybeSingle();
        if (!current) throw new Error(`No existe la tarea ${task_id}.`);
        throw new Error(`La tarea ${task_id} no está en cola (estado: ${current.status}${current.claimed_by ? `, tomada por ${current.claimed_by}` : ''}).`);
      }
      return okResult({ task: claimed, ...claimedTaskGuide(claimed) });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'complete_agent_task',
  {
    title: 'Cerrar una tarea con su resultado',
    description: 'Registra el desenlace de una tarea tomada: resumen, archivos tocados, evidencia por puerta de calidad y detalles. Con outcome "done" exige evidencia de cada puerta de la tarea y la deja «Por revisar» para que una persona la apruebe. Deja el cambio en la bitácora del proyecto (equivale a record_project_change) y el portal lo muestra al instante.',
    inputSchema: {
      task_id: z.string().min(1),
      outcome: z.enum(['done', 'failed']).default('done'),
      summary: z.string().min(1).describe('Qué se hizo o por qué no se pudo'),
      files: z.array(z.string()).optional().describe('Rutas relativas tocadas'),
      evidence: z.array(z.object({
        gate: z.enum(AGENT_GATE_IDS),
        status: z.enum(Object.keys(EVIDENCE_STATUSES)).describe('passed: comprobado; not_applicable: no aplica (di por qué); pending: no se pudo comprobar; failed: no cumple'),
        detail: z.string().min(1).describe('Qué se comprobó de verdad y con qué resultado')
      })).optional().describe('Un elemento por puerta de calidad de la tarea (claim_agent_task las devuelve en quality_gates)'),
      agent_name: z.string().optional(),
      action_type: z.string().optional().default('agent_change').describe('feature, bugfix, refactor, ui_update, schema_update…'),
      details: z.record(z.unknown()).optional().describe('Tests, commit, notas'),
      branch: z.string().max(200).optional().describe('Rama que subiste, si subiste algo'),
      commit: z.string().max(64).optional().describe('Commit que entregas'),
      pull_request: z.string().max(200).optional().describe('Número o enlace del pull request. Rama, commit y PR se muestran como declarados: no comprueban nada')
    }
  },
  async ({ task_id, outcome = 'done', summary, files = [], evidence = [], agent_name, action_type = 'agent_change', details = {}, branch, commit, pull_request }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const result = await completeAgentTask(supabase, {
        taskId: task_id,
        outcome,
        summary,
        files,
        evidence,
        agentName: agent_name,
        actionType: action_type,
        details,
        delivery: { branch, commit, pull_request },
        audit: (entry) => safeAppendProjectAuditLog(supabase, entry)
      });
      return okResult({
        ...result,
        ...(outcome === 'done' ? { next_step: 'Queda «Por revisar»: una persona la aprueba o pide cambios en el portal.' } : {})
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// Planes de desarrollo (sección 7 del SDD de agentes). Ninguna herramienta aprueba un plan:
// eso lo hace solo una persona administradora desde el portal (regla 2).
const planTextList = z.array(z.string());
const planContentSchema = z.object({
  problem: z.object({ statement: z.string().optional(), affected: z.string().optional() }).optional(),
  expected_result: z.object({ statement: z.string().optional(), measure: z.string().optional() }).optional(),
  scope: z.object({ includes: z.string().optional(), excludes: z.string().optional() }).optional(),
  context: z.object({
    storyIds: planTextList.optional(),
    interfaceIds: planTextList.optional(),
    dataModelIds: planTextList.optional(),
    flowIds: planTextList.optional(),
    ruleIds: planTextList.optional(),
    notes: z.string().optional().describe('Úsala para decir que lo que toca es nuevo')
  }).optional(),
  acceptance_criteria: planTextList.optional(),
  technical_decision: z.object({ chosen: z.string().optional(), discarded: z.string().optional(), reason: z.string().optional() }).optional(),
  risks: z.object({ level: z.enum(RISK_LEVELS).optional(), summary: z.string().optional() }).optional(),
  data_security: z.object({ detail: z.string().optional(), not_applicable: z.boolean().optional() }).optional(),
  tests: planTextList.optional(),
  release: z.object({ deploy: z.string().optional(), rollback: z.string().optional() }).optional(),
  open_questions: z.array(z.object({ question: z.string(), answer: z.string().optional() })).optional()
}).describe('Los once puntos del plan. Solo envía los que cambian: cada punto con campos se combina con lo guardado; las listas se reemplazan.');

const planAudit = (supabase, agentName) => (entry) =>
  safeAppendProjectAuditLog(supabase, { ...entry, actorEmail: agentName || undefined });

server.registerTool(
  'create_plan',
  {
    title: 'Preparar un plan de desarrollo',
    description: 'Crea un plan en borrador con su título y los puntos que ya se conozcan. Después complétalo con update_plan y envíalo con submit_plan_for_review. Los planes los aprueba una persona en el portal, nunca el agente.',
    inputSchema: {
      project_id: z.string().min(1),
      title: z.string().min(1),
      content: planContentSchema.optional(),
      agent_name: z.string().optional()
    }
  },
  async ({ project_id, title, content = {}, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await createPlan(supabase, { projectId: project_id, title, content, agentName: agent_name, audit: planAudit(supabase, agent_name) }));
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'update_plan',
  {
    title: 'Completar un plan de desarrollo',
    description: 'Cambia el título o los puntos de un plan. No cambia su estado: si el plan estaba aprobado, el cambio crea una versión nueva y lo devuelve a revisión.',
    inputSchema: {
      plan_id: z.string().min(1),
      project_id: z.string().optional().describe('Proyecto del plan, para comprobar permisos en el conector remoto'),
      title: z.string().optional(),
      content: planContentSchema.optional(),
      agent_name: z.string().optional()
    }
  },
  async ({ plan_id, title, content, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await updatePlan(supabase, { planId: plan_id, title, content, agentName: agent_name, audit: planAudit(supabase, agent_name) }));
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'list_plans',
  {
    title: 'Listar planes de desarrollo',
    description: 'Lista los planes con su estado, los puntos que les faltan y cuántas de sus tareas están en cola, en curso o cerradas.',
    inputSchema: {
      project_id: z.string().optional(),
      status: z.enum([...PLAN_STATUS_IDS, 'all']).optional().default('all'),
      limit: z.number().int().min(1).max(50).optional().default(20)
    }
  },
  async ({ project_id, status = 'all', limit = 20 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const plans = await listPlans(supabase, { projectId: project_id, status, limit });
      return okResult({ count: plans.length, plans });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'get_plan',
  {
    title: 'Leer un plan de desarrollo',
    description: 'Devuelve un plan completo: sus puntos, qué le falta, sus versiones y el avance de cada tarea enlazada.',
    inputSchema: {
      plan_id: z.string().min(1),
      project_id: z.string().optional()
    }
  },
  async ({ plan_id }) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await getPlan(supabase, { planId: plan_id }));
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'submit_plan_for_review',
  {
    title: 'Enviar un plan a revisión',
    description: 'Pasa un borrador completo a revisión para que una persona administradora lo apruebe o lo devuelva desde el portal. Si le faltan puntos, responde cuáles y lo deja en borrador.',
    inputSchema: {
      plan_id: z.string().min(1),
      project_id: z.string().optional(),
      agent_name: z.string().optional()
    }
  },
  async ({ plan_id, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await submitPlanForReview(supabase, { planId: plan_id, agentName: agent_name, audit: planAudit(supabase, agent_name) }));
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'create_tasks_from_plan',
  {
    title: 'Crear las tareas de un plan aprobado',
    description: 'Agrega tareas para agentes a un plan aprobado. Al aprobarlo, el portal ya crea una por fase: revisa get_plan antes y usa esta herramienta si no tiene ninguna o falta alguna (add_to_existing: true). Las enlaza al plan con el mismo prompt, riesgo y puertas de calidad que create_agent_task. Rechaza planes sin aprobar. Si el riesgo de una tarea pide confirmación, no la crea hasta recibir risk_confirmed: true de la persona.',
    inputSchema: {
      plan_id: z.string().min(1),
      project_id: z.string().optional(),
      tasks: z.array(z.object({
        title: z.string().min(1),
        instructions: z.string().min(1),
        problem: z.string().optional().describe('Si falta, se usa el problema del plan'),
        acceptance_criteria: z.array(z.string()).min(1),
        context_refs: z.object({
          story_ids: z.array(z.string()).optional(),
          interface_ids: z.array(z.string()).optional(),
          data_model_ids: z.array(z.string()).optional(),
          flow_ids: z.array(z.string()).optional(),
          rule_ids: z.array(z.string()).optional(),
          actor_ids: z.array(z.string()).optional()
        }).optional().describe('Si falta, se usa el contexto del plan'),
        priority: z.enum(AGENT_TASK_PRIORITY_KEYS).optional(),
        target_agent: z.enum(AGENT_TARGET_KEYS).optional(),
        risk_confirmed: z.boolean().optional()
      })).min(1),
      add_to_existing: z.boolean().optional().describe('true para sumar tareas a un plan que ya tiene; sin él se rechaza para no duplicarlas'),
      agent_name: z.string().optional()
    }
  },
  async ({ plan_id, tasks, add_to_existing, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      return okResult(await createTasksFromPlan(supabase, { planId: plan_id, tasks, addToExisting: add_to_existing, agentName: agent_name, audit: planAudit(supabase, agent_name) }));
    } catch (error) {
      return errResult(error);
    }
  }
);

// 24. render_puml: Convierte código .puml a gráficos SVG, PNG o EPS con Node.js
server.registerTool(
  'render_puml',
  {
    description: 'Convierte código fuente PlantUML (.puml) o archivos locales a gráficos como SVG, PNG o EPS utilizando Node.js. Devuelve URLs y contenido SVG.',
    inputSchema: z.object({
      puml_source: z.string().optional().describe('Código fuente PlantUML en texto (@startuml ... @enduml)'),
      file_path: z.string().optional().describe('Ruta local o absoluta a un archivo .puml para leer su código'),
      format: z.enum(['svg', 'png', 'eps', 'json']).default('svg').describe('Formato de salida gráfica (por defecto svg)'),
      project_id: z.string().optional().describe('ID del proyecto asociado para registrar en auditoría')
    })
  },
  async ({ puml_source, file_path, format = 'svg', project_id }) => {
    try {
      let source = puml_source;
      if (!source && file_path) {
        const absPath = isAbsolute(file_path) ? file_path : resolve(process.cwd(), file_path);
        if (!existsSync(absPath)) {
          throw new Error(`Archivo .puml no encontrado en: ${absPath}`);
        }
        source = readFileSync(absPath, 'utf-8');
      }

      if (!source || !source.trim()) {
        throw new Error('Debe proporcionar puml_source o un file_path válido con contenido .puml.');
      }

      const encoded = plantumlEncoder.encode(source.trim());
      const baseUrl = 'https://www.plantuml.com/plantuml';
      const svgUrl = `${baseUrl}/svg/${encoded}`;
      const pngUrl = `${baseUrl}/png/${encoded}`;
      const epsUrl = `${baseUrl}/eps/${encoded}`;

      let svgContent = null;
      if (format === 'svg') {
        const res = await fetch(svgUrl);
        if (res.ok) {
          svgContent = await res.text();
        }
      }

      if (project_id) {
        const { supabase } = await getSupabaseClient();
        await safeAppendProjectAuditLog(supabase, {
          projectId: project_id,
          actionType: 'mcp_puml_render',
          targetId: project_id,
          summary: `Renderizó gráfico PlantUML (${format.toUpperCase()}) vía Node.js.`,
          metadata: { project_id, format, encoded_length: encoded.length }
        });
      }

      return okResult({
        format,
        encoded,
        svgUrl,
        pngUrl,
        epsUrl,
        svg: svgContent
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// Lectura completa del proyecto (solo lectura, sin datos personales ni cuerpos pesados)
const sectionEnum = z.enum(PROJECT_SECTIONS);

server.registerTool(
  'get_project_overview',
  {
    title: 'Leer toda la información de un proyecto',
    description: 'Devuelve en una sola llamada todo lo registrado para un proyecto: ficha, raíces y conteos del árbol, actores, historias con criterios, interfaces, modelos de datos con atributos, flujos y reglas de negocio, diagramas de arquitectura, tareas para agentes, bitácora, buzón, archivos, espacios y lienzos de FormalIA, solicitudes de implementación y miembros por rol. Incluye conteos y un resumen de pendientes. Para saber qué está comprobado y no solo declarado, usa get_development_status. Solo lectura. Omite correos, nombres de usuarios e IPs; los cuerpos pesados (HTML, transcripciones, grafos completos) solo con include_content=true.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto (ej. crearticulo, sihay)'),
      sections: z.array(sectionEnum).optional().describe('Secciones a incluir (default: todas)'),
      limit: z.number().int().min(1).max(1000).optional().default(200).describe('Máximo de filas por sección'),
      include_content: z.boolean().optional().default(false).describe('Incluir cuerpos completos: grafos de lienzos, blueprints, HTML de arquitectura, transcripciones')
    }
  },
  async ({ project_id, sections, limit = 200, include_content = false }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const wanted = sections?.length ? [...new Set(['project', ...sections])] : PROJECT_SECTIONS;
      const result = await loadProjectSections(supabase, project_id, { sections: wanted, limit, includeContent: include_content });
      if (result.sections.project?.ok && !result.sections.project.items) {
        return errResult(new Error(`El proyecto "${project_id}" no existe. Usa list_projects para ver los IDs.`));
      }
      return okResult({ projectId: project_id, ...result });
    } catch (error) {
      return errResult(error);
    }
  }
);

const SECTION_TOOLS = [
  ['list_actors', 'actors', 'Listar actores del proyecto', 'Actores y roles registrados del proyecto.'],
  ['list_stories', 'stories', 'Listar historias de usuario', 'Historias de usuario con sus criterios de aceptación ordenados.'],
  ['list_data_models', 'data_models', 'Listar modelos de datos', 'Tablas del modelo de datos con sus atributos ordenados.'],
  ['list_business_flows', 'business_flows', 'Listar flujos de negocio', 'Procesos de negocio y flujos de sistema (PN/FS) del proyecto.'],
  ['list_business_rules', 'business_rules', 'Listar reglas de negocio', 'Reglas de negocio (RN) del proyecto.'],
  ['list_formalia_canvases', 'formalia', 'Listar espacios y lienzos de FormalIA', 'Espacios de trabajo, lienzos con resumen del grafo, sesiones y blueprints web de FormalIA ligados al proyecto (incluye ws_proj_<id>).'],
  ['list_project_inbox', 'inbox', 'Listar buzón del proyecto', 'Reportes y sugerencias del buzón del proyecto, sin datos de contacto de quien reporta.'],
  ['list_implementation_requests', 'implementation_requests', 'Listar solicitudes de implementación', 'Solicitudes de implementación del proyecto con su estado y modificaciones pendientes.'],
  ['list_project_files', 'files', 'Listar archivos adjuntos del proyecto', 'Metadatos de los archivos adjuntos del proyecto (sin contenido).']
];

const matchesSearch = (item, search) => !search || JSON.stringify(item).toLowerCase().includes(search.toLowerCase());

for (const [toolName, section, title, description] of SECTION_TOOLS) {
  server.registerTool(
    toolName,
    {
      title,
      description: `${description} Solo lectura; omite correos, nombres de usuarios e IPs.`,
      inputSchema: {
        project_id: z.string().min(1).describe('ID del proyecto'),
        search: z.string().optional().describe('Filtrar filas que contengan este texto'),
        limit: z.number().int().min(1).max(1000).optional().default(200),
        include_content: z.boolean().optional().default(false).describe('Incluir cuerpos completos (grafos, blueprints, transcripciones)')
      }
    },
    async ({ project_id, search, limit = 200, include_content = false }) => {
      try {
        const { supabase } = await getSupabaseClient();
        const { sections } = await loadProjectSections(supabase, project_id, { sections: [section], limit, includeContent: include_content });
        const entry = sections[section];
        if (!entry.ok) throw new Error(entry.error);
        let items = entry.items;
        if (Array.isArray(items)) items = items.filter((item) => matchesSearch(item, search));
        else if (section === 'formalia' && search) {
          items = { ...items, canvases: items.canvases.filter((c) => matchesSearch(c, search)), sessions: items.sessions.filter((s) => matchesSearch(s, search)) };
        }
        return okResult({ projectId: project_id, section, count: Array.isArray(items) ? items.length : entry.count, items });
      } catch (error) {
        return errResult(error);
      }
    }
  );
}

// Análisis del proyecto y versiones de procesos: tablas privadas, se leen solo con acceso al proyecto.
const analysisFindingSchema = z.object({
  id: z.string().optional().describe('Código del hallazgo (ej. H-01); si falta se numera'),
  area: z.string().optional().describe('Parte del producto (ej. Entrar al portal)'),
  kind: z.enum(['falla', 'hueco', 'confuso', 'riesgo']).optional(),
  severity: z.enum(['critica', 'alta', 'media', 'baja']).optional(),
  priority: z.enum(['P0', 'P1', 'P2', 'P3']).optional(),
  title: z.string().min(1),
  detail: z.string().max(4000).optional(),
  evidence: z.string().max(2000).optional().describe('Dónde se ve: archivo y línea, consulta o página'),
  recommendation: z.string().max(2000).optional(),
  flow_codes: z.array(z.string()).optional().describe('Procesos afectados (PN-###, FS-###)')
});

async function resolveAnalysisId(supabase, projectId, { analysis_id, analysis_code }) {
  if (!analysis_id && !analysis_code) return null;
  const row = await findProjectRowByIdOrCode(supabase, 'project_analyses', { projectId, id: analysis_id, code: analysis_code, label: 'El análisis' });
  if (!row) throw new Error(`El análisis ${analysis_id || analysis_code} no existe en "${projectId}".`);
  return row.id;
}

server.registerTool(
  'get_development_status',
  {
    title: 'Estado del desarrollo: declarado frente a comprobado',
    description: 'Úsala al empezar a trabajar en un proyecto. Devuelve el avance declarado y el comprobado en GitHub de planes, tareas, historias, procesos, reglas y tablas, las diferencias abiertas, lo hecho sin prueba, los cambios fusionados sin plan, la última señal de cada repositorio y lo que no se puede comprobar. Solo lectura: las diferencias las resuelve una persona en el portal.',
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto'),
      max_items: z.number().int().min(1).max(50).optional().default(10).describe('Máximo de elementos por lista; los totales van completos')
    }
  },
  async ({ project_id, max_items = 10 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const inputs = await loadStatusInputs(supabase, project_id);
      return okResult(statusReport(developmentStatus(inputs), project_id, { maxItems: max_items }));
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'upsert_project_analysis',
  {
    title: 'Crear o actualizar un análisis del proyecto (AN)',
    description: 'Guarda un análisis en public.project_analyses (código AN-###) con su conclusión y hallazgos: qué falla, qué falta, qué confunde y qué es riesgoso, con gravedad, prioridad, evidencia y qué hacer. Solo lo ven el equipo y los miembros del proyecto. Busca por id o código; si no se da código numera el siguiente. Los campos omitidos se conservan; "findings" se reemplaza completo si se envía. Registra el cambio en la bitácora.',
    inputSchema: {
      project_id: z.string().min(1),
      id: z.string().optional(),
      code: z.string().optional().describe('AN-001, AN-002…'),
      title: z.string().optional().describe('Obligatorio al crear'),
      scope: z.string().max(4000).optional().describe('Qué se revisó'),
      summary: z.string().max(8000).optional().describe('Conclusión en lenguaje simple'),
      status: z.enum(['draft', 'published', 'archived']).optional(),
      findings: z.array(analysisFindingSchema).max(300).optional(),
      author: z.string().optional()
    }
  },
  async (input) => {
    try {
      const { supabase } = await getSupabaseClient();
      const projectId = input.project_id;
      await assertProjectExists(supabase, projectId);
      const existing = await findProjectRowByIdOrCode(supabase, 'project_analyses', { projectId, id: input.id, code: input.code, label: 'El análisis' });
      let siblings = [];
      if (!existing && !input.code) {
        const { data, error } = await supabase.from('project_analyses').select('code').eq('project_id', projectId);
        if (error) throw error;
        siblings = data || [];
      }
      const { row, analysis } = buildProjectAnalysisRow({ input, existing, siblings });
      const { data: saved, error } = await supabase.from('project_analyses').upsert(row, { onConflict: 'id' }).select('*').single();
      if (error) throw error;
      await safeAppendProjectAuditLog(supabase, {
        projectId,
        actionType: 'mcp_project_analysis_upsert',
        targetId: projectId,
        summary: `${existing ? 'Actualizó' : 'Registró'} el análisis ${saved.code} «${saved.title}» (${analysis.findings.length} hallazgos).`,
        metadata: { project_id: projectId, analysis_id: saved.id, code: saved.code, findings_count: analysis.findings.length, status: saved.status }
      });
      return okResult({ analysis: redactRow(saved, { includeContent: true }), created: !existing });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'propose_business_flow_version',
  {
    title: 'Proponer una versión nueva de un proceso (PN/FS)',
    description: 'Guarda en public.business_flow_versions una versión propuesta de un proceso o flujo sin tocar la vigente: queda para comparar y la adopta o descarta una persona desde el portal. Si flow_id/flow_code no existe, propone un proceso nuevo (name, kind y steps obligatorios). Los campos omitidos se copian de la versión vigente; "steps" la reemplaza si se envía. change_summary es obligatorio. Puede enlazarse a un análisis (analysis_id o analysis_code).',
    inputSchema: {
      project_id: z.string().min(1),
      flow_id: z.string().optional(),
      flow_code: z.string().optional().describe('PN-### o FS-###'),
      kind: z.enum(['business', 'software']).optional().describe('Solo para un proceso nuevo'),
      change_summary: z.string().min(1).max(2000).describe('Qué cambia y por qué'),
      analysis_id: z.string().optional(),
      analysis_code: z.string().optional().describe('AN-###'),
      name: z.string().optional(),
      objective: z.string().optional(),
      module: z.string().optional(),
      trigger_event: z.string().optional(),
      expected_outcome: z.string().optional(),
      owner_actor_id: z.string().nullable().optional(),
      status: z.enum(['draft', 'validated', 'implemented', 'obsolete']).optional().describe('Estado que tendrá el proceso al adoptarse'),
      implements_flow_id: z.string().nullable().optional(),
      linked_story_ids: z.array(z.string()).optional(),
      steps: z.array(flowStepSchema).optional(),
      author: z.string().optional()
    }
  },
  async (input) => {
    try {
      const { supabase } = await getSupabaseClient();
      const projectId = input.project_id;
      await assertProjectExists(supabase, projectId);
      const currentFlowRow = await findProjectRowByIdOrCode(supabase, 'business_flows', { projectId, id: input.flow_id, code: input.flow_code, label: 'El flujo' });
      const analysisId = await resolveAnalysisId(supabase, projectId, input);
      const [{ data: versionRows, error: vErr }, { data: flowCodes, error: fErr }] = await Promise.all([
        supabase.from('business_flow_versions').select('*').eq('project_id', projectId),
        supabase.from('business_flows').select('code, kind').eq('project_id', projectId)
      ]);
      if (vErr) throw vErr;
      if (fErr) throw fErr;
      const siblingCodes = [...(flowCodes || []), ...(versionRows || []).map((v) => ({ code: v.flow_code, kind: v.kind }))];
      const { row, version, issues, isNewFlow } = buildFlowVersionRow({ input, currentFlowRow, versionRows: versionRows || [], siblingCodes, analysisId });
      const unknownReferences = await findMissingReferences(supabase, projectId, flowReferenceIds(version));
      const { data: saved, error } = await supabase.from('business_flow_versions').insert(row).select('*').single();
      if (error) throw error;
      await safeAppendProjectAuditLog(supabase, {
        projectId,
        actionType: 'mcp_business_flow_version_proposed',
        targetId: projectId,
        summary: `Propuso la versión ${saved.version_number} de ${saved.flow_code} «${saved.name}»${isNewFlow ? ' (proceso nuevo)' : ''}. La vigente no cambió.`,
        metadata: { project_id: projectId, version_id: saved.id, flow_id: saved.flow_id, flow_code: saved.flow_code, version_number: saved.version_number, analysis_id: saved.analysis_id }
      });
      return okResult({ version: redactRow(saved, { includeContent: true }), is_new_flow: isNewFlow, issues, unknown_references: unknownReferences });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'propose_element_anchor',
  {
    title: 'Proponer el ancla de una historia, proceso, regla o tabla',
    description: 'Propone qué archivo del repositorio implementa un elemento. Queda como «Propuesta, sin confirmar» y no sube su nivel comprobado hasta que una persona la confirme en el portal. No se envía contenido del archivo. Usa la ruta tal como está en GitHub (distingue mayúsculas).',
    inputSchema: {
      project_id: z.string().min(1),
      item_type: z.enum(['story', 'flow', 'rule', 'data_model']),
      item_id: z.string().min(1).describe('Id interno del elemento (el que devuelven list_stories, list_business_flows, list_business_rules o list_data_models)'),
      repository: z.string().min(3).describe('Repositorio registrado del proyecto, como «organizacion/nombre»'),
      path: z.string().min(1).describe('Ruta del archivo desde la raíz del repositorio'),
      symbol: z.string().optional().describe('Función o nombre que debe seguir apareciendo en el archivo'),
      agent_name: z.string().optional()
    }
  },
  async ({ project_id, item_type, item_id, repository, path, symbol, agent_name }) => {
    try {
      const file = normalizePath(path);
      if (!file) throw new Error('La ruta debe ser relativa al repositorio y sin «..».');
      if (symbol?.trim() && !isValidSymbol(symbol.trim())) throw new Error('El nombre de la función no es válido.');
      const { supabase } = await getSupabaseClient();
      const { data, error } = await supabase.rpc('propose_element_anchor', {
        p_project_id: project_id,
        p_item_type: item_type,
        p_item_id: item_id,
        p_repository: repository,
        p_path: file,
        p_symbol: symbol?.trim() || null,
        p_agent: agent_name || null
      });
      if (error) throw error;
      return okResult({ anchor: { id: data?.id, path: file, confirmed: false }, status: 'Propuesta, sin confirmar' });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'list_project_analyses',
  {
    title: 'Listar análisis del proyecto',
    description: 'Análisis del proyecto (AN-###) con su conclusión y, si se pide, sus hallazgos. Solo lectura; omite correos.',
    inputSchema: {
      project_id: z.string().min(1),
      code: z.string().optional().describe('Solo este análisis'),
      include_findings: z.boolean().optional().default(true),
      limit: z.number().int().min(1).max(200).optional().default(50)
    }
  },
  async ({ project_id, code, include_findings = true, limit = 50 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let query = supabase.from('project_analyses').select('*').eq('project_id', project_id).order('created_at', { ascending: false }).limit(limit);
      if (code) query = query.eq('code', code);
      const { data, error } = await query;
      if (error) throw error;
      const items = (data || []).map((row) => {
        const out = redactRow(row, { includeContent: true });
        const findings = Array.isArray(row.findings) ? row.findings : [];
        if (!include_findings) delete out.findings;
        return { ...out, findings_count: findings.length };
      });
      return okResult({ projectId: project_id, count: items.length, items });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'list_business_flow_versions',
  {
    title: 'Listar versiones de procesos',
    description: 'Versiones de procesos y flujos del proyecto: propuestas, vigentes, reemplazadas y descartadas, con su resumen de cambio y el análisis que las originó. Solo lectura; omite correos.',
    inputSchema: {
      project_id: z.string().min(1),
      flow_code: z.string().optional(),
      status: z.enum(['proposed', 'adopted', 'superseded', 'rejected']).optional(),
      include_content: z.boolean().optional().default(false).describe('Incluir los pasos de cada versión'),
      limit: z.number().int().min(1).max(500).optional().default(100)
    }
  },
  async ({ project_id, flow_code, status, include_content = false, limit = 100 }) => {
    try {
      const { supabase } = await getSupabaseClient();
      let query = supabase
        .from('business_flow_versions')
        .select('*')
        .eq('project_id', project_id)
        .order('flow_code')
        .order('version_number', { ascending: false })
        .limit(limit);
      if (flow_code) query = query.eq('flow_code', flow_code);
      if (status) query = query.eq('status', status);
      const { data, error } = await query;
      if (error) throw error;
      const items = (data || []).map((row) => {
        const out = redactRow(row, { includeContent: true });
        if (!include_content) {
          delete out.steps;
          out.steps_count = Array.isArray(row.steps) ? row.steps.length : 0;
        }
        return out;
      });
      return okResult({ projectId: project_id, count: items.length, items });
    } catch (error) {
      return errResult(error);
    }
  }
);

// Borrado de requisitos: sin confirm solo muestra la vista previa; con confirm borra y deja copia en la bitácora.
const DELETE_TOOL_TEXT = {
  actor: ['Eliminar un actor o rol', 'Borra un actor de public.actors.', 'ID del actor (ej. ACT-PS-10)'],
  story: ['Eliminar una historia de usuario', 'Borra una historia de public.stories junto con sus criterios.', 'ID de la historia (ej. HU-PS-12)'],
  data_model: ['Eliminar un modelo de datos', 'Borra una tabla de public.data_models junto con sus atributos.', 'ID del modelo o table_name (ej. DM-agent_tasks o agent_tasks)'],
  business_flow: ['Eliminar un proceso o flujo de software', 'Borra un flujo de public.business_flows.', 'ID o código del flujo (ej. PN-003, FS-001)'],
  business_rule: ['Eliminar una regla de negocio', 'Borra una regla de public.business_rules.', 'ID o código de la regla (ej. RN-004)']
};

for (const [kind, config] of Object.entries(DELETABLE_ENTITIES)) {
  const [title, what, idHelp] = DELETE_TOOL_TEXT[kind];
  server.registerTool(
    config.tool,
    {
      title,
      description: `${what} Sin "confirm" no borra nada: devuelve qué se borraría y qué flujos, reglas, interfaces o tablas lo referencian. Para borrar, vuelve a llamar con confirm igual al id (o al código / table_name). Registra el borrado en system_audit_logs con una copia de la fila para poder recrearla. Úsala solo cuando la persona pidió borrar.`,
      inputSchema: {
        project_id: z.string().min(1).describe('ID del proyecto al que pertenece'),
        id: z.string().min(1).describe(idHelp),
        confirm: z.string().optional().describe('Repite el id (o el código / table_name) para confirmar el borrado; omítelo para ver la vista previa')
      }
    },
    async ({ project_id, id, confirm }) => {
      try {
        const { supabase } = await getSupabaseClient();
        const result = await deleteProjectEntity(supabase, {
          kind,
          projectId: project_id,
          reference: id,
          confirm,
          audit: (entry) => safeAppendProjectAuditLog(supabase, entry)
        });
        return okResult(result);
      } catch (error) {
        return errResult(error);
      }
    }
  );
}

// Alta de un repositorio local: proyecto + .pathrimonio.json + primera sincronización en una llamada.
server.registerTool(
  'register_repository',
  {
    title: 'Dar de alta un repositorio local en PATHrimonio',
    description: `En una sola llamada crea o actualiza el proyecto en public.projects (como update_project_metadata), escribe ${REPO_CONFIG_FILE} en la raíz del repositorio (conservando sus claves) y hace la primera sincronización del árbol (como sync_directory_from_disk). No reasigna un repositorio ya ligado a otro proyecto salvo con overwrite_config. Rutas de Windows como F:\\MiRepo son válidas.`,
    inputSchema: {
      project_id: z.string().min(1).describe('ID del proyecto (ej. sihay, crearticulo)'),
      directory_path: z.string().min(1).describe('Ruta absoluta de la raíz del repositorio (ej. F:\\SiHay)'),
      name: z.string().optional().describe('Nombre del proyecto; obligatorio si aún no existe'),
      short_name: z.string().optional(),
      subtitle: z.string().optional(),
      description: z.string().optional(),
      category: z.string().optional(),
      status: z.string().optional(),
      client: z.string().optional(),
      version: z.string().optional(),
      modules: z.array(z.string()).optional(),
      modules_mode: z.enum(['merge', 'replace']).optional().default('merge'),
      root_name: z.string().optional().describe(`Nombre raíz del árbol (default: el de ${REPO_CONFIG_FILE} o el de la carpeta)`),
      live_url: z.string().optional().describe('URL pública del proyecto, si tiene'),
      version_source: z.string().optional().describe('Archivo relativo donde vive la versión (ej. package.json)'),
      extract_abstract_signatures: z.boolean().optional().default(true).describe('Extraer firmas de funciones y clases en la primera sincronización (default true)'),
      prune_deleted: z.boolean().optional().default(false).describe('Borrar del árbol los archivos que ya no existen en disco'),
      overwrite_config: z.boolean().optional().default(false).describe(`Permite mover un repositorio cuyo ${REPO_CONFIG_FILE} apunta a otro proyecto`),
      agent_name: z.string().optional()
    }
  },
  async (input) => {
    try {
      const directory = resolve(input.directory_path);
      if (!existsSync(directory) || !statSync(directory).isDirectory()) {
        throw new Error(`La carpeta no existe o no es un directorio: ${directory}`);
      }
      const existingConfig = readRepoConfig(directory);
      const rootName = (input.root_name || existingConfig?.root_name || basename(directory) || input.project_id).trim();
      const config = buildRepoConfig({
        existing: existingConfig,
        projectId: input.project_id,
        rootName,
        liveUrl: input.live_url,
        versionSource: input.version_source,
        overwrite: input.overwrite_config
      });

      const { supabase } = await getSupabaseClient();
      const { saved, existing } = await upsertProjectRecord(supabase, input);
      const knownRoots = await listRootsForProject(supabase, input.project_id);

      const configPath = join(directory, REPO_CONFIG_FILE);
      writeFileSync(configPath, serializeRepoConfig(config), 'utf8');

      let sync;
      try {
        sync = await syncDirectoryFromDisk(supabase, {
          project_id: input.project_id,
          directory_path: directory,
          root_name: rootName,
          extract_abstract_signatures: input.extract_abstract_signatures,
          prune_deleted: input.prune_deleted
        });
      } catch (syncError) {
        throw new Error(`El proyecto y ${REPO_CONFIG_FILE} quedaron guardados, pero la sincronización falló: ${syncError?.message || syncError}. Reintenta con sync_directory_from_disk.`);
      }

      const warnings = [];
      if (knownRoots.length > 0 && !knownRoots.includes(rootName)) {
        warnings.push(`El proyecto ya tenía las raíces ${knownRoots.join(', ')}; se agregó "${rootName}" como raíz nueva. Si es el mismo repositorio, vuelve a registrar con root_name igual a la raíz existente.`);
      }

      await safeAppendProjectAuditLog(supabase, {
        projectId: input.project_id,
        actorEmail: input.agent_name || 'agente-mcp@pathrimonio.site',
        actionType: 'mcp_repository_register',
        targetId: input.project_id,
        summary: `${existing ? 'Registró de nuevo' : 'Dio de alta'} el repositorio ${rootName} en ${input.project_id} (${sync.filesCount} archivos, ${sync.totalRecordsSynced} firmas).`,
        metadata: { project_id: input.project_id, root_name: rootName, created_project: !existing, files_count: sync.filesCount }
      });

      return okResult({
        project: saved,
        created_project: !existing,
        config_path: configPath,
        config,
        sync,
        warnings
      });
    } catch (error) {
      return errResult(error);
    }
  }
);

// Cola de trabajo: tareas para agentes, buzón y solicitudes de implementación.
server.registerTool(
  'create_agent_task',
  {
    title: 'Crear una tarea para agentes',
    description: 'Encola una tarea en public.agent_tasks con el mismo prompt, contexto SDD y evaluación de riesgo que arma el portal (Tareas para Agentes). Si el riesgo pide confirmación, no la crea y devuelve el riesgo para mostrarlo a la persona; si lo aprueba, vuelve a llamar con risk_confirmed: true. Registra el alta en la bitácora.',
    inputSchema: {
      project_id: z.string().min(1),
      title: z.string().min(4).describe('Título corto de la tarea'),
      instructions: z.string().min(15).describe('Qué debe hacer el agente'),
      problem: z.string().optional().describe('Problema real que resuelve y para quién'),
      acceptance_criteria: z.array(z.string()).optional().describe('Obligatorio al menos uno: criterios de aceptación comprobables, uno por elemento'),
      context_refs: z.object({
        story_ids: z.array(z.string()).optional(),
        interface_ids: z.array(z.string()).optional(),
        data_model_ids: z.array(z.string()).optional(),
        flow_ids: z.array(z.string()).optional(),
        rule_ids: z.array(z.string()).optional(),
        actor_ids: z.array(z.string()).optional()
      }).optional().describe('IDs del proyecto que la tarea toca; se describen en el prompt'),
      priority: z.enum(AGENT_TASK_PRIORITY_KEYS).optional().default('normal'),
      target_agent: z.enum(AGENT_TARGET_KEYS).optional().default('claude-code'),
      risk_confirmed: z.boolean().optional().describe('true solo después de que la persona aprobó el riesgo devuelto'),
      agent_name: z.string().optional().describe('Quién crea la tarea')
    }
  },
  async (input) => {
    try {
      const { supabase } = await getSupabaseClient();
      const result = await createAgentTask(supabase, {
        input,
        audit: (entry) => safeAppendProjectAuditLog(supabase, { ...entry, actorEmail: input.agent_name || undefined })
      });
      return okResult(result);
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'update_inbox_item_status',
  {
    title: 'Cambiar el estado de un reporte o sugerencia del buzón',
    description: `Cambia el estado de un elemento de public.project_inbox_items (${INBOX_STATUSES.join(', ')}), opcionalmente con la respuesta del equipo, y lo registra en la bitácora. Devuelve el elemento sin datos de contacto.`,
    inputSchema: {
      id: z.string().min(1).describe('ID del reporte o sugerencia'),
      project_id: z.string().optional().describe('Opcional: exigir que pertenezca a este proyecto'),
      status: z.enum(INBOX_STATUSES),
      staff_response: z.string().optional().describe('Respuesta visible para quien reportó'),
      agent_name: z.string().optional()
    }
  },
  async ({ id, project_id, status, staff_response, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const result = await updateInboxItemStatus(supabase, {
        id,
        projectId: project_id,
        status,
        staffResponse: staff_response,
        agentName: agent_name,
        audit: (entry) => safeAppendProjectAuditLog(supabase, { ...entry, actorEmail: agent_name || undefined })
      });
      return okResult({ ...result, item: redactRow(result.item) });
    } catch (error) {
      return errResult(error);
    }
  }
);

server.registerTool(
  'update_implementation_request_status',
  {
    title: 'Cambiar el estado de una solicitud de implementación',
    description: `Avanza una solicitud de public.implementation_requests a otro estado (${IMPLEMENTATION_STATUS_IDS.join(', ')}), agrega la entrada a su historial como lo hace el portal y lo registra en la bitácora. Devuelve la solicitud sin datos de contacto.`,
    inputSchema: {
      id: z.string().min(1).describe('ID de la solicitud (ej. IMP-123456)'),
      project_id: z.string().optional().describe('Opcional: exigir que pertenezca a este proyecto'),
      status: z.enum(IMPLEMENTATION_STATUS_IDS),
      note: z.string().optional().describe('Nota técnica del cambio; queda en el historial y en tech_notes'),
      agent_name: z.string().optional()
    }
  },
  async ({ id, project_id, status, note, agent_name }) => {
    try {
      const { supabase } = await getSupabaseClient();
      const result = await updateImplementationRequestStatus(supabase, {
        id,
        projectId: project_id,
        status,
        note,
        agentName: agent_name,
        audit: (entry) => safeAppendProjectAuditLog(supabase, { ...entry, actorEmail: agent_name || undefined })
      });
      return okResult({ ...result, request: redactRow(result.request) });
    } catch (error) {
      return errResult(error);
    }
  }
);

async function main() {
  const [{ McpServer }, { StdioServerTransport }] = await Promise.all([
    import('@modelcontextprotocol/sdk/server/mcp.js'),
    import('@modelcontextprotocol/sdk/server/stdio.js')
  ]);
  const mcpServer = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  installTools(mcpServer, toolRegistry);
  await mcpServer.connect(new StdioServerTransport());
  console.error(`[${SERVER_NAME}] MCP server v${SERVER_VERSION} ready on stdio.`);
}

// El servidor remoto importa este módulo solo por sus herramientas; stdio arranca únicamente
// cuando Node lo ejecuta como entrada (en Windows la letra de unidad puede venir en otro caso).
function isEntryModule() {
  if (!process.argv[1]) return false;
  try {
    const normalize = (p) => (process.platform === 'win32' ? realpathSync(p).toLowerCase() : realpathSync(p));
    return normalize(process.argv[1]) === normalize(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryModule()) {
  main().catch((err) => {
    console.error(`[${SERVER_NAME}] Fatal startup error:`, err);
    process.exit(1);
  });
}
