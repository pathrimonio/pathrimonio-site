/**
 * Columna de cada paso en el diagrama de carriles: el camino más largo desde el inicio, sin contar las flechas que
 * vuelven atrás. Contarlas («corrige y vuelve a revisar») empujaba los pasos sin fin y dejaba el diagrama en blanco.
 */
export function computeStepColumns(steps = [], transitions = []) {
  const order = steps.map((s) => s.id);
  const known = new Set(order);
  const links = transitions.filter((t) => known.has(t.from) && known.has(t.to) && t.from !== t.to);
  if (links.length === 0) return new Map(order.map((id, i) => [id, i]));

  const outgoing = new Map(order.map((id) => [id, []]));
  const hasIncoming = new Set();
  links.forEach((t) => {
    outgoing.get(t.from).push(t.to);
    hasIncoming.add(t.to);
  });

  const state = new Map();
  const forward = new Map(order.map((id) => [id, []]));
  const finished = [];
  const visit = (id) => {
    state.set(id, 'open');
    for (const next of outgoing.get(id)) {
      if (state.get(next) === 'open') continue;
      forward.get(id).push(next);
      if (!state.has(next)) visit(next);
    }
    state.set(id, 'done');
    finished.push(id);
  };

  const connected = order.filter((id) => outgoing.get(id).length > 0 || hasIncoming.has(id));
  const roots = connected.filter((id) => !hasIncoming.has(id));
  [...roots, ...connected].forEach((id) => {
    if (!state.has(id)) visit(id);
  });

  const columns = new Map(connected.map((id) => [id, 0]));
  finished.reverse().forEach((id) => {
    forward.get(id).forEach((next) => columns.set(next, Math.max(columns.get(next), columns.get(id) + 1)));
  });

  let last = Math.max(...columns.values());
  order.filter((id) => !columns.has(id)).forEach((id) => columns.set(id, (last += 1)));
  return columns;
}
