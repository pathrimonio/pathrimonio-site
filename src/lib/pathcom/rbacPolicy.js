// ============================================================
// PATHCOM — Política RBAC Declarativa & Registro de Herramientas
// ============================================================

export const PATHCOM_ROLE_CODES = ['guest', 'user', 'partner', 'collaborator', 'admin'];

export const PATHCOM_STAFF_ROLES = ['collaborator', 'admin'];

export function isPathcomStaffRole(roleCode) {
  return PATHCOM_STAFF_ROLES.includes(roleCode);
}

export const DEFAULT_PATHCOM_MODULE_FLAGS = {
  market_enabled: true,
  pathway_bridge_enabled: true,
  site_cms_enabled: true,
  clubs_enabled: false,
  clubs_reserved: ['pathrimonio_fit']
};

/**
 * Registro declarativo de herramientas de Pathcom.
 * Permite habilitar futuros dominios (ej. clubes / Pathrimonio Fit)
 * mediante feature flags sin refactorizar el núcleo del agente.
 */
export const PATHCOM_TOOL_REGISTRY = {
  path_log_tool: {
    name: 'path_log_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Registro Cronológico de Rutas',
    operations: {
      create_log: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Registra un avance en lenguaje natural con hora sellada en servidor.'
      },
      list_timeline: {
        allowedRoles: ['guest', 'user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista la línea de tiempo cronológica de avances.'
      },
      summarize_progress: {
        allowedRoles: ['guest', 'user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Resume horas acumuladas, avances e hitos de una ruta.'
      }
    }
  },
  market_curator_tool: {
    name: 'market_curator_tool',
    domain: 'market',
    featureFlag: 'market_enabled',
    label: 'Pathrimonio Market',
    operations: {
      list_market: {
        allowedRoles: ['guest', 'user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Consulta el catálogo público de rutas en Pathrimonio Market.'
      },
      get_market_path: {
        allowedRoles: ['guest', 'user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Obtiene el detalle paso a paso y trazabilidad temporal de una ruta.'
      },
      compile_logs_to_path: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Compila registros cronológicos path_logs en una guía estructurada (DRAFT).'
      },
      submit_for_review: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Envía una ruta compilada a revisión comunitaria (PEER_REVIEW) o cola de validación.'
      },
      record_validation: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Registra una calificación (1–5) y feedback de pares sobre una ruta.'
      }
    }
  },
  projects_ops_tool: {
    name: 'projects_ops_tool',
    domain: 'operations',
    featureFlag: null,
    label: 'Operaciones y Proyectos Activos',
    operations: {
      list_projects: {
        allowedRoles: ['guest', 'user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista proyectos publicados (o todos/propios según rol RBAC).'
      },
      get_project_status: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Resume el estado real del proyecto elegido: historias, tareas, planes, cambios recientes y buzón.'
      },
      update_project_draft: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Actualiza únicamente el borrador (DRAFT) de un proyecto.'
      },
      get_formalia_summary: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Inspecciona todos los lienzos y expedientes de Formalia (métricas, ranking por extensión, roles y flujo de pasos).'
      },
      get_my_formalia_canvases: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista e inspecciona únicamente los lienzos de Formalia propios del usuario autenticado.'
      }
    }
  },
  site_cms_tool: {
    name: 'site_cms_tool',
    domain: 'cms',
    featureFlag: 'site_cms_enabled',
    label: 'CMS del Sitio Web',
    operations: {
      create_section_draft: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Prepara un cambio de contenido en estado DRAFT sin publicar en vivo.'
      },
      request_publish: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: true,
        description: 'Envía un borrador a pathcom_action_queue para aprobación humana antes de publicar.'
      }
    }
  },
  pathway_bridge_tool: {
    name: 'pathway_bridge_tool',
    domain: 'pathway',
    featureFlag: 'pathway_bridge_enabled',
    label: 'Puente con Pathway',
    operations: {
      fetch_user_milestones: {
        allowedRoles: ['partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Consulta metas y pasos registrados en la app Pathway.'
      },
      import_pathway_logs: {
        allowedRoles: ['partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Importa registros de Pathway hacia path_logs con sus marcas de tiempo originales.'
      }
    }
  },
  clubs_domain_tool: {
    name: 'clubs_domain_tool',
    domain: 'clubs_future',
    featureFlag: 'clubs_enabled',
    label: 'Clubes Comunitarios (Fase Futura · ej. Pathrimonio Fit)',
    operations: {
      list_clubs: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Extensión desacoplada reservada para fase futura.'
      }
    }
  },
  sdd_intelligence_tool: {
    name: 'sdd_intelligence_tool',
    domain: 'intelligence',
    featureFlag: null,
    label: 'Inteligencia SDD, Roles, Vistas, Datos y BI',
    operations: {
      analyze_workspace_intelligence: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description:
          'Audita roles y actores, redundancias entre vistas UI, datos importantes ocultos en interfaces, modelado de datos e inteligencia de negocios.'
      },
      register_missing_actor: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description:
          'Crea la ficha formal en Actores & Roles para un rol detectado en interfaces o historias.'
      },
      merge_duplicate_actors: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Unifica fichas repetidas de un mismo rol tras la confirmación del usuario.'
      },
      bind_data_to_interface: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description:
          'Vincula una columna registrada del modelado de datos dentro de interface_data_usage para mostrarla en la vista.'
      },
      cleanup_redundant_tables: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description:
          'Detecta tablas redundantes y marca como obsoletas las que no tienen referencias; fuera del equipo técnico pasa por la Bandeja de Aprobaciones.'
      },
      apply_data_model_fix: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description:
          'Aplica correcciones estructurales (PK o FK inferida) sobre atributos del modelado de datos.'
      }
    }
  },
  memory_tool: {
    name: 'memory_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Memoria persistente de Pathcom',
    operations: {
      save_memory: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Guarda o actualiza (por topic_key) una decisión, preferencia, requisito o dato del usuario.'
      },
      search_memory: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Busca en las memorias propias del proyecto activo y personales.'
      },
      list_memories: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista las memorias más recientes y fijadas.'
      },
      forget_memory: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Olvida una memoria propia.'
      }
    }
  },
  flows_tool: {
    name: 'flows_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Procesos de negocio, flujos de software y reglas',
    operations: {
      list_flows: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista procesos de negocio, flujos de software y reglas del proyecto, con el catálogo de roles, pantallas y tablas.'
      },
      // La membresía al proyecto se valida al guardar, igual que las fichas de actores.
      create_flow: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Crea o refina un proceso de negocio o un flujo de software con sus pasos enlazados.'
      },
      create_rule: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Registra o actualiza una regla de negocio del proyecto.'
      },
      // Siempre pasan por confirmación (riskGate); la membresía se valida en origen y destino al guardar.
      delete_flow: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Elimina un proceso o flujo del proyecto tras la confirmación del usuario.'
      },
      move_flow: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Mueve un proceso o flujo a otro proyecto tras la confirmación del usuario.'
      },
      reassign_role: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Cambia el rol responsable de los pasos de un proceso tras la confirmación del usuario.'
      }
    }
  },
  // Solo lectura. El alcance por proyecto lo impone el servidor con el selector del portal, no el modelo;
  // quien no es staff además solo ve sus propios lienzos.
  formalia_canvas_tool: {
    name: 'formalia_canvas_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Análisis de lienzos y subprocesos de Formalia',
    operations: {
      list_canvases: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista los lienzos de Formalia del proyecto seleccionado con sus subprocesos vinculados.'
      },
      analyze_canvas: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Analiza un lienzo: roles, pasos, cuellos de botella, proceso padre y subprocesos.'
      },
      // Solo reordena la jerarquía de lienzos propios (o de staff); siempre pasa por confirmación de riesgo.
      group_subprocesses: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Vincula lienzos como subprocesos de un lienzo principal del proyecto seleccionado.'
      }
    }
  },
  // Además del rol, el repositorio exige ser miembro o propietario del proyecto para escribir.
  stories_tool: {
    name: 'stories_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Historias de usuario del proyecto',
    operations: {
      list_stories: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista las historias de usuario del proyecto seleccionado.'
      },
      create_stories: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Registra historias de usuario con criterios de aceptación en la sección Historias del proyecto.'
      }
    }
  },
  // El código fuente es del equipo técnico; el servidor además solo lo habilita en localhost.
  local_repo_tool: {
    name: 'local_repo_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Lectura de repositorios locales',
    operations: {
      list_repos: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista los proyectos con repositorio local disponible en este equipo.'
      },
      list_tree: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Muestra la estructura de carpetas y archivos del repositorio local de un proyecto.'
      },
      read_file: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lee un archivo de texto del repositorio local (sin secretos).'
      },
      search_code: {
        allowedRoles: ['collaborator', 'admin'],
        requiresApproval: false,
        description: 'Busca texto en el código del repositorio local.'
      }
    }
  },
  change_risk_tool: {
    name: 'change_risk_tool',
    domain: 'core',
    featureFlag: null,
    label: 'Riesgos de cambios del software',
    operations: {
      assess_change: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Evalúa impacto y riesgos de un cambio propuesto sin aplicarlo.'
      },
      // El RBAC de la operación confirmada se vuelve a validar al ejecutarla.
      confirm_change: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Aplica un cambio de riesgo alto que quedó esperando la confirmación del usuario.'
      },
      cancel_change: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Descarta un cambio pendiente de confirmación.'
      },
      list_decisions: {
        allowedRoles: ['user', 'partner', 'collaborator', 'admin'],
        requiresApproval: false,
        description: 'Lista la bitácora de decisiones y riesgos del proyecto.'
      }
    }
  }
};

