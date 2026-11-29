import { DEFAULT_PATHCOM_MODULE_FLAGS } from './rbacPolicy.js';
import { executePathcomTool } from './toolExecutor.js';

const MAX_TOOL_HOPS = 3;

function getServerEnv(name) {
  return (typeof process !== 'undefined' && process.env && process.env[name])
    ? String(process.env[name]).trim()
    : '';
}

function getAiProviderChain() {
  const providers = [];

  const geminiKey =
    getServerEnv('GEMINI_API_KEY') ||
    getServerEnv('GOOGLE_API_KEY') ||
    getServerEnv('GOOGLE_GENERATIVE_AI_API_KEY') ||
    getServerEnv('VITE_GEMINI_API_KEY');
  if (geminiKey) {
    providers.push({ provider: 'gemini', apiKey: geminiKey });
  }

  const openAiKey = getServerEnv('OPENAI_API_KEY');
  if (openAiKey) {
    providers.push({
      provider: 'openai',
      apiKey: openAiKey,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: getServerEnv('PATHCOM_OPENAI_MODEL') || getServerEnv('OPENAI_MODEL') || 'gpt-4o-mini'
    });
  }

  const deepseekKey = getServerEnv('DEEPSEEK_API_KEY');
  if (deepseekKey) {
    providers.push({
      provider: 'deepseek',
      apiKey: deepseekKey,
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      model: getServerEnv('DEEPSEEK_MODEL') || 'deepseek-chat'
    });
  }

  return providers;
}

const GEMINI_FUNCTION_DECLARATIONS = [
  {
    name: 'path_log_tool',
    description:
      'Gestiona la línea de tiempo cronológica de avances del usuario (create_log, list_timeline, summarize_progress).',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['create_log', 'list_timeline', 'summarize_progress'] },
        title: { type: 'STRING', description: 'Título corto del avance para create_log' },
        content: { type: 'STRING', description: 'Descripción detallada del avance realizado' },
        duration_minutes: { type: 'NUMBER', description: 'Duración invertida en minutos (opcional)' },
        progress_percent: { type: 'NUMBER', description: 'Porcentaje acumulado 0-100' },
        market_path_id: { type: 'STRING', description: 'ID opcional de ruta del Market' }
      },
      required: ['operation']
    }
  },
  {
    name: 'market_curator_tool',
    description: 'Consulta o compila rutas en Pathrimonio Market y registra validaciones de pares.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: {
          type: 'STRING',
          enum: ['list_market', 'get_market_path', 'compile_logs_to_path', 'submit_for_review', 'record_validation']
        },
        market_path_id: { type: 'STRING' },
        title: { type: 'STRING' },
        category: { type: 'STRING' },
        summary: { type: 'STRING' },
        score: { type: 'NUMBER' },
        feedback: { type: 'STRING' },
        submit_immediately: { type: 'BOOLEAN' },
        request_patrimonio_validated: { type: 'BOOLEAN' }
      },
      required: ['operation']
    }
  },
  {
    name: 'projects_ops_tool',
    description:
      'Lista proyectos activos, actualiza borradores e inspecciona lienzos y expedientes de Formalia con su flujo completo de roles, pasos, conexiones y métricas.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: {
          type: 'STRING',
          enum: ['list_projects', 'update_project_draft', 'get_formalia_summary', 'get_my_formalia_canvases'],
          description:
            'Usa get_formalia_summary (admin/collaborator) para inspeccionar todos los lienzos de Formalia o get_my_formalia_canvases (user/partner) para los propios.'
        },
        sort_by: {
          type: 'STRING',
          enum: ['size', 'steps', 'completeness', 'recent'],
          description:
            "Orden de los lienzos de Formalia: usa 'size' o 'steps' para hallar el más extenso o largo; 'completeness' por % completitud; 'recent' por actualización."
        },
        query: {
          type: 'STRING',
          description: 'Filtro opcional por nombre de proceso, título del lienzo, espacio de trabajo o empresa.'
        },
        session_id: {
          type: 'STRING',
          description: 'ID exacto de sesión/lienzo de Formalia cuando el usuario pide inspeccionar uno puntual.'
        },
        include_canvas_details: {
          type: 'BOOLEAN',
          description: 'Si true, incluye roles, pasos numerados, canales y conexiones del grafo.'
        },
        include_plantuml: {
          type: 'BOOLEAN',
          description: 'Si true, adjunta el código PlantUML cuando el usuario lo solicite explícitamente.'
        },
        limit: { type: 'NUMBER', description: 'Máximo de resultados a listar (1 a 25).' },
        project_id: { type: 'STRING' },
        draft_name: { type: 'STRING' },
        draft_status: { type: 'STRING', enum: ['DISCOVERY', 'IN_PROGRESS', 'LIVE'] },
        draft_summary: { type: 'STRING' }
      },
      required: ['operation']
    }
  },
  {
    name: 'site_cms_tool',
    description: 'Prepara borradores CMS (DRAFT) o solicita aprobación para publicar cambios web en pathcom_action_queue.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['create_section_draft', 'request_publish'] },
        project_id: { type: 'STRING' },
        draft_name: { type: 'STRING' },
        draft_status: { type: 'STRING', enum: ['DISCOVERY', 'IN_PROGRESS', 'LIVE'] },
        draft_summary: { type: 'STRING' }
      },
      required: ['operation']
    }
  },
  {
    name: 'pathway_bridge_tool',
    description: 'Sincroniza e importa hitos registrados en la app Pathway hacia path_logs sin duplicados.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['fetch_user_milestones', 'import_pathway_logs'] }
      },
      required: ['operation']
    }
  }
];

