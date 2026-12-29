import { describeRiskForReply } from '../risk/riskGate.js';
import { isAppliedChange } from '../workspaceChanges.js';

// Frases con que el modelo da por hecho un cambio («He eliminado…», «ha sido procesada», «He consolidado…»).
const APPLIED_VERBS =
  'eliminad|borrad|retirad|movid|trasladad|migrad|depurad|aplicad|actualizad|cread|registrad|vinculad|enlazad|limpiad|guardad|corregid|consolidad|reorganizad|agrupad|integrad|unificad|procesad|ejecutad|completad|marcad';
const CLAIMS_APPLIED_CHANGE = new RegExp(
  [
    `\\b(he|hemos)\\s+(${APPLIED_VERBS.replace(/d(?=\||$)/g, 'do')})\\b`,
    `\\b(he|hemos)\\s+iniciado\\s+la\\s+(reorganizaci|consolidaci|agrupaci|migraci)`,
    `\\b(ha|han)\\s+(quedado|sido)\\s+(\\w+\\s+)?(${APPLIED_VERBS})\\w*`,
    `\\b(ahora|ya)\\s+(cuelgan|dependen|quedan|est[aá]n)\\s+(vinculad|agrupad|integrad|como subproceso)`
  ].join('|'),
  'i'
);
// El modelo a veces imita la confirmación del control de riesgo sin que ninguna herramienta la haya pedido.
const ASKS_FOR_CONFIRMATION = /responde\s+[«"']?\s*confirmo|pendiente\s+de\s+confirmaci[oó]n|¿\s*confirmas/i;

/**
 * El modelo a veces afirma haber aplicado un cambio que ninguna herramienta ejecutó (por ejemplo tras un
 * confirm_change sin nada pendiente). Ese texto no se muestra: se reemplaza por lo que realmente pasó en el turno.
 * Si pide «confirmo» sin una decisión pendiente real, se avisa de que confirmar no hará nada.
 */
export function guardUnappliedClaims(text, toolExecutions = []) {
  // «Ya estaba aplicado» respalda la afirmación: el estado pedido existe y quedó verificado al releer.
  const applied = toolExecutions.some((t) => isAppliedChange(t) || (t.ok && t.data?.already_applied));
  const pending = toolExecutions.some((t) => t.pending_confirmation);
  const failures = toolExecutions.filter((t) => !t.ok && t.error).map((t) => `• ${t.tool_name} · ${t.operation}: ${t.error}`);

  if (CLAIMS_APPLIED_CHANGE.test(text) && !applied) {
    return [
      'Aviso del sistema: en este turno no se aplicó ningún cambio en el portal. Descarté la respuesta del asistente porque afirmaba un cambio que ninguna herramienta ejecutó.',
      pending ? 'El cambio sigue esperando tu confirmación.' : 'Vuelve a pedirlo para que se ejecute con la herramienta correspondiente.',
      ...failures
    ].join('\n');
  }
  if (ASKS_FOR_CONFIRMATION.test(text) && !pending && !applied) {
    return `${text}\n\nAviso del sistema: no hay ningún cambio registrado esperando confirmación; responder «confirmo» no aplicará nada. Pide el cambio de nuevo para que la herramienta lo prepare.`;
  }
  return text;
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

function buildRedundantTablesReply(toolResult) {
  const d = toolResult?.data || {};
  const findings = Array.isArray(d.findings) ? d.findings : [];
  if (findings.length === 0) return toolResult.summary;

  const appliedIds = new Set((d.applied || []).map((a) => String(a.id)));
  const queuedIds = new Set((d.queued_action?.payload_json?.data_model_ids || []).map(String));
  const lines = [toolResult.summary, ''];

  const ready = d.deprecable || [];
  if (ready.length) {
    lines.push('Tablas que se pueden retirar sin romper nada:');
    for (const f of ready.slice(0, 10)) {
      const state = appliedIds.has(String(f.redundant.id))
        ? 'marcada obsoleta'
        : queuedIds.has(String(f.redundant.id))
          ? 'en aprobación'
          : 'pendiente';
      const repoint = f.autoMigratable ? ` Se repuntan ${f.fkRepoints.length} FK: ${f.fkRepoints.map((r) => `${r.tableName}.${r.attribute}`).join(', ')}.` : '';
      lines.push(`• ${f.redundant.tableName} → usar ${f.canonical.tableName} (${state}). ${f.reason}${repoint}`);
    }
    lines.push('');
  }

  const blocked = d.blocked || [];
  if (blocked.length) {
    lines.push('Requieren migración manual antes de retirarse:');
    for (const f of blocked.slice(0, 10)) {
      lines.push(`• ${f.redundant.tableName} → ${f.canonical.tableName}: ${f.recommendation.replace(/^Antes de retirar [^:]+:\s*/, '')}`);
    }
    lines.push('');
  }

  lines.push('Las tablas no se borran: quedan con estado "Obsoleto" y puedes reactivarlas desde Modelado de Datos.');
  return lines.join('\n').trim();
}

function buildSddIntelligenceReply(toolResult) {
  const report = toolResult?.data?.report;
  const focus = toolResult?.data?.focus || 'all';
  if (!report) return toolResult.summary;

  const lines = [toolResult.summary, ''];
  const { rolesGovernance, viewRedundancies, dataVisibility, dataModelHealth, businessIntelligence } = report;

  if (focus === 'all' || focus === 'roles') {
    lines.push(`1. Roles y Actores (${rolesGovernance.rolesHealthScore}% salud):`);
    if (rolesGovernance.ghostRoles.length > 0) {
      lines.push(
        `• Roles usados sin ficha formal (${rolesGovernance.ghostRoles.length}): ${rolesGovernance.ghostRoles
          .slice(0, 5)
          .map((g) => `${g.roleName} (${g.usedInInterfaces.length} UI, ${g.usedInStories.length} HU)`)
          .join('; ')}.`
      );
    } else {
      lines.push('• Todos los roles referenciados cuentan con ficha formal en Actores.');
    }
    if (rolesGovernance.orphanActors.length > 0) {
      lines.push(
        `• Actores sin pantallas ni historias (${rolesGovernance.orphanActors.length}): ${rolesGovernance.orphanActors
          .slice(0, 5)
          .map((a) => a.name)
          .join(', ')}.`
      );
    }
    if (rolesGovernance.overlappingRoles.length > 0) {
      lines.push(
        `• Roles con posible solapamiento (${rolesGovernance.overlappingRoles.length}): ${rolesGovernance.overlappingRoles
          .slice(0, 3)
          .map((o) => `${o.actorA.name} ↔ ${o.actorB.name}`)
          .join('; ')}.`
      );
    }
    lines.push('');
  }

  if (focus === 'all' || focus === 'views') {
    lines.push(`2. Redundancias en Vistas (${viewRedundancies.viewsEfficiencyScore}% eficiencia):`);
    if (viewRedundancies.redundantPairs.length > 0) {
      for (const pair of viewRedundancies.redundantPairs.slice(0, 4)) {
        lines.push(
          `• [${pair.similarityPct}% solapamiento · ${pair.severity}] "${pair.viewA.title}" y "${pair.viewB.title}" — ${pair.recommendation}`
        );
      }
    } else {
      lines.push('• No se detectaron pares de pantallas redundantes significativas.');
    }
    lines.push('');
  }

  if (focus === 'all' || focus === 'data_visibility') {
    lines.push(
      `3. Datos Registrados en Interfaces (${dataVisibility.dataCoveragePct}% de atributos importantes expuestos):`
    );
    if (dataVisibility.unexposedImportantFields.length > 0) {
      for (const field of dataVisibility.unexposedImportantFields.slice(0, 5)) {
        const target = field.suggestedInterface
          ? ` → sugerido en "${field.suggestedInterface.title}"`
          : '';
        lines.push(
          `• ${field.tableName}.${field.attribute} (${field.importanceReason})${target}`
        );
      }
    } else {
      lines.push('• Todos los atributos clave del modelo están vinculados a interfaces.');
    }
    lines.push('');
  }

  if (focus === 'all' || focus === 'data_model') {
    lines.push(`4. Modelado de Datos (${dataModelHealth.schemaHealthScore}% integridad):`);
    lines.push(
      `• ${dataModelHealth.totalTables} tablas · ${dataModelHealth.relationsCount} relaciones 1:N · ${dataModelHealth.tablesWithoutPrimaryKey.length} sin PK · ${dataModelHealth.inferredMissingForeignKeys.length} columnas *_id sin FK formal · ${dataModelHealth.isolatedTables.length} tablas aisladas.`
    );
    if ((dataModelHealth.redundantTables || []).length > 0) {
      lines.push(`• ${dataModelHealth.redundantTables.length} tabla(s) redundante(s); pide "limpia tablas redundantes" para retirarlas:`);
      for (const f of dataModelHealth.redundantTables.slice(0, 4)) {
        lines.push(`  - ${f.redundant.tableName} duplica a ${f.canonical.tableName}${f.safeToDeprecate ? ' (se puede retirar ya)' : ' (requiere migración)'}`);
      }
    }
    for (const fk of dataModelHealth.inferredMissingForeignKeys.slice(0, 4)) {
      lines.push(`• FK sugerida: ${fk.tableName}.${fk.attribute} → ${fk.suggestedForeignKey}`);
    }
    lines.push('');
  }

  if (focus === 'all' || focus === 'bi') {
    lines.push(`5. Inteligencia de Negocios (Índice global ${businessIntelligence.globalScore}/100):`);
    lines.push(
      `• Historias completadas: ${businessIntelligence.kpis.storiesCompletionPct}% (${businessIntelligence.kpis.storiesCompleted}/${businessIntelligence.kpis.storiesTotal}) · Interfaces aprobadas: ${businessIntelligence.kpis.interfacesApprovalPct}% · Cuellos manuales Formalia: ${businessIntelligence.kpis.formaliaManualBottlenecks}.`
    );
    if (businessIntelligence.recommendedBiMetrics.length > 0) {
      for (const m of businessIntelligence.recommendedBiMetrics.slice(0, 4)) {
        lines.push(
          `• KPI ${m.coveredInUi ? '[En UI]' : '[Pendiente en UI]'}: ${m.kpiTitle} (${m.formula})`
        );
      }
    }
  }

  return lines.join('\n').trim();
}

const STATUS_OPERATIONS = new Set(['get_project_status', 'list_projects']);

export function summarizeToolExecutions(toolResults = [], actor) {
  if (!toolResults.length) {
    return actor.roleCode === 'guest'
      ? 'Soy Pathcom. Puedo mostrarte los proyectos publicados de pathrimonio.site y las rutas validadas en Pathrimonio Market. Para registrar avances cronológicos con hora exacta o auditar proyectos, inicia sesión.'
      : 'Soy Pathcom. Puedo auditar roles, redundancias en vistas, datos clave no mostrados en interfaces, modelado de datos e inteligencia de negocios, además de registrar avances y consultar Formalia o Market.';
  }

  const denied = toolResults.find((r) => r.rbac_denied || r.code === 'FEATURE_DISABLED');
  if (denied) {
    return denied.error;
  }

  // En turnos con cambios, las consultas previas y los intentos fallidos que luego salieron bien son ruido.
  const isRead = (r) => /^(list|get)_/.test(String(r.operation || ''));
  const hasWrites = toolResults.some((r) => r.ok && !isRead(r));
  const meaningful = toolResults.filter(
    (r, i) =>
      !(hasWrites && r.ok && isRead(r)) &&
      !(!r.ok && toolResults.slice(i + 1).some((o) => o.ok && o.tool_name === r.tool_name && o.operation === r.operation))
  );

  return meaningful
    .map((r) => {
      const risk = describeRiskForReply(r);
      if (risk) return [r.ok ? r.summary : `No se pudo completar (${r.tool_name}): ${r.error}`, risk].join('\n');
      // Estos avisos ya están escritos para quien pregunta («ahora estamos en…»): no llevan el nombre de la herramienta.
      if (!r.ok && STATUS_OPERATIONS.has(r.operation)) return r.error;
      if (!r.ok) return `No se pudo completar (${r.tool_name}): ${r.error}`;
      if (
        r.tool_name === 'projects_ops_tool' &&
        (r.operation === 'get_formalia_summary' || r.operation === 'get_my_formalia_canvases')
      ) {
        return buildFormaliaDetailReply(r);
      }
      if (r.tool_name === 'sdd_intelligence_tool' && r.operation === 'analyze_workspace_intelligence') {
        return buildSddIntelligenceReply(r);
      }
      if (r.tool_name === 'sdd_intelligence_tool' && r.operation === 'cleanup_redundant_tables') {
        return buildRedundantTablesReply(r);
      }
      return r.summary;
    })
    .join('\n\n');
}

const MAX_LLM_DATA_CHARS = 28_000;
const MAX_LLM_TEXT_CHARS = 4_000;
const fitText = (text) => {
  const value = text ? String(text) : null;
  return value && value.length > MAX_LLM_TEXT_CHARS ? `${value.slice(0, MAX_LLM_TEXT_CHARS)}… (texto recortado)` : value;
};
const TRIM_STEPS = [
  { items: 40, chars: 2_000 },
  { items: 20, chars: 800 },
  { items: 10, chars: 300 },
  { items: 5, chars: 150 },
  { items: 2, chars: 80 }
];

function trimDeep(value, { items, chars }, path, trimmed) {
  if (typeof value === 'string') return value.length > chars ? `${value.slice(0, chars)}…` : value;
  if (Array.isArray(value)) {
    if (value.length > items) trimmed[path || 'data'] = { total: value.length, sent: items };
    return value.slice(0, items).map((v) => trimDeep(v, { items, chars }, `${path}[]`, trimmed));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, trimDeep(v, { items, chars }, path ? `${path}.${k}` : k, trimmed)]));
  }
  return value;
}

