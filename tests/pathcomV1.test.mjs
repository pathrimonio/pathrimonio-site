import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import {
  DEFAULT_PATHCOM_MODULE_FLAGS,
  canExecutePathcomTool,
  canReviewApprovalItem,
  filterVisibleSiteProjects
} from '../src/lib/pathcom/rbacPolicy.js';
import { executePathcomTool, formatPathTimestamp } from '../src/lib/pathcom/toolExecutor.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import pathcomHandler from '../api/v1/pathcom.js';

function makeActor(roleCode, userId = `USR-${roleCode.toUpperCase()}`, email = `${roleCode}@pathrimonio.org`) {
  return {
    authenticated: roleCode !== 'guest',
    roleCode,
    userId: roleCode === 'guest' ? null : userId,
    userEmail: roleCode === 'guest' ? null : email,
    userName: roleCode === 'guest' ? 'Visitante' : `Test ${roleCode}`,
    timezone: 'America/Lima'
  };
}

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

test('Criterio 1: path_logs sella recorded_at en servidor ignorando manipulación del cliente y formatea hora local HH:mm', async () => {
  const repo = createMemoryPathcomRepo();
  const userActor = makeActor('user', 'USR-TIMELINE-1');
  const forgedDate = '1999-01-01T00:00:00Z';

  const result = await executePathcomTool({
    actor: userActor,
    toolName: 'path_log_tool',
    operation: 'create_log',
    args: {
      title: 'Cierre de caja diaria por turno',
      content: 'Se validó arqueo ciego en turno tarde.',
      recorded_at: forgedDate,
      duration_minutes: 45,
      progress_percent: 65,
      client_timezone: 'America/Lima'
    },
    repo
  });

  assert.equal(result.ok, true);
  assert.notEqual(result.data.log.recorded_at, forgedDate);
  assert.equal(result.data.log.verified_timestamp, true);
  assert.equal(result.data.log.client_timezone, 'America/Lima');

  const formatted = formatPathTimestamp('2026-11-28T07:16:00Z', 'America/Lima');
  assert.equal(formatted.timeLabel, '02:16');
  assert.match(formatted.compact, /02:16$/);
});

test('Criterio 2: Aislamiento RBAC estricto para guest, user, partner, collaborator y admin', async () => {
  const repo = createMemoryPathcomRepo();
  const guest = makeActor('guest');
  const user = makeActor('user');
  const partner = makeActor('partner');
  const collaborator = makeActor('collaborator');

  // Guest NO puede crear path_logs
  const guestCreateLog = await executePathcomTool({
    actor: guest,
    toolName: 'path_log_tool',
    operation: 'create_log',
    args: { title: 'Intento sin sesión' },
    repo
  });
  assert.equal(guestCreateLog.ok, false);
  assert.equal(guestCreateLog.rbac_denied, true);

  // User NO puede publicar en la landing ni ver expedientes privados de Formalia
  const userPublishTurn = await runPathcomAgentTurn({
    message: 'Publicar cambios en la landing web ahora mismo para proyecto core-hub',
    actor: user,
    repo
  });
  assert.equal(userPublishTurn.rbac_denied, true);
  assert.match(userPublishTurn.reply_text, /permisos/i);

  const userFormalia = await executePathcomTool({
    actor: user,
    toolName: 'projects_ops_tool',
    operation: 'get_formalia_summary',
    args: {},
    repo
  });
  assert.equal(userFormalia.ok, false);
  assert.equal(userFormalia.rbac_denied, true);

  // Partner puede usar pathway_bridge_tool pero user NO
  const userPathway = await executePathcomTool({
    actor: user,
    toolName: 'pathway_bridge_tool',
    operation: 'import_pathway_logs',
    args: {},
    repo
  });
  assert.equal(userPathway.ok, false);
  assert.equal(userPathway.rbac_denied, true);

  const partnerPathway = await executePathcomTool({
    actor: partner,
    toolName: 'pathway_bridge_tool',
    operation: 'import_pathway_logs',
    args: {},
    repo
  });
  assert.equal(partnerPathway.ok, true);
  assert.equal(partnerPathway.data.imported_logs.length, 1);
  assert.equal(partnerPathway.data.imported_logs[0].source, 'PATHWAY');

  // Evitar doble importación en Pathway Bridge
  const partnerPathwayAgain = await executePathcomTool({
    actor: partner,
    toolName: 'pathway_bridge_tool',
    operation: 'import_pathway_logs',
    args: {},
    repo
  });
  assert.equal(partnerPathwayAgain.ok, true);
  assert.equal(partnerPathwayAgain.data.imported_logs.length, 0);

  // Collaborator SÍ accede a get_formalia_summary y create_section_draft
  const collabFormalia = await executePathcomTool({
    actor: collaborator,
    toolName: 'projects_ops_tool',
    operation: 'get_formalia_summary',
    args: {},
    repo
  });
  assert.equal(collabFormalia.ok, true);
});

