export const DATA_MODEL_ORIGINS = {
  usuario: {
    key: 'usuario',
    label: 'Usuario / Proyecto',
    shortLabel: 'Usuario',
    badgeText: 'Usuario / SQL',
    description: 'Tablas creadas manualmente por usuarios, importador SQL o migraciones del proyecto.',
    icon: 'person',
    badgeClass: 'bg-cyan-500/15 border-cyan-500/35 text-cyan-300',
    sectionClass: 'border-cyan-500/30 bg-cyan-500/5',
    dotClass: 'bg-cyan-400'
  },
  ia: {
    key: 'ia',
    label: 'Agente IA / BI',
    shortLabel: 'IA / BI',
    badgeText: 'Agente IA / BI',
    description: 'Dimensiones, hechos y vistas analíticas BI generadas por agente IA o MCP.',
    icon: 'monitoring',
    badgeClass: 'bg-violet-500/15 border-violet-500/35 text-violet-300',
    sectionClass: 'border-violet-500/30 bg-violet-500/5',
    dotClass: 'bg-violet-400'
  },
  formalia: {
    key: 'formalia',
    label: 'FORMALIA Studio',
    shortLabel: 'Formalia',
    badgeText: 'FORMALIA Studio',
    description: 'Entidades conceptuales generadas automáticamente desde flujos y lienzos FORMALIA.',
    icon: 'auto_awesome',
    badgeClass: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
    sectionClass: 'border-amber-500/30 bg-amber-500/5',
    dotClass: 'bg-amber-400'
  }
};

export const DATA_MODEL_ORIGIN_ORDER = ['usuario', 'ia', 'formalia'];

/**
 * Clasifica cada entidad de modelado de datos según su origen real:
 * Formalia (conceptual), Agente IA / BI, o Usuario / Proyecto (manual / SQL / migraciones).
 */
export function classifyDataModelOrigin(table = {}) {
  const id = String(table?.id || '');
  const tableName = String(table?.tableName || table?.table_name || '');
  const author = String(table?.author || '').trim();
  const isMigrationFile = /\.(sql|php)$/i.test(author);

  if (id.startsWith('DM-bi.') || /^bi\./i.test(tableName) || /agente\s*ia|\bmcp\b/i.test(author)) {
    return DATA_MODEL_ORIGINS.ia;
  }

  // Las migraciones llamadas *formalia*.sql del repositorio son esquema real del proyecto, no tarjetas conceptuales
  if (
    !isMigrationFile &&
    (id.startsWith('TBL-FIA-') || /formalia/i.test(author))
  ) {
    return DATA_MODEL_ORIGINS.formalia;
  }

  return DATA_MODEL_ORIGINS.usuario;
}

export function countTablesByOrigin(tables = []) {
  const counts = {
    all: Array.isArray(tables) ? tables.length : 0,
    usuario: 0,
    ia: 0,
    formalia: 0
  };
  for (const table of tables || []) {
    const origin = classifyDataModelOrigin(table);
    counts[origin.key] = (counts[origin.key] || 0) + 1;
  }
  return counts;
}

export function groupTablesByOrigin(tables = []) {
  const buckets = {
    usuario: [],
    ia: [],
    formalia: []
  };

  for (const table of tables || []) {
    const origin = classifyDataModelOrigin(table);
    buckets[origin.key].push(table);
  }

  return DATA_MODEL_ORIGIN_ORDER
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      origin: DATA_MODEL_ORIGINS[key],
      tables: buckets[key]
    }));
}
