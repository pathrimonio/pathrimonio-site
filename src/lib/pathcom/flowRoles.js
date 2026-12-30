import { findFlowByRef } from './flowRef.js';
import { pickPrimaryActor } from './actorMerge.js';
import { norm } from './intelligence/shared.js';

const ACCENTED = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' };

// «Administrador» no debe tocar «Administrador de Negocio»: es otro rol.
function mentionPattern(role, { atStart = false } = {}) {
  const body = [...norm(role)].map((c) => ACCENTED[c] || (/\s/.test(c) ? '\\s+' : c.replace(/[^\p{L}\d]/u, '\\$&'))).join('');
  const word = `${body}(?![\\p{L}\\d])(?!\\s+del?\\s)`;
  return atStart ? new RegExp(`^\\s*(?:(?:el|la|los|las)\\s+)?${word}`, 'iu') : new RegExp(`(?<![\\p{L}\\d])${word}`, 'giu');
}

const flowLabel = (f) => `${f.code || f.id} «${f.name}»`;

/**
 * Cambia el responsable de un proceso. Muchos pasos citan el rol solo en el texto porque no tenía ficha:
 * esos también cuentan, y el texto se actualiza para que no siga nombrando al rol anterior.
 */
export function planRoleReassignment({ workspace = {}, projectId, args = {} }) {
  if (!projectId || projectId === 'all') return { error: 'Elige un proyecto en el selector para preparar este cambio.' };
  const inProject = (item) => String(item?.projectId) === String(projectId);
  const flows = (workspace.businessFlows || workspace.flows || []).filter(inProject);
  const actors = (workspace.actors || []).filter(inProject);
  const { flow, ambiguous } = findFlowByRef(flows, args.flow || args.code);
  if (!flow) {
    if (ambiguous.length) return { ambiguous };
    return { error: `No encontré el proceso «${args.flow || args.code || ''}» en el proyecto.` };
  }

  const toName = String(args.to_role || '').trim();
  const to = pickPrimaryActor(actors.filter((a) => norm(a.name) === norm(toName)), flows);
  if (!to) {
    const available = [...new Set(actors.map((a) => a.name))].slice(0, 20).join(', ');
    return { flow, error: `No hay una ficha de rol llamada «${toName}». Roles disponibles: ${available || 'ninguno'}.` };
  }

  const fromName = String(args.from_role || '').trim();
  const stepNumbers = new Set((Array.isArray(args.step_numbers) ? args.step_numbers : []).map(Number).filter(Number.isInteger));
  if (!fromName && !stepNumbers.size) return { flow, error: 'Indica qué rol se reemplaza o en qué pasos.' };

  const nameById = new Map(actors.map((a) => [String(a.id), a.name]));
  const isFrom = (id) => Boolean(fromName) && norm(nameById.get(String(id))) === norm(fromName);
  const rename = (text) => (fromName ? String(text || '').replace(mentionPattern(fromName), () => to.name) : text);
  const startsWithFrom = (text) => Boolean(fromName) && mentionPattern(fromName, { atStart: true }).test(String(text || ''));

  const changedSteps = [];
  const steps = (flow.steps || []).map((step, i) => {
    const hasActor = nameById.has(String(step.actorId));
    const takesRole =
      stepNumbers.has(i + 1) || (!stepNumbers.size && (isFrom(step.actorId) || (!hasActor && (startsWithFrom(step.description) || startsWithFrom(step.label)))));
    const inReach = !stepNumbers.size || stepNumbers.has(i + 1);
    const next = {
      ...step,
      actorId: takesRole ? to.id : step.actorId,
      label: inReach ? rename(step.label) : step.label,
      description: inReach ? rename(step.description) : step.description
    };
    if (next.actorId === step.actorId && next.label === step.label && next.description === step.description) return step;
    changedSteps.push({ number: i + 1, label: next.label });
    return next;
  });
  const ownerChanged = !stepNumbers.size && isFrom(flow.ownerActorId);

  if (!changedSteps.length && !ownerChanged) {
    return { flow, to, error: fromName ? `Ningún paso de ${flowLabel(flow)} usa ni menciona el rol «${fromName}».` : `Esos pasos de ${flowLabel(flow)} ya tienen el rol «${to.name}».` };
  }
  return { flow, to, fromName, changedSteps, ownerChanged, updated: { ...flow, steps, ownerActorId: ownerChanged ? to.id : flow.ownerActorId } };
}
