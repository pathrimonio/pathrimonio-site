import { z } from 'zod';
import { CONTEXT_DETAILS, applyStepDetails, cleanText, normalizeNote } from './stepDetails.js';

// ── 1. Esquemas Canónicos Zod (ProcessGraphJSON — SDD Sección 4) ─────────────

export const ActorTypeEnum = z.enum([
  'EXTERNAL_CUSTOMER',
  'INTERNAL_ADMIN_ROLE',
  'EXTERNAL_PARTNER',
  'AUTOMATED_SYSTEM'
]);

export const StepTypeEnum = z.enum([
  'TRIGGER',
  'TASK',
  'GATEWAY_OR_APPROVAL',
  'NOTIFICATION',
  'END',
  'SUBPROCESS'
]);

export const ChannelEnum = z.enum([
  'whatsapp',
  'excel_manual',
  'cuaderno_papel',
  'correo',
  'llamada',
  'sistema_externo',
  'presencial',
  'web_portal',
  'app_movil'
]);

export const MacroprocessCategoryEnum = z.enum([
  'estrategico',
  'operativo_core',
  'soporte'
]);

export const ActorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: ActorTypeEnum.default('INTERNAL_ADMIN_ROLE'),
  is_field_role: z.boolean().optional().default(false)
});

const StepDetailShape = {
  description: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
  system_action: z.string().nullable().optional(),
  business_rules: z.array(z.string()).optional(),
  exceptions: z.array(z.string()).optional(),
  systems: z.array(z.string()).optional(),
  data_fields: z.array(z.string()).optional()
};

export const NoteSchema = z.object({
  id: z.string().optional(),
  kind: z.string().default('dato'),
  text: z.string().min(1),
  step_id: z.string().nullable().optional()
});

export const StepSchema = z.object({
  ...StepDetailShape,
  id: z.string().min(1),
  actor_id: z.string().min(1),
  label: z.string().min(1),
  step_type: StepTypeEnum.default('TASK'),
  channel: z.string().default('presencial'),
  subprocess: z.string().nullable().optional(),
  artifacts: z.array(z.string()).default([]),
  is_manual_bottleneck: z.boolean().default(false),
  automation_opportunity: z.string().nullable().optional(),
  linked_session_id: z.string().nullable().optional()
});

export const ParentLinkSchema = z.object({
  parent_session_id: z.string().min(1),
  parent_title: z.string().optional().default(''),
  anchor_step_id: z.string().nullable().optional(),
  linked_at: z.string().optional()
});

export const SubprocessSegmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  macroprocess_category: MacroprocessCategoryEnum.default('operativo_core'),
  summary: z.string().optional().default(''),
  actor_ids: z.array(z.string()).default([]),
  step_ids: z.array(z.string()).default([])
});

export const TransitionSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  condition: z.string().nullable().optional()
});

export const BusinessContextSchema = z.object({
  company_name: z.string().default(''),
  industry: z.string().default('logistica_transporte'),
  macroprocess_category: MacroprocessCategoryEnum.default('operativo_core'),
  process_name: z.string().default('Proceso Principal de Operación'),
  objective: z.string().optional(),
  trigger_event: z.string().optional(),
  expected_outcome: z.string().optional()
});

export const EngineeringArtifactsSchema = z.object({
  detected_entities: z.array(z.string()).default([]),
  external_apis_needed: z.array(z.string()).default([])
});

export const WorkspaceMetaSchema = z.object({
  workspace_id: z.string().optional().nullable(),
  workspace_name: z.string().optional().nullable(),
  project_id: z.string().optional().nullable(),
  canvas_title: z.string().optional().nullable()
});

export const ProcessGraphSchema = z.object({
  session_id: z.string(),
  phase: z.enum([
    '1_context',
    '2_roles_steps',
    '3_handoffs_data',
    '4_gaps_validation',
    '5_synthesis'
  ]).default('1_context'),
  completeness_score: z.number().min(0).max(100).default(10),
  business_context: BusinessContextSchema,
  workspace_meta: WorkspaceMetaSchema.optional(),
  parent_link: ParentLinkSchema.nullable().optional(),
  actors: z.array(ActorSchema).default([]),
  steps: z.array(StepSchema).default([]),
  transitions: z.array(TransitionSchema).default([]),
  notes: z.array(NoteSchema).optional(),
  engineering_artifacts: EngineeringArtifactsSchema.default({
    detected_entities: [],
    external_apis_needed: []
  })
});

// ── 2. Esquema de Operaciones Incrementales (graph_patch — SDD Sección 3.2) ──