test('Criterio 3: Compilación trazable a Pathrimonio Market vincula market_path_id y soporta validación por pares', async () => {
  const repo = createMemoryPathcomRepo();
  const author = makeActor('user', 'USR-AUTHOR-1', 'autor@pyme.pe');
  const reviewer = makeActor('partner', 'USR-REVIEWER-1', 'socio@pyme.pe');

  const log1 = await executePathcomTool({
    actor: author,
    toolName: 'path_log_tool',
    operation: 'create_log',
    args: { title: 'Paso 1: Ordenar catálogo', duration_minutes: 25, progress_percent: 40 },
    repo
  });
  const log2 = await executePathcomTool({
    actor: author,
    toolName: 'path_log_tool',
    operation: 'create_log',
    args: { title: 'Paso 2: Activar rol Caja', duration_minutes: 35, progress_percent: 100 },
    repo
  });

  const compiled = await executePathcomTool({
    actor: author,
    toolName: 'market_curator_tool',
    operation: 'compile_logs_to_path',
    args: {
      title: 'Guía rápida de orden comercial',
      category: 'Operación PYME',
      log_ids: [log1.data.log.id, log2.data.log.id],
      submit_immediately: true
    },
    repo
  });

  assert.equal(compiled.ok, true);
  const mpId = compiled.data.market_path.id;
  assert.equal(compiled.data.market_path.total_duration_minutes, 60);
  assert.equal(compiled.data.market_path.status, 'PEER_REVIEW');

  // Verificar que ambos path_logs originales quedaron trazables con market_path_id
  const linkedTimeline = await repo.listPathLogs({ marketPathId: mpId, order: 'asc' });
  assert.equal(linkedTimeline.length, 2);

  // Autor NO puede auto-calificarse
  const selfRating = await executePathcomTool({
    actor: author,
    toolName: 'market_curator_tool',
    operation: 'record_validation',
    args: { market_path_id: mpId, score: 5, feedback: 'Auto voto' },
    repo
  });
  assert.equal(selfRating.ok, false);
  assert.equal(selfRating.code, 'SELF_VALIDATION_BLOCKED');

  // Par sí califica y actualiza avg_rating
  const peerRating = await executePathcomTool({
    actor: reviewer,
    toolName: 'market_curator_tool',
    operation: 'record_validation',
    args: { market_path_id: mpId, score: 5, feedback: 'Excelente guía auditable.' },
    repo
  });
  assert.equal(peerRating.ok, true);
  assert.equal(peerRating.data.market_path.avg_rating, 5);
  assert.equal(peerRating.data.market_path.validations_count, 1);
});

