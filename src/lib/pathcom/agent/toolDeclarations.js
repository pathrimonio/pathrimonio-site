import { canExecutePathcomTool } from '../rbacPolicy.js';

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
      'Da el estado real del proyecto elegido (get_project_status), lista proyectos, actualiza borradores e inspecciona lienzos y expedientes de Formalia con su flujo completo de roles, pasos, conexiones y métricas.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: {
          type: 'STRING',
          enum: ['get_project_status', 'list_projects', 'update_project_draft', 'get_formalia_summary', 'get_my_formalia_canvases'],
          description:
            'Usa get_project_status para «cómo va», avances, novedades, tareas o qué falta en el proyecto. Usa list_projects solo si preguntan qué proyectos hay. Usa get_formalia_summary (admin/collaborator) para inspeccionar los lienzos raíz del proyecto activo o get_my_formalia_canvases (user/partner) para los propios. Los lienzos ya vinculados como subproceso no se listan como independientes.'
        },
        focus: {
          type: 'STRING',
          enum: ['general', 'pending', 'changes'],
          description: 'Enfoque de get_project_status: general, lo pendiente o los cambios recientes.'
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
      'Analiza y gestiona roles/actores, detecta redundancias entre vistas UI, identifica datos importantes ocultos sin mostrarse en interfaces, diagnostica mejoras al modelado de datos y sintetiza KPIs de Inteligencia de Negocios. merge_duplicate_actors une en una sola las fichas repetidas de un rol (mismo nombre): deja un cambio esperando «confirmo».',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: {
          type: 'STRING',
          enum: [
            'analyze_workspace_intelligence',
            'register_missing_actor',
            'merge_duplicate_actors',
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
        names: { type: 'ARRAY', items: { type: 'STRING' }, description: 'merge_duplicate_actors: nombres de los roles repetidos. Todos en una sola llamada; vacío = todos los repetidos del proyecto.' },
        keep_ids: { type: 'ARRAY', items: { type: 'STRING' }, description: 'merge_duplicate_actors: ids de las fichas que deben quedar, solo si la persona los eligió.' },
        name: { type: 'STRING', description: 'Nombre del rol/actor a registrar formalmente.' },
        category: { type: 'STRING', description: 'Categoría del rol (Operativo, Directivo, etc.).' },
        kind: {
          type: 'STRING',
          enum: ['business', 'software_role'],
          description: 'business = actor del negocio; software_role = rol de usuario del software (perfil de acceso).'
        },
        permission_level: { type: 'STRING', description: 'Nivel de permiso del rol.' },
        description: { type: 'STRING', description: 'register_missing_actor: alcance del rol, con lo ya conversado (qué puede y qué no puede hacer).' },
        system_areas: { type: 'ARRAY', items: { type: 'STRING' }, description: 'register_missing_actor: áreas o acciones del sistema que puede usar.' },
        roles: {
          type: 'ARRAY',
          description: 'register_missing_actor: para registrar o completar varios roles, todos aquí en UNA sola llamada.',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              kind: { type: 'STRING', enum: ['business', 'software_role'] },
              category: { type: 'STRING' },
              permission_level: { type: 'STRING' },
              description: { type: 'STRING' },
              system_areas: { type: 'ARRAY', items: { type: 'STRING' } }
            },
            required: ['name']
          }
        },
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
  },
  {
    name: 'change_risk_tool',
    description:
      'Riesgos de cambios del software. assess_change evalúa impacto (historias, pantallas, tablas, procesos, reglas, actores) y riesgos de un cambio propuesto SIN aplicarlo: úsalo cuando el usuario pregunte "qué pasa si…", "qué riesgos tiene…" o pida un cambio que no tiene herramienta directa (eliminar un rol, borrar o renombrar una columna o tabla, eliminar una interfaz, regla o proceso). confirm_change aplica un cambio que quedó en pending_confirmation, SOLO si el usuario lo confirmó explícitamente en su último mensaje. cancel_change lo descarta. list_decisions muestra la bitácora de decisiones.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['assess_change', 'confirm_change', 'cancel_change', 'list_decisions'] },
        change_type: {
          type: 'STRING',
          enum: [
            'actor.create',
            'actor.delete',
            'actor.rename',
            'actor.permissions',
            'interface.bind_field',
            'interface.delete',
            'data.set_foreign_key',
            'data.set_primary_key',
            'data.deprecate_tables',
            'data.drop_table',
            'data.drop_column',
            'data.rename',
            'data.change_type',
            'flow.delete',
            'rule.change',
            'rule.delete',
            'story.delete',
            'content.publish',
            'other'
          ],
          description: 'Tipo del cambio propuesto (assess_change).'
        },
        target: { type: 'STRING', description: 'Nombre de la entidad: rol/actor, tabla, tabla.columna, título de interfaz, código o nombre de regla/proceso.' },
        target_id: { type: 'STRING', description: 'Id exacto de la entidad si se conoce.' },
        table_name: { type: 'STRING' },
        attribute: { type: 'STRING' },
        interface_id: { type: 'STRING' },
        foreign_key: { type: 'STRING', description: 'Referencia tabla(columna) para data.set_foreign_key.' },
        new_value: { type: 'STRING', description: 'Nuevo nombre, tipo o nivel de permiso propuesto.' },
        description: { type: 'STRING', description: 'El cambio tal como lo pidió el usuario.' },
        decision_id: { type: 'STRING', description: 'confirm_change/cancel_change: id de la decisión pendiente (si hay varias pendientes, el usuario debe escribir el código).' },
        status: { type: 'STRING', description: 'list_decisions: filtrar por estado.' },
        project_id: { type: 'STRING' }
      },
      required: ['operation']
    }
  },
  {
    name: 'flows_tool',
    description:
      'Procesos de negocio (PN, cómo opera la empresa), flujos de software (FS, cómo lo resuelve el sistema) y reglas de negocio (RN) del proyecto. list_flows muestra lo existente y el catálogo de roles, pantallas y tablas; create_flow crea o refina un proceso o flujo con sus pasos; create_rule registra una regla; delete_flow elimina un proceso o flujo; move_flow lo mueve a otro proyecto; reassign_role cambia qué rol hace los pasos de un proceso (los tres quedan esperando confirmación del usuario).',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['list_flows', 'create_flow', 'create_rule', 'delete_flow', 'move_flow', 'reassign_role'] },
        project_id: { type: 'STRING', description: 'Proyecto donde está hoy el proceso o flujo.' },
        offset: { type: 'NUMBER', description: 'list_flows: desde qué posición seguir (next_offset del resultado anterior).' },
        from_role: { type: 'STRING', description: 'reassign_role: rol que se reemplaza, aunque solo aparezca en el texto de los pasos.' },
        to_role: { type: 'STRING', description: 'reassign_role: rol que queda (nombre exacto de una ficha existente).' },
        step_numbers: { type: 'ARRAY', items: { type: 'NUMBER' }, description: 'reassign_role: solo estos pasos (1 = primero de list_flows).' },
        flow: { type: 'STRING', description: 'delete_flow/move_flow/reassign_role: código del proceso o flujo (PN-003, FS-001). Usa el código: los nombres se repiten.' },
        target_project_id: { type: 'STRING', description: 'move_flow: proyecto destino.' },
        kind: { type: 'STRING', enum: ['business', 'software'], description: 'create_flow: business = proceso de negocio; software = flujo del sistema.' },
        name: { type: 'STRING', description: 'Nombre del proceso, flujo o regla. Repetir un nombre existente lo actualiza.' },
        objective: { type: 'STRING' },
        module: { type: 'STRING', description: 'Módulo o área (Ventas, Caja, Inventario...).' },
        trigger_event: { type: 'STRING', description: 'Qué dispara el flujo.' },
        expected_outcome: { type: 'STRING', description: 'Resultado esperado al terminar.' },
        owner: { type: 'STRING', description: 'Rol responsable (nombre exacto del catálogo).' },
        implements: { type: 'STRING', description: 'Solo software: código o nombre del proceso de negocio que implementa.' },
        steps: {
          type: 'ARRAY',
          description:
            'Pasos en orden. Sin "next" cada paso sigue al siguiente de la lista. En una decisión pon next con cada rama, y en el último paso de cada rama pon next hacia donde continúa (si no, caería en la rama siguiente).',
          items: {
            type: 'OBJECT',
            properties: {
              label: { type: 'STRING', description: 'Acción corta en infinitivo (Registrar pedido, Validar stock).' },
              type: { type: 'STRING', enum: ['start', 'task', 'system', 'decision', 'end'], description: 'task = lo hace una persona; system = lo hace el software.' },
              description: { type: 'STRING' },
              actor: { type: 'STRING', description: 'Rol que ejecuta el paso (nombre del catálogo).' },
              interface: { type: 'STRING', description: 'Pantalla donde ocurre (título del catálogo).' },
              tables: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Tablas que lee o escribe.' },
              rules: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Códigos o nombres de reglas que aplica.' },
              next: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    step: { type: 'NUMBER', description: 'Número (1 = primero) del paso destino.' },
                    label: { type: 'STRING', description: 'Condición de la rama (Sí, No, Stock insuficiente...).' }
                  }
                }
              }
            }
          }
        },
        statement: { type: 'STRING', description: 'create_rule: enunciado verificable de la regla.' },
        category: { type: 'STRING', enum: ['validation', 'calculation', 'permission', 'constraint', 'policy', 'automation'] },
        source: { type: 'STRING', description: 'create_rule: de dónde sale la regla (normativa, gerencia, código...).' }
      },
      required: ['operation']
    }
  },
  {
    name: 'formalia_canvas_tool',
    description:
      'Lee, analiza y agrupa los lienzos de Formalia (diagramas de procesos por rol). list_canvases lista los lienzos con su padre y subprocesos; analyze_canvas devuelve roles, pasos, cuellos de botella, pasos desconectados, proceso padre y subprocesos; group_subprocesses vincula lienzos como subprocesos de un lienzo principal (queda pendiente de «confirmo» y el resultado dice qué se guardó de verdad). Solo ve los lienzos del proyecto activo; con "Todos los Proyectos" ve todos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['list_canvases', 'analyze_canvas', 'group_subprocesses'] },
        project_id: { type: 'STRING', description: 'Solo con "Todos los Proyectos" activo: filtra por un proyecto. Con un proyecto activo se ignora otro valor.' },
        session_id: { type: 'STRING', description: 'analyze_canvas: ID del lienzo (FIA-...), de list_canvases.' },
        query: { type: 'STRING', description: 'analyze_canvas: título del lienzo si no tienes el ID.' },
        include_subprocesses: { type: 'BOOLEAN', description: 'analyze_canvas: incluye también el análisis de cada subproceso vinculado.' },
        groups: {
          type: 'ARRAY',
          description: 'group_subprocesses: cada grupo es un lienzo principal y los lienzos que pasan a ser sus subprocesos. Usa IDs reales (FIA-...) de list_canvases.',
          items: {
            type: 'OBJECT',
            properties: {
              parent_session_id: { type: 'STRING', description: 'ID del lienzo principal.' },
              child_session_ids: { type: 'ARRAY', items: { type: 'STRING' }, description: 'IDs de los lienzos que serán subprocesos.' },
              actor_id: { type: 'STRING', description: 'Opcional: carril (rol) del lienzo principal donde ubicar los subprocesos.' }
            },
            required: ['parent_session_id', 'child_session_ids']
          }
        }
      },
      required: ['operation']
    }
  },
  {
    name: 'stories_tool',
    description:
      'Historias de usuario del proyecto activo (sección «Historias de usuario» del portal). list_stories las lista; create_stories las registra de verdad en la base con sus criterios de aceptación y devuelve los IDs (US-...) verificados. Es la única forma de registrar historias: memory_tool no las registra en esa sección.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['list_stories', 'create_stories'] },
        project_id: { type: 'STRING', description: 'Solo con "Todos los Proyectos" activo: proyecto de las historias.' },
        offset: { type: 'NUMBER', description: 'list_stories: desde qué posición seguir (next_offset del resultado anterior).' },
        stories: {
          type: 'ARRAY',
          description: 'create_stories: historias en formato Como <role> quiero <action> para <benefit>.',
          items: {
            type: 'OBJECT',
            properties: {
              module: { type: 'STRING', description: 'Módulo o proceso (p. ej. el lienzo de Formalia de origen).' },
              role: { type: 'STRING', description: 'Rol o actor ("Como ...").' },
              action: { type: 'STRING', description: 'Qué quiere hacer ("quiero ...").' },
              benefit: { type: 'STRING', description: 'Para qué ("para ...").' },
              priority: { type: 'STRING', enum: ['Alta', 'Media', 'Baja'] },
              criteria: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Criterios de aceptación.' }
            },
            required: ['role', 'action']
          }
        }
      },
      required: ['operation']
    }
  },
  {
    name: 'local_repo_tool',
    description:
      'Lee el código real de los proyectos de software en el equipo del usuario (solo con el portal en localhost): estructura de carpetas, contenido de archivos y búsqueda de texto. Solo lectura; nunca devuelve secretos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operation: { type: 'STRING', enum: ['list_repos', 'list_tree', 'read_file', 'search_code'] },
        project_id: { type: 'STRING', description: 'Proyecto cuyo repositorio se lee (por defecto el proyecto activo).' },
        path: { type: 'STRING', description: 'Ruta relativa a la raíz del repositorio (carpeta para list_tree/search_code, archivo para read_file).' },
        depth: { type: 'NUMBER', description: 'list_tree: niveles de carpetas (1-3).' },
        query: { type: 'STRING', description: 'search_code: texto a buscar (nombre de función, componente, tabla, ruta...).' },
        start_line: { type: 'NUMBER', description: 'read_file: primera línea (para archivos largos).' },
        end_line: { type: 'NUMBER', description: 'read_file: última línea.' }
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

/** Solo las herramientas y operaciones que el rol puede ejecutar. El servidor vuelve a comprobarlo al ejecutarlas. */
export function toolDeclarationsFor({ actor, featureFlags, hasLocalRepos = false }) {
  return GEMINI_FUNCTION_DECLARATIONS.flatMap((decl) => {
    if (decl.name === 'local_repo_tool' && !hasLocalRepos) return [];
    const operation = decl.parameters.properties.operation;
    const allowed = operation.enum.filter(
      (op) => canExecutePathcomTool({ roleCode: actor?.roleCode, toolName: decl.name, operation: op, featureFlags, actorUserId: actor?.userId || null }).allowed
    );
    if (!allowed.length) return [];
    if (allowed.length === operation.enum.length) return [decl];
    const properties = { ...decl.parameters.properties, operation: { ...operation, enum: allowed } };
    return [{ ...decl, parameters: { ...decl.parameters, properties } }];
  });
}

export const toOpenAiTools = (declarations) => declarations.map((decl) => ({
  type: 'function',
  function: {
    name: decl.name,
    description: decl.description,
    parameters: convertSchemaTypesToLowercase(decl.parameters)
  }
}));