export const GraphPatchOpSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('set_context'),
    company_name: z.string().optional(),
    industry: z.string().optional(),
    macroprocess_category: MacroprocessCategoryEnum.optional(),
    process_name: z.string().optional(),
    objective: z.string().optional(),
    trigger_event: z.string().optional(),
    expected_outcome: z.string().optional()
  }),
  z.object({
    op: z.literal('add_role'),
    actor: ActorSchema
  }),
  z.object({
    op: z.literal('update_role'),
    id: z.string().min(1),
    name: z.string().min(1).optional(),
    type: ActorTypeEnum.optional(),
    is_field_role: z.boolean().optional()
  }),
  z.object({
    op: z.literal('remove_role'),
    id: z.string().min(1)
  }),
  z.object({
    op: z.literal('add_step'),
    step: StepSchema,
    insert_after: z.string().optional(),
    insert_before: z.string().optional()
  }),
  z.object({
    op: z.literal('update_step'),
    ...StepDetailShape,
    id: z.string().min(1),
    actor_id: z.string().min(1).optional(),
    label: z.string().min(1).optional(),
    step_type: StepTypeEnum.optional(),
    channel: z.string().optional(),
    subprocess: z.string().nullable().optional(),
    artifacts: z.array(z.string()).optional(),
    is_manual_bottleneck: z.boolean().optional(),
    automation_opportunity: z.string().nullable().optional()
  }),
  z.object({
    op: z.literal('remove_step'),
    id: z.string().min(1)
  }),
  z.object({
    op: z.literal('reorder_steps'),
    step_ids: z.array(z.string().min(1))
  }),
  z.object({
    op: z.literal('add_edge'),
    from: z.string(),
    to: z.string(),
    condition: z.string().nullable().optional()
  }),
  z.object({
    op: z.literal('remove_edge'),
    from: z.string(),
    to: z.string()
  }),
  z.object({
    op: z.literal('flag_bottleneck'),
    step_id: z.string(),
    is_manual_bottleneck: z.boolean().default(true),
    automation_opportunity: z.string().optional()
  }),
  z.object({
    op: z.literal('add_artifact'),
    step_id: z.string(),
    artifact: z.string()
  }),
  z.object({
    op: z.literal('add_entity'),
    entity: z.string()
  }),
  z.object({
    op: z.literal('add_api'),
    api: z.string()
  }),
  z.object({
    op: z.literal('add_note'),
    note: NoteSchema
  }),
  z.object({
    op: z.literal('remove_note'),
    id: z.string().min(1)
  })
]);

export const ExtractorResponseSchema = z.object({
  assistant_message: z.string().min(1),
  quick_replies: z.array(z.string()).min(1).max(4),
  graph_patch: z.array(GraphPatchOpSchema).default([]),
  completeness_score: z.number().min(0).max(100),
  phase: z.enum([
    '1_context',
    '2_roles_steps',
    '3_handoffs_data',
    '4_gaps_validation',
    '5_synthesis'
  ]).optional(),
  dialogue_state: z.enum([
    'discovering_scope',
    'clarifying_actors',
    'mapping_flow',
    'refining_details',
    'ready_for_synthesis'
  ]).optional(),
  suggested_subprocesses: z.array(SubprocessSegmentSchema).default([]).optional(),
  split_recommended: z.boolean().optional()
});

// ── 3. Fábrica Inicial y Aplicación Determinista de Patches ──────────────────

export function generateFormaliaSessionId() {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `FIA-2026-${randomSuffix}`;
}

export function normalizeWorkspaceMeta(meta = null, fallbackProjectName = '') {
  if (!meta || typeof meta !== 'object') {
    const projectId = fallbackProjectName ? null : null;
    return {
      workspace_id: 'ws_general',
      workspace_name: fallbackProjectName || 'Mi Negocio / General',
      project_id: projectId,
      canvas_title: 'Lienzo principal'
    };
  }
  const projectId = meta.project_id || null;
  const workspaceId =
    meta.workspace_id ||
    (projectId ? `ws_proj_${projectId}` : 'ws_general');
  const workspaceName =
    meta.workspace_name ||
    meta.workspaceName ||
    fallbackProjectName ||
    'Mi Negocio / General';
  const canvasTitle =
    meta.canvas_title ||
    meta.canvasTitle ||
    meta.process_name ||
    'Lienzo principal';
  return {
    workspace_id: String(workspaceId),
    workspace_name: String(workspaceName),
    project_id: projectId ? String(projectId) : null,
    canvas_title: String(canvasTitle)
  };
}