test('Criterio 4: Cero publicación accidental CMS sin estado APPROVED en pathcom_action_queue', async () => {
  const repo = createMemoryPathcomRepo();
  const collaborator = makeActor('collaborator');
  const admin = makeActor('admin');

  const draftRes = await executePathcomTool({
    actor: collaborator,
    toolName: 'site_cms_tool',
    operation: 'create_section_draft',
    args: {
      project_id: 'core-hub',
      draft_name: 'Core Hub PYME v2 (En borrador)',
      draft_status: 'LIVE',
      draft_summary: 'Resumen aún no aprobado.'
    },
    repo
  });
  assert.equal(draftRes.ok, true);

  // La vista pública aún NO refleja el borrador no aprobado
  const publicBefore = filterVisibleSiteProjects(await repo.listSiteProjects(), { roleCode: 'guest' });
  const liveCoreBefore = publicBefore.find((p) => p.id === 'core-hub');
  assert.equal(liveCoreBefore.name, 'Core Hub PYME — Caja, Stock y Pedidos Offline-First');

  // Encolar para aprobación
  const queuedRes = await executePathcomTool({
    actor: collaborator,
    toolName: 'site_cms_tool',
    operation: 'request_publish',
    args: { project_id: 'core-hub' },
    repo
  });
  assert.equal(queuedRes.ok, true);
  const queueId = queuedRes.data.queued_action.id;
  assert.equal(queuedRes.data.queued_action.status, 'PENDING');

  // Sigue sin cambiar en portada antes de Aprobar
  const publicPending = filterVisibleSiteProjects(await repo.listSiteProjects(), { roleCode: 'guest' });
  assert.equal(
    publicPending.find((p) => p.id === 'core-hub').name,
    'Core Hub PYME — Caja, Stock y Pedidos Offline-First'
  );

  // Certificación comercial PATRIMONIO_VALIDADO requiere Admin
  assert.equal(
    canReviewApprovalItem({
      roleCode: 'collaborator',
      actionType: 'resolve',
      item: { payload_json: { requires_admin_certification: true } }
    }).allowed,
    false
  );

  // Admin aprueba la solicitud CMS
  await repo.resolveActionQueueItem({
    id: queueId,
    decision: 'APPROVED',
    reviewerEmail: admin.userEmail,
    reviewNote: 'Aprobado para portada'
  });

  const publicAfter = filterVisibleSiteProjects(await repo.listSiteProjects(), { roleCode: 'guest' });
  const liveCoreAfter = publicAfter.find((p) => p.id === 'core-hub');
  assert.equal(liveCoreAfter.name, 'Core Hub PYME v2 (En borrador)');
  assert.equal(liveCoreAfter.public_summary, 'Resumen aún no aprobado.');
});

