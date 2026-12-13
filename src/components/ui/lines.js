// Una línea de color por rol (landing) y por bloque del menú (portal), ver DESIGN.md §4.
export const LINE_COLORS = {
  amber: 'var(--amber)',
  blue: 'var(--line-blue)',
  green: 'var(--line-green)',
  magenta: 'var(--line-magenta)',
  gray: 'var(--line-gray)'
};

export const NAV_GROUP_LINES = {
  work: 'amber',
  spec: 'blue',
  code: 'green',
  clients: 'magenta',
  admin: 'gray',
  other: 'gray'
};

export const lineColor = (line) => LINE_COLORS[line] || LINE_COLORS.gray;