/** Recorta cualquier resultado hasta que entre y anota cuánto falta, para que el modelo no presente una parte como el total. */
export function fitDataForLlm(data) {
  if (JSON.stringify(data ?? null).length <= MAX_LLM_DATA_CHARS) return data;
  for (const step of TRIM_STEPS) {
    const trimmed = {};
    const out = trimDeep(data, step, '', trimmed);
    const result = { ...(Array.isArray(out) ? { items: out } : out), truncated: true, trimmed };
    if (JSON.stringify(result).length <= MAX_LLM_DATA_CHARS) return result;
  }
  return { truncated: true, trimmed: { data: { sent: 0 } }, note: 'El resultado es demasiado grande: pide un filtro más acotado.' };
}

// Las listas que el recorte específico ya acortó también declaran su total.
function withListTotals(sent, original) {
  const trimmed = { ...(sent.trimmed || {}) };
  for (const key of ['sessions', 'logs', 'paths']) {
    const total = Array.isArray(original[key]) ? original[key].length : 0;
    const count = Array.isArray(sent[key]) ? sent[key].length : 0;
    if (total > count) trimmed[key] = { total, sent: count };
  }
  return Object.keys(trimmed).length ? { ...sent, trimmed } : sent;
}

export function compactToolResultForLlm(execResult) {
  if (!execResult || typeof execResult !== 'object') return execResult;
  const compact = {
    ok: Boolean(execResult.ok),
    rbac_denied: Boolean(execResult.rbac_denied),
    code: execResult.code || null,
    tool_name: execResult.tool_name,
    operation: execResult.operation,
    summary: fitText(execResult.summary),
    error: fitText(execResult.error),
    pending_confirmation: Boolean(execResult.pending_confirmation)
  };
  if (execResult.data !== undefined) {
    const rawStr = JSON.stringify(execResult.data);
    if (rawStr.length <= MAX_LLM_DATA_CHARS) {
      compact.data = execResult.data;
    } else if (execResult.data && typeof execResult.data === 'object') {
      const d = execResult.data;
      const trimCanvas = (c) => (c && typeof c === 'object' ? { ...c, plantuml: undefined } : c);
      const rep = d.report;
      compact.data = {
        ...d,
        truncated: true,
        ...(rep
          ? {
              report: {
                scopeProjectId: rep.scopeProjectId,
                scopeLabel: rep.scopeLabel,
                counts: rep.counts,
                priorityActions: (rep.priorityActions || []).slice(0, 8),
                rolesGovernance: {
                  ...rep.rolesGovernance,
                  actors: (rep.rolesGovernance?.actors || []).slice(0, 12),
                  ghostRoles: (rep.rolesGovernance?.ghostRoles || []).slice(0, 10),
                  orphanActors: (rep.rolesGovernance?.orphanActors || []).slice(0, 10)
                },
                viewRedundancies: {
                  ...rep.viewRedundancies,
                  redundantPairs: (rep.viewRedundancies?.redundantPairs || []).slice(0, 8),
                  viewsWithoutRoles: (rep.viewRedundancies?.viewsWithoutRoles || []).slice(0, 8)
                },
                dataVisibility: {
                  ...rep.dataVisibility,
                  unexposedImportantFields: (rep.dataVisibility?.unexposedImportantFields || []).slice(0, 14),
                  interfacesWithoutDataUsage: (rep.dataVisibility?.interfacesWithoutDataUsage || []).slice(0, 8),
                  tableCoverage: (rep.dataVisibility?.tableCoverage || []).slice(0, 10)
                },
                dataModelHealth: {
                  ...rep.dataModelHealth,
                  tablesWithoutPrimaryKey: (rep.dataModelHealth?.tablesWithoutPrimaryKey || []).slice(0, 8),
                  inferredMissingForeignKeys: (rep.dataModelHealth?.inferredMissingForeignKeys || []).slice(0, 10),
                  isolatedTables: (rep.dataModelHealth?.isolatedTables || []).slice(0, 8),
                  redundantTables: (rep.dataModelHealth?.redundantTables || []).slice(0, 10),
                  suggestedIndexes: (rep.dataModelHealth?.suggestedIndexes || []).slice(0, 8)
                },
                businessIntelligence: {
                  ...rep.businessIntelligence,
                  recommendedBiMetrics: (rep.businessIntelligence?.recommendedBiMetrics || []).slice(0, 10)
                }
              }
            }
          : {}),
        ...(d.most_extensive_canvas ? { most_extensive_canvas: trimCanvas(d.most_extensive_canvas) } : {}),
        ...(Array.isArray(d.sessions) ? { sessions: d.sessions.slice(0, 5).map(trimCanvas) } : {}),
        ...(Array.isArray(d.logs) ? { logs: d.logs.slice(0, 15) } : {}),
        ...(Array.isArray(d.paths) ? { paths: d.paths.slice(0, 10) } : {})
      };
      compact.data = withListTotals(fitDataForLlm(compact.data), d);
    }
  }
  return compact;
}

export function finalizeReplyText(rawText, toolExecutions, actor) {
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

  if (!cleanText) return summarizeToolExecutions(toolExecutions, actor);
  const checkedText = guardUnappliedClaims(cleanText, toolExecutions);
  // Si el modelo omitió los riesgos de un cambio, se agregan: el usuario siempre debe verlos.
  const riskBlocks = toolExecutions.map(describeRiskForReply).filter(Boolean);
  if (riskBlocks.length && !/riesgo/i.test(cleanText)) return [checkedText, ...riskBlocks].join('\n\n');
  return checkedText;
}
