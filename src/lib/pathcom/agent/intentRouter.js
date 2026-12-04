import { isPathcomStaffRole } from '../rbacPolicy.js';

export function parseDeterministicIntent(message = '', clientTimezone = 'America/Lima', actor = {}, contextProjectId = null) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const isStaff = isPathcomStaffRole(actor?.roleCode);

  const rememberMatch = text.match(/^(?:pathcom,?\s*)?(?:recuerda|recu[eé]rdame|anota|memoriza|guarda en (?:tu )?memoria)\s+(?:que\s+)?(.{4,})$/i);
  if (rememberMatch && actor?.userId) {
    const content = rememberMatch[1].trim();
    return {
      toolName: 'memory_tool',
      operation: 'save_memory',
      args: { title: content.slice(0, 80), content, project_id: contextProjectId || null }
    };
  }

  if (/(qu[eé]\s+recuerdas|qu[eé]\s+tienes\s+en\s+(tu\s+)?memoria|mis\s+memorias|lista(r)?\s+(las\s+)?memorias)/i.test(lower) && actor?.userId) {
    return { toolName: 'memory_tool', operation: 'list_memories', args: { project_id: contextProjectId || null } };
  }

  if (/(club|pathrimonio\s*fit|fitness|deportivo\s+fit)/i.test(lower)) {
    return {
      toolName: 'clubs_domain_tool',
      operation: 'list_clubs',
      args: {}
    };
  }

  const mentionsTables = /\b(tablas?|entidades|modelo\s+de\s+datos|esquema)\b/i.test(lower);
  const mentionsRedundancy = /(redundan|duplicad|repetid|sobrant|innecesari|obsolet|consolid)/i.test(lower);
  const wantsCleanup = /(limpi|depur|elimin|borr|retir|quit|archiv|consolid|unific|fusion)/i.test(lower);
  if (mentionsTables && (mentionsRedundancy || wantsCleanup) && !/vistas?|pantallas?|interfaz|interfaces/i.test(lower)) {
    return {
      toolName: 'sdd_intelligence_tool',
      operation: 'cleanup_redundant_tables',
      args: {
        project_id: argsProjectMatch(text, contextProjectId),
        apply: wantsCleanup
      }
    };
  }

  if (
    /(redundan|duplicad.*vistas?|vistas?\s+repet|solapamient.*(vista|interfaz|pantalla)|datos?\s+(importantes?|registrados?|ocultos?).*(interfaz|interfaces|vista|vistas|pantalla|mostrar)|mostrar.*datos.*(interfaz|interfaces|vista|pantalla)|cobertura.*datos|inteligencia\s+de\s+negocios|\bkpis?\b|m[eé]tricas?\s+de\s+negocio|gestionar\s+(los\s+)?roles|auditar\s+roles|roles?\s+(fantasma|hu[eé]rfan|sin\s+ficha)|mejora(r)?\s+el?\s*modelado\s+de\s+datos|claves?\s+for[aá]neas?\s+faltantes?)/i.test(
      lower
    )
  ) {
    let focus = 'all';
    if (/(inteligencia\s+de\s+negocios|\bkpis?\b|m[eé]tricas?\s+de\s+negocio)/i.test(lower) && !/roles|redundan|datos\s+sin|modelado/i.test(lower)) {
      focus = 'bi';
    } else if (/redundan|vistas?\s+repet|duplicad/i.test(lower) && !/roles|inteligencia|modelado/i.test(lower)) {
      focus = 'views';
    } else if (/datos?\s+(importantes?|registrados?|ocultos?).*(interfaz|vista|mostrar)|cobertura.*datos/i.test(lower) && !/roles|redundan|inteligencia|modelado/i.test(lower)) {
      focus = 'data_visibility';
    } else if (/modelado\s+de\s+datos|for[aá]neas?|tablas?\s+aislad/i.test(lower) && !/roles|redundan|inteligencia/i.test(lower)) {
      focus = 'data_model';
    } else if (/roles?/i.test(lower) && !/redundan|datos|modelado|inteligencia/i.test(lower)) {
      focus = 'roles';
    }

    return {
      toolName: 'sdd_intelligence_tool',
      operation: 'analyze_workspace_intelligence',
      args: {
        project_id: argsProjectMatch(text, contextProjectId),
        focus
      }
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

function argsProjectMatch(text = '', contextProjectId = null) {
  const lower = String(text || '').toLowerCase();
  if (/todos\s+los\s+proyectos|consolidado/i.test(lower)) return 'all';
  const m = String(text || '').match(/proyecto\s+["']?([a-zA-Z0-9_-]+)/i);
  if (m?.[1]) {
    const candidate = m[1].toLowerCase();
    if (!['actual', 'todos', 'activo', 'del', 'de', 'los', 'las'].includes(candidate)) {
      return candidate;
    }
  }
  return contextProjectId || 'all';
}