/**
 * Valida en servidor si el rol activo puede invocar una herramienta/operación.
 */
export function canExecutePathcomTool({
  roleCode = 'guest',
  toolName,
  operation,
  featureFlags = DEFAULT_PATHCOM_MODULE_FLAGS,
  targetUserId = null,
  actorUserId = null
}) {
  const safeRole = PATHCOM_ROLE_CODES.includes(roleCode) ? roleCode : 'guest';
  const toolSpec = PATHCOM_TOOL_REGISTRY[toolName];

  if (!toolSpec) {
    return {
      allowed: false,
      code: 'UNKNOWN_TOOL',
      reason: `La herramienta "${toolName}" no está registrada en Pathcom.`
    };
  }

  const effectiveFlags = { ...DEFAULT_PATHCOM_MODULE_FLAGS, ...(featureFlags || {}) };
  if (toolSpec.featureFlag && effectiveFlags[toolSpec.featureFlag] === false) {
    return {
      allowed: false,
      code: 'FEATURE_DISABLED',
      reason: `El módulo "${toolSpec.label}" se encuentra desactivado por configuración (reservado para fase futura).`
    };
  }

  const opSpec = toolSpec.operations?.[operation];
  if (!opSpec) {
    return {
      allowed: false,
      code: 'UNKNOWN_OPERATION',
      reason: `La operación "${operation}" no existe dentro de ${toolName}.`
    };
  }

  if (!opSpec.allowedRoles.includes(safeRole)) {
    return {
      allowed: false,
      code: 'RBAC_FORBIDDEN',
      reason: `No cuentas con permisos suficientes (rol actual: ${safeRole}) para ejecutar "${toolSpec.label} → ${operation}".`
    };
  }

  // Aislamiento de líneas de tiempo privadas ajenas para guest/user/partner
  if (
    toolName === 'path_log_tool' &&
    operation === 'summarize_progress' &&
    targetUserId &&
    actorUserId &&
    targetUserId !== actorUserId &&
    !isPathcomStaffRole(safeRole)
  ) {
    return {
      allowed: false,
      code: 'RBAC_FORBIDDEN',
      reason: 'Solo colaboradores o administradores pueden consultar resúmenes privados de otro integrante.'
    };
  }

  return { allowed: true };
}