export function extractWorkspaceMeta(sessionOrGraph) {
  if (!sessionOrGraph || typeof sessionOrGraph !== 'object') {
    return normalizeWorkspaceMeta(null);
  }
  const graph = sessionOrGraph.process_graph || sessionOrGraph;
  const embedded = graph?.workspace_meta || {};
  const projectId = sessionOrGraph.project_id ?? embedded.project_id ?? null;
  const workspaceId =
    sessionOrGraph.workspace_id ||
    embedded.workspace_id ||
    (projectId ? `ws_proj_${projectId}` : 'ws_general');
  const workspaceName =
    sessionOrGraph.workspace_name ||
    embedded.workspace_name ||
    graph?.business_context?.company_name ||
    'Mi Negocio / General';
  const canvasTitle =
    sessionOrGraph.canvas_title ||
    embedded.canvas_title ||
    sessionOrGraph.process_name ||
    graph?.business_context?.process_name ||
    'Lienzo principal';

  return {
    workspace_id: String(workspaceId),
    workspace_name: String(workspaceName),
    project_id: projectId ? String(projectId) : null,
    canvas_title: String(canvasTitle)
  };
}

export function createInitialProcessGraph(
  sessionId = generateFormaliaSessionId(),
  workspaceMeta = null
) {
  const normalizedMeta = workspaceMeta ? normalizeWorkspaceMeta(workspaceMeta) : null;
  const initialProcessName = normalizedMeta?.canvas_title && normalizedMeta.canvas_title !== 'Lienzo principal'
    ? normalizedMeta.canvas_title
    : 'Operación por mapear';
  return {
    session_id: sessionId,
    phase: '1_context',
    completeness_score: 5,
    business_context: {
      company_name: normalizedMeta?.workspace_name || '',
      industry: 'otro_sector',
      macroprocess_category: 'operativo_core',
      process_name: initialProcessName
    },
    ...(normalizedMeta ? { workspace_meta: normalizedMeta } : {}),
    actors: [],
    steps: [],
    transitions: [],
    engineering_artifacts: {
      detected_entities: [],
      external_apis_needed: []
    }
  };
}