test('Criterio 5: Extensibilidad limpia con módulo futuro clubs_domain_tool (Pathrimonio Fit) controlado por feature flag', async () => {
  const repo = createMemoryPathcomRepo();
  const user = makeActor('user');

  // Desactivado por defecto en v1
  const blocked = await executePathcomTool({
    actor: user,
    toolName: 'clubs_domain_tool',
    operation: 'list_clubs',
    args: {},
    repo,
    featureFlags: DEFAULT_PATHCOM_MODULE_FLAGS
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'FEATURE_DISABLED');

  // Activación declarativa sin tocar el núcleo RBAC
  const enabledCheck = canExecutePathcomTool({
    roleCode: 'user',
    toolName: 'clubs_domain_tool',
    operation: 'list_clubs',
    featureFlags: { ...DEFAULT_PATHCOM_MODULE_FLAGS, clubs_enabled: true }
  });
  assert.equal(enabledCheck.allowed, true);
});

test('API Handler /api/v1/pathcom bloquea peticiones anónimas con 403 en mutaciones protegidas y sirve catálogo público', async () => {
  // GET /api/v1/market/paths como guest -> 200 OK
  const resMarket = createMockRes();
  await pathcomHandler(
    { method: 'GET', url: '/api/v1/market/paths', query: { action: 'market_list' }, headers: {} },
    resMarket
  );
  assert.equal(resMarket.statusCode, 200);
  assert.ok(Array.isArray(resMarket.body.paths));

  // POST /api/v1/paths/logs sin token (spoofing user_role: admin en body) -> 403 Forbidden
  const resLogSpoof = createMockRes();
  await pathcomHandler(
    {
      method: 'POST',
      url: '/api/v1/paths/logs',
      query: { action: 'logs' },
      headers: {},
      body: { title: 'Spoof attempt', user_role: 'admin' }
    },
    resLogSpoof
  );
  assert.equal(resLogSpoof.statusCode, 403);
  assert.equal(resLogSpoof.body.rbac_denied, true);

  // GET /api/v1/pathcom/approvals sin token -> 403 Forbidden
  const resApprovals = createMockRes();
  await pathcomHandler(
    { method: 'GET', url: '/api/v1/pathcom/approvals', query: { action: 'approvals' }, headers: {} },
    resApprovals
  );
  assert.equal(resApprovals.statusCode, 403);
});

test('Criterio 6: Pathcom identifica el lienzo de Formalia más extenso (con detalle de roles/pasos) y aísla lienzos propios', async () => {
  const formaliaSessions = [
    {
      session_id: 'FS-SMALL-RECENT',
      user_id: 'USR-PYME-A',
      user_email: 'usera@pyme.pe',
      canvas_title: 'Cobro rápido de mostrador',
      process_name: 'Cobro rápido de mostrador',
      workspace_name: 'Minimarket A',
      turns_count: 1,
      completeness_score: 30,
      updated_at: '2026-11-29T00:10:00Z',
      process_graph: {
        actors: [
          { id: 'act_1', name: 'Cliente' },
          { id: 'act_2', name: 'Cajero' }
        ],
        steps: [
          { id: 's1', actor_id: 'act_1', label: 'Entrega productos en caja', step_type: 'TRIGGER', channel: 'presencial' },
          { id: 's2', actor_id: 'act_2', label: 'Emite boleta en POS', step_type: 'END', channel: 'sistema_externo' }
        ],
        edges: [{ from: 's1', to: 's2' }],
        entities: ['Boleta']
      }
    },
    {
      session_id: 'FS-LARGE-OLDER',
      user_id: 'USR-SOCIO-B',
      user_email: 'sociob@pyme.pe',
      canvas_title: 'Despacho Mayorista con Validación de Crédito',
      process_name: 'Despacho Mayorista con Validación de Crédito',
      workspace_name: 'Distribuidora Norte',
      turns_count: 6,
      completeness_score: 88,
      updated_at: '2026-11-26T10:00:00Z',
      process_graph: {
        actors: [
          { id: 'a1', name: 'Cliente Mayorista' },
          { id: 'a2', name: 'Vendedor' },
          { id: 'a3', name: 'Créditos y Cobranza' },
          { id: 'a4', name: 'Almacén' }
        ],
        steps: [
          { id: 'st1', actor_id: 'a1', label: 'Envía orden por WhatsApp', step_type: 'TRIGGER', channel: 'whatsapp' },
          { id: 'st2', actor_id: 'a2', label: 'Cotiza lotes en Excel manual', step_type: 'TASK', channel: 'excel_manual', is_manual_bottleneck: true },
          { id: 'st3', actor_id: 'a3', label: 'Aprueba línea de crédito', step_type: 'GATEWAY_OR_APPROVAL', channel: 'sistema_externo' },
          { id: 'st4', actor_id: 'a4', label: 'Prepara picking y guía de remisión', step_type: 'TASK', channel: 'presencial' },
          { id: 'st5', actor_id: 'a4', label: 'Confirma entrega en ruta', step_type: 'END', channel: 'app_movil' }
        ],
        edges: [
          { from: 'st1', to: 'st2' },
          { from: 'st2', to: 'st3' },
          { from: 'st3', to: 'st4' },
          { from: 'st4', to: 'st5' }
        ],
        entities: ['OrdenCompra', 'GuiaRemision', 'LineaCredito']
      }
    }
  ];

  const repo = createMemoryPathcomRepo({ formaliaSessions });
  const admin = makeActor('admin');
  const userA = makeActor('user', 'USR-PYME-A', 'usera@pyme.pe');

  // Admin recibe FS-LARGE-OLDER como most_extensive_canvas incluso siendo más antiguo
  const summaryRes = await executePathcomTool({
    actor: admin,
    toolName: 'projects_ops_tool',
    operation: 'get_formalia_summary',
    args: { sort_by: 'size', include_canvas_details: true },
    repo
  });
  assert.equal(summaryRes.ok, true);
  assert.equal(summaryRes.data.total_count, 2);
  assert.equal(summaryRes.data.most_extensive_canvas.session_id, 'FS-LARGE-OLDER');
  assert.equal(summaryRes.data.most_extensive_canvas.steps_count, 5);
  assert.equal(summaryRes.data.most_extensive_canvas.actors_count, 4);

  // Pregunta en chat (respaldo determinista sin API key): entrega detalle completo, nunca solo conteo
  const turn = await runPathcomAgentTurn({
    message: 'Dame el lienzo de formalia mas extenso',
    actor: admin,
    repo
  });
  assert.equal(turn.rbac_denied, false);
  assert.match(turn.reply_text, /Despacho Mayorista con Validación de Crédito/);
  assert.match(turn.reply_text, /5 pasos/);
  assert.match(turn.reply_text, /Cotiza lotes en Excel manual/);

  // Usuario estándar solo ve sus propios lienzos con get_my_formalia_canvases
  const ownTurn = await runPathcomAgentTurn({
    message: 'Muéstrame mi lienzo de Formalia más extenso',
    actor: userA,
    repo
  });
  assert.equal(ownTurn.rbac_denied, false);
  assert.match(ownTurn.reply_text, /Cobro rápido de mostrador/);
  assert.doesNotMatch(ownTurn.reply_text, /Distribuidora Norte/);
});

test('Criterio 7: Bucle multi-turno Gemini envía functionResponse y preserva thoughtSignature para responder con datos reales', async () => {
  const formaliaSessions = [
    {
      session_id: 'FS-100',
      canvas_title: 'Atención Integral en Clínica Dental',
      process_name: 'Atención Integral en Clínica Dental',
      workspace_name: 'Clínica Sonrisa',
      completeness_score: 92,
      updated_at: '2026-11-28T15:00:00Z',
      process_graph: {
        actors: [{ id: 'p', name: 'Paciente' }, { id: 'm', name: 'Odontólogo' }],
        steps: [
          { id: 's1', actor_id: 'p', label: 'Reserva cita por WhatsApp', step_type: 'TRIGGER', channel: 'whatsapp' },
          { id: 's2', actor_id: 'm', label: 'Registra odontograma y diagnóstico', step_type: 'TASK', channel: 'presencial' },
          { id: 's3', actor_id: 'p', label: 'Paga consulta en recepción', step_type: 'END', channel: 'presencial' }
        ],
        edges: [{ from: 's1', to: 's2' }, { from: 's2', to: 's3' }]
      }
    }
  ];

  const repo = createMemoryPathcomRepo({ formaliaSessions });
  const admin = makeActor('admin');
  const prevFetch = globalThis.fetch;
  const prevKey = process.env.GEMINI_API_KEY;
  const capturedPayloads = [];

  try {
    process.env.GEMINI_API_KEY = 'mock-gemini-key-test';
    globalThis.fetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      capturedPayloads.push(body);

      // Hop 1: Gemini solicita herramienta + envía thoughtSignature
      if (capturedPayloads.length === 1) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    {
                      functionCall: {
                        name: 'projects_ops_tool',
                        args: { operation: 'get_formalia_summary', sort_by: 'size', include_canvas_details: true }
                      },
                      thoughtSignature: 'mock-thought-sig-123'
                    }
                  ]
                }
              }
            ],
            usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 25, totalTokenCount: 145 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      // Hop 2: Gemini ya recibió functionResponse y responde en lenguaje natural
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  {
                    text: 'El lienzo de Formalia más extenso es "Atención Integral en Clínica Dental" (Clínica Sonrisa), con 3 pasos y 2 roles (Paciente y Odontólogo).'
                  }
                ]
              }
            }
          ],
          usageMetadata: { promptTokenCount: 380, candidatesTokenCount: 42, totalTokenCount: 422 }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await runPathcomAgentTurn({
      message: 'Dame el lienzo de Formalia más extenso',
      actor: admin,
      repo
    });

    assert.equal(res.engine_source, 'gemini_tool_calling');
    assert.equal(res.llm_model, 'gemini-3-flash-preview');
    assert.equal(capturedPayloads.length, 2);

    // Verificar que Hop 2 preservó thoughtSignature y envió functionResponse con most_extensive_canvas
    const hop2Contents = capturedPayloads[1].contents;
    const modelTurn = hop2Contents.find((c) => c.role === 'model');
    assert.equal(modelTurn.parts[0].thoughtSignature, 'mock-thought-sig-123');
    const fnRespTurn = hop2Contents[hop2Contents.length - 1];
    assert.equal(fnRespTurn.parts[0].functionResponse.name, 'projects_ops_tool');
    assert.equal(
      fnRespTurn.parts[0].functionResponse.response.data.most_extensive_canvas.session_id,
      'FS-100'
    );

    assert.match(res.reply_text, /Atención Integral en Clínica Dental/);
    assert.match(res.reply_text, /3 pasos/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('Criterio 8: proveedor OpenAI-compatible ejecuta herramientas y, si falla, registra el intento y cae al router determinista', async () => {
  const repo = createMemoryPathcomRepo({});
  const admin = makeActor('admin');
  const keys = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'VITE_GEMINI_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY'];
  const prevEnv = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const prevFetch = globalThis.fetch;
  const payloads = [];

  try {
    keys.forEach((k) => delete process.env[k]);
    process.env.OPENAI_API_KEY = 'mock-openai-key-test';

    globalThis.fetch = async (_url, init) => {
      payloads.push(JSON.parse(init.body));
      if (payloads.length === 1) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: null, tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'market_curator_tool', arguments: '{"operation":"list_market"}' } }] } }],
            usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60 }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ choices: [{ message: { content: 'Estas son las rutas del Market.' } }], usage: { total_tokens: 80 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const ok = await runPathcomAgentTurn({ message: 'Muéstrame el Market', actor: admin, repo });
    assert.equal(ok.engine_source, 'openai_tool_calling');
    assert.equal(ok.tool_executions[0].tool_name, 'market_curator_tool');
    assert.equal(payloads[1].messages.at(-1).role, 'tool');
    assert.equal(payloads[1].messages.at(-1).tool_call_id, 'call-1');
    assert.equal(ok.reply_text, 'Estas son las rutas del Market.');
    assert.equal(ok.attempt_logs.length, 2);
    assert.equal(ok.attempt_logs[0].total_tokens, 60);

    globalThis.fetch = async () => {
      throw new Error('network down');
    };
    const fallback = await runPathcomAgentTurn({ message: 'Si, limpia tablas redundantes', actor: admin, repo });
    assert.equal(fallback.engine_source, 'deterministic_tool_router');
    assert.equal(fallback.attempt_logs.length, 1);
    assert.equal(fallback.attempt_logs[0].success, false);
    assert.equal(fallback.attempt_logs[0].error_message, 'network down');
  } finally {
    globalThis.fetch = prevFetch;
    keys.forEach((k) => {
      if (prevEnv[k] === undefined) delete process.env[k];
      else process.env[k] = prevEnv[k];
    });
  }
});