/**
 * Determina si un rol puede listar o resolver la bandeja pathcom_action_queue.
 */
export function canReviewApprovalItem({ roleCode = 'guest', actionType = 'read', item = null }) {
  const safeRole = PATHCOM_ROLE_CODES.includes(roleCode) ? roleCode : 'guest';
  if (!isPathcomStaffRole(safeRole)) {
    return {
      allowed: false,
      code: 'RBAC_FORBIDDEN',
      reason: 'La bandeja de aprobaciones está restringida a los roles collaborator y admin.'
    };
  }

  if (actionType === 'resolve' && item?.payload_json?.requires_admin_certification && safeRole !== 'admin') {
    return {
      allowed: false,
      code: 'RBAC_FORBIDDEN',
      reason: 'La certificación comercial PATRIMONIO_VALIDADO requiere aprobación final de un administrador.'
    };
  }

  return { allowed: true };
}

/**
 * Filtra proyectos de site_projects según privilegios RBAC.
 */
export function filterVisibleSiteProjects(projects = [], actor = {}) {
  const safeRole = PATHCOM_ROLE_CODES.includes(actor?.roleCode) ? actor.roleCode : 'guest';
  const list = Array.isArray(projects) ? projects : [];

  if (isPathcomStaffRole(safeRole)) {
    return list;
  }

  if (safeRole === 'partner') {
    const partnerKeys = new Set(
      [actor.userId, actor.userEmail, actor.partnerId].filter(Boolean).map((v) => String(v).toLowerCase())
    );
    return list
      .filter((p) => p.is_published || (p.client_partner_id && partnerKeys.has(String(p.client_partner_id).toLowerCase())))
      .map((p) => sanitizePublicProject(p, partnerKeys));
  }

  return list.filter((p) => Boolean(p.is_published)).map((p) => sanitizePublicProject(p));
}

