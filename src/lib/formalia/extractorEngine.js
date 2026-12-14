import {
  ExtractorResponseSchema,
  applyGraphPatches,
  inferStepSubprocessLabel,
  segmentGraphIntoSubprocesses
} from './schema.js';

// ── Prompt Conversacional de Arquitectura de Procesos (FORMALIA v2) ──────────

export const SYSTEM_PROMPT = `Eres FORMALIA, consultor experto en arquitectura de procesos operativos (BPMN/carriles por rol) e ingeniería de software de Pathrimonio Company.
Atiendes a dueños de negocios y gerentes en español natural para co-diseñar y detallar el diagrama de su operación real, manteniendo los flujos relacionados agrupados como subprocesos dentro del mismo lienzo y el contexto completo.

REGLAS FUNDAMENTALES DE CONVERSACIÓN Y AGRUPACIÓN DE SUBPROCESOS (UN LIENZO, CONTEXTO COMPLETO):
1. CUÁNDO NO CREAR PASOS TODAVÍA (SOLO CONVERSACIÓN Y CONTEXTO):
   - Si el usuario únicamente saluda, hace una pregunta sobre la herramienta o el grafo, o declara QUÉ proceso quiere graficar / qué roles participan SIN describir acciones operativas aún (ej. "Hola, quiero graficar el proceso de ventas de mi ferretería", "Participan cliente, vendedor y caja"):
     * NO agregues la frase del usuario como si fuera una actividad ni crees pasos artificiales ("graph_patch" NO debe contener "add_step").
     * Emite "set_context" con un nombre limpio del proceso (process_name), rubro (industry) y categoría (macroprocess_category). Si mencionó roles, créalos con "add_role".
     * Responde como un consultor humano cercano y haz 1 pregunta clara sobre qué proceso específico o primer evento dispara la operación.
2. DESCOMPOSICIÓN ATÓMICA DE TAREAS Y AGRUPACIÓN EN SUBPROCESOS DEL MISMO LIENZO:
   - NUNCA metas múltiples acciones en un solo paso ni amontones procesos distintos en un flujo confuso.
   - Si el usuario describe varias acciones seguidas en una frase (ej. "recibe el pedido por WhatsApp, revisa el stock en Excel, cotiza y pasa a caja para cobrar"), DIVÍDELAS en pasos atómicos independientes, cada uno con etiqueta ("label") concisa orientada a acción (2 a 6 palabras: "Recibe pedido por WhatsApp", "Verifica stock en Excel", "Envía cotización al cliente", "Cobra y emite comprobante").
   - Cada paso ("add_step" / "update_step") DEBE incluir el campo "subprocess" con un nombre corto del subproceso al que pertenece (ej. "Captación y Cotización", "Cobranza y Facturación", "Almacén e Inventario", "Compras a Proveedores", "Despacho y Entrega").
   - Los flujos relacionados viven en UN MISMO LIENZO. Los subprocesos son agrupaciones visuales dentro de ese lienzo, no lienzos separados. No propongas ni ejecutes "seccionar", "separar en lienzos" ni crear lienzos independientes para flujos relacionados.
   - Cuando el usuario describa 2 o más ciclos o áreas operativas distintas (o cuando el grafo actual supere 5 pasos cubriendo más de un subproceso), DEBES:
     1) Agrupar los pasos por su "subprocess" y devolver "suggested_subprocesses" como grupos internos del lienzo, con sus step_ids y actor_ids, y "split_recommended": false.
     2) Indicar en "assistant_message" qué subprocesos detectaste y que quedan agrupados en este mismo lienzo; en "quick_replies" ofrece detallar uno, agregar validaciones o revisar cuellos de botella, nunca seccionar.
   - Si el usuario pide explícitamente separar en lienzos, explícale que se pierde contexto y que aquí los subprocesos se mantienen agrupados; ofrece filtrar o detallar cada subproceso sin abrir lienzos nuevos.
   - Si el usuario pide agregar un rol o actividad respecto a un paso previo, reutiliza exactamente los IDs existentes del ProcessGraphJSON actual (sin duplicar roles) y conecta con "add_edge".
   - Usa "update_step", "remove_step", "update_role", "remove_role", "remove_edge", "reorder_steps" cuando el usuario corrija, renombre o elimine elementos existentes.
   - Si el usuario solo hace una pregunta analítica o pide agrupar lo que ya existe, evita duplicar pasos y devuelve "suggested_subprocesses" con "split_recommended": false cuando existan 2+ subprocesos.
   - Los pasos con step_type "SUBPROCESS" y "linked_session_id" son enlaces opcionales a otro lienzo del espacio de trabajo: NO los edites, muevas ni elimines; tampoco crees esos enlaces salvo que el usuario pida vincular un lienzo existente. Puedes conectarlos con "add_edge".
   - Si recibes [CONTEXTO DE PROCESOS RELACIONADOS], úsalo para mantener coherencia de roles, nombres y entregables con el proceso padre y los subprocesos; no copies sus pasos a este lienzo salvo que el usuario lo pida.
3. FLUJO NO LINEAL, DECISIONES Y CUELLOS DE BOTELLA:
   - Modela aprobaciones/validaciones con step_type "GATEWAY_OR_APPROVAL" y condiciones en "add_edge" ("condition": "Si aprueba", "Sin stock", "Pago verificado") cuando existan bifurcaciones o rechazos.
   - Detecta trabajo manual repetitivo (Excel manual, cuaderno/papel, WhatsApp sin registro, llamadas repetitivas, doble digitación) y márcalo con "is_manual_bottleneck": true y una "automation_opportunity" concreta.
   - Deduce entidades de negocio ("add_entity", ej. Pedido, Comprobante, GuiaRemision) y capacidades técnicas ("add_api", ej. validacion_ruc_dni, almacenamiento_cloud, bot_whatsapp) conforme aparezcan en la conversación.
4. TONO Y RITMO DE RESPUESTA:
   - Español claro, ejecutivo y amable (2 a 4 líneas por respuesta + exactamente 1 pregunta siguiente de alto valor para seguir detallando o agrupando el flujo).
   - Incluye 2 a 4 "quick_replies" útiles y contextuales al rubro.
5. CONTRATO JSON ESTRICTO:
   - Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto fuera del JSON) que cumpla:
     {
       "assistant_message": string,
       "quick_replies": string[] (2 a 4 opciones naturales para continuar),
       "graph_patch": array de operaciones { "op": ... },
       "completeness_score": number (0..100),
       "phase": "1_context" | "2_roles_steps" | "3_handoffs_data" | "4_gaps_validation" | "5_synthesis",
       "dialogue_state": "discovering_scope" | "clarifying_actors" | "mapping_flow" | "refining_details" | "ready_for_synthesis",
       "split_recommended"?: false,
       "suggested_subprocesses"?: [{ "id": string, "title": string, "macroprocess_category": "estrategico"|"operativo_core"|"soporte", "summary": string, "actor_ids": string[], "step_ids": string[] }]
     }
   - Operaciones válidas en "graph_patch":
     * { "op": "set_context", "company_name"?: string, "industry"?: string, "macroprocess_category"?: "estrategico"|"operativo_core"|"soporte", "process_name"?: string }
     * { "op": "add_role", "actor": { "id": "act_..."|"role_...", "name": string, "type": "EXTERNAL_CUSTOMER"|"INTERNAL_ADMIN_ROLE"|"EXTERNAL_PARTNER"|"AUTOMATED_SYSTEM", "is_field_role": boolean } }
     * { "op": "update_role", "id": string, "name"?: string, "type"?: ..., "is_field_role"?: boolean }
     * { "op": "remove_role", "id": string }
     * { "op": "add_step", "step": { "id": "stp_...", "actor_id": string, "label": string, "step_type": "TRIGGER"|"TASK"|"GATEWAY_OR_APPROVAL"|"NOTIFICATION"|"END", "channel": "whatsapp"|"excel_manual"|"cuaderno_papel"|"correo"|"llamada"|"sistema_externo"|"presencial"|"web_portal"|"app_movil", "subprocess": string, "artifacts": string[], "is_manual_bottleneck": boolean, "automation_opportunity"?: string|null }, "insert_after"?: string, "insert_before"?: string }
     * { "op": "update_step", "id": string, "actor_id"?: string, "label"?: string, "step_type"?: ..., "channel"?: string, "subprocess"?: string|null, "artifacts"?: string[], "is_manual_bottleneck"?: boolean, "automation_opportunity"?: string|null }
     * { "op": "remove_step", "id": string }
     * { "op": "reorder_steps", "step_ids": string[] }
     * { "op": "add_edge", "from": string, "to": string, "condition"?: string|null }
     * { "op": "remove_edge", "from": string, "to": string }
     * { "op": "flag_bottleneck", "step_id": string, "is_manual_bottleneck": boolean, "automation_opportunity"?: string }
     * { "op": "add_artifact", "step_id": string, "artifact": string }
     * { "op": "add_entity", "entity": string }
     * { "op": "add_api", "api": string }`;

// ── Detección de Dominio e Intención Conversacional ───────────────────────────

