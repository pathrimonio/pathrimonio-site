export const GEMINI_FUNCTION_DECLARATIONS = [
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
  },
  {
    name: 'sdd_intelligence_tool',
    description:
      'Analiza y gestiona roles/actores, detecta redundancias entre vistas UI, identifica datos importantes ocultos sin mostrarse en interfaces, diagnostica mejoras al modelado de datos y sintetiza KPIs de Inteligencia de Negocios.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: {
          type: 'STRING',
          enum: [
            'analyze_workspace_intelligence',
            'register_missing_actor',
            'bind_data_to_interface',
            'apply_data_model_fix',
            'cleanup_redundant_tables'
          ]
        },
        project_id: {
          type: 'STRING',
          description: "ID del proyecto específico o 'all' para visión consolidada (solo admin/collaborator)."
        },
        focus: {
          type: 'STRING',
          enum: ['all', 'roles', 'views', 'data_visibility', 'data_model', 'bi'],
          description: 'Enfoque específico del diagnóstico.'
        },
        name: { type: 'STRING', description: 'Nombre del rol/actor a registrar formalmente.' },
        category: { type: 'STRING', description: 'Categoría del rol (Operativo, Directivo, etc.).' },
        permission_level: { type: 'STRING', description: 'Nivel de permiso del rol.' },
        interface_id: { type: 'STRING', description: 'ID de la interfaz destino para bind_data_to_interface.' },
        data_model_id: { type: 'STRING', description: 'ID del modelo de datos para fix o vinculación.' },
        table_name: { type: 'STRING', description: 'Nombre técnico de la tabla SQL.' },
        attribute: { type: 'STRING', description: 'Nombre de la columna a vincular o corregir.' },
        foreign_key: { type: 'STRING', description: 'Referencia FK destino (ej. users(id)).' },
        fix_type: { type: 'STRING', enum: ['set_foreign_key', 'set_primary_key'] },
        apply: {
          type: 'BOOLEAN',
          description: 'cleanup_redundant_tables: true solo si el usuario pidió limpiar/retirar; false devuelve el plan.'
        },
        data_model_ids: {
          type: 'STRING',
          description: 'cleanup_redundant_tables: IDs de tablas redundantes separados por coma para limitar la limpieza.'
        }
      },
      required: ['operation']
    }
  },
  {
    name: 'memory_tool',
    description:
      'Memoria persistente del usuario en Pathcom (modelo Engram). save_memory guarda decisiones, preferencias, requisitos, riesgos o pendientes; reutilizar el mismo topic_key actualiza la memoria en lugar de duplicarla. search_memory busca en memorias previas; list_memories lista las recientes; forget_memory olvida una.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['save_memory', 'search_memory', 'list_memories', 'forget_memory'] },
        type: { type: 'STRING', enum: ['decision', 'preference', 'fact', 'requirement', 'risk', 'todo', 'summary'] },
        title: { type: 'STRING', description: 'Título breve y buscable de la memoria' },
        content: { type: 'STRING', description: 'Qué se decidió o aprendió, con el porqué si se conoce' },
        topic_key: {
          type: 'STRING',
          description: 'Clave estable tema/subtema (p. ej. "modelo-datos/clientes", "preferencias/formato-respuesta")'
        },
        scope: {
          type: 'STRING',
          enum: ['project', 'personal'],
          description: 'project = del proyecto activo; personal = preferencia del usuario en todos sus proyectos'
        },
        query: { type: 'STRING', description: 'search_memory: términos a buscar' },
        memory_id: { type: 'STRING', description: 'forget_memory: id de la memoria' },
        project_id: { type: 'STRING' },
        pinned: { type: 'BOOLEAN', description: 'Fijar para que siempre esté en el contexto' }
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

export const OPENAI_TOOLS = GEMINI_FUNCTION_DECLARATIONS.map((decl) => ({
  type: 'function',
  function: {
    name: decl.name,
    description: decl.description,
    parameters: convertSchemaTypesToLowercase(decl.parameters)
  }
}));
