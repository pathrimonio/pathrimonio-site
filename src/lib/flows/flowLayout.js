export const LAYOUT_ROW_GAP = 120;
export const LAYOUT_COL_GAP = 250;

// Capas por distancia BFS desde el Inicio: las flechas de retorno (bucles de corrección) no empujan
// el paso hacia abajo, así un "volver a revisar" no estira el diagrama al infinito.
export function computeFlowLayout(flow) {
  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  const level = new Map();
  const queue = flow.steps.filter((s) => s.type === 'start').map((s) => s.id);
  queue.forEach((id) => level.set(id, 0));

  while (queue.length) {
    const id = queue.shift();
    const step = byId.get(id);
    if (!step) continue;
    for (const edge of step.next) {
      if (byId.has(edge.to) && !level.has(edge.to)) {
        level.set(edge.to, level.get(id) + 1);
        queue.push(edge.to);
      }
    }
  }

  let orphanLevel = level.size ? Math.max(...level.values()) + 1 : 0;
  for (const step of flow.steps) {
    if (!level.has(step.id)) level.set(step.id, orphanLevel++);
  }

  const rows = new Map();
  for (const step of flow.steps) {
    const row = level.get(step.id);
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(step.id);
  }

  const positions = new Map();
  rows.forEach((ids, row) => {
    ids.forEach((id, index) => {
      positions.set(id, { x: (index - (ids.length - 1) / 2) * LAYOUT_COL_GAP, y: row * LAYOUT_ROW_GAP });
    });
  });
  return positions;
}