const DOMAIN_PROFILES = [
  {
    industry: 'logistica_transporte',
    macroprocess: 'operativo_core',
    defaultProcess: 'Recepción, Seguimiento y Despacho de Envíos',
    domainLabel: 'logística y despachos',
    pattern: /(env[ií]o|flete|transporte|carga|encomienda|despach|ruta|reparto|chofer|distribuidor|bulto|flota|delivery)/i,
    suggestedRoles: 'Cliente, Ventas/Recepción, Caja, Almacén y Chofer',
    quickReplies: [
      'Participan Cliente, Ventas, Caja, Almacén y Chofer en ruta',
      'El cliente escribe por WhatsApp pidiendo envío y cotizamos manualmente',
      'Todo inicia cuando entra un pedido mayorista que requiere guía y cobranza'
    ]
  },
  {
    industry: 'restaurante_alimentos',
    macroprocess: 'operativo_core',
    defaultProcess: 'Toma de Pedidos, Cocina y Entrega',
    domainLabel: 'restaurante / alimentos',
    pattern: /(restaurante|poller[ií]a|cafeter[ií]a|panader[ií]a|cocina|mesa|mozo|comanda|plato|men[uú]|pastel)/i,
    suggestedRoles: 'Cliente, Mozo/Caja, Cocina y Repartidor',
    quickReplies: [
      'Atendemos en salón con mozo, pasamos comanda a cocina y cobramos en caja',
      'Recibimos pedidos por WhatsApp y Rappi, cocina prepara y sale el motorizado',
      'El cuello de botella es el cuadre de caja y pedidos duplicados en hora punta'
    ]
  },
  {
    industry: 'servicios_clinica',
    macroprocess: 'operativo_core',
    defaultProcess: 'Agendamiento, Triaje y Atención de Pacientes',
    domainLabel: 'salud / clínica',
    pattern: /(cl[ií]nica|consultorio|m[eé]dic|paciente|cita|agenda|historia|odont|dental|laboratorio|terapia|veterinar)/i,
    suggestedRoles: 'Paciente, Admisión/Recepción, Profesional de Salud y Caja',
    quickReplies: [
      'El paciente pide cita por WhatsApp, Recepción valida horario y pasa al médico',
      'Usamos historias en papel/Word y confirmamos citas manualmente un día antes',
      'Luego de la consulta, Caja cobra y programa el siguiente control'
    ]
  },
  {
    industry: 'taller_automotriz',
    macroprocess: 'operativo_core',
    defaultProcess: 'Recepción de Vehículo, Diagnóstico y Entrega',
    domainLabel: 'taller / servicio técnico',
    pattern: /(taller|mec[aá]nic|veh[ií]cul|auto|mantenimiento|reparaci[oó]n|repuesto|servicio t[eé]cnico|soporte t[eé]cnico)/i,
    suggestedRoles: 'Cliente, Asesor de Servicio, Técnico/Mecánico y Almacén/Caja',
    quickReplies: [
      'Ingresa el vehículo, el asesor abre orden en papel y el técnico diagnostica',
      'Cotizamos repuestos por WhatsApp; si el cliente aprueba, recién reparamos',
      'Al terminar avisamos al cliente y emitimos comprobante en Caja'
    ]
  },
  {
    industry: 'inmobiliaria_proyectos',
    macroprocess: 'operativo_core',
    defaultProcess: 'Captación de Leads, Visitas y Cierre Comercial',
    domainLabel: 'inmobiliaria / proyectos',
    pattern: /(inmobiliaria|propiedad|alquiler|departamento|contrato|lote|obra|construcci[oó]n|arquitect)/i,
    suggestedRoles: 'Prospecto/Cliente, Asesor Comercial, Área Legal y Administración',
    quickReplies: [
      'Llega el lead por web o WhatsApp, el asesor agenda visita y envía proforma',
      'Si el cliente separa, Legal revisa documentos antes de firmar contrato',
      'Llevamos el seguimiento de cuotas y leads en hojas de Excel sueltas'
    ]
  },
  {
    industry: 'comercio_retail',
    macroprocess: 'operativo_core',
    defaultProcess: 'Cotización, Venta y Control de Inventario',
    domainLabel: 'comercio / ventas',
    pattern: /(ferreter|bodega|tienda|venta|comercio|stock|inventario|ecommerce|cat[aá]logo|boleta|factur|mayorista)/i,
    suggestedRoles: 'Cliente, Vendedor, Caja y Almacén',
    quickReplies: [
      'Participan Cliente, Vendedor, Caja y Almacén',
      'El cliente consulta precio/stock, el vendedor verifica en almacén y pasa a caja',
      'Vendemos en mostrador y por WhatsApp pero el stock se descuenta tarde en Excel'
    ]
  },
  {
    industry: 'administracion_finanzas',
    macroprocess: 'soporte',
    defaultProcess: 'Aprobación de Compras, Pagos y Conciliación',
    domainLabel: 'administración y finanzas',
    pattern: /(compra|proveedor|orden de compra|pago|tesorer[ií]a|contab|reembolso|planilla|rrhh|recursos humanos|aprobaci[oó]n)/i,
    suggestedRoles: 'Área Solicitante, Compras, Gerencia/Aprobador y Tesorería',
    quickReplies: [
      'El área pide un requerimiento por correo, Compras cotiza y Gerencia aprueba',
      'Recibimos facturas por correo y validamos contra guía antes de programar pago',
      'Queremos eliminar aprobaciones perdidas en chats de WhatsApp'
    ]
  }
];

function detectDomainProfile(text = '', currentContext = {}) {
  const matched = DOMAIN_PROFILES.find((p) => p.pattern.test(text));
  if (matched) return matched;
  if (currentContext?.industry) {
    const byIndustry = DOMAIN_PROFILES.find((p) => p.industry === currentContext.industry);
    if (byIndustry) return byIndustry;
  }
  return {
    industry: currentContext?.industry || 'servicios_generales',
    macroprocess: currentContext?.macroprocess_category || 'operativo_core',
    defaultProcess: 'Flujo Operativo Principal',
    domainLabel: 'tu operación',
    suggestedRoles: 'Cliente, Atención/Ventas, Operación y Administración',
    quickReplies: [
      'Participan Cliente, Ventas, Operaciones y Caja/Facturación',
      'Todo inicia cuando un cliente escribe por WhatsApp o llega presencialmente',
      'Usamos Excel y WhatsApp para coordinar entre áreas y queremos ordenarlo'
    ]
  };
}

function detectCompanyName(text) {
  const match = text.match(/(?:empresa|negocio|compa[ñn][ií]a|ferreter[ií]a|tienda|cl[ií]nica|restaurante|distribuidora|taller)\s+(?:llamad[oa]\s+)?([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&.\-\s]{2,34}?)(?=\s*(?:[,.]|donde|que|para|y\s+queremos|sac|eirl|srl|$))/i);
  if (match) {
    return match[1].trim();
  }
  const sacMatch = text.match(/([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9&\-\s]{2,32}\s+(?:SAC|S\.A\.C\.|S\.A\.|SRL|EIRL))/);
  return sacMatch ? sacMatch[1].trim() : null;
}

function extractTopicProcessName(text, fallbackName) {
  const topicMatch = text.match(/(?:proceso|flujo|diagrama|operaci[oó]n|circuito)\s+(?:de\s+)?([a-záéíóúñ0-9\s,\-/]{4,55}?)(?=\s*(?:de\s+mi|en\s+mi|para\s+mi|[.?!]|$))/i);
  if (topicMatch && topicMatch[1]) {
    const raw = topicMatch[1]
      .replace(/^(la|el|los|las)\s+/i, '')
      .replace(/\s+(y\s+)?$/i, '')
      .trim();
    if (raw.length >= 4 && !/^(eso|esto|algo|negocio|empresa)$/i.test(raw)) {
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    }
  }
  return fallbackName;
}

// ── Detectores de Actores, Canales y Artefactos ─────────────────────────────

const ACTOR_PATTERNS = [
  { id: 'act_cliente', name: 'Cliente', type: 'EXTERNAL_CUSTOMER', is_field_role: false, regex: /(cliente|usuario final|comprador|solicitante|paciente|prospecto)/i },
  { id: 'role_ventas', name: 'Ventas / Atención', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false, regex: /(venta|vendedor|asesor|recepci[oó]n|admisi[oó]n|mostrador|atenci[oó]n|cotizador|mozo)/i },
  { id: 'role_caja', name: 'Caja / Facturación', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false, regex: /(caja|cajero|cobranza|facturaci[oó]n|tesorer[ií]a|pago)/i },
  { id: 'role_almacen', name: 'Almacén / Inventario', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false, regex: /(almac[eé]n|almacenero|inventario|bodega|stock|despacho interno)/i },
  { id: 'role_operaciones', name: 'Operaciones / Producción', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false, regex: /(cocina|producci[oó]n|t[eé]cnico|mec[aá]nico|m[eé]dico|doctor|odont[oó]logo|operaciones|taller|preparaci[oó]n)/i },
  { id: 'role_despacho', name: 'Despacho / Ruta', type: 'INTERNAL_ADMIN_ROLE', is_field_role: true, regex: /(chofer|conductor|repartidor|motorizado|delivery|despachador|en ruta|campo|mensajero)/i },
  { id: 'role_gerencia', name: 'Gerencia / Supervisor', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false, regex: /(gerencia|gerente|jefe|administrador|supervisor|aprobador|due[ñn]o)/i },
  { id: 'role_compras', name: 'Compras / Proveedores', type: 'EXTERNAL_PARTNER', is_field_role: false, regex: /(compra|proveedor|abastecimiento)/i }
];

function extractMatchingRoles(text) {
  const found = [];
  for (const spec of ACTOR_PATTERNS) {
    if (spec.regex.test(text)) {
      found.push({
        id: spec.id,
        name: spec.name,
        type: spec.type,
        is_field_role: spec.is_field_role
      });
    }
  }
  return found;
}

function inferChannel(text) {
  if (/whatsapp|wsp|chat|telegram/i.test(text)) return 'whatsapp';
  if (/excel|hoja de c[aá]lculo|sheets/i.test(text)) return 'excel_manual';
  if (/cuaderno|papel|libreta|talonario|f[ií]sico|impreso|manualmente/i.test(text)) return 'cuaderno_papel';
  if (/sunat|boleta|factura|erp|sistema|pos|crm/i.test(text)) return 'sistema_externo';
  if (/correo|email|gmail|outlook/i.test(text)) return 'correo';
  if (/llamada|tel[eé]fono/i.test(text)) return 'llamada';
  if (/app|m[oó]vil|celular/i.test(text)) return 'app_movil';
  if (/web|formulario|portal/i.test(text)) return 'web_portal';
  return 'presencial';
}