function sanitizePublicProject(project, partnerKeys = new Set()) {
  const ownsProject =
    project.client_partner_id && partnerKeys.has(String(project.client_partner_id).toLowerCase());
  if (ownsProject) return project;
  return {
    id: project.id,
    name: project.name,
    client_partner_id: project.client_partner_id || null,
    status: project.status,
    public_summary: project.public_summary,
    cms_state: 'PUBLISHED',
    is_published: Boolean(project.is_published),
    updated_at: project.updated_at
  };
}

/**
 * Acciones rápidas contextuales mostradas en la Consola de Pathcom según rol.
 */
export function getQuickActionsForRole(roleCode = 'guest') {
  const safeRole = PATHCOM_ROLE_CODES.includes(roleCode) ? roleCode : 'guest';
  const base = [
    {
      id: 'qa_market',
      label: 'Explorar Pathrimonio Market',
      prompt: 'Muéstrame las rutas validadas disponibles en Pathrimonio Market'
    },
    {
      id: 'qa_projects',
      label: 'Ver proyectos activos',
      prompt: 'Lista los proyectos actuales publicados en pathrimonio.site'
    }
  ];

  if (safeRole === 'guest') return base;

  const memberActions = [
    {
      id: 'qa_log',
      label: 'Registrar avance de hoy',
      prompt: 'Registrar avance: Avance operativo del módulo de ventas (45 min, progreso 65%)'
    },
    {
      id: 'qa_timeline',
      label: 'Ver mi línea de tiempo',
      prompt: 'Muestra mi línea de tiempo de avances con fecha y hora exacta'
    },
    {
      id: 'qa_compile',
      label: 'Compilar mi ruta para el Market',
      prompt: 'Compila mis registros recientes en una guía estructurada para Pathrimonio Market'
    }
  ];

  if (safeRole === 'partner') {
    return [
      {
        id: 'qa_intel_audit',
        label: 'Auditar roles, vistas y datos',
        prompt:
          'Analiza roles, redundancias en vistas, datos sin mostrar en interfaces, modelado de datos e inteligencia de negocios'
      },
      ...memberActions,
      {
        id: 'qa_pathway',
        label: 'Sincronizar metas Pathway',
        prompt: 'Sincroniza mis hitos registrados en Pathway hacia mi línea de tiempo'
      },
      ...base
    ];
  }

  if (isPathcomStaffRole(safeRole)) {
    return [
      {
        id: 'qa_intel_audit',
        label: 'Auditar roles, vistas y datos',
        prompt:
          'Analiza roles, redundancias en vistas, datos sin mostrar en interfaces, modelado de datos e inteligencia de negocios'
      },
      {
        id: 'qa_intel_bi',
        label: 'KPIs e Inteligencia de Negocios',
        prompt: 'Dame el diagnóstico de inteligencia de negocios, KPIs clave y brechas de datos en interfaces'
      },
      {
        id: 'qa_draft',
        label: 'Crear borrador CMS',
        prompt: 'Crea un borrador CMS para actualizar el resumen de Core Hub PYME y envíalo a aprobación'
      },
      {
        id: 'qa_formalia',
        label: 'Lienzo Formalia más extenso',
        prompt: 'Dame el lienzo de Formalia más extenso y detalla sus roles, pasos y cuellos de botella'
      },
      ...memberActions,
      ...base
    ];
  }

  return [
    {
      id: 'qa_intel_audit',
      label: 'Auditar roles, vistas y datos',
      prompt:
        'Analiza roles, redundancias en vistas, datos sin mostrar en interfaces, modelado de datos e inteligencia de negocios'
    },
    ...memberActions,
    ...base
  ];
}