function humanizeActorId(actorId = '') {
  const raw = String(actorId || '')
    .replace(/^(act_|role_)/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!raw) return 'Rol Operativo';
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Aplica de forma pura e idempotente una lista de operaciones graph_patch sobre ProcessGraphJSON.
 */
export function applyGraphPatches(currentGraph, patches = []) {
  const next = structuredClone(currentGraph);
  next.actors = Array.isArray(next.actors) ? next.actors : [];
  next.steps = Array.isArray(next.steps) ? next.steps : [];
  next.transitions = Array.isArray(next.transitions) ? next.transitions : [];
  next.engineering_artifacts = next.engineering_artifacts || {
    detected_entities: [],
    external_apis_needed: []
  };

  for (const patch of patches) {
    if (!patch || !patch.op) continue;

    switch (patch.op) {
      case 'set_context': {
        if (patch.company_name !== undefined && patch.company_name !== null) {
          next.business_context.company_name = String(patch.company_name).trim();
        }
        if (patch.industry) next.business_context.industry = patch.industry;
        if (patch.macroprocess_category) {
          next.business_context.macroprocess_category = patch.macroprocess_category;
        }
        if (patch.process_name) next.business_context.process_name = String(patch.process_name).trim();
        for (const key of CONTEXT_DETAILS) {
          if (cleanText(patch[key])) next.business_context[key] = cleanText(patch[key]);
        }
        break;
      }

      case 'add_role': {
        if (!patch.actor?.id || !patch.actor?.name) break;
        const exists = next.actors.some(
          (a) =>
            a.id === patch.actor.id ||
            a.name.trim().toLowerCase() === patch.actor.name.trim().toLowerCase()
        );
        if (!exists) {
          next.actors.push({
            id: patch.actor.id,
            name: patch.actor.name.trim(),
            type: patch.actor.type || 'INTERNAL_ADMIN_ROLE',
            is_field_role: Boolean(patch.actor.is_field_role)
          });
        }
        break;
      }

      case 'update_role': {
        const actor = next.actors.find((a) => a.id === patch.id);
        if (actor) {
          if (patch.name) actor.name = patch.name.trim();
          if (patch.type) actor.type = patch.type;
          if (patch.is_field_role !== undefined) actor.is_field_role = Boolean(patch.is_field_role);
        }
        break;
      }

      case 'remove_role': {
        const removedStepIds = new Set(
          next.steps.filter((s) => s.actor_id === patch.id).map((s) => s.id)
        );
        next.actors = next.actors.filter((a) => a.id !== patch.id);
        next.steps = next.steps.filter((s) => s.actor_id !== patch.id);
        next.transitions = next.transitions.filter(
          (t) => !removedStepIds.has(t.from) && !removedStepIds.has(t.to)
        );
        break;
      }

      case 'add_step': {
        if (!patch.step?.id || !patch.step?.label) break;
        // Garantizar que el actor exista para evitar nodos huérfanos en el lienzo
        let resolvedActorId = patch.step.actor_id;
        if (resolvedActorId) {
          const matchingActor = next.actors.find(
            (a) =>
              a.id === resolvedActorId ||
              a.name.trim().toLowerCase() === resolvedActorId.trim().toLowerCase()
          );
          if (matchingActor) {
            resolvedActorId = matchingActor.id;
          } else {
            next.actors.push({
              id: resolvedActorId,
              name: humanizeActorId(resolvedActorId),
              type: /^act_cliente/i.test(resolvedActorId) ? 'EXTERNAL_CUSTOMER' : 'INTERNAL_ADMIN_ROLE',
              is_field_role: /(despacho|ruta|chofer|campo|motorizado|tecnico)/i.test(resolvedActorId)
            });
          }
        }

        const existingIdx = next.steps.findIndex((s) => s.id === patch.step.id);
        const normalizedStep = {
          id: patch.step.id,
          actor_id: resolvedActorId || next.actors[0]?.id || 'role_operaciones',
          label: patch.step.label.trim(),
          step_type: patch.step.step_type || 'TASK',
          channel: patch.step.channel || 'presencial',
          subprocess: patch.step.subprocess ? String(patch.step.subprocess).trim() : null,
          artifacts: Array.isArray(patch.step.artifacts) ? patch.step.artifacts : [],
          is_manual_bottleneck: Boolean(patch.step.is_manual_bottleneck),
          automation_opportunity: patch.step.automation_opportunity || null,
          ...(patch.step.step_type === 'SUBPROCESS' && patch.step.linked_session_id
            ? { linked_session_id: String(patch.step.linked_session_id) }
            : {})
        };
        applyStepDetails(normalizedStep, patch.step);

        if (existingIdx >= 0) {
          next.steps[existingIdx] = { ...next.steps[existingIdx], ...normalizedStep };
        } else if (patch.insert_after) {
          const afterIdx = next.steps.findIndex((s) => s.id === patch.insert_after);
          if (afterIdx >= 0) {
            next.steps.splice(afterIdx + 1, 0, normalizedStep);
          } else {
            next.steps.push(normalizedStep);
          }
        } else if (patch.insert_before) {
          const beforeIdx = next.steps.findIndex((s) => s.id === patch.insert_before);
          if (beforeIdx >= 0) {
            next.steps.splice(beforeIdx, 0, normalizedStep);
          } else {
            next.steps.push(normalizedStep);
          }
        } else {
          next.steps.push(normalizedStep);
        }
        break;
      }

      case 'update_step': {
        const step = next.steps.find((s) => s.id === patch.id);
        if (step) {
          if (patch.actor_id) {
            const matchingActor = next.actors.find(
              (a) =>
                a.id === patch.actor_id ||
                a.name.trim().toLowerCase() === patch.actor_id.trim().toLowerCase()
            );
            step.actor_id = matchingActor ? matchingActor.id : patch.actor_id;
          }
          if (patch.label) step.label = patch.label.trim();
          if (patch.step_type) step.step_type = patch.step_type;
          if (patch.channel) step.channel = patch.channel;
          if (patch.subprocess !== undefined) {
            step.subprocess = patch.subprocess ? String(patch.subprocess).trim() : null;
          }
          if (Array.isArray(patch.artifacts)) step.artifacts = patch.artifacts;
          if (patch.is_manual_bottleneck !== undefined) {
            step.is_manual_bottleneck = Boolean(patch.is_manual_bottleneck);
          }
          if (patch.automation_opportunity !== undefined) {
            step.automation_opportunity = patch.automation_opportunity;
          }
          applyStepDetails(step, patch);
        }
        break;
      }

      case 'remove_step': {
        next.steps = next.steps.filter((s) => s.id !== patch.id);
        next.transitions = next.transitions.filter(
          (t) => t.from !== patch.id && t.to !== patch.id
        );
        break;
      }

      case 'reorder_steps': {
        if (Array.isArray(patch.step_ids) && patch.step_ids.length > 0) {
          const orderMap = new Map(patch.step_ids.map((id, i) => [id, i]));
          next.steps.sort((a, b) => {
            const idxA = orderMap.has(a.id) ? orderMap.get(a.id) : 9999;
            const idxB = orderMap.has(b.id) ? orderMap.get(b.id) : 9999;
            return idxA - idxB;
          });
        }
        break;
      }

      case 'add_edge': {
        const existingEdge = next.transitions.find(
          (t) => t.from === patch.from && t.to === patch.to
        );
        if (patch.from && patch.to && patch.from !== patch.to) {
          if (existingEdge) {
            if (patch.condition !== undefined) {
              existingEdge.condition = patch.condition;
            }
          } else {
            next.transitions.push({
              from: patch.from,
              to: patch.to,
              condition: patch.condition ?? null
            });
          }
        }
        break;
      }

      case 'remove_edge': {
        next.transitions = next.transitions.filter(
          (t) => !(t.from === patch.from && t.to === patch.to)
        );
        break;
      }

      case 'flag_bottleneck': {
        const step = next.steps.find((s) => s.id === patch.step_id);
        if (step) {
          step.is_manual_bottleneck = patch.is_manual_bottleneck ?? true;
          if (patch.automation_opportunity) {
            step.automation_opportunity = patch.automation_opportunity;
          }
        }
        break;
      }

      case 'add_artifact': {
        const step = next.steps.find((s) => s.id === patch.step_id);
        if (step && patch.artifact && !step.artifacts.includes(patch.artifact)) {
          step.artifacts.push(patch.artifact);
        }
        break;
      }

      case 'add_entity': {
        if (
          patch.entity &&
          !next.engineering_artifacts.detected_entities.includes(patch.entity)
        ) {
          next.engineering_artifacts.detected_entities.push(patch.entity);
        }
        break;
      }

      case 'add_api': {
        if (
          patch.api &&
          !next.engineering_artifacts.external_apis_needed.includes(patch.api)
        ) {
          next.engineering_artifacts.external_apis_needed.push(patch.api);
        }
        break;
      }

      case 'add_note': {
        const note = normalizeNote(patch.note);
        if (!note) break;
        const notes = Array.isArray(next.notes) ? next.notes : [];
        next.notes = notes.some((n) => n.id === note.id)
          ? notes.map((n) => (n.id === note.id ? note : n))
          : [...notes, note];
        break;
      }

      case 'remove_note': {
        if (Array.isArray(next.notes)) next.notes = next.notes.filter((n) => n.id !== patch.id);
        break;
      }

      default:
        break;
    }
  }

  // Limpiar transiciones huérfanas que apunten a pasos inexistentes
  const validStepIds = new Set(next.steps.map((s) => s.id));
  next.transitions = next.transitions.filter(
    (t) => validStepIds.has(t.from) && validStepIds.has(t.to) && t.from !== t.to
  );

  return next;
}

// ── 4. Ejemplo Referencial del SDD (Transportes del Norte SAC) ───────────────

export const SDD_EXAMPLE_LOGISTICS_GRAPH = {
  session_id: 'FIA-2026-4410',
  phase: '5_synthesis',
  completeness_score: 100,
  business_context: {
    company_name: 'Transportes del Norte SAC',
    industry: 'logistica_transporte',
    macroprocess_category: 'operativo_core',
    process_name: 'Recepción y Despacho de Mercadería'
  },
  actors: [
    { id: 'act_cliente', name: 'Cliente Final', type: 'EXTERNAL_CUSTOMER', is_field_role: false },
    { id: 'role_ventas', name: 'Recepción / Ventas', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false },
    { id: 'role_caja', name: 'Caja', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false },
    { id: 'role_almacen', name: 'Almacén', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false },
    { id: 'role_despacho', name: 'Despacho / Ruta', type: 'INTERNAL_ADMIN_ROLE', is_field_role: true }
  ],
  steps: [
    {
      id: 'stp_1',
      actor_id: 'act_cliente',
      label: 'Solicita envío y consulta tarifa por WhatsApp',
      step_type: 'TRIGGER',
      channel: 'whatsapp',
      artifacts: ['datos_envio'],
      is_manual_bottleneck: false,
      automation_opportunity: 'Bot de WhatsApp para cotización automática'
    },
    {
      id: 'stp_2',
      actor_id: 'role_ventas',
      label: 'Registra orden en Excel y pasa monto a Caja',
      step_type: 'TASK',
      channel: 'excel_manual',
      artifacts: ['orden_servicio'],
      is_manual_bottleneck: true,
      automation_opportunity: 'Registro digital único con cálculo automático de flete'
    },
    {
      id: 'stp_3',
      actor_id: 'role_caja',
      label: 'Valida RUC/DNI, confirma pago y emite comprobante',
      step_type: 'GATEWAY_OR_APPROVAL',
      channel: 'sistema_externo',
      artifacts: ['comprobante_pago'],
      is_manual_bottleneck: false,
      automation_opportunity: null
    },
    {
      id: 'stp_4',
      actor_id: 'role_almacen',
      label: 'Verifica bultos en cuaderno y arma guía física',
      step_type: 'TASK',
      channel: 'cuaderno_papel',
      artifacts: ['guia_remision', 'etiqueta_bulto'],
      is_manual_bottleneck: true,
      automation_opportunity: 'Control de stock por código QR y guía electrónica'
    },
    {
      id: 'stp_5',
      actor_id: 'role_despacho',
      label: 'Entrega en destino y envía foto al cliente',
      step_type: 'END',
      channel: 'whatsapp',
      artifacts: ['evidencia_entrega'],
      is_manual_bottleneck: false,
      automation_opportunity: 'App móvil de chofer con firma y alerta automática'
    }
  ],
  transitions: [
    { from: 'stp_1', to: 'stp_2', condition: 'Tarifa aceptada' },
    { from: 'stp_2', to: 'stp_3', condition: 'Orden registrada' },
    { from: 'stp_3', to: 'stp_4', condition: 'Pago confirmado' },
    { from: 'stp_4', to: 'stp_5', condition: 'Carga lista' }
  ],
  engineering_artifacts: {
    detected_entities: ['Cliente', 'OrdenServicio', 'ComprobantePago', 'GuiaDespacho', 'EvidenciaEntrega'],
    external_apis_needed: ['validacion_ruc_dni', 'almacenamiento_cloud', 'historial_ilimitado']
  }
};

// ── 5. Motor de Segmentación y Agrupación en Subprocesos del mismo Lienzo ───

const SUBPROCESS_RULES = [
  {
    title: 'Compras y Abastecimiento',
    category: 'soporte',
    regex: /(compra|proveedor|reposici[oó]n|abastec|orden\s+de\s+compra|adquisici|insumo)/i
  },
  {
    title: 'Cobranza y Facturación',
    category: 'operativo_core',
    regex: /(caja|cobr|pago|boleta|factura|comprobante|ruc|yape|plin|tesorer|concili|arqueo|cr[eé]dito)/i
  },
  {
    title: 'Almacén e Inventario',
    category: 'operativo_core',
    regex: /(almac[eé]n|inventario|stock|bulto|picking|empaquet|alist|kardex|bodega|gu[ií]a\s+de\s+remisi)/i
  },
  {
    title: 'Despacho y Entrega',
    category: 'operativo_core',
    regex: /(chofer|repart|motoriz|despach|ruta|entreg|env[ií]o|flete|evidencia|destino|delivery)/i
  },
  {
    title: 'Aprobación y Control',
    category: 'estrategico',
    regex: /(gerencia|aproba|autoriz|supervis|auditor|margen|indicador|reporte\s+gerencial|directorio)/i
  },
  {
    title: 'Postventa y Seguimiento',
    category: 'soporte',
    regex: /(postventa|garant[ií]a|devoluci|reclamo|encuesta|seguimiento|soporte|reparaci[oó]n\s+final)/i
  },
  {
    title: 'Captación y Pedidos',
    category: 'operativo_core',
    regex: /(cliente|prospecto|lead|cotiz|pedido|orden|venta|mostrador|cita|triaje|consulta|solicita|agenda|admi)/i
  }
];

export function inferStepSubprocessLabel(step = {}, actor = null, fallbackProcessName = '') {
  const explicit = String(step?.subprocess || '').trim();
  if (explicit) return explicit;

  const actorName = actor?.name || '';
  const corpus = [
    step?.label || '',
    (step?.artifacts || []).join(' '),
    actorName,
    step?.channel || ''
  ].join(' ');

  if (/venta|asesor|cotiz/i.test(actorName) && !/(almac[eé]n|bodega|picking|gu[ií]a|cobr|boleta|factura|despach)/i.test(step?.label || '')) {
    return 'Captación y Pedidos';
  }

  for (const rule of SUBPROCESS_RULES) {
    if (rule.regex.test(corpus)) {
      return rule.title;
    }
  }

  return fallbackProcessName && fallbackProcessName !== 'Operación por mapear'
    ? fallbackProcessName
    : 'Operación Principal';
}

function inferMacroCategoryForTitle(title = '', defaultCat = 'operativo_core') {
  const match = SUBPROCESS_RULES.find((r) => r.title.toLowerCase() === String(title).toLowerCase());
  if (match) return match.category;
  if (/compra|soporte|postventa|rrhh|ti|contab/i.test(title)) return 'soporte';
  if (/geren|estrateg|auditor|presupuesto|aprobaci/i.test(title)) return 'estrategico';
  return defaultCat || 'operativo_core';
}

/**
 * Agrupa los pasos de un ProcessGraphJSON en subprocesos cohesivos dentro del mismo lienzo (ideal 2-6 pasos por subproceso).
 */
export function segmentGraphIntoSubprocesses(graph = {}, explicitSubprocesses = null) {
  const steps = Array.isArray(graph?.steps) ? graph.steps : [];
  const actors = Array.isArray(graph?.actors) ? graph.actors : [];
  if (steps.length === 0) return [];

  const actorById = new Map(actors.map((a) => [a.id, a]));
  const stepById = new Map(steps.map((s) => [s.id, s]));
  const fallbackName = graph?.business_context?.process_name || 'Operación Principal';
  const defaultCategory = graph?.business_context?.macroprocess_category || 'operativo_core';

  // 1. Priorizar agrupación explícita si el extractor IA devolvió subprocesos válidos
  if (Array.isArray(explicitSubprocesses) && explicitSubprocesses.length >= 2) {
    const usedIds = new Set();
    const explicitBuckets = [];
    explicitSubprocesses.forEach((sub, idx) => {
      const subSteps = (sub.step_ids || [])
        .map((id) => stepById.get(id))
        .filter((st) => st && !usedIds.has(st.id));
      subSteps.forEach((st) => usedIds.add(st.id));
      if (subSteps.length > 0) {
        explicitBuckets.push({
          id: sub.id || `sub_${idx + 1}`,
          title: String(sub.title || `Proceso ${idx + 1}`).trim(),
          macroprocess_category: sub.macroprocess_category || inferMacroCategoryForTitle(sub.title, defaultCategory),
          summary: sub.summary || '',
          steps: subSteps
        });
      }
    });

    const leftovers = steps.filter((s) => !usedIds.has(s.id));
    if (leftovers.length > 0 && explicitBuckets.length > 0) {
      leftovers.forEach((st) => {
        const label = inferStepSubprocessLabel(st, actorById.get(st.actor_id), fallbackName);
        const match = explicitBuckets.find((b) => b.title.toLowerCase() === label.toLowerCase());
        (match || explicitBuckets[explicitBuckets.length - 1]).steps.push(st);
      });
    }

    if (explicitBuckets.length >= 2) {
      return explicitBuckets.map((b) => ({
        ...b,
        actor_ids: Array.from(new Set(b.steps.map((s) => s.actor_id))),
        step_ids: b.steps.map((s) => s.id)
      }));
    }
  }

  // 2. Detectar si los pasos ya traen etiquetas `subprocess` explícitas
  const explicitStepTags = new Set(
    steps.map((s) => String(s.subprocess || '').trim()).filter(Boolean)
  );
  const hasExplicitTags = explicitStepTags.size >= 2;

  const bucketMap = new Map();
  steps.forEach((step) => {
    const label = inferStepSubprocessLabel(step, actorById.get(step.actor_id), fallbackName);
    const key = label.toLowerCase();
    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        title: label,
        macroprocess_category: inferMacroCategoryForTitle(label, defaultCategory),
        steps: []
      });
    }
    bucketMap.get(key).steps.push(step);
  });

  let buckets = Array.from(bucketMap.values());

  // Cohesionar fragmentos de 1 paso para que cada proceso conciso tenga 2-6 pasos reales
  const hasOneStepSliver = buckets.length > 1 && buckets.some((b) => b.steps.length === 1);
  if (hasOneStepSliver && (!hasExplicitTags || steps.length <= 7)) {
    const combineNames = (titleA, titleB) => {
      const shortA = String(titleA || '').split(' y ')[0].trim();
      const shortB = String(titleB || '').split(' y ').pop().trim();
      if (shortA && shortB && shortA.toLowerCase() !== shortB.toLowerCase()) {
        return `${shortA} y ${shortB}`.slice(0, 48);
      }
      return String(titleA || titleB).slice(0, 48);
    };

    const merged = [];
    for (let i = 0; i < buckets.length; i += 1) {
      const curr = { ...buckets[i], steps: [...buckets[i].steps] };
      if (curr.steps.length === 1 && i + 1 < buckets.length && buckets[i + 1].steps.length <= 2) {
        const next = buckets[i + 1];
        curr.steps.push(...next.steps);
        curr.title = combineNames(curr.title, next.title);
        i += 1;
        merged.push(curr);
      } else if (curr.steps.length === 1 && merged.length > 0 && merged[merged.length - 1].steps.length <= 3) {
        const prev = merged[merged.length - 1];
        prev.steps.push(...curr.steps);
        prev.title = combineNames(prev.title, curr.title);
      } else {
        merged.push(curr);
      }
    }
    if (merged.length > 1 && merged[merged.length - 1].steps.length === 1) {
      const last = merged.pop();
      const prev = merged[merged.length - 1];
      prev.steps.push(...last.steps);
      prev.title = combineNames(prev.title, last.title);
    }
    buckets = merged;
  }

  // Si un único bloque excede 7 pasos, dividir en sub-etapas secuenciales concisas (máx 4-5 pasos c/u)
  if (buckets.length === 1 && buckets[0].steps.length >= 8) {
    const all = buckets[0].steps;
    const chunkSize = Math.ceil(all.length / Math.ceil(all.length / 4));
    const stageNames = [
      'Etapa 1: Inicio y Captación',
      'Etapa 2: Validación y Proceso',
      'Etapa 3: Despacho y Cierre',
      'Etapa 4: Seguimiento y Control'
    ];
    const chunked = [];
    for (let i = 0; i < all.length; i += chunkSize) {
      const idx = chunked.length;
      const slice = all.slice(i, i + chunkSize);
      chunked.push({
        title: stageNames[idx] || `Subproceso ${idx + 1}`,
        macroprocess_category: buckets[0].macroprocess_category,
        steps: slice
      });
    }
    buckets = chunked;
  }

  return buckets.map((b, idx) => ({
    id: `sub_${idx + 1}`,
    title: b.title,
    macroprocess_category: b.macroprocess_category,
    summary: `${b.steps.length} ${b.steps.length === 1 ? 'actividad' : 'actividades'} en ${new Set(b.steps.map((s) => actorById.get(s.actor_id)?.name).filter(Boolean)).size || 1} rol(es)`,
    actor_ids: Array.from(new Set(b.steps.map((s) => s.actor_id))),
    step_ids: b.steps.map((s) => s.id),
    steps: b.steps
  }));
}

