const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'en', 'con', 'por', 'para',
  'del', 'al', 'y', 'o', 'a', 'se', 'su', 'sus', 'que', 'como', 'sin', 'sobre', 'vista',
  'pantalla', 'modulo', 'interfaz', 'tabla', 'registro', 'datos', 'usuario', 'usuarios'
]);

export const SENSITIVE_ATTR_PATTERN = /(password|pass_hash|secret|token|salt|api_key|private_key|credential)/i;

export const AUDIT_ATTR_NAMES = new Set(['created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by']);

export function norm(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function tokenize(val) {
  return norm(val)
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

export function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

export function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

export function splitRoleLabels(rawRole) {
  if (Array.isArray(rawRole)) {
    return rawRole.flatMap((r) => splitRoleLabels(r));
  }
  const clean = String(rawRole || '').trim();
  if (!clean) return [];
  if (clean.includes(',')) {
    return clean.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [clean];
}

export function getInterfaceObjective(iface) {
  return iface?.fields?.objetivo ?? iface?.objective ?? '';
}

export function getInterfaceContent(iface) {
  return iface?.fields?.contenido ?? iface?.content ?? '';
}

export function getInterfaceRules(iface) {
  return iface?.fields?.reglas ?? iface?.rules ?? '';
}

export function getInterfaceDataUsage(iface) {
  const list = Array.isArray(iface?.dataUsage)
    ? iface.dataUsage
    : (Array.isArray(iface?.interface_data_usage) ? iface.interface_data_usage : []);
  return list
    .map((u) => ({
      tableId: u.tableId ?? u.data_model_id ?? null,
      tableName: u.tableName ?? u.table_name ?? '',
      attribute: u.attribute ?? u.attribute_name ?? '',
      schema: u.schema ?? u.schema_name ?? 'public',
      type: u.type ?? u.data_type ?? '',
      isPrimary: Boolean(u.isPrimary ?? u.is_primary),
      foreignKey: u.foreignKey ?? u.foreign_key ?? null
    }))
    .filter((u) => u.tableName && u.attribute);
}

export function getTableName(table) {
  return table?.tableName ?? table?.table_name ?? '';
}

export function getTableAttrs(table) {
  const list = Array.isArray(table?.attributes)
    ? table.attributes
    : (Array.isArray(table?.data_model_attributes) ? table.data_model_attributes : []);
  return list.map((a) => ({
    id: a.id,
    name: a.name || '',
    type: a.type ?? a.data_type ?? 'TEXT',
    isPrimary: Boolean(a.isPrimary ?? a.is_primary),
    isNullable: a.isNullable !== undefined ? Boolean(a.isNullable) : Boolean(a.is_nullable),
    isUnique: Boolean(a.isUnique ?? a.is_unique),
    foreignKey: a.foreignKey ?? a.foreign_key ?? null,
    defaultValue: a.defaultValue ?? a.default_value ?? null,
    description: a.description || ''
  }));
}

const ANALYTICAL_SCHEMAS = new Set(['bi', 'dw', 'olap', 'mart', 'analytics', 'reporting', 'staging', 'stg']);

const ANALYTICAL_PREFIX = /^(dim|fact|agg|stg|mv|vw)_/;

export function splitSchemaName(tableName) {
  const low = norm(tableName);
  const dot = low.lastIndexOf('.');
  return dot >= 0
    ? { schema: low.slice(0, dot), bare: low.slice(dot + 1) }
    : { schema: 'public', bare: low };
}

// Las tablas del esquema analítico (modelo estrella) copian claves del modelo operativo por diseño:
// no llevan FKs hacia él, no se exponen en pantallas operativas y no son "duplicados" de sus fuentes.
export function isAnalyticalTable(table) {
  const { schema, bare } = splitSchemaName(getTableName(table));
  return ANALYTICAL_SCHEMAS.has(schema) || ANALYTICAL_PREFIX.test(bare);
}

export function isDeprecatedTable(table) {
  return /obsolet|deprec|archiv|inactiv|baja|eliminad/i.test(String(table?.status || ''));
}

export function getProjectId(item, fallback = 'default') {
  return item?.projectId ?? item?.project_id ?? fallback;
}

export function normEmail(val) {
  return String(val || '').trim().toLowerCase();
}

export function isInactiveStatus(status) {
  return /inactiv|archiv|deprec|baja/i.test(String(status || ''));
}

export function isCompletedStatus(status) {
  return /complet|aprob|hecho|done/i.test(String(status || ''));
}

export function isAnalyticalInterface(iface) {
  return /(dashboard|reporte|indicador|metric|kpi|analit|resumen|panel|admin|gerencia|auditor|inteligencia)/i.test(
    `${iface.title} ${iface.module || ''} ${getInterfaceObjective(iface)}`
  );
}

// Roles que toman decisiones necesitan un panel de lectura de KPIs aunque no operen el flujo.
export function isDecisionRole(actor) {
  return /(direct|gerenc|gerente|control|supervis|audit|dueñ|duen|owner|admin|jefe|lider|líder)/i.test(
    `${actor.name} ${actor.category} ${actor.permissionLevel}`
  );
}