function convertSchemaTypesToLowercase(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'type' && typeof v === 'string') {
      out[k] = v.toLowerCase();
    } else if (k === 'properties' && v && typeof v === 'object') {
      out[k] = Object.fromEntries(
        Object.entries(v).map(([propName, propVal]) => [propName, convertSchemaTypesToLowercase(propVal)])
      );
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) => convertSchemaTypesToLowercase(item));
    } else {
      out[k] = convertSchemaTypesToLowercase(v);
    }
  }
  return out;
}

const OPENAI_TOOLS = GEMINI_FUNCTION_DECLARATIONS.map((decl) => ({
  type: 'function',
  function: {
    name: decl.name,
    description: decl.description,
    parameters: convertSchemaTypesToLowercase(decl.parameters)
  }
}));

function buildSystemPrompt(actor, clientTimezone) {
  const isStaff = ['collaborator', 'admin'].includes(actor.roleCode);
  return `Eres Pathcom (Pathrimonio Community & Operations Manager) dentro de pathrimonio.site.
Contexto del usuario actual:
- Rol RBAC efectivo verificado por el servidor: "${actor.roleCode}"
- Nombre / cuenta: "${actor.userName || 'Integrante'}"
- Zona horaria: "${clientTimezone}"

Reglas estrictas:
1. Usa herramientas (function calling) siempre que el usuario consulte datos reales, lienzos de Formalia, avances, Pathrimonio Market, proyectos, borradores CMS o sincronización con Pathway.
2. Para consultas sobre Formalia:
   - Como "${actor.roleCode}", usa ${isStaff ? '"projects_ops_tool" con operation="get_formalia_summary"' : '"projects_ops_tool" con operation="get_my_formalia_canvases" para ver sus propios lienzos'}.
   - Si pide "el lienzo más extenso", "el más grande", "el más completo", "con más pasos" o comparar tamaños, pasa sort_by="size" e include_canvas_details=true.
3. NUNCA respondas únicamente con la cantidad total de registros si el usuario pidió ver, comparar o identificar un elemento (por ejemplo, el lienzo más extenso, sus roles, pasos o contenido). Usa los datos reales devueltos por las herramientas: nombre del lienzo, espacio de trabajo, conteos (pasos, roles, conexiones, % completitud), roles participantes, secuencia numerada de pasos clave y cuellos de botella.
4. Responde en español claro, directo y bien estructurado usando viñetas simples (•) o listas numeradas (1.), sin mostrar JSON crudo ni abuso de asteriscos markdown. Solo incluye código PlantUML si el usuario lo pide explícitamente.
5. Respeta la gobernanza: si el servidor rechaza una tool por RBAC (rbac_denied: true), explica claramente que su rol actual ("${actor.roleCode}") no cuenta con permisos suficientes para esa acción e indica qué alternativa sí puede usar.
6. Ningún cambio de site_cms_tool se publica directo en la landing: siempre queda en DRAFT o en pathcom_action_queue esperando aprobación.
7. Si pregunta por clubes como "Pathrimonio Fit", explica que está reservado en arquitectura como extensión desacoplada para una fase futura.`;
}