/**
 * Utilidad legada: convierte un grafo en múltiples lienzos ProcessGraphJSON independientes.
 * El flujo conversacional ya no la usa; los flujos relacionados se agrupan en un mismo lienzo.
 */
export function buildSplitCanvasGraphs(graph = {}, segments = null) {
  const resolvedSegments = Array.isArray(segments) && segments.length > 0
    ? segments
    : segmentGraphIntoSubprocesses(graph);
  const allActors = Array.isArray(graph?.actors) ? graph.actors : [];
  const allSteps = Array.isArray(graph?.steps) ? graph.steps : [];
  const allTransitions = Array.isArray(graph?.transitions) ? graph.transitions : [];
  const ctx = graph?.business_context || {};
  const wsMeta = extractWorkspaceMeta(graph);
  const usedSessionIds = new Set([graph?.session_id].filter(Boolean));

  const nextUniqueSessionId = () => {
    let candidate = generateFormaliaSessionId();
    while (usedSessionIds.has(candidate)) {
      candidate = generateFormaliaSessionId();
    }
    usedSessionIds.add(candidate);
    return candidate;
  };

  return resolvedSegments.map((seg, segIdx) => {
    const stepIdSet = new Set(seg.step_ids || seg.steps?.map((s) => s.id) || []);
    const segSteps = allSteps
      .filter((s) => stepIdSet.has(s.id))
      .map((s, sIdx, arr) => ({
        ...structuredClone(s),
        subprocess: seg.title,
        step_type:
          sIdx === 0 && !arr.some((x) => x.step_type === 'TRIGGER')
            ? 'TRIGGER'
            : s.step_type
      }));

    const actorIdSet = new Set(segSteps.map((s) => s.actor_id));
    const segActors = allActors
      .filter((a) => actorIdSet.has(a.id))
      .map((a) => structuredClone(a));

    const internalTransitions = allTransitions
      .filter((t) => stepIdSet.has(t.from) && stepIdSet.has(t.to))
      .map((t) => ({ ...t }));

    // Asegurar conectividad secuencial mínima dentro del subproceso si las aristas originales saltaban entre subprocesos
    for (let i = 0; i < segSteps.length - 1; i += 1) {
      const curr = segSteps[i];
      const next = segSteps[i + 1];
      const hasOutgoing = internalTransitions.some((t) => t.from === curr.id);
      if (!hasOutgoing) {
        internalTransitions.push({ from: curr.id, to: next.id, condition: null });
      }
    }

    const sessionId = segIdx === 0 && graph?.session_id && graph.session_id !== 'FIA-2026-INIT'
      ? graph.session_id
      : nextUniqueSessionId();

    const stepArtifacts = Array.from(
      new Set(
        segSteps.flatMap((s) => (s.artifacts || []).map((a) =>
          String(a).split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('')
        ))
      )
    );

    const completeness = Math.min(
      96,
      Math.max(45, 25 + segActors.length * 10 + segSteps.length * 10 + (segSteps.some((s) => s.is_manual_bottleneck) ? 10 : 0))
    );

    return {
      session_id: sessionId,
      canvas_title: seg.title,
      process_graph: {
        session_id: sessionId,
        phase: completeness >= 85 ? '5_synthesis' : completeness >= 68 ? '4_gaps_validation' : '3_handoffs_data',
        completeness_score: completeness,
        business_context: {
          company_name: ctx.company_name || wsMeta.workspace_name || '',
          industry: ctx.industry || 'servicios_generales',
          macroprocess_category: seg.macroprocess_category || ctx.macroprocess_category || 'operativo_core',
          process_name: seg.title
        },
        workspace_meta: {
          ...wsMeta,
          canvas_title: seg.title
        },
        actors: segActors,
        steps: segSteps,
        transitions: internalTransitions,
        engineering_artifacts: {
          detected_entities: stepArtifacts.length > 0 ? stepArtifacts : (graph?.engineering_artifacts?.detected_entities || []),
          external_apis_needed: [...(graph?.engineering_artifacts?.external_apis_needed || [])]
        }
      }
    };
  });
}
