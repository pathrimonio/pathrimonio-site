export function normalizeMarqueeRect(start, current) {
  const left = Math.min(start.x, current.x);
  const top = Math.min(start.y, current.y);
  const right = Math.max(start.x, current.x);
  const bottom = Math.max(start.y, current.y);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top
  };
}

export function rectsIntersect(a, b) {
  if (!a || !b) return false;
  return !(
    a.right < b.left ||
    a.left > b.right ||
    a.bottom < b.top ||
    a.top > b.bottom
  );
}

export function computeSelectedIdsInMarquee(marqueeRect, cardBoxes = []) {
  if (!marqueeRect) return [];
  return cardBoxes
    .filter((box) => rectsIntersect(marqueeRect, box.rect))
    .map((box) => String(box.id));
}

export function buildBulkDDL(tables = [], generateTableDDL) {
  if (!Array.isArray(tables) || tables.length === 0 || typeof generateTableDDL !== 'function') {
    return '';
  }
  return tables.map((table) => generateTableDDL(table)).join('\n\n');
}