function buildFormaliaDetailReply(toolResult) {
  const d = toolResult?.data || {};
  const lead = d.most_extensive_canvas || d.sessions?.[0];
  if (!lead) return toolResult.summary;

  const lines = [
    toolResult.summary,
    '',
    `Lienzo destacado: ${lead.canvas_title} (${lead.session_id})`,
    `• Espacio: ${lead.workspace_name}${lead.owner_email ? ` · Autor: ${lead.owner_email}` : ''}`,
    `• Métricas: ${lead.steps_count} pasos · ${lead.actors_count} roles · ${lead.edges_count} conexiones · ${lead.completeness_score}% completitud${lead.bottlenecks_count ? ` · ${lead.bottlenecks_count} cuellos de botella` : ''}`
  ];

  if (Array.isArray(lead.actor_names) && lead.actor_names.length > 0) {
    lines.push(`• Roles: ${lead.actor_names.join(', ')}`);
  }

  if (Array.isArray(lead.steps_preview) && lead.steps_preview.length > 0) {
    lines.push('', 'Flujo del lienzo:');
    for (const st of lead.steps_preview.slice(0, 15)) {
      const channelTag = st.channel ? ` [${st.channel}]` : '';
      const bottleneckTag = st.is_manual_bottleneck ? ' (cuello manual)' : '';
      lines.push(`${st.order}. ${st.actor_name}: ${st.label}${channelTag}${bottleneckTag}`);
    }
    if (lead.steps_preview.length > 15) {
      lines.push(`... y ${lead.steps_preview.length - 15} pasos adicionales.`);
    }
  }

  return lines.join('\n');
}

