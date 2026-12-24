import { RULE_CODE_PREFIX, nextCode, normalizeFlow, normalizeRule } from './flowModel.js';
import {
  formaliaFlowId,
  formaliaRulePrefix,
  formaliaSessionName,
  formaliaSessionToFlow,
  formaliaSessionToSoftwareFlow,
  formaliaSoftwareFlowId
} from './formaliaImport.js';
import { cleanText, foldText, stableHash } from '../formalia/stepDetails.js';

const ruleCategory = (text) => {
  const folded = foldText(text);
  if (/\b(calcul|suma|porcentaje|descuento|comision|igv|recargo)|\d\s*%/.test(folded)) return 'calculation';
  if (/\b(solo (el|la|los|las)|autoriza|aprueba|permiso|puede(n)? (ver|editar|aprobar|anular))/.test(folded)) return 'permission';
  if (/\b(maximo|minimo|limite|tope|no se puede|nunca|hasta)\b/.test(folded)) return 'constraint';
  if (/\b(automatic|notifica|avisa|envia)/.test(folded)) return 'automation';
  return 'validation';
};

const comparable = ({ createdAt, updatedAt, author, ...rest }) => JSON.stringify(rest);

export const sameRecord = (a, b, normalize = normalizeFlow) => comparable(normalize(a)) === comparable(normalize(b));

function planRules(session, { projectId, rules, flows, author, canvasName }) {
  const prefix = formaliaRulePrefix(session.session_id);
  const byStatement = new Map(rules.map((rule) => [foldText(rule.statement), rule]));
  const idsByStep = new Map();
  const toSave = new Map();
  const activeIds = new Set();
  let known = [...rules];

  const graph = session.process_graph || {};
  const mentions = [
    ...(graph.steps || []).flatMap((step) => (step.business_rules || []).map((text) => ({ text, stepId: step.id }))),
    ...(graph.notes || []).filter((note) => note.kind === 'regla').map((note) => ({ text: note.text, stepId: note.step_id || null }))
  ];
  for (const { text, stepId } of mentions) {
    const statement = cleanText(text);
    if (!statement) continue;
    let rule = byStatement.get(foldText(statement));
    if (!rule) {
      rule = normalizeRule({
        id: `${prefix}${stableHash(statement)}`,
        projectId,
        code: nextCode(RULE_CODE_PREFIX, known),
        name: statement.length > 70 ? `${statement.slice(0, 67).trimEnd()}…` : statement,
        statement,
        category: ruleCategory(statement),
        status: 'active',
        source: `Formalia · ${canvasName}`,
        author
      });
      byStatement.set(foldText(statement), rule);
      known = [...known, rule];
      toSave.set(rule.id, rule);
    } else if (rule.id.startsWith(prefix) && rule.status === 'deprecated') {
      rule = { ...rule, status: 'active' };
      toSave.set(rule.id, rule);
    }
    activeIds.add(rule.id);
    if (stepId === null) continue;
    const linked = idsByStep.get(String(stepId)) || [];
    if (!linked.includes(rule.id)) idsByStep.set(String(stepId), [...linked, rule.id]);
  }

  // Una regla que el lienzo ya no menciona se deroga en vez de borrarse; si otro flujo la usa, sigue vigente.
  const ownFlowIds = new Set([formaliaFlowId(session.session_id), formaliaSoftwareFlowId(session.session_id)]);
  const usedElsewhere = new Set(
    flows.filter((f) => !ownFlowIds.has(f.id)).flatMap((f) => (f.steps || []).flatMap((s) => s.ruleIds || []))
  );
  for (const rule of rules) {
    if (rule.id.startsWith(prefix) && !activeIds.has(rule.id) && rule.status !== 'deprecated' && !usedElsewhere.has(rule.id)) {
      toSave.set(rule.id, { ...rule, status: 'deprecated' });
    }
  }
  return { idsByStep, toSave: [...toSave.values()] };
}

const twinModeledByHand = (name, kind, flows) =>
  flows.find((f) => f.kind === kind && !String(f.id).startsWith('FLOW-FRM-') && foldText(f.name) === foldText(name)) || null;

const flowAction = (flow, flows) => {
  const existing = flows.find((f) => f.id === flow.id);
  if (!existing) return 'created';
  return sameRecord(existing, flow) ? 'unchanged' : 'updated';
};

/**
 * Qué hay que escribir para que Procesos y Flujos refleje el lienzo: su proceso de negocio (PN), el flujo de
 * software que lo implementa (FS) y las reglas mencionadas. Un registro modelado a mano nunca se sobrescribe.
 */
export function planFormaliaRegistry(session, { projectId, flows = [], rules = [], actors = [], author = null } = {}) {
  const canvasName = formaliaSessionName(session) || session?.session_id || 'Formalia';
  const plan = { rules: [], entries: [], conflicts: [] };
  if (!session?.process_graph?.steps?.length) return plan;

  const { idsByStep, toSave } = planRules(session, { projectId, rules, flows, author, canvasName });
  const options = { projectId, flows, actors, author, ruleIdsByStep: idsByStep };
  const process = formaliaSessionToFlow(session, options);
  const processTwin = flows.some((f) => f.id === process.id) ? null : twinModeledByHand(process.name, 'business', flows);
  if (processTwin) plan.conflicts.push(processTwin);
  else plan.entries.push({ flow: process, action: flowAction(process, flows) });

  const software = formaliaSessionToSoftwareFlow(session, options);
  const previousSoftware = flows.find((f) => f.id === formaliaSoftwareFlowId(session.session_id));
  if (software) {
    const linked = processTwin ? { ...software, implementsFlowId: processTwin.id } : software;
    plan.entries.push({ flow: linked, action: flowAction(linked, flows) });
  } else if (previousSoftware && previousSoftware.status !== 'obsolete') {
    plan.entries.push({ flow: normalizeFlow({ ...previousSoftware, status: 'obsolete' }), action: 'updated' });
  }

  plan.rules = toSave;
  return plan;
}