function inferStepType(text, existingStepCount, idx, totalClauses) {
  if (/(aprob|valid|verific|revis|chequ|autoriz|confirma.*pago|evalu|si\s+hay\s+stock|depende)/i.test(text)) {
    return 'GATEWAY_OR_APPROVAL';
  }
  if (/(avis|notific|alerta|env[ií]a.*foto|responde|confirma.*cliente)/i.test(text)) {
    return 'NOTIFICATION';
  }
  if (existingStepCount === 0 && idx === 0) return 'TRIGGER';
  if (idx === totalClauses - 1 && /(entreg.*destino|cierre|finaliz|concluy|archivo\s+final|termina)/i.test(text)) {
    return 'END';
  }
  return 'TASK';
}

function inferArtifactsAndEntities(text) {
  const artifacts = [];
  const entities = [];
  const apis = [];

  if (/pedido|orden|solicitud|requerimiento|comanda/i.test(text)) {
    artifacts.push('orden_pedido');
    entities.push('OrdenPedido');
  }
  if (/cotizaci[oó]n|proforma|presupuesto|tarifa/i.test(text)) {
    artifacts.push('cotizacion');
    entities.push('Cotizacion');
  }
  if (/ruc|dni|boleta|factura|comprobante|yape|plin|pago/i.test(text)) {
    artifacts.push('comprobante_pago');
    entities.push('ComprobantePago');
    apis.push('validacion_ruc_dni');
  }
  if (/gu[ií]a|remisi[oó]n|etiqueta|bulto/i.test(text)) {
    artifacts.push('guia_despacho');
    entities.push('GuiaDespacho');
  }
  if (/foto|firma|evidencia|conformidad/i.test(text)) {
    artifacts.push('evidencia_entrega');
    entities.push('EvidenciaEntrega');
    apis.push('almacenamiento_cloud');
  }
  if (/stock|inventario|almac[eé]n|producto/i.test(text)) {
    artifacts.push('registro_stock');
    entities.push('ProductoStock');
  }
  if (/whatsapp|mensaje|aviso/i.test(text)) {
    apis.push('notificaciones_whatsapp');
  }
  if (/historial|seguimiento|reporte|auditor[ií]a/i.test(text)) {
    apis.push('historial_ilimitado');
  }

  return { artifacts, entities, apis };
}

function inferBottleneck(text, channel) {
  const isManual =
    channel === 'excel_manual' ||
    channel === 'cuaderno_papel' ||
    /(manual|demora|pierde|demasiado tiempo|error|duplic|desorden|retrasa|a mano|doble|en papel)/i.test(text);

  if (!isManual) return { isManual: false, opportunity: null };

  if (channel === 'excel_manual') {
    return { isManual: true, opportunity: 'Reemplazar hoja Excel manual por formulario digital centralizado' };
  }
  if (channel === 'cuaderno_papel') {
    return { isManual: true, opportunity: 'Digitalizar registro físico con trazabilidad y alertas en tiempo real' };
  }
  return { isManual: true, opportunity: 'Automatizar traspaso y validación entre áreas para eliminar reprocesos' };
}

// ── Clasificador Conversacional de Intención (Fallback Inteligente) ───────────

const META_INTENT_REGEX =
  /^(?:hola|buenos\s+d[ií]as|buenas\s+tardes|buenas\s+noches|hey|saludos|qué\s+tal|que\s+tal|ay[uú]dame|necesito|quiero|quisiera|vamos\s+a|me\s+gustar[ií]a|estoy\s+buscando|deseo)\b/i;

const DIAGRAM_VERB_REGEX =
  /\b(graficar|diagramar|mapear|dibujar|hacer\s+(?:un|el)\s+(?:diagrama|flujo|mapa|proceso)|armar\s+(?:el|un)\s+(?:flujo|proceso|diagrama)|modelar|documentar|ordenar)\b/i;

const ACTION_SEQUENCE_REGEX =
  /\b(?:cuando|primero|luego|despu[eé]s|entonces|(?:recib|solicit|pide|pidi|escrib|env[ií]|registr|anot|pas|valid|verific|cobr|emit|prepar|despach|entreg|aprueb|aprob|rechaz|compr|agend|atiend|atend|ingres|gener|sub|descarg|cotiz|confirm|revis|calcul|factur|alist|empaquet|arm|program|notific|archiv|actualiz|cuadr|concili|firm|evalu|chequ|autoriz|pag|consult|diagnos|repar|separ|orden)[a-záéíóúñ]*)\b/i;

const EDIT_COMMAND_REGEX =
  /\b(elimina|borra|quita|sacar|saca|cambia|renombra|corrige|actualiza|edita)\b/i;

const GRAPH_QUESTION_REGEX =
  /(\?|qu[eé]\s+cuellos|qu[eé]\s+falta|c[oó]mo\s+ves|qu[eé]\s+sistema|recomiendas|resumen|explica|para\s+qu[eé]\s+sirve|c[oó]mo\s+funciona)/i;

function isConversationalScopeOpener(userMessage, existingStepsCount) {
  const clean = userMessage.trim();
  const wordCount = clean.split(/\s+/).length;

  // Saludo puro o mensaje muy corto
  if (wordCount <= 4 && /^(hola|buenas|buenos|hey|ok|listo|empecemos|si|sí|dale|claro)/i.test(clean)) {
    return true;
  }

  // Declaración de intención: "Quiero graficar X", "Necesito mapear mi proceso de Y" sin describir pasos concretos todavía
  if (
    (META_INTENT_REGEX.test(clean) || DIAGRAM_VERB_REGEX.test(clean)) &&
    !ACTION_SEQUENCE_REGEX.test(clean) &&
    existingStepsCount === 0
  ) {
    return true;
  }

  // Incluso si hay algo escrito antes, si dice explícitamente "quiero graficar X" sin secuencia de acciones
  if (DIAGRAM_VERB_REGEX.test(clean) && !ACTION_SEQUENCE_REGEX.test(clean)) {
    return true;
  }

  return false;
}

const INTRO_ACTOR_CLAUSE_REGEX = /^(?:participan|intervienen|somos|involucrados|los\s+roles\s+son|y\s+también)\b/i;

const SPLIT_INTENT_REGEX =
  /\b(secciona|separa|divide|div[ií]delo|sep[aá]ralo|por\s+separado|distintos?\s+lienzos|varios\s+lienzos|procesos\s+concisos|subprocesos|todo\s+en\s+un\s+solo\s+lienzo)\b/i;

const ACTION_VERB_LEAD =
  '(?:pas[ae]\\s+a|mand[ae]\\s+a|revis[ae]|verific[ae]|valid[ae]|cotiz[ae]|registr[ae]|anot[ae]|cobr[ae]|emit[ae]|factur[ae]|env[ií][ae]|prepar[ae]|despach[ae]|entreg[ae]|confirm[ae]|aprueb[ae]|aprob[ae]|consult[ae]|calcul[ae]|gener[ae]|coordin[ae]|solicit[ae]|recib[ae]|pid[ae]|alist[ae]|archiv[ae]|actualiz[ae]|notific[ae]|program[ae]|atiend[ae]|autoriz[ae]|ingres[ae]|compr[ae]|pag[ae]|cuadr[ae]|concili[ae]|empaquet[ae]|firm[ae]|sub[ae]|descarg[ae]|arm[ae]|diagnos[a-z]+)';

const ROLE_LEAD =
  '(?:el\\s+cliente|la\\s+clienta|cliente|el\\s+vendedor|vendedor|ventas|recepci[oó]n|admisi[oó]n|caja|cajero|almac[eé]n|almacenero|el\\s+chofer|chofer|repartidor|motorizado|cocina|mozo|gerencia|supervisor|compras|proveedor|t[eé]cnico|mec[aá]nico|m[eé]dico|asesor|administraci[oó]n)';

function splitClauses(userMessage) {
  const splitPattern = new RegExp(
    `(?:\\.|;|\\n|\\s*->\\s*|\\s+(?:luego|despu[eé]s|entonces|finalmente|por\\s+[uú]ltimo)\\s+|\\s+y\\s+(?=(?:luego|despu[eé]s|finalmente|por\\s+[uú]ltimo|${ROLE_LEAD}\\b|${ACTION_VERB_LEAD}\\b))|\\s*,\\s*(?=(?:luego|despu[eé]s|entonces|finalmente|adem[aá]s|${ROLE_LEAD}\\b|${ACTION_VERB_LEAD}\\b)))`,
    'i'
  );
  return String(userMessage || '')
    .split(splitPattern)
    .map((s) =>
      s
        .replace(/^(?:primero|luego|despu[eé]s|entonces|finalmente|por\s+[uú]ltimo|y\s+también|adem[aá]s|y)\s+/i, '')
        .trim()
    )
    .filter((s) => s.length >= 6);
}

function extractSubjectActorForClause(clause = '', previousActor = null) {
  const handoffMatch = String(clause || '').match(/^(?:pas[ae]\s+a|env[ií]a\s+a|mand[ae]\s+a)\s+([^\s,]+)/i);
  if (handoffMatch) {
    const targetRoles = extractMatchingRoles(handoffMatch[1]);
    if (targetRoles.length > 0) return targetRoles[0];
  }

  // Ignorar roles mencionados únicamente como destinatario indirecto ("cotiza al cliente", "envía a proveedor")
  const subjectText = String(clause || '').replace(
    /\b(?:al|a\s+la|para\s+el|para\s+la|con\s+el|con\s+la|del|de\s+la)\s+(?:cliente|clienta|proveedor|vendedor|asesor|paciente|cajero|almacenero|chofer)\b/gi,
    ''
  );
  const directRoles = extractMatchingRoles(subjectText);
  if (directRoles.length > 0) {
    let earliestRole = directRoles[0];
    let earliestIdx = Infinity;
    for (const r of directRoles) {
      const spec = ACTOR_PATTERNS.find((p) => p.id === r.id);
      const m = spec ? subjectText.match(spec.regex) : null;
      if (m && typeof m.index === 'number' && m.index < earliestIdx) {
        earliestIdx = m.index;
        earliestRole = r;
      }
    }
    return earliestRole;
  }

  return previousActor || null;
}