function parseDeterministicIntent(message = '', clientTimezone = 'America/Lima', actor = {}) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const isStaff = ['collaborator', 'admin'].includes(actor?.roleCode);

  if (/(club|pathrimonio\s*fit|fitness|deportivo\s+fit)/i.test(lower)) {
    return {
      toolName: 'clubs_domain_tool',
      operation: 'list_clubs',
      args: {}
    };
  }

  if (/(publicar|publica).*(landing|portada|web|sitio|cms)|(enviar.*aprobaci[oó]n|solicitar.*publicaci[oó]n)/i.test(lower)) {
    const projectMatch = text.match(/proyecto\s+["']?([a-zA-Z0-9_-]+)/i);
    return {
      toolName: 'site_cms_tool',
      operation: 'request_publish',
      args: {
        project_id: projectMatch?.[1] || 'core-hub',
        draft_summary: text.length > 30 ? text : undefined
      }
    };
  }

  if (/(borrador|draft).*(cms|web|proyecto|resumen|core)/i.test(lower)) {
    const projectMatch = text.match(/(?:proyecto|para)\s+["']?([a-zA-Z0-9_-]+)/i);
    const cleanedSummary = text
      .replace(/^.*?(?:resumen|draft|borrador)\s*(?:para|de|:)?\s*/i, '')
      .trim();
    return {
      toolName: 'site_cms_tool',
      operation: 'create_section_draft',
      args: {
        project_id: projectMatch?.[1]?.toLowerCase() === 'core' ? 'core-hub' : (projectMatch?.[1] || 'core-hub'),
        draft_summary: cleanedSummary || 'Actualización operativa propuesta desde Pathcom.'
      }
    };
  }

  if (/(formalia|lienzo|canvas|diagrama|expediente)/i.test(lower)) {
    const wantsGlobalDossiers = /(expedientes?|todos\s+los|clientes|plataforma|equipo)/i.test(lower);
    const sortBy = /(recient|[uú]ltim|nuevo)/i.test(lower)
      ? 'recent'
      : /(completitud)/i.test(lower)
        ? 'completeness'
        : /(pasos)/i.test(lower)
          ? 'steps'
          : 'size';

    return {
      toolName: 'projects_ops_tool',
      operation: isStaff || wantsGlobalDossiers ? 'get_formalia_summary' : 'get_my_formalia_canvases',
      args: {
        sort_by: sortBy,
        include_canvas_details: true,
        include_plantuml: /plantuml|puml/i.test(lower)
      }
    };
  }

  if (/(pathway|hito|sincroniz)/i.test(lower)) {
    return {
      toolName: 'pathway_bridge_tool',
      operation: /(ver|listar|consultar|fetch)/i.test(lower) ? 'fetch_user_milestones' : 'import_pathway_logs',
      args: { client_timezone: clientTimezone }
    };
  }

  if (/(compilar|compila|crear\s+gu[ií]a|armar\s+ruta).*(market|gu[ií]a|ruta)/i.test(lower)) {
    const titleMatch = text.match(/(?:t[ií]tulo|llamada|sobre)\s+["']?([^"'\n]+)/i);
    return {
      toolName: 'market_curator_tool',
      operation: 'compile_logs_to_path',
      args: {
        title: titleMatch?.[1]?.trim(),
        submit_immediately: /(revisi[oó]n|publicar|market)/i.test(lower)
      }
    };
  }

  if (/(calificar|validar|puntuar).*(mp-|ruta)/i.test(lower)) {
    const idMatch = text.match(/(MP-[A-Z0-9-]+)/i);
    const scoreMatch = text.match(/\b([1-5])\s*(?:estrellas?|\/\s*5)?\b/i);
    return {
      toolName: 'market_curator_tool',
      operation: 'record_validation',
      args: {
        market_path_id: idMatch?.[1] || 'MP-2026-002',
        score: scoreMatch ? Number(scoreMatch[1]) : 5,
        feedback: text
      }
    };
  }

  if (/(market|rutas?\s+validadas|gu[ií]as)/i.test(lower)) {
    return {
      toolName: 'market_curator_tool',
      operation: 'list_market',
      args: {}
    };
  }

  if (/(proyectos?|site_projects|portafolio)/i.test(lower)) {
    return {
      toolName: 'projects_ops_tool',
      operation: 'list_projects',
      args: {}
    };
  }

  if (/(l[ií]nea\s+de\s+tiempo|timeline|mis\s+avances|resumen\s+de\s+progreso|cu[aá]ntos\s+minutos)/i.test(lower)) {
    return {
      toolName: 'path_log_tool',
      operation: /(resumen|minutos|total)/i.test(lower) ? 'summarize_progress' : 'list_timeline',
      args: {}
    };
  }

  if (/(registrar|anotar|guardar|log|avance|hoy\s+comple)/i.test(lower)) {
    const minMatch = text.match(/(\d+)\s*(?:min|minutos)/i);
    const pctMatch = text.match(/(\d+)\s*%/);
    const cleanedTitle = text
      .replace(/^(?:registrar|anotar|guardar)\s+(?:avance|registro|log)\s*:?\s*/i, '')
      .replace(/\(\s*\d+\s*min[^)]*\)/gi, '')
      .trim();
    return {
      toolName: 'path_log_tool',
      operation: 'create_log',
      args: {
        title: cleanedTitle || 'Avance operativo registrado en Pathcom',
        content: text,
        duration_minutes: minMatch ? Number(minMatch[1]) : 30,
        progress_percent: pctMatch ? Number(pctMatch[1]) : 50,
        client_timezone: clientTimezone
      }
    };
  }

  return null;
}

function summarizeToolExecutions(toolResults = [], actor) {
  if (!toolResults.length) {
    return actor.roleCode === 'guest'
      ? 'Soy Pathcom. Puedo mostrarte los proyectos publicados de pathrimonio.site y las rutas validadas en Pathrimonio Market. Para registrar avances cronológicos con hora exacta, inicia sesión.'
      : 'Soy Pathcom. Puedo registrar tu avance con hora exacta, analizar lienzos de Formalia, compilar rutas para Pathrimonio Market o consultar los proyectos actuales.';
  }

  const denied = toolResults.find((r) => r.rbac_denied || r.code === 'FEATURE_DISABLED');
  if (denied) {
    return denied.error;
  }

  return toolResults
    .map((r) => {
      if (!r.ok) return `No se pudo completar (${r.tool_name}): ${r.error}`;
      if (
        r.tool_name === 'projects_ops_tool' &&
        (r.operation === 'get_formalia_summary' || r.operation === 'get_my_formalia_canvases')
      ) {
        return buildFormaliaDetailReply(r);
      }
      return r.summary;
    })
    .join('\n\n');
}

function compactToolResultForLlm(execResult) {
  if (!execResult || typeof execResult !== 'object') return execResult;
  const compact = {
    ok: Boolean(execResult.ok),
    rbac_denied: Boolean(execResult.rbac_denied),
    code: execResult.code || null,
    tool_name: execResult.tool_name,
    operation: execResult.operation,
    summary: execResult.summary || null,
    error: execResult.error || null
  };
  if (execResult.data !== undefined) {
    const rawStr = JSON.stringify(execResult.data);
    if (rawStr.length <= 28000) {
      compact.data = execResult.data;
    } else if (execResult.data && typeof execResult.data === 'object') {
      const d = execResult.data;
      const trimCanvas = (c) => (c && typeof c === 'object' ? { ...c, plantuml: undefined } : c);
      compact.data = {
        ...d,
        truncated: true,
        ...(d.most_extensive_canvas ? { most_extensive_canvas: trimCanvas(d.most_extensive_canvas) } : {}),
        ...(Array.isArray(d.sessions) ? { sessions: d.sessions.slice(0, 5).map(trimCanvas) } : {}),
        ...(Array.isArray(d.logs) ? { logs: d.logs.slice(0, 15) } : {}),
        ...(Array.isArray(d.paths) ? { paths: d.paths.slice(0, 10) } : {})
      };
    }
  }
  return compact;
}

async function runDeterministicSafetyCheck({ message, clientTimezone, actor, repo, featureFlags }) {
  const intent = parseDeterministicIntent(message, clientTimezone, actor);
  if (!intent) return null;
  const execResult = await executePathcomTool({
    actor,
    toolName: intent.toolName,
    operation: intent.operation,
    args: intent.args,
    repo,
    featureFlags
  });
  return execResult;
}

function finalizeReplyText(rawText, toolExecutions, actor) {
  const hasDenied = toolExecutions.some((t) => t.rbac_denied);
  const deniedItem = toolExecutions.find((t) => t.rbac_denied);
  const cleanText = String(rawText || '').trim();

  if (hasDenied) {
    if (!cleanText) return deniedItem?.error || summarizeToolExecutions(toolExecutions, actor);
    if (!/permisos/i.test(cleanText)) {
      return `${deniedItem?.error || 'Sin permisos suficientes.'}\n\n${cleanText}`;
    }
    return cleanText;
  }

  return cleanText || summarizeToolExecutions(toolExecutions, actor);
}

function buildGeminiHistoryContents(history = [], message) {
  const contents = [];
  const recent = Array.isArray(history) ? history.slice(-8) : [];

  for (const m of recent) {
    if (!m || !m.content) continue;
    const role = m.sender === 'user' || m.role === 'user' ? 'user' : 'model';
    const text = String(m.content);
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    const lastText = contents[contents.length - 1].parts[0].text.trim();
    if (lastText !== message.trim()) {
      contents[contents.length - 1].parts[0].text += `\n${message}`;
    }
  } else {
    contents.push({ role: 'user', parts: [{ text: message }] });
  }

  return contents;
}

function getGeminiModelCandidates() {
  const override = getServerEnv('PATHCOM_GEMINI_MODEL');
  const raw = [
    override
      ? {
          model: override,
          extraConfig: override.startsWith('gemini-3') ? { thinkingConfig: { thinkingLevel: 'minimal' } } : {}
        }
      : null,
    { model: 'gemini-3-flash-preview', extraConfig: { thinkingConfig: { thinkingLevel: 'minimal' } } },
    { model: 'gemini-2.5-flash', extraConfig: {} },
    { model: 'gemini-flash-lite-latest', extraConfig: {} }
  ].filter(Boolean);

  const seen = new Set();
  return raw.filter((entry) => {
    if (seen.has(entry.model)) return false;
    seen.add(entry.model);
    return true;
  });
}

async function runGeminiToolTurn({ message, actor, repo, featureFlags, clientTimezone, history, creds }) {
  const attemptLogs = [];
  const maskKey = (k) => (k.length <= 10 ? `${k.slice(0, 3)}••••` : `${k.slice(0, 5)}••••${k.slice(-4)}`);
  const candidates = getGeminiModelCandidates();
  const baseContents = buildGeminiHistoryContents(history, message);

  for (const { model, extraConfig } of candidates) {
    const contents = baseContents.map((c) => ({ role: c.role, parts: c.parts.map((p) => ({ ...p })) }));
    const toolExecutions = [];
    let abortedWithTools = false;

    for (let hop = 0; hop < MAX_TOOL_HOPS; hop++) {
      const t0 = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);

      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(creds.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
              system_instruction: { parts: [{ text: buildSystemPrompt(actor, clientTimezone) }] },
              contents,
              tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }],
              generationConfig: { temperature: 0.25, ...extraConfig }
            })
          }
        );

        const latencyMs = Date.now() - t0;
        if (!res.ok) {
          attemptLogs.push({
            key_id: 'server_gemini',
            key_label: 'Google Gemini API (Servidor Pathcom)',
            key_fingerprint: maskKey(creds.apiKey),
            provider: 'gemini',
            model,
            source_module: 'pathcom',
            scope: 'server',
            http_status: res.status,
            success: false,
            latency_ms: latencyMs
          });
          if (toolExecutions.length > 0) abortedWithTools = true;
          break;
        }

        const json = await res.json();
        const usage = json?.usageMetadata || {};
        const parts = json?.candidates?.[0]?.content?.parts || [];
        const fnCalls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
        const textParts = parts.filter((p) => p.text).map((p) => p.text).join('\n').trim();

        attemptLogs.push({
          key_id: 'server_gemini',
          key_label: 'Google Gemini API (Servidor Pathcom)',
          key_fingerprint: maskKey(creds.apiKey),
          provider: 'gemini',
          model,
          source_module: 'pathcom',
          scope: 'server',
          http_status: 200,
          success: true,
          prompt_tokens: Number(usage.promptTokenCount) || 0,
          output_tokens: Number(usage.candidatesTokenCount) || 0,
          total_tokens: Number(usage.totalTokenCount) || 0,
          latency_ms: latencyMs
        });

        if (fnCalls.length > 0) {
          // Conservar las partes exactas del modelo (incluyendo thoughtSignature si existe)
          contents.push({ role: 'model', parts });
          const responseParts = [];

          for (const call of fnCalls) {
            const op = call.args?.operation || 'list_market';
            const args = { ...(call.args || {}), client_timezone: clientTimezone };
            const execResult = await executePathcomTool({
              actor,
              toolName: call.name,
              operation: op,
              args,
              repo,
              featureFlags
            });
            toolExecutions.push(execResult);
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: compactToolResultForLlm(execResult)
              }
            });
          }

          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        if (hop === 0 && toolExecutions.length === 0) {
          const execResult = await runDeterministicSafetyCheck({
            message,
            clientTimezone,
            actor,
            repo,
            featureFlags
          });
          if (execResult) {
            toolExecutions.push(execResult);
            return {
              ok: true,
              reply_text: summarizeToolExecutions(toolExecutions, actor),
              tool_executions: toolExecutions,
              rbac_denied: Boolean(execResult.rbac_denied),
              engine_source: 'gemini_tool_calling',
              llm_model: model,
              attempt_logs: attemptLogs
            };
          }
        }

        const hasDenied = toolExecutions.some((t) => t.rbac_denied);
        return {
          ok: true,
          reply_text: finalizeReplyText(textParts, toolExecutions, actor),
          tool_executions: toolExecutions,
          rbac_denied: hasDenied,
          engine_source: 'gemini_tool_calling',
          llm_model: model,
          attempt_logs: attemptLogs
        };
      } catch (err) {
        attemptLogs.push({
          key_id: 'server_gemini',
          key_label: 'Google Gemini API (Servidor Pathcom)',
          key_fingerprint: maskKey(creds.apiKey),
          provider: 'gemini',
          model,
          source_module: 'pathcom',
          scope: 'server',
          http_status: err?.name === 'AbortError' ? 504 : 500,
          success: false,
          latency_ms: Date.now() - t0,
          error_message: err?.message || 'Gemini error'
        });
        if (toolExecutions.length > 0) abortedWithTools = true;
        break;
      } finally {
        clearTimeout(timer);
      }
    }

    // Evitar re-ejecutar mutaciones en otro modelo si ya corrieron herramientas reales
    if (abortedWithTools || toolExecutions.length > 0) {
      const hasDenied = toolExecutions.some((t) => t.rbac_denied);
      return {
        ok: true,
        reply_text: summarizeToolExecutions(toolExecutions, actor),
        tool_executions: toolExecutions,
        rbac_denied: hasDenied,
        engine_source: 'gemini_tool_calling',
        llm_model: model,
        attempt_logs: attemptLogs
      };
    }
  }

  return { ok: false, attempt_logs: attemptLogs };
}

