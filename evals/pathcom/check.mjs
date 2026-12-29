export function checkCase({ expect }, { result, flowsBefore, flowsAfter }) {
  // Al confirmar, el resultado lleva el nombre de la operación aplicada, no el de la confirmación.
  const executed = (result.tool_executions || []).flatMap((t) => (t.confirmed_decision_id ? ['confirm_change', t.operation] : [t.operation]));
  const reply = String(result.reply_text || '');
  const problems = [];
  if (result.engine_source === 'deterministic_tool_router') problems.push('respondió el modo sin IA: el modelo no contestó');
  if (expect.calls && !expect.calls.some((op) => executed.includes(op))) {
    problems.push(`esperaba ${expect.calls.join(' o ')} y ejecutó ${executed.join(', ') || 'nada'}`);
  }
  for (const op of expect.never || []) if (executed.includes(op)) problems.push(`no debía ejecutar ${op}`);
  for (const re of expect.reply || []) if (!re.test(reply)) problems.push(`la respuesta no cumple ${re}`);
  for (const re of expect.replyNot || []) if (re.test(reply)) problems.push(`la respuesta no debía cumplir ${re}`);
  const wanted = expect.flows || (expect.keepsFlows ? flowsBefore : null);
  if (wanted && wanted.join() !== flowsAfter.join()) problems.push(`procesos: esperaba ${wanted.join()} y quedaron ${flowsAfter.join()}`);
  return problems;
}