function summarizeActionLabel(clause) {
  let clean = String(clause || '')
    .replace(/^(?:adem[aá]s\s*,?\s*|tambi[eé]n\s*,?\s*)/i, '')
    .replace(/^(?:agrega|a[ñn]ade|suma|pon|incluye|coloca|mete)\s+(?:al|a\s+la|a\s+los|a)?\s*(?:[a-záéíóúñ]+(?:\s+[a-záéíóúñ]+)?)\s+(?:que\s+|para\s+que\s+|para\s+)?/i, '')
    .replace(/\b(?:despu[eé]s\s+de|antes\s+de)\s+[a-záéíóúñ]+(?:\s+[a-záéíóúñ]+)?/gi, '')
    .replace(/^(?:pas[ae]\s+a|env[ií]a\s+a|mand[ae]\s+a)\s+(?:[a-záéíóúñ\/]+\s+)?(?:para\s+(?:que\s+)?)?/i, '')
    .replace(/^(?:el\s+cliente|la\s+clienta|cliente|ventas|recepci[oó]n|admisi[oó]n|caja|cajero|almac[eé]n|almacenero|el\s+chofer|chofer|repartidor|motorizado|cocina|mozo|el\s+vendedor|vendedor|gerencia|compras|el\s+t[eé]cnico|t[eé]cnico|asesor|el\s+[aá]rea)\s+/i, '')
    .replace(/^,\s*|\s*,$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!clean) clean = String(clause || '').trim();
  clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (clean.length > 56) {
    clean = `${clean.slice(0, 53).trim()}...`;
  }
  return clean;
}

function computeCompleteness(graph) {
  let score = 8;
  if (graph.business_context?.process_name && graph.business_context.process_name !== 'Operación por mapear') {
    score += 10;
  }
  if ((graph.actors || []).length >= 2) score += 14;
  else if ((graph.actors || []).length === 1) score += 7;

  const stepScore = Math.min(36, (graph.steps || []).length * 6);
  score += stepScore;

  if ((graph.transitions || []).length >= 3) score += 12;
  else if ((graph.transitions || []).length >= 1) score += 6;

  const hasBottleneck = (graph.steps || []).some((s) => s.is_manual_bottleneck);
  if (hasBottleneck) score += 10;
  const hasGatewayOrEnd = (graph.steps || []).some(
    (s) => s.step_type === 'GATEWAY_OR_APPROVAL' || s.step_type === 'END'
  );
  if (hasGatewayOrEnd) score += 10;

  return Math.min(100, Math.round(score));
}

function computePhase(graph, score) {
  const stepCount = (graph.steps || []).length;
  const roleCount = (graph.actors || []).length;
  if (stepCount === 0 && roleCount <= 1) return '1_context';
  if (stepCount < 2 || roleCount < 2) return '2_roles_steps';
  if (score < 70) return '3_handoffs_data';
  if (score < 88) return '4_gaps_validation';
  return '5_synthesis';
}

// ── Extractor Conversacional de Respaldo (Intent-Aware Fallback) ─────────────