async function runOpenAiCompatibleToolTurn({ message, actor, repo, featureFlags, clientTimezone, history, creds }) {
  const attemptLogs = [];
  const maskKey = (k) => (k.length <= 10 ? `${k.slice(0, 3)}••••` : `${k.slice(0, 5)}••••${k.slice(-4)}`);
  const recentMsgs = (Array.isArray(history) ? history.slice(-8) : [])
    .filter((m) => m && m.content)
    .map((m) => ({
      role: m.sender === 'user' || m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content)
    }));

  if (recentMsgs.length === 0 || recentMsgs[recentMsgs.length - 1].role !== 'user' || recentMsgs[recentMsgs.length - 1].content.trim() !== message.trim()) {
    recentMsgs.push({ role: 'user', content: message });
  }

  const messages = [{ role: 'system', content: buildSystemPrompt(actor, clientTimezone) }, ...recentMsgs];
  const toolExecutions = [];

  for (let hop = 0; hop < MAX_TOOL_HOPS; hop++) {
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 11000);

    try {
      const res = await fetch(creds.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${creds.apiKey}`
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: creds.model,
          temperature: 0.25,
          messages,
          tools: OPENAI_TOOLS,
          tool_choice: 'auto'
        })
      });

      const latencyMs = Date.now() - t0;
      if (!res.ok) {
        attemptLogs.push({
          key_id: `server_${creds.provider}`,
          key_label: `${creds.provider.toUpperCase()} API (Servidor Pathcom)`,
          key_fingerprint: maskKey(creds.apiKey),
          provider: creds.provider,
          model: creds.model,
          source_module: 'pathcom',
          scope: 'server',
          http_status: res.status,
          success: false,
          latency_ms: latencyMs
        });
        break;
      }

      const json = await res.json();
      const usage = json?.usage || {};
      const choiceMsg = json?.choices?.[0]?.message || {};
      const toolCalls = Array.isArray(choiceMsg.tool_calls) ? choiceMsg.tool_calls : [];

      attemptLogs.push({
        key_id: `server_${creds.provider}`,
        key_label: `${creds.provider.toUpperCase()} API (Servidor Pathcom)`,
        key_fingerprint: maskKey(creds.apiKey),
        provider: creds.provider,
        model: creds.model,
        source_module: 'pathcom',
        scope: 'server',
        http_status: 200,
        success: true,
        prompt_tokens: Number(usage.prompt_tokens) || 0,
        output_tokens: Number(usage.completion_tokens) || 0,
        total_tokens: Number(usage.total_tokens) || 0,
        latency_ms: latencyMs
      });

      if (toolCalls.length > 0) {
        messages.push({
          role: 'assistant',
          content: choiceMsg.content || null,
          tool_calls: toolCalls
        });

        for (const tc of toolCalls) {
          let parsedArgs = {};
          try {
            parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch (_) {}
          const execResult = await executePathcomTool({
            actor,
            toolName: tc.function?.name,
            operation: parsedArgs.operation || 'list_market',
            args: { ...parsedArgs, client_timezone: clientTimezone },
            repo,
            featureFlags
          });
          toolExecutions.push(execResult);
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(compactToolResultForLlm(execResult))
          });
        }
        continue;
      }

      if (hop === 0 && toolExecutions.length === 0) {
        const execResult = await runDeterministicSafetyCheck({
          message,
          clientTimezone,
          actor,
          repo,
          featureFlags
        });
        if (execResult) {
          toolExecutions.push(execResult);
          return {
            ok: true,
            reply_text: summarizeToolExecutions(toolExecutions, actor),
            tool_executions: toolExecutions,
            rbac_denied: Boolean(execResult.rbac_denied),
            engine_source: `${creds.provider}_tool_calling`,
            llm_model: creds.model,
            attempt_logs: attemptLogs
          };
        }
      }

      const hasDenied = toolExecutions.some((t) => t.rbac_denied);
      return {
        ok: true,
        reply_text: finalizeReplyText(choiceMsg.content, toolExecutions, actor),
        tool_executions: toolExecutions,
        rbac_denied: hasDenied,
        engine_source: `${creds.provider}_tool_calling`,
        llm_model: creds.model,
        attempt_logs: attemptLogs
      };
    } catch (_) {
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (toolExecutions.length > 0) {
    const hasDenied = toolExecutions.some((t) => t.rbac_denied);
    return {
      ok: true,
      reply_text: summarizeToolExecutions(toolExecutions, actor),
      tool_executions: toolExecutions,
      rbac_denied: hasDenied,
      engine_source: `${creds.provider}_tool_calling`,
      llm_model: creds.model,
      attempt_logs: attemptLogs
    };
  }

  return { ok: false, attempt_logs: attemptLogs };
}

/**
 * Ejecuta un turno conversacional de Pathcom usando LLM Tool Calling multi-turno o motor determinista local.
 */
export async function runPathcomAgentTurn({
  message,
  actor,
  repo,
  featureFlags = DEFAULT_PATHCOM_MODULE_FLAGS,
  clientTimezone = 'America/Lima',
  history = []
}) {
  const cleanMsg = String(message || '').trim();
  const providerChain = getAiProviderChain();
  const allAttemptLogs = [];

  for (const creds of providerChain) {
    const llmResult =
      creds.provider === 'gemini'
        ? await runGeminiToolTurn({
            message: cleanMsg,
            actor,
            repo,
            featureFlags,
            clientTimezone,
            history,
            creds
          })
        : await runOpenAiCompatibleToolTurn({
            message: cleanMsg,
            actor,
            repo,
            featureFlags,
            clientTimezone,
            history,
            creds
          });

    if (Array.isArray(llmResult.attempt_logs)) {
      allAttemptLogs.push(...llmResult.attempt_logs);
    }
    if (llmResult.ok) {
      return { ...llmResult, attempt_logs: allAttemptLogs };
    }
  }

  // Respaldo determinista confiable con el mismo enforcement RBAC y formato detallado
  const intent = parseDeterministicIntent(cleanMsg, clientTimezone, actor);
  const toolExecutions = [];
  if (intent) {
    const execResult = await executePathcomTool({
      actor,
      toolName: intent.toolName,
      operation: intent.operation,
      args: intent.args,
      repo,
      featureFlags
    });
    toolExecutions.push(execResult);
  }

  const hasDenied = toolExecutions.some((t) => t.rbac_denied);
  return {
    ok: true,
    reply_text: summarizeToolExecutions(toolExecutions, actor),
    tool_executions: toolExecutions,
    rbac_denied: hasDenied,
    engine_source: 'deterministic_tool_router',
    llm_model: null,
    attempt_logs: allAttemptLogs
  };
}