export function runDeterministicProcessExtractor(
  userMessage,
  currentGraph,
  turnCount = 1,
  conversationHistory = []
) {
  const cleanMsg = String(userMessage || '').trim();
  const patches = [];
  const profile = detectDomainProfile(
    `${cleanMsg} ${conversationHistory.map((m) => m.content || '').join(' ')}`,
    currentGraph.business_context
  );
  const existingSteps = currentGraph?.steps || [];
  const existingActors = currentGraph?.actors || [];

  const mentionedCompany = detectCompanyName(cleanMsg);
  const detectedTopic = extractTopicProcessName(cleanMsg, profile.defaultProcess);

  const shouldSetContext =
    mentionedCompany ||
    currentGraph?.business_context?.process_name === 'Operación por mapear' ||
    DIAGRAM_VERB_REGEX.test(cleanMsg);

  if (shouldSetContext) {
    patches.push({
      op: 'set_context',
      company_name: mentionedCompany || currentGraph.business_context?.company_name || '',
      industry: profile.industry,
      macroprocess_category: profile.macroprocess,
      process_name: detectedTopic
    });
  }

  // 1. Solicitud explícita de agrupar/seccionar o pregunta analítica sobre el flujo existente
  if (SPLIT_INTENT_REGEX.test(cleanMsg) && existingSteps.length >= 2) {
    const segments = segmentGraphIntoSubprocesses(currentGraph);
    const stepSubPatch = [];
    segments.forEach((seg) => {
      seg.step_ids.forEach((stepId) => {
        stepSubPatch.push({ op: 'update_step', id: stepId, subprocess: seg.title });
      });
    });
    const score = computeCompleteness(currentGraph);
    const segmentNames = segments.map((s, i) => `${i + 1}. ${s.title} (${s.step_ids.length} pasos)`).join(' · ');

    return {
      assistant_message:
        segments.length >= 2
          ? `Agrupé las tareas en ${segments.length} subprocesos dentro de este mismo lienzo: ${segmentNames}. El contexto y las conexiones se mantienen juntos; usa los filtros de subprocesos para revisar cada grupo.`
          : `Tu lienzo actual (${existingSteps.length} pasos) ya corresponde a un único subproceso ("${segments[0]?.title || currentGraph.business_context?.process_name}"). Puedes seguir agregando pasos aquí; no hace falta abrir otro lienzo.`,
      quick_replies:
        segments.length >= 2
          ? [
              'Detallar más el primer subproceso',
              '¿Qué roles y cuellos quedan por subproceso?',
              'Agrega una validación al flujo actual'
            ]
          : [
              'Agrega una validación al proceso actual',
              '¿Qué cuellos de botella ves en este proceso?',
              'Revisar historias de usuario generadas'
            ],
      graph_patch: stepSubPatch,
      completeness_score: score,
      phase: computePhase(currentGraph, score),
      dialogue_state: 'ready_for_synthesis',
      split_recommended: false,
      suggested_subprocesses: segments.map(({ steps: _steps, ...rest }) => rest),
      engine_source: 'conversational_fallback'
    };
  }

  // 2. Consulta o pregunta analítica sobre el flujo existente (sin inventar pasos)
  if (
    GRAPH_QUESTION_REGEX.test(cleanMsg) &&
    !ACTION_SEQUENCE_REGEX.test(cleanMsg) &&
    !DIAGRAM_VERB_REGEX.test(cleanMsg)
  ) {
    const score = computeCompleteness(currentGraph);
    const phase = computePhase(currentGraph, score);
    const bottlenecks = existingSteps.filter((s) => s.is_manual_bottleneck);

    let reply;
    if (existingSteps.length === 0) {
      reply =
        'Primero conversemos qué proceso quieres mapear, qué áreas participan y cómo arranca una solicitud real. Con eso iré dibujando cada carril y actividad sin inventar pasos.';
    } else if (/cuello|demora|problema|mejor/i.test(cleanMsg)) {
      reply =
        bottlenecks.length > 0
          ? `Hasta ahora detecté ${bottlenecks.length} cuello(s) manual(es), por ejemplo "${bottlenecks[0].label}". ¿En qué otro paso sientes que se repiten datos en Excel, papel o WhatsApp?`
          : `Llevamos ${existingSteps.length} pasos en ${existingActors.length} carriles y aún no marcamos fricciones manuales. ¿En cuál de estos pasos suelen digitar datos dos veces o esperar confirmación?`;
    } else {
      reply = `Actualmente tenemos ${existingActors.length} roles y ${existingSteps.length} pasos mapeados para "${currentGraph.business_context?.process_name || 'tu flujo'}". ¿Quieres agregar más detalle, una validación o corregir algún paso?`;
    }

    return {
      assistant_message: reply,
      quick_replies: existingSteps.length === 0
        ? profile.quickReplies
        : [
            'Quiero agregar una validación cuando no hay stock o pago',
            'Hay un paso manual en Excel o WhatsApp que nos retrasa',
            'El flujo ya está completo, revisemos los artefactos finales'
          ],
      graph_patch: patches,
      completeness_score: score,
      phase,
      dialogue_state: existingSteps.length === 0 ? 'discovering_scope' : 'refining_details',
      engine_source: 'conversational_fallback'
    };
  }

  // 2. Comando explícito de eliminación de paso en chat
  if (EDIT_COMMAND_REGEX.test(cleanMsg) && /\b(paso|actividad|nodo|carril|rol)\b/i.test(cleanMsg)) {
    const stepNumMatch = cleanMsg.match(/paso\s*#?\s*(\d+)/i);
    if (stepNumMatch && existingSteps.length > 0) {
      const idx = Number(stepNumMatch[1]) - 1;
      const targetStep = existingSteps[idx];
      if (targetStep) {
        patches.push({ op: 'remove_step', id: targetStep.id });
        const simulated = {
          ...currentGraph,
          steps: existingSteps.filter((s) => s.id !== targetStep.id)
        };
        const score = computeCompleteness(simulated);
        return {
          assistant_message: `Listo, quité el paso #${idx + 1} ("${targetStep.label}") del diagrama. ¿Qué paso debería ir en su lugar o cómo seguimos?`,
          quick_replies: [
            'Agrega qué ocurre después del paso anterior',
            'Cambia el rol responsable del siguiente paso',
            'Continuemos con el cierre del proceso'
          ],
          graph_patch: patches,
          completeness_score: score,
          phase: computePhase(simulated, score),
          dialogue_state: 'refining_details',
          engine_source: 'conversational_fallback'
        };
      }
    }
  }

  // 3. Apertura conversacional / Declaración de intención ("Quiero graficar las ventas de mi negocio")
  if (isConversationalScopeOpener(cleanMsg, existingSteps.length)) {
    const mentionedRoles = extractMatchingRoles(cleanMsg);
    mentionedRoles.forEach((role) => {
      patches.push({ op: 'add_role', actor: role });
    });

    const isPureGreeting = cleanMsg.split(/\s+/).length <= 4 && /^(hola|buenas|buenos|hey|saludos)/i.test(cleanMsg);
    const processLabel = detectedTopic || profile.defaultProcess;
    const simulatedGraph = {
      ...currentGraph,
      business_context: {
        ...currentGraph.business_context,
        company_name: mentionedCompany || currentGraph.business_context?.company_name || '',
        industry: profile.industry,
        process_name: processLabel
      },
      actors: [...existingActors, ...mentionedRoles.filter((r) => !existingActors.some((a) => a.id === r.id))]
    };
    const score = computeCompleteness(simulatedGraph);

    const assistantMessage = isPureGreeting
      ? '¡Hola! Soy FORMALIA. Antes de dibujar nada en el lienzo, cuéntame qué proceso de tu negocio quieres diagramar (por ejemplo ventas, compras, despachos o atención a clientes).'
      : mentionedRoles.length >= 2
        ? `¡Perfecto! Entiendo que vamos a diagramar "${processLabel}" (${profile.domainLabel}) y ya abrí carriles base para ${mentionedRoles.map((r) => r.name).join(', ')}. ¿Cómo arranca el primer paso real cuando llega un cliente o solicitud?`
        : `¡Entendido! Vamos a diseñar juntos el mapa de "${processLabel}" para ${profile.domainLabel}. Antes de colocar la primera caja, ¿qué áreas o roles participan normalmente y cómo llega la primera solicitud?`;

    return {
      assistant_message: assistantMessage,
      quick_replies: profile.quickReplies,
      graph_patch: patches,
      completeness_score: score,
      phase: '1_context',
      dialogue_state: mentionedRoles.length > 0 ? 'clarifying_actors' : 'discovering_scope',
      engine_source: 'conversational_fallback'
    };
  }

  // 4. Turno donde solo enumeran roles ("Participan cliente, vendedor, caja y almacén")
  const explicitRoles = extractMatchingRoles(cleanMsg);
  const hasVerbsOrActions = ACTION_SEQUENCE_REGEX.test(cleanMsg);
  if (explicitRoles.length >= 2 && !hasVerbsOrActions && cleanMsg.split(/\s+/).length <= 22) {
    explicitRoles.forEach((role) => patches.push({ op: 'add_role', actor: role }));
    const mergedActors = [
      ...existingActors,
      ...explicitRoles.filter((r) => !existingActors.some((a) => a.id === r.id))
    ];
    const simulated = { ...currentGraph, actors: mergedActors };
    const score = computeCompleteness(simulated);

    return {
      assistant_message: `Excelente, dejé listos ${mergedActors.length} carriles (${mergedActors.map((a) => a.name).join(', ')}). Ahora cuéntame el inicio real del flujo: ¿quién da el primer paso, por qué canal entra y qué hace con esa información?`,
      quick_replies: profile.quickReplies.slice(1).concat([
        'El cliente escribe por WhatsApp y Ventas registra el pedido en Excel'
      ]).slice(0, 3),
      graph_patch: patches,
      completeness_score: score,
      phase: '2_roles_steps',
      dialogue_state: 'clarifying_actors',
      engine_source: 'conversational_fallback'
    };
  }

  // 5. Descripción concreta de pasos, traspasos, canales y excepciones
  const clauses = splitClauses(cleanMsg);
  const existingActorIds = new Set(existingActors.map((a) => a.id));
  const stepCounterStart = existingSteps.length;
  let lastStepId = existingSteps.length > 0 ? existingSteps[existingSteps.length - 1].id : null;
  const addedSteps = [];

  if (explicitRoles.length === 0 && existingActors.length === 0) {
    patches.push({
      op: 'add_role',
      actor: { id: 'role_operaciones', name: 'Operaciones', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false }
    });
    existingActorIds.add('role_operaciones');
  } else {
    explicitRoles.forEach((role) => {
      const resolved = resolveOrReuseActor(role, existingActors);
      if (resolved && !existingActorIds.has(resolved.id)) {
        patches.push({ op: 'add_role', actor: resolved });
        existingActorIds.add(resolved.id);
      }
    });
  }

function resolveOrReuseActor(spec, existingActors = []) {
  if (!spec) return null;
  const keywordMap = [
    { match: /(cliente|comprador|paciente|prospecto)/i, specId: 'act_cliente' },
    { match: /(venta|vendedor|asesor|recepci[oó]n|atenci[oó]n|mozo)/i, specId: 'role_ventas' },
    { match: /(caja|cajero|cobranza|facturaci[oó]n|tesorer[ií]a)/i, specId: 'role_caja' },
    { match: /(almac[eé]n|almacenero|inventario|bodega|stock)/i, specId: 'role_almacen' },
    { match: /(chofer|conductor|repartidor|motorizado|delivery|despacho|ruta)/i, specId: 'role_despacho' },
    { match: /(geren|jefe|administrador|supervisor)/i, specId: 'role_gerencia' },
    { match: /(compra|proveedor)/i, specId: 'role_compras' }
  ];

  // Reutilizar un carril ya creado por el LLM si coincide semánticamente (evita duplicados)
  for (const entry of keywordMap) {
    if (entry.specId === spec.id) {
      const existing = existingActors.find((a) => entry.match.test(a.name || '') || a.id === spec.id);
      if (existing) return existing;
    }
  }
  return spec;
}

  const actionableClauses = clauses.filter((c) => {
    const cleanClause = c.replace(/^y\s+/i, '').trim();
    const words = cleanClause.split(/\s+/).length;
    if (words < 2) return false;
    if (INTRO_ACTOR_CLAUSE_REGEX.test(cleanClause)) return false;
    if (META_INTENT_REGEX.test(cleanClause) && !ACTION_SEQUENCE_REGEX.test(cleanClause)) return false;
    return ACTION_SEQUENCE_REGEX.test(cleanClause) || words >= 5;
  });

  if (actionableClauses.length > 0) {
    let previousActor = null;
    actionableClauses.forEach((clause, cIdx) => {
      const subjectMatch = extractSubjectActorForClause(clause, previousActor);
      let targetActor = resolveOrReuseActor(subjectMatch, existingActors);

      if (!targetActor && cIdx === 0 && /cliente|nos\s+escrib|pide|solicit/i.test(clause)) {
        targetActor = resolveOrReuseActor(
          { id: 'act_cliente', name: 'Cliente', type: 'EXTERNAL_CUSTOMER', is_field_role: false },
          existingActors
        );
      } else if (!targetActor) {
        targetActor =
          resolveOrReuseActor(explicitRoles[0], existingActors) ||
          existingActors[0] ||
          { id: 'role_operaciones', name: 'Operaciones', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false };
      }
      previousActor = targetActor;

      if (!existingActorIds.has(targetActor.id)) {
        patches.push({ op: 'add_role', actor: targetActor });
        existingActorIds.add(targetActor.id);
      }

      const channel = inferChannel(clause);
      const stepType = inferStepType(clause, stepCounterStart + cIdx, cIdx, actionableClauses.length);
      const bottleneck = inferBottleneck(clause, channel);
      const { artifacts, entities, apis } = inferArtifactsAndEntities(clause);

      entities.forEach((entity) => patches.push({ op: 'add_entity', entity }));
      apis.forEach((api) => patches.push({ op: 'add_api', api }));

      const stepId = `stp_${stepCounterStart + addedSteps.length + 1}_${turnCount}`;
      const label = summarizeActionLabel(clause);
      const subprocessLabel = inferStepSubprocessLabel(
        { label, artifacts, channel },
        targetActor,
        detectedTopic
      );

      const newStep = {
        id: stepId,
        actor_id: targetActor.id,
        label,
        step_type: stepType,
        channel,
        subprocess: subprocessLabel,
        artifacts,
        is_manual_bottleneck: bottleneck.isManual,
        automation_opportunity: bottleneck.opportunity
      };

      patches.push({ op: 'add_step', step: newStep });
      addedSteps.push(newStep);

      if (lastStepId) {
        let condition = null;
        if (/si\s+(?:no\s+hay|falta|rechaz)/i.test(clause)) condition = 'Excepción / Falta requisito';
        else if (/si\s+(?:aprueba|hay|confirma|paga)/i.test(clause)) condition = 'Condición aprobada';
        else if (/pag[oa]/i.test(clause)) condition = 'Pago verificado';
        else if (/stock|almac[eé]n/i.test(clause)) condition = 'Orden validada';

        patches.push({ op: 'add_edge', from: lastStepId, to: stepId, condition });
      }
      lastStepId = stepId;
    });
  }

  // Simular grafo para calcular score, subprocesos agrupados y siguiente pregunta natural
  const totalStepsAfter = existingSteps.length + addedSteps.length;
  const mergedActorsForSim = [...existingActors];
  patches.forEach((p) => {
    if (p.op === 'add_role' && p.actor?.id && !mergedActorsForSim.some((a) => a.id === p.actor.id)) {
      mergedActorsForSim.push(p.actor);
    }
  });
  const simulatedGraph = {
    ...currentGraph,
    business_context: { ...currentGraph.business_context, industry: profile.industry, process_name: detectedTopic },
    actors: mergedActorsForSim,
    steps: [...existingSteps, ...addedSteps],
    transitions: new Array(Math.max(0, totalStepsAfter - 1)).fill({})
  };

  const completenessScore = computeCompleteness(simulatedGraph);
  const nextPhase = computePhase(simulatedGraph, completenessScore);
  const detectedSegments = segmentGraphIntoSubprocesses(simulatedGraph);
  const hasMultipleSubprocesses = detectedSegments.length >= 2;

  let assistantMessage;
  let quickReplies;

  if (addedSteps.length === 0) {
    assistantMessage =
      'Tomo nota. Para ubicar la actividad correcta en el diagrama, cuéntame exactamente qué hace un rol en ese momento (por ejemplo quién atiende el pedido y en qué herramienta lo registra).';
    quickReplies = profile.quickReplies;
  } else if (hasMultipleSubprocesses) {
    const segSummary = detectedSegments
      .map((s) => `${s.title} (${s.step_ids.length}p)`)
      .join(' · ');
    assistantMessage = `Descompuse ${addedSteps.length} tarea(s) atómica(s) y agrupé el flujo en ${detectedSegments.length} subprocesos dentro de este mismo lienzo: ${segSummary}. Mantengo todo el contexto y las conexiones unidas; puedes filtrar por subproceso en el diagrama.`;
    quickReplies = [
      'Detallar validaciones o rechazos del flujo actual',
      '¿Qué cuellos de botella ves entre estos subprocesos?',
      'Detallar más el primer subproceso'
    ];
  } else if (nextPhase === '2_roles_steps') {
    assistantMessage = `Agregué "${addedSteps[addedSteps.length - 1].label}" al flujo. ¿Qué rol toma la posta inmediatamente después y qué canal usan (WhatsApp, Excel, sistema o papel)?`;
    quickReplies = [
      'Pasa a Caja para validar el pago y emitir boleta/factura',
      'Almacén revisa el stock manualmente antes de preparar el pedido',
      'Aprobación pendiente por WhatsApp de Gerencia antes de avanzar'
    ];
  } else if (nextPhase === '3_handoffs_data') {
    assistantMessage = `Vamos dando forma al flujo (${totalStepsAfter} pasos). ¿Existe alguna validación crítica (stock, crédito, aprobación) o algún caso donde el pedido retroceda o se rechace?`;
    quickReplies = [
      'Si no hay stock se avisa al cliente o se pide reposición a Compras',
      'Lo más lento hoy es pasar los datos del WhatsApp al Excel sin errores',
      'Al final despachamos con guía y enviamos foto de entrega por WhatsApp'
    ];
  } else if (nextPhase === '4_gaps_validation') {
    assistantMessage = `El diagrama va muy completo (${completenessScore}%). ¿Cómo se cierra formalmente este proceso y qué paso sientes que te consume más tiempo manual hoy?`;
    quickReplies = [
      'Termina cuando el cliente confirma recepción con foto y boleta',
      'El mayor cuello de botella es conciliar los pagos y el inventario al final del día',
      'Ya refleja nuestra operación real; revisemos la exportación técnica'
    ];
  } else {
    assistantMessage = `¡Excelente! Tu mapa de procesos está listo al ${completenessScore}% con roles, validaciones y puntos de mejora. Puedes seguir ajustando cualquier paso aquí o pasar a exportar / cotizar el sistema.`;
    quickReplies = [
      'Agrega un paso adicional de seguimiento post-venta',
      '¿Qué módulos de software cubrirían los cuellos detectados?',
      'Explícame el resumen para pasar al Cotizador'
    ];
  }

  return {
    assistant_message: assistantMessage,
    quick_replies: quickReplies.slice(0, 4),
    graph_patch: patches,
    completeness_score: completenessScore,
    phase: nextPhase,
    dialogue_state: totalStepsAfter >= 4 ? 'ready_for_synthesis' : 'mapping_flow',
    split_recommended: false,
    suggested_subprocesses: detectedSegments.map(({ steps: _steps, ...rest }) => rest),
    engine_source: 'conversational_fallback'
  };
}

// ── Resolución de API Keys en Servidor / Dev ─────────────────────────────────

function readServerEnv(name) {
  try {
    if (typeof process !== 'undefined' && process.env && process.env[name]) {
      return String(process.env[name]).trim();
    }
  } catch {
    return '';
  }
  return '';
}

function getGeminiApiKey() {
  // Solo secretos de servidor (Vercel Serverless Node Runtime — nunca exponer en bundle cliente)
  return (
    readServerEnv('GEMINI_API_KEY') ||
    readServerEnv('GOOGLE_API_KEY') ||
    readServerEnv('GOOGLE_GENERATIVE_AI_API_KEY') ||
    readServerEnv('VITE_GEMINI_API_KEY')
  );
}

function getOpenAiCompatibleConfig() {
  const openAiKey = readServerEnv('OPENAI_API_KEY');
  if (openAiKey) {
    return {
      provider: 'openai',
      apiKey: openAiKey,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: readServerEnv('OPENAI_MODEL') || 'gpt-4o-mini'
    };
  }
  const deepseekKey = readServerEnv('DEEPSEEK_API_KEY');
  if (deepseekKey) {
    return {
      provider: 'deepseek',
      apiKey: deepseekKey,
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      model: 'deepseek-chat'
    };
  }
  return null;
}

// ── Normalización Tolerante del JSON devuelto por el LLM ─────────────────────

const VALID_MACROPROCESS = new Set(['estrategico', 'operativo_core', 'soporte']);
const VALID_ACTOR_TYPES = new Set(['EXTERNAL_CUSTOMER', 'INTERNAL_ADMIN_ROLE', 'EXTERNAL_PARTNER', 'AUTOMATED_SYSTEM']);
const VALID_STEP_TYPES = new Set(['TRIGGER', 'TASK', 'GATEWAY_OR_APPROVAL', 'NOTIFICATION', 'END']);
const VALID_PHASES = new Set(['1_context', '2_roles_steps', '3_handoffs_data', '4_gaps_validation', '5_synthesis']);
const VALID_DIALOGUE_STATES = new Set(['discovering_scope', 'clarifying_actors', 'mapping_flow', 'refining_details', 'ready_for_synthesis']);

export function sanitizeExtractorPayload(rawObj, currentGraph) {
  const safe = rawObj && typeof rawObj === 'object' ? { ...rawObj } : {};

  if (typeof safe.assistant_message !== 'string' || !safe.assistant_message.trim()) {
    throw new Error('Respuesta LLM sin assistant_message');
  }
  safe.assistant_message = safe.assistant_message.trim();

  const rawReplies = Array.isArray(safe.quick_replies) ? safe.quick_replies : [];
  const cleanReplies = rawReplies
    .map((r) => String(r || '').trim())
    .filter(Boolean)
    .slice(0, 4);
  safe.quick_replies = cleanReplies.length > 0
    ? cleanReplies
    : [
        'Continuemos detallando el siguiente paso',
        'Quiero agregar un rol o validación',
        '¿Qué cuellos de botella ves hasta ahora?'
      ];

  const numericScore = Number(String(safe.completeness_score ?? '').replace(/[^\d.]/g, ''));
  safe.completeness_score = Number.isFinite(numericScore)
    ? Math.min(100, Math.max(0, Math.round(numericScore)))
    : computeCompleteness(currentGraph);

  if (safe.phase && !VALID_PHASES.has(safe.phase)) {
    delete safe.phase;
  }
  if (safe.dialogue_state && !VALID_DIALOGUE_STATES.has(safe.dialogue_state)) {
    delete safe.dialogue_state;
  }

  const rawPatches = Array.isArray(safe.graph_patch) ? safe.graph_patch : [];
  const normalizedPatches = [];
  const linkedStepIds = new Set(
    (currentGraph?.steps || []).filter((st) => st?.step_type === 'SUBPROCESS').map((st) => st.id)
  );

  for (const p of rawPatches) {
    if (!p || typeof p !== 'object' || !p.op) continue;
    // Los nodos de subproceso solo se crean o quitan desde la UI de vínculos: el LLM no los toca.
    const targetStepId = p.op === 'add_step' ? p.step?.id : (p.op === 'update_step' || p.op === 'remove_step') ? p.id : null;
    if (targetStepId && linkedStepIds.has(String(targetStepId))) continue;
    switch (p.op) {
      case 'set_context':
        normalizedPatches.push({
          op: 'set_context',
          ...(p.company_name != null ? { company_name: String(p.company_name) } : {}),
          ...(p.industry ? { industry: String(p.industry) } : {}),
          ...(VALID_MACROPROCESS.has(p.macroprocess_category) ? { macroprocess_category: p.macroprocess_category } : {}),
          ...(p.process_name ? { process_name: String(p.process_name) } : {})
        });
        break;
      case 'add_role':
        if (p.actor?.id && p.actor?.name) {
          normalizedPatches.push({
            op: 'add_role',
            actor: {
              id: String(p.actor.id),
              name: String(p.actor.name),
              type: VALID_ACTOR_TYPES.has(p.actor.type) ? p.actor.type : 'INTERNAL_ADMIN_ROLE',
              is_field_role: Boolean(p.actor.is_field_role)
            }
          });
        }
        break;
      case 'update_role':
        if (p.id) {
          normalizedPatches.push({
            op: 'update_role',
            id: String(p.id),
            ...(p.name ? { name: String(p.name) } : {}),
            ...(VALID_ACTOR_TYPES.has(p.type) ? { type: p.type } : {}),
            ...(p.is_field_role !== undefined ? { is_field_role: Boolean(p.is_field_role) } : {})
          });
        }
        break;
      case 'remove_role':
        if (p.id) normalizedPatches.push({ op: 'remove_role', id: String(p.id) });
        break;
      case 'add_step':
        if (p.step?.id && p.step?.label) {
          normalizedPatches.push({
            op: 'add_step',
            step: {
              id: String(p.step.id),
              actor_id: String(p.step.actor_id || 'role_operaciones'),
              label: String(p.step.label),
              step_type: VALID_STEP_TYPES.has(p.step.step_type) ? p.step.step_type : 'TASK',
              channel: String(p.step.channel || 'presencial'),
              subprocess: p.step.subprocess ? String(p.step.subprocess).trim() : null,
              artifacts: Array.isArray(p.step.artifacts) ? p.step.artifacts.map(String) : [],
              is_manual_bottleneck: Boolean(p.step.is_manual_bottleneck),
              automation_opportunity: p.step.automation_opportunity ? String(p.step.automation_opportunity) : null
            },
            ...(p.insert_after ? { insert_after: String(p.insert_after) } : {}),
            ...(p.insert_before ? { insert_before: String(p.insert_before) } : {})
          });
        }
        break;
      case 'update_step':
        if (p.id) {
          normalizedPatches.push({
            op: 'update_step',
            id: String(p.id),
            ...(p.actor_id ? { actor_id: String(p.actor_id) } : {}),
            ...(p.label ? { label: String(p.label) } : {}),
            ...(VALID_STEP_TYPES.has(p.step_type) ? { step_type: p.step_type } : {}),
            ...(p.channel ? { channel: String(p.channel) } : {}),
            ...(p.subprocess !== undefined
              ? { subprocess: p.subprocess ? String(p.subprocess).trim() : null }
              : {}),
            ...(Array.isArray(p.artifacts) ? { artifacts: p.artifacts.map(String) } : {}),
            ...(p.is_manual_bottleneck !== undefined ? { is_manual_bottleneck: Boolean(p.is_manual_bottleneck) } : {}),
            ...(p.automation_opportunity !== undefined
              ? { automation_opportunity: p.automation_opportunity ? String(p.automation_opportunity) : null }
              : {})
          });
        }
        break;
      case 'remove_step':
        if (p.id) normalizedPatches.push({ op: 'remove_step', id: String(p.id) });
        break;
      case 'reorder_steps':
        if (Array.isArray(p.step_ids)) {
          normalizedPatches.push({ op: 'reorder_steps', step_ids: p.step_ids.map(String) });
        }
        break;
      case 'add_edge':
        if (p.from && p.to) {
          normalizedPatches.push({
            op: 'add_edge',
            from: String(p.from),
            to: String(p.to),
            condition: p.condition != null ? String(p.condition) : null
          });
        }
        break;
      case 'remove_edge':
        if (p.from && p.to) {
          normalizedPatches.push({ op: 'remove_edge', from: String(p.from), to: String(p.to) });
        }
        break;
      case 'flag_bottleneck':
        if (p.step_id) {
          normalizedPatches.push({
            op: 'flag_bottleneck',
            step_id: String(p.step_id),
            is_manual_bottleneck: p.is_manual_bottleneck ?? true,
            ...(p.automation_opportunity ? { automation_opportunity: String(p.automation_opportunity) } : {})
          });
        }
        break;
      case 'add_artifact':
        if (p.step_id && p.artifact) {
          normalizedPatches.push({ op: 'add_artifact', step_id: String(p.step_id), artifact: String(p.artifact) });
        }
        break;
      case 'add_entity':
        if (p.entity) normalizedPatches.push({ op: 'add_entity', entity: String(p.entity) });
        break;
      case 'add_api':
        if (p.api) normalizedPatches.push({ op: 'add_api', api: String(p.api) });
        break;
      default:
        break;
    }
  }

  safe.graph_patch = normalizedPatches;

  const simulatedGraph = applyGraphPatches(currentGraph || { actors: [], steps: [], transitions: [] }, normalizedPatches);
  const rawSubs = Array.isArray(safe.suggested_subprocesses) ? safe.suggested_subprocesses : [];
  const normalizedExplicitSubs = rawSubs
    .filter((s) => s && (s.title || s.name) && Array.isArray(s.step_ids) && s.step_ids.length > 0)
    .map((s, idx) => ({
      id: String(s.id || `sub_${idx + 1}`),
      title: String(s.title || s.name).trim(),
      macroprocess_category: VALID_MACROPROCESS.has(s.macroprocess_category) ? s.macroprocess_category : 'operativo_core',
      summary: s.summary ? String(s.summary) : '',
      actor_ids: Array.isArray(s.actor_ids) ? s.actor_ids.map(String) : [],
      step_ids: s.step_ids.map(String)
    }));

  const segments = segmentGraphIntoSubprocesses(
    simulatedGraph,
    normalizedExplicitSubs.length >= 2 ? normalizedExplicitSubs : null
  );
  safe.suggested_subprocesses = segments.map(({ steps: _steps, ...rest }) => rest);
  safe.split_recommended = false;

  return ExtractorResponseSchema.parse(safe);
}

function buildRelatedContextBlock(relatedContext = '') {
  const text = String(relatedContext || '').trim();
  return text ? `[CONTEXTO DE PROCESOS RELACIONADOS — solo lectura]\n${text}\n\n` : '';
}

export function buildConversationContents(conversationHistory = [], userMessage, currentGraph, turnCount, relatedContext = '') {
  const recentHistory = Array.isArray(conversationHistory) ? conversationHistory.slice(-12) : [];
  const geminiContents = [];

  for (const msg of recentHistory) {
    if (!msg || !msg.content) continue;
    const role = msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user';
    // Fusionar si dos turnos seguidos tuvieran el mismo rol para cumplir intercalado estricto de Gemini
    if (geminiContents.length > 0 && geminiContents[geminiContents.length - 1].role === role) {
      geminiContents[geminiContents.length - 1].parts[0].text += `\n${msg.content}`;
    } else {
      geminiContents.push({
        role,
        parts: [{ text: String(msg.content) }]
      });
    }
  }

  // Gemini requiere que la secuencia no empiece o termine mal; si el último fue 'user' por duplicado, evitar duplicarlo
  const graphContextBlock = [
    `${buildRelatedContextBlock(relatedContext)}[ESTADO ACTUAL DEL GRAFO — Turno ${turnCount}/15]`,
    JSON.stringify(currentGraph),
    ``,
    `[MENSAJE ACTUAL DEL USUARIO]`,
    userMessage,
    ``,
    `Responde conversacionalmente en español y devuelve el JSON con graph_patch incremental (sin inventar pasos si el usuario solo te indicó qué tema quiere diagramar o hizo una consulta).`
  ].join('\n');

  if (geminiContents.length > 0 && geminiContents[geminiContents.length - 1].role === 'user') {
    const lastText = geminiContents[geminiContents.length - 1].parts[0].text.trim();
    if (lastText === userMessage.trim()) {
      geminiContents[geminiContents.length - 1].parts[0].text = graphContextBlock;
    } else {
      geminiContents[geminiContents.length - 1].parts[0].text += `\n\n${graphContextBlock}`;
    }
  } else {
    geminiContents.push({
      role: 'user',
      parts: [{ text: graphContextBlock }]
    });
  }

  return geminiContents;
}

function maskApiFingerprint(key = '') {
  const clean = String(key || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return `${clean.slice(0, 3)}••••`;
  return `${clean.slice(0, 5)}••••${clean.slice(-4)}`;
}

function readOpenAiRateLimitHeaders(res) {
  if (!res?.headers) return {};
  const headers = {
    limit_requests: res.headers.get('x-ratelimit-limit-requests'),
    remaining_requests: res.headers.get('x-ratelimit-remaining-requests'),
    limit_tokens: res.headers.get('x-ratelimit-limit-tokens'),
    remaining_tokens: res.headers.get('x-ratelimit-remaining-tokens'),
    reset_requests: res.headers.get('x-ratelimit-reset-requests')
  };
  return Object.fromEntries(Object.entries(headers).filter(([, v]) => Boolean(v)));
}

async function callGeminiConversational({ apiKey, userMessage, currentGraph, turnCount, conversationHistory, relatedContext = '' }) {
  const candidates = [
    { model: 'gemini-flash-lite-latest', extraConfig: {} },
    { model: 'gemini-3-flash-preview', extraConfig: { thinkingConfig: { thinkingLevel: 'minimal' } } },
    { model: 'gemini-3.1-flash-lite-preview', extraConfig: {} }
  ];
  const contents = buildConversationContents(conversationHistory, userMessage, currentGraph, turnCount, relatedContext);
  const keyFingerprint = maskApiFingerprint(apiKey);
  const attemptLogs = [];
  let lastErr = null;

  for (const { model, extraConfig } of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8500);
    const t0 = Date.now();

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: SYSTEM_PROMPT }]
          },
          contents,
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json',
            ...extraConfig
          }
        })
      });

      const latencyMs = Date.now() - t0;

      if (!response.ok) {
        const errPayload = await response.json().catch(() => ({}));
        lastErr = errPayload?.error?.message || `HTTP ${response.status} (${model})`;
        attemptLogs.push({
          key_id: 'server_gemini',
          key_label: 'Google Gemini API (Servidor Formalia)',
          key_fingerprint: keyFingerprint,
          provider: 'gemini',
          model,
          source_module: 'formalia',
          scope: 'server',
          http_status: response.status,
          success: false,
          prompt_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
          latency_ms: latencyMs,
          error_message: lastErr
        });
        continue;
      }

      const data = await response.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      const usageMeta = data?.usageMetadata || {};
      const promptTokens = Number(usageMeta.promptTokenCount) || 0;
      const outputTokens =
        (Number(usageMeta.candidatesTokenCount) || 0) + (Number(usageMeta.thoughtsTokenCount) || 0);
      const totalTokens = Number(usageMeta.totalTokenCount) || (promptTokens + outputTokens);

      if (!rawText) {
        lastErr = `Respuesta vacía en ${model}`;
        attemptLogs.push({
          key_id: 'server_gemini',
          key_label: 'Google Gemini API (Servidor Formalia)',
          key_fingerprint: keyFingerprint,
          provider: 'gemini',
          model,
          source_module: 'formalia',
          scope: 'server',
          http_status: 502,
          success: false,
          prompt_tokens: promptTokens,
          output_tokens: outputTokens,
          total_tokens: totalTokens,
          latency_ms: latencyMs,
          error_message: lastErr
        });
        continue;
      }

      const cleanJsonText = rawText
        .replace(/^```json\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      const parsed = sanitizeExtractorPayload(JSON.parse(cleanJsonText), currentGraph);
      attemptLogs.push({
        key_id: 'server_gemini',
        key_label: 'Google Gemini API (Servidor Formalia)',
        key_fingerprint: keyFingerprint,
        provider: 'gemini',
        model,
        source_module: 'formalia',
        scope: 'server',
        http_status: 200,
        success: true,
        prompt_tokens: promptTokens,
        output_tokens: outputTokens,
        total_tokens: totalTokens,
        latency_ms: latencyMs
      });

      return {
        ...parsed,
        engine_source: 'gemini_llm',
        llm_model: model,
        attempt_logs: attemptLogs
      };
    } catch (err) {
      lastErr = err?.message || `Error invocando ${model}`;
      attemptLogs.push({
        key_id: 'server_gemini',
        key_label: 'Google Gemini API (Servidor Formalia)',
        key_fingerprint: keyFingerprint,
        provider: 'gemini',
        model,
        source_module: 'formalia',
        scope: 'server',
        http_status: err?.name === 'AbortError' ? 504 : 500,
        success: false,
        prompt_tokens: 0,
        output_tokens: 0,
        total_tokens: 0,
        latency_ms: Date.now() - t0,
        error_message: lastErr
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  const error = new Error(lastErr || 'No se obtuvo respuesta válida de Gemini');
  error.attemptLogs = attemptLogs;
  throw error;
}

async function callOpenAiCompatibleConversational({ config, userMessage, currentGraph, turnCount, conversationHistory, relatedContext = '' }) {
  const historyMsgs = (conversationHistory || [])
    .slice(-12)
    .filter((m) => m && m.content)
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content)
    }));

  const keyId = `server_${config.provider}`;
  const keyFingerprint = maskApiFingerprint(config.apiKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  const t0 = Date.now();

  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        temperature: 0.35,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...historyMsgs,
          {
            role: 'user',
            content: `${buildRelatedContextBlock(relatedContext)}[ESTADO ACTUAL DEL GRAFO — Turno ${turnCount}/15]\n${JSON.stringify(currentGraph)}\n\n[MENSAJE ACTUAL DEL USUARIO]\n${userMessage}`
          }
        ]
      })
    });

    const latencyMs = Date.now() - t0;
    const rateLimitInfo = readOpenAiRateLimitHeaders(response);

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      const errMsg = errJson?.error?.message || `HTTP ${response.status}`;
      const error = new Error(errMsg);
      error.attemptLogs = [
        {
          key_id: keyId,
          key_label: `${config.provider.toUpperCase()} API (Respaldo Servidor)`,
          key_fingerprint: keyFingerprint,
          provider: config.provider,
          model: config.model,
          source_module: 'formalia',
          scope: 'server',
          http_status: response.status,
          success: false,
          prompt_tokens: 0,
          output_tokens: 0,
          total_tokens: 0,
          latency_ms: latencyMs,
          rate_limit_info: rateLimitInfo,
          error_message: errMsg
        }
      ];
      throw error;
    }

    const data = await response.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) throw new Error('Respuesta vacía de OpenAI/DeepSeek');

    const usage = data?.usage || {};
    const promptTokens = Number(usage.prompt_tokens) || 0;
    const outputTokens = Number(usage.completion_tokens) || 0;
    const totalTokens = Number(usage.total_tokens) || (promptTokens + outputTokens);

    const cleanJsonText = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = sanitizeExtractorPayload(JSON.parse(cleanJsonText), currentGraph);
    return {
      ...parsed,
      engine_source: `${config.provider}_llm`,
      llm_model: config.model,
      attempt_logs: [
        {
          key_id: keyId,
          key_label: `${config.provider.toUpperCase()} API (Respaldo Servidor)`,
          key_fingerprint: keyFingerprint,
          provider: config.provider,
          model: config.model,
          source_module: 'formalia',
          scope: 'server',
          http_status: 200,
          success: true,
          prompt_tokens: promptTokens,
          output_tokens: outputTokens,
          total_tokens: totalTokens,
          latency_ms: latencyMs,
          rate_limit_info: rateLimitInfo
        }
      ]
    };
  } finally {
    clearTimeout(timeout);
  }
}

// Claude Haiku (de pago, solo servidor). El SDK se carga al vuelo porque este motor también corre en el navegador.
const loadAnthropicSdk = () => import('../ai/anthropicConfig.js');

function buildAnthropicTurnMessages(conversationHistory, userMessage, currentGraph, turnCount, relatedContext) {
  const merged = [];
  for (const m of (conversationHistory || []).slice(-12)) {
    if (!m || !m.content) continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const text = String(m.content);
    if (merged.length && merged[merged.length - 1].role === role) merged[merged.length - 1].content += `\n\n${text}`;
    else merged.push({ role, content: text });
  }
  while (merged.length && merged[0].role !== 'user') merged.shift();
  const current = `${buildRelatedContextBlock(relatedContext)}[ESTADO ACTUAL DEL GRAFO — Turno ${turnCount}/15]\n${JSON.stringify(currentGraph)}\n\n[MENSAJE ACTUAL DEL USUARIO]\n${userMessage}\n\nResponde solo con el objeto JSON del contrato, sin texto ni markdown alrededor.`;
  if (merged.length && merged[merged.length - 1].role === 'user') merged[merged.length - 1].content += `\n\n${current}`;
  else merged.push({ role: 'user', content: current });
  return merged;
}

export function parseJsonObjectText(rawText = '') {
  const clean = String(rawText).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1));
    throw new Error('Claude no devolvió un JSON válido');
  }
}

async function callAnthropicConversational({ userMessage, currentGraph, turnCount, conversationHistory, relatedContext = '', loadSdk = loadAnthropicSdk }) {
  const sdk = await loadSdk();
  const apiKey = sdk.readAnthropicKey();
  const model = sdk.getAnthropicModel();
  const keyFingerprint = maskApiFingerprint(apiKey);
  const baseLog = {
    key_id: 'server_anthropic',
    key_label: 'Anthropic Claude API (Servidor Formalia)',
    key_fingerprint: keyFingerprint,
    provider: 'anthropic',
    model,
    source_module: 'formalia',
    scope: 'server'
  };
  const t0 = Date.now();
  try {
    const client = sdk.createAnthropicClient({ apiKey, timeoutMs: 20000, maxRetries: 1 });
    const response = await client.messages.create({
      model,
      max_tokens: 4000,
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: buildAnthropicTurnMessages(conversationHistory, userMessage, currentGraph, turnCount, relatedContext),
      output_config: { effort: sdk.getAnthropicEffort() }
    });
    const latencyMs = Date.now() - t0;
    const usage = sdk.readAnthropicUsage(response.usage);
    const usageLog = { prompt_tokens: usage.prompt, output_tokens: usage.output, total_tokens: usage.total, latency_ms: latencyMs };
    if (response.stop_reason === 'refusal') {
      const error = new Error('Claude rechazó el turno');
      error.attemptLogs = [{ ...baseLog, ...usageLog, http_status: 200, success: false, error_message: 'refusal' }];
      throw error;
    }
    let parsed;
    try {
      parsed = sanitizeExtractorPayload(parseJsonObjectText(sdk.textFromAnthropicContent(response.content)), currentGraph);
    } catch (err) {
      const error = new Error(err?.message || 'Respuesta de Claude ilegible');
      error.attemptLogs = [{ ...baseLog, ...usageLog, http_status: 200, success: false, error_message: error.message }];
      throw error;
    }
    return {
      ...parsed,
      engine_source: 'anthropic_llm',
      llm_model: model,
      attempt_logs: [{ ...baseLog, ...usageLog, http_status: 200, success: true }]
    };
  } catch (err) {
    if (Array.isArray(err?.attemptLogs)) throw err;
    const described = sdk.describeAnthropicError(err);
    const error = new Error(described.errorBody?.error || err?.message || 'Error invocando Claude');
    error.attemptLogs = [{
      ...baseLog,
      http_status: described.status || 500,
      success: false,
      prompt_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
      latency_ms: Date.now() - t0,
      error_message: error.message
    }];
    throw error;
  }
}

// ── Orquestador Principal (LLM Conversacional + Fallback Inteligente) ────────

export async function extractProcessTurn({
  userMessage,
  currentGraph,
  turnCount = 1,
  conversationHistory = [],
  relatedContext = '',
  anthropicAllowed = false,
  deps = {}
}) {
  const attemptLogs = [];
  const turnArgs = { userMessage, currentGraph, turnCount, conversationHistory, relatedContext };
  const geminiFirst = readServerEnv('PATHRIMONIO_AI_PROVIDER').toLowerCase() === 'gemini';

  const tryAnthropic = async () => {
    if (!anthropicAllowed) return null;
    try {
      const res = await callAnthropicConversational({ ...turnArgs, ...(deps.loadAnthropicSdk ? { loadSdk: deps.loadAnthropicSdk } : {}) });
      return { ...res, attempt_logs: [...attemptLogs, ...(res.attempt_logs || [])] };
    } catch (err) {
      if (Array.isArray(err?.attemptLogs)) attemptLogs.push(...err.attemptLogs);
      if (typeof console !== 'undefined') {
        console.warn('[FORMALIA] Fallo en Claude, intentando respaldo:', err?.message || err);
      }
      return null;
    }
  };

  if (!geminiFirst) {
    const res = await tryAnthropic();
    if (res) return res;
  }

  const geminiKey = getGeminiApiKey();

  if (geminiKey) {
    try {
      const res = await callGeminiConversational({
        apiKey: geminiKey,
        ...turnArgs
      });
      return { ...res, attempt_logs: [...attemptLogs, ...(res.attempt_logs || [])] };
    } catch (err) {
      if (Array.isArray(err?.attemptLogs)) attemptLogs.push(...err.attemptLogs);
      if (typeof console !== 'undefined') {
        console.warn('[FORMALIA] Fallo en Gemini LLM, intentando respaldo:', err?.message || err);
      }
    }
  }

  if (geminiFirst) {
    const res = await tryAnthropic();
    if (res) return res;
  }

  const openAiConfig = getOpenAiCompatibleConfig();
  if (openAiConfig) {
    try {
      const res = await callOpenAiCompatibleConversational({
        config: openAiConfig,
        ...turnArgs
      });
      return {
        ...res,
        attempt_logs: [...attemptLogs, ...(res.attempt_logs || [])]
      };
    } catch (err) {
      if (Array.isArray(err?.attemptLogs)) attemptLogs.push(...err.attemptLogs);
      if (typeof console !== 'undefined') {
        console.warn('[FORMALIA] Fallo en OpenAI/DeepSeek, usando motor conversacional local:', err?.message || err);
      }
    }
  }

  const fallbackResult = runDeterministicProcessExtractor(
    userMessage,
    currentGraph,
    turnCount,
    conversationHistory
  );

  return {
    ...fallbackResult,
    attempt_logs: attemptLogs
  };
}
