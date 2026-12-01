import { PATHRIMONIO_SITE_DATA_MODELS } from './pathrimonioSiteData.js';

// Catálogo Inicial de Modelado de Datos y Especificación de Almacenamiento
// Define motores de datos, tablas, atributos, tipos, restricciones y estrategias de sincronización

export const STORAGE_TARGET_OPTIONS = [
  "Todos",
  "PostgreSQL (Supabase Cloud)",
  "SQLite Cifrado (Offline-First Móvil)",
  "PostgreSQL Relacional (AWS RDS)",
  "Redis (Caché & In-Memory)",
  "Cloud Object Storage (S3 / Storage)"
];

export const DATA_TYPE_OPTIONS = [
  "UUID",
  "VARCHAR(50)",
  "VARCHAR(100)",
  "VARCHAR(255)",
  "TEXT",
  "INTEGER",
  "BIGINT",
  "DECIMAL(12,2)",
  "BOOLEAN",
  "TIMESTAMP WITH TIME ZONE",
  "DATE",
  "JSONB",
  "BYTEA / BLOB"
];

export const TABLE_STATUS_OPTIONS = [
  "Todos",
  "Aprobado por Arquitectura",
  "En Revisión",
  "Borrador",
  "Deprecado"
];

export const DATA_MODULE_OPTIONS = [
  "Todos",
  "Metas & Hábitos (Pathway)",
  "Pasos & Hitos",
  "Bitácora de Progreso",
  "Gestión & Monitoreo",
  "Gestión de Crédito",
  "Autenticación & KYC",
  "Pasarela de Pagos",
  "Reportes de Impacto"
];

export const INITIAL_DATA_MODELS = [
  // ══════════════════════════════════════════════════════════
  // PROYECTO: Pathway (App MVP) — id: "pathway"
  // Almacenamiento: MySQL 8.0 (Laravel) + SQLite Offline-First Móvil
  // ══════════════════════════════════════════════════════════
  {
    id: "TBL-PW-01",
    projectId: "pathway",
    tableName: "users",
    name: "Usuarios y Suscripción PRO (Pathway)",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.users) + SQLite cache local",
    syncStrategy: "Autenticación Laravel Sanctum con perfil, estado is_pro y soft-delete (eliminado_at).",
    status: "Aprobado por Arquitectura",
    description: "Cuentas de usuarios de Pathway con credenciales, username único, avatar, intereses y flags de suscripción PRO/unlimited.",
    linkedStory: "US-201",
    linkedInterface: "INT-01",
    author: "0001_01_01_000000..2026_10_19",
    approvedAt: "2026-11-30",
    version: "v2.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "Identificador autoincremental del usuario." },
      { id: "c2", name: "name", type: "VARCHAR(255)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre completo del usuario." },
      { id: "c3", name: "username", type: "VARCHAR(255)", isPrimary: false, isNullable: true, isUnique: true, foreignKey: null, defaultValue: null, description: "Alias único público." },
      { id: "c4", name: "email", type: "VARCHAR(255)", isPrimary: false, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "Correo electrónico de acceso." },
      { id: "c5", name: "unlimited", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Acceso ilimitado sin tope de rutas." },
      { id: "c6", name: "is_pro", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Estado de suscripción Pathway PRO." },
      { id: "c7", name: "fecha_nacimiento", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha de nacimiento del usuario." },
      { id: "c8", name: "avatar", type: "VARCHAR(255)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "URL o ruta del avatar." },
      { id: "c9", name: "intereses", type: "JSONB", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Intereses seleccionados en onboarding." },
      { id: "c10", name: "eliminado_at", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Marca temporal de baja lógica de cuenta." },
      { id: "c11", name: "created_at", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha de registro." },
      { id: "c12", name: "updated_at", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Última actualización." }
    ]
  },
  {
    id: "TBL-PW-02",
    projectId: "pathway",
    tableName: "metas",
    name: "Metas y Propósito Personal",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.metas) + SQLite local",
    syncStrategy: "Sincronización bidireccional REST /api/v1/metas.",
    status: "Aprobado por Arquitectura",
    description: "Nivel superior de planificación en Pathway que agrupa rutas (caminos) bajo un propósito y fecha límite.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_14_000001..2026_09_20",
    approvedAt: "2026-11-30",
    version: "v2.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de la meta." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario propietario." },
      { id: "c3", name: "titulo", type: "VARCHAR(255)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Título de la meta." },
      { id: "c4", name: "descripcion", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Descripción detallada." },
      { id: "c5", name: "proposito", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Declaración de propósito personal." },
      { id: "c6", name: "fecha_limite", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha límite proyectada." },
      { id: "c7", name: "fecha_alcanzada", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha real de cumplimiento." },
      { id: "c8", name: "estado", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'activa'", description: "Estado: activa | archivada." },
      { id: "c9", name: "orden", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Orden visual en la lista." }
    ]
  },
  {
    id: "TBL-PW-03",
    projectId: "pathway",
    tableName: "categorias",
    name: "Categorías de Rutas",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.categorias)",
    syncStrategy: "Catálogo maestro cacheado en cliente móvil.",
    status: "Aprobado por Arquitectura",
    description: "Catálogo normalizado de categorías temáticas (Estudio, Negocio, Salud, Finanzas, etc.) con color e icono.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_16_000001_create_categorias_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de categoría." },
      { id: "c2", name: "nombre", type: "VARCHAR(50)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre visible." },
      { id: "c3", name: "color", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Color hexadecimal." },
      { id: "c4", name: "icono", type: "VARCHAR(50)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre del icono." },
      { id: "c5", name: "orden", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Orden de despliegue." },
      { id: "c6", name: "activo", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "true", description: "Habilitada para selección." }
    ]
  },
  {
    id: "TBL-PW-04",
    projectId: "pathway",
    tableName: "caminos",
    name: "Rutas / Caminos de Progreso",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "SQLite Cifrado (Offline-First Móvil)",
    storageLocation: "MySQL 8.0 (pathway.caminos) + SQLite local",
    syncStrategy: "Offline-First con UUID único para importación/exportación idempotente.",
    status: "Aprobado por Arquitectura",
    description: "Entidad central de Pathway que representa una ruta de acción dividida en etapas, pasos, recurrencias y hábitos.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_08_28_000001..2026_11_19",
    approvedAt: "2026-11-30",
    version: "v2.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de la ruta." },
      { id: "c2", name: "uuid", type: "UUID", isPrimary: false, isNullable: true, isUnique: true, foreignKey: null, defaultValue: null, description: "UUID portátil para intercambio." },
      { id: "c3", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Creador propietario." },
      { id: "c4", name: "meta_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "metas(id)", defaultValue: null, description: "Meta padre asociada." },
      { id: "c5", name: "categoria_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "categorias(id)", defaultValue: null, description: "Categoría temática." },
      { id: "c6", name: "nombre", type: "VARCHAR(100)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre de la ruta." },
      { id: "c7", name: "descripcion", type: "VARCHAR(500)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Objetivo operativo." },
      { id: "c8", name: "prioridad", type: "VARCHAR(10)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "baja | media | alta." },
      { id: "c9", name: "estado", type: "VARCHAR(12)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'activo'", description: "activo | pausado | completado." },
      { id: "c10", name: "fecha_inicio", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha de inicio." },
      { id: "c11", name: "fecha_objetivo", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha objetivo." },
      { id: "c12", name: "modo_competencia", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Habilita ranking colaborativo." },
      { id: "c13", name: "reglas_completado", type: "JSONB", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Reglas de cierre automático." },
      { id: "c14", name: "arbol", type: "JSONB", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Snapshot estructural del árbol." }
    ]
  },
  {
    id: "TBL-PW-05",
    projectId: "pathway",
    tableName: "etapas",
    name: "Etapas de Ruta (ex-Hitos)",
    module: "Pasos & Hitos",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.etapas)",
    syncStrategy: "Sincronización incremental bajo camino_id.",
    status: "Aprobado por Arquitectura",
    description: "Subdivide una ruta (camino) en etapas ponderadas con rango horario, intervalo y estado propio.",
    linkedStory: "US-202",
    linkedInterface: "INT-05",
    author: "2026_09_14_000002..2026_11_18",
    approvedAt: "2026-11-30",
    version: "v2.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de etapa." },
      { id: "c2", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino contenedor." },
      { id: "c3", name: "nombre", type: "VARCHAR(100)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Título de la etapa." },
      { id: "c4", name: "descripcion", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Detalle de etapa." },
      { id: "c5", name: "peso", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Peso porcentual dentro del camino." },
      { id: "c6", name: "orden", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Orden secuencial." },
      { id: "c7", name: "estado", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'pendiente'", description: "pendiente | en curso | completado." },
      { id: "c8", name: "fecha_inicio", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha de inicio." },
      { id: "c9", name: "fecha_termino", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha de término." },
      { id: "c10", name: "intervalo", type: "VARCHAR(50)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Intervalo temporal opcional." }
    ]
  },
  {
    id: "TBL-PW-06",
    projectId: "pathway",
    tableName: "recurrencias",
    name: "Series Recurrentes de Pasos",
    module: "Pasos & Hitos",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.recurrencias)",
    syncStrategy: "Generación de ocurrencias de tareas por días de la semana.",
    status: "Aprobado por Arquitectura",
    description: "Define plantillas recurrentes para materializar automáticamente pasos repetitivos dentro de un camino o etapa.",
    linkedStory: "US-202",
    linkedInterface: "INT-05",
    author: "2026_11_03_000001_create_recurrencias_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de recurrencia." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario creador." },
      { id: "c3", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino asociado." },
      { id: "c4", name: "etapa_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "etapas(id)", defaultValue: null, description: "Etapa asociada (opcional)." },
      { id: "c5", name: "client_uuid", type: "VARCHAR(255)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "UUID cliente para idempotencia offline." },
      { id: "c6", name: "nombre", type: "VARCHAR(200)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre de la serie." },
      { id: "c7", name: "dias_semana", type: "JSONB", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Días activos de la semana." },
      { id: "c8", name: "fecha_inicio", type: "DATE", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Inicio de vigencia." },
      { id: "c9", name: "fecha_fin", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fin de vigencia." },
      { id: "c10", name: "duracion_min", type: "INTEGER", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Duración estimada en minutos." },
      { id: "c11", name: "obligatoria", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "true", description: "Si las ocurrencias son obligatorias." }
    ]
  },
  {
    id: "TBL-PW-07",
    projectId: "pathway",
    tableName: "tareas",
    name: "Pasos y Tareas Operativas",
    module: "Pasos & Hitos",
    storageTarget: "SQLite Cifrado (Offline-First Móvil)",
    storageLocation: "MySQL 8.0 (pathway.tareas) + SQLite local",
    syncStrategy: "Sincronización incremental con soporte para pasos libres (camino_id null) y asignaciones.",
    status: "Aprobado por Arquitectura",
    description: "Unidad atómica de ejecución (Paso/Tarea) con duración programada/completada, peso, prioridad estrella y fechas.",
    linkedStory: "US-202",
    linkedInterface: "INT-05",
    author: "2026_08_28_000003..2026_11_18",
    approvedAt: "2026-11-30",
    version: "v2.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de tarea/paso." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Propietario (para pasos libres)." },
      { id: "c3", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino padre (nullable para pasos libres)." },
      { id: "c4", name: "etapa_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "etapas(id)", defaultValue: null, description: "Etapa padre." },
      { id: "c5", name: "recurrencia_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "recurrencias(id)", defaultValue: null, description: "Serie recurrente origen." },
      { id: "c6", name: "asignado_a", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Colaborador asignado." },
      { id: "c7", name: "nombre", type: "VARCHAR(200)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Título corto del paso." },
      { id: "c8", name: "descripcion", type: "VARCHAR(200)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Detalle accionable." },
      { id: "c9", name: "fecha", type: "DATE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha programada." },
      { id: "c10", name: "minduracionprogramada", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Minutos planificados." },
      { id: "c11", name: "minduracioncompletada", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Minutos ejecutados." },
      { id: "c12", name: "obligatoria", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "true", description: "Impacta cumplimiento del camino." },
      { id: "c13", name: "completada", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Estado de cumplimiento." },
      { id: "c14", name: "fecha_completado", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Timestamp de cierre." },
      { id: "c15", name: "orden", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Orden en etapa/camino." },
      { id: "c16", name: "peso", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Peso en el avance." },
      { id: "c17", name: "es_prioridad_estrella", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Destacado en foco del día." }
    ]
  },
  {
    id: "TBL-PW-08",
    projectId: "pathway",
    tableName: "puntos_clave",
    name: "Puntos Clave y Criterios por Paso",
    module: "Pasos & Hitos",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.puntos_clave)",
    syncStrategy: "Normalizados desde criterios_aceptacion/acciones por tarea.",
    status: "Aprobado por Arquitectura",
    description: "Sub-criterios verificables, acciones concretas y evaluación (1-5 estrellas) ligados a cada tarea.",
    linkedStory: "US-202",
    linkedInterface: "INT-05",
    author: "2026_09_29_000001_create_puntos_clave_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del punto clave." },
      { id: "c2", name: "tarea_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "tareas(id)", defaultValue: null, description: "Tarea padre." },
      { id: "c3", name: "descripcion", type: "VARCHAR(500)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Texto del criterio o acción." },
      { id: "c4", name: "cumplido", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "false", description: "Estado de cumplimiento." },
      { id: "c5", name: "orden", type: "INTEGER", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "0", description: "Orden de lista." },
      { id: "c6", name: "obligatoria", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "true", description: "Si es obligatorio." },
      { id: "c7", name: "tipo", type: "VARCHAR(20)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "criterio | accion." },
      { id: "c8", name: "evaluacion", type: "INTEGER", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Calificación 1-5 estrellas." }
    ]
  },
  {
    id: "TBL-PW-09",
    projectId: "pathway",
    tableName: "evidencias",
    name: "Evidencias Fotográficas y Archivos",
    module: "Bitácora de Progreso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.evidencias) + Storage local/S3",
    syncStrategy: "Subida diferida desde uri_local móvil hacia ruta_archivo / imagen_url.",
    status: "Aprobado por Arquitectura",
    description: "Almacena fotos y archivos de respaldo vinculados a un camino, tarea o punto clave.",
    linkedStory: "US-203",
    linkedInterface: "INT-06",
    author: "2026_09_29_000002..2026_10_20",
    approvedAt: "2026-11-30",
    version: "v1.1",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de evidencia." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Autor de la evidencia." },
      { id: "c3", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino asociado." },
      { id: "c4", name: "tarea_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "tareas(id)", defaultValue: null, description: "Tarea asociada." },
      { id: "c5", name: "punto_clave_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "puntos_clave(id)", defaultValue: null, description: "Punto clave asociado." },
      { id: "c6", name: "nivel", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "paso | criterio | punto_clave." },
      { id: "c7", name: "uri_local", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "URI local en dispositivo móvil." },
      { id: "c8", name: "ruta_archivo", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Ruta interna en almacenamiento servidor." },
      { id: "c9", name: "imagen_url", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "URL pública de la imagen." },
      { id: "c10", name: "mime", type: "VARCHAR(100)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Tipo MIME del archivo." },
      { id: "c11", name: "bytes", type: "INTEGER", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Tamaño en bytes." }
    ]
  },
  {
    id: "TBL-PW-10",
    projectId: "pathway",
    tableName: "habits",
    name: "Hábitos Diarios y Semanales",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.habits)",
    syncStrategy: "Sincronización con soft-delete y configuración JSON de frecuencia.",
    status: "Aprobado por Arquitectura",
    description: "Define hábitos recurrentes vinculados a una ruta para construir constancia diaria.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000010_create_habits_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del hábito." },
      { id: "c2", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino padre." },
      { id: "c3", name: "nombre", type: "VARCHAR(100)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Nombre del hábito." },
      { id: "c4", name: "descripcion", type: "VARCHAR(500)", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Descripción opcional." },
      { id: "c5", name: "frecuencia", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'daily'", description: "daily | weekly_days | n_per_week." },
      { id: "c6", name: "frecuencia_config", type: "JSONB", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Días o metas semanales." },
      { id: "c7", name: "estado", type: "VARCHAR(12)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'activo'", description: "activo | pausado." },
      { id: "c8", name: "deleted_at", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Soft delete." }
    ]
  },
  {
    id: "TBL-PW-11",
    projectId: "pathway",
    tableName: "habit_completions",
    name: "Registro Diario de Hábitos Cumplidos",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.habit_completions)",
    syncStrategy: "Registro idempotente por (habit_id, completed_on).",
    status: "Aprobado por Arquitectura",
    description: "Registra cada día en que un hábito fue completado para cálculo de rachas.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000011_create_habit_completions_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de cumplimiento." },
      { id: "c2", name: "habit_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "habits(id)", defaultValue: null, description: "Hábito cumplido." },
      { id: "c3", name: "completed_on", type: "DATE", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Fecha calendario de cumplimiento." }
    ]
  },
  {
    id: "TBL-PW-12",
    projectId: "pathway",
    tableName: "bitacora",
    name: "Bitácora de Actividad y Progreso",
    module: "Bitácora de Progreso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.bitacora)",
    syncStrategy: "Append-only de eventos de usuario sobre caminos, hitos, tareas y hábitos.",
    status: "Aprobado por Arquitectura",
    description: "Trazabilidad cronológica de acciones completadas y avances del usuario en sus rutas.",
    linkedStory: "US-203",
    linkedInterface: "INT-06",
    author: "2026_08_28_000004_create_bitacora_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del evento." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario actor." },
      { id: "c3", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino afectado." },
      { id: "c4", name: "entidad", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Entidad modificada." },
      { id: "c5", name: "accion", type: "VARCHAR(20)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Acción ejecutada." },
      { id: "c6", name: "detalle", type: "VARCHAR(500)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Resumen legible del evento." }
    ]
  },
  {
    id: "TBL-PW-13",
    projectId: "pathway",
    tableName: "camino_user",
    name: "Colaboradores por Ruta Compartida",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.camino_user)",
    syncStrategy: "Unicidad (camino_id, user_id) con rol owner/editor/viewer.",
    status: "Aprobado por Arquitectura",
    description: "Tabla pivote de colaboración entre usuarios sobre un camino compartido.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000002_create_camino_user_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK pivote." },
      { id: "c2", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino compartido." },
      { id: "c3", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario colaborador." },
      { id: "c4", name: "rol", type: "VARCHAR(12)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'editor'", description: "owner | editor | viewer." }
    ]
  },
  {
    id: "TBL-PW-14",
    projectId: "pathway",
    tableName: "share_codes",
    name: "Códigos de Invitación y Copia de Rutas",
    module: "Metas & Hábitos (Pathway)",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.share_codes)",
    syncStrategy: "Código único corto para clonar o colaborar en rutas.",
    status: "Aprobado por Arquitectura",
    description: "Almacena códigos compartibles para copiar una ruta o unirse como colaborador.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000001..2026_09_03",
    approvedAt: "2026-11-30",
    version: "v1.1",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del código." },
      { id: "c2", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino origen." },
      { id: "c3", name: "codigo", type: "VARCHAR(8)", isPrimary: false, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "Código único de 8 caracteres." },
      { id: "c4", name: "tipo", type: "VARCHAR(12)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'copia'", description: "copia | colaborar." }
    ]
  },
  {
    id: "TBL-PW-15",
    projectId: "pathway",
    tableName: "route_import_requests",
    name: "Idempotencia de Importación de Rutas",
    module: "Pasos & Hitos",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.route_import_requests)",
    syncStrategy: "Escritura transaccional junto a la ruta importada para evitar duplicados en reintentos.",
    status: "Aprobado por Arquitectura",
    description: "Guarda clave de idempotencia y hash SHA-256 del archivo JSON importado para responder de forma segura ante reintentos.",
    linkedStory: "US-202",
    linkedInterface: "INT-05",
    author: "2026_09_25_000001_create_route_import_requests_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK de solicitud." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario importador." },
      { id: "c3", name: "idempotency_key", type: "VARCHAR(191)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Clave única por usuario." },
      { id: "c4", name: "payload_hash", type: "VARCHAR(64)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Hash SHA-256 del payload." },
      { id: "c5", name: "version", type: "VARCHAR(8)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'2.0'", description: "Versión de esquema de ruta." },
      { id: "c6", name: "estado", type: "VARCHAR(24)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'completado'", description: "Estado de importación." },
      { id: "c7", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "ID del camino creado (sin FK para sobrevivir al borrado)." },
      { id: "c8", name: "respuesta", type: "JSONB", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Respuesta original cacheada." }
    ]
  },
  {
    id: "TBL-PW-16",
    projectId: "pathway",
    tableName: "user_push_tokens",
    name: "Tokens Push de Dispositivos (Expo)",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.user_push_tokens)",
    syncStrategy: "Registro de token único por dispositivo móvil.",
    status: "Aprobado por Arquitectura",
    description: "Almacena tokens Expo Push para recordatorios de hábitos y pasos diarios.",
    linkedStory: "US-201",
    linkedInterface: "INT-01",
    author: "2026_09_10_000004_create_user_push_tokens_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del token." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario actual del dispositivo." },
      { id: "c3", name: "token", type: "VARCHAR(255)", isPrimary: false, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "Expo Push Token único." },
      { id: "c4", name: "plataforma", type: "VARCHAR(30)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'expo'", description: "Canal de notificación." },
      { id: "c5", name: "activo", type: "BOOLEAN", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "true", description: "Estado activo." },
      { id: "c6", name: "last_used_at", type: "TIMESTAMP WITH TIME ZONE", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Último envío." }
    ]
  },
  {
    id: "TBL-PW-17",
    projectId: "pathway",
    tableName: "user_blocks",
    name: "Bloqueos entre Usuarios (Play Store)",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.user_blocks)",
    syncStrategy: "Restricción unique(blocker_id, blocked_id) con cascada.",
    status: "Aprobado por Arquitectura",
    description: "Controla bloqueos usuario-a-usuario para disolver colaboraciones y ocultar contenido compartido (Data Safety).",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000003_create_user_blocks_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del bloqueo." },
      { id: "c2", name: "blocker_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario que bloquea." },
      { id: "c3", name: "blocked_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario bloqueado." }
    ]
  },
  {
    id: "TBL-PW-18",
    projectId: "pathway",
    tableName: "reportes",
    name: "Reportes de Moderación de Contenido",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.reportes)",
    syncStrategy: "Registro auditable de denuncias de usuarios o caminos compartidos.",
    status: "Aprobado por Arquitectura",
    description: "Registra denuncias sobre usuarios o rutas compartidas para cumplimiento de políticas de Google Play.",
    linkedStory: "US-201",
    linkedInterface: "INT-03",
    author: "2026_09_02_000004_create_reportes_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: "PK del reporte." },
      { id: "c2", name: "reportante_id", type: "BIGINT", isPrimary: false, isNullable: false, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario denunciante." },
      { id: "c3", name: "reportado_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario reportado (opcional)." },
      { id: "c4", name: "camino_id", type: "BIGINT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: "caminos(id)", defaultValue: null, description: "Camino reportado (opcional)." },
      { id: "c5", name: "motivo", type: "VARCHAR(60)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: "Motivo del reporte." },
      { id: "c6", name: "detalle", type: "TEXT", isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: "Descripción adicional." },
      { id: "c7", name: "estado", type: "VARCHAR(12)", isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'pendiente'", description: "Estado de revisión." }
    ]
  },
  {
    id: "TBL-PW-19",
    projectId: "pathway",
    tableName: "revenue_cat_events",
    name: "Webhooks de Suscripción RevenueCat",
    module: "Autenticación & Acceso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.revenue_cat_events)",
    syncStrategy: "Procesamiento idempotente mediante rc_event_id UNIQUE.",
    status: "Aprobado por Arquitectura",
    description: "Registra eventos de compras y renovaciones PRO enviados por RevenueCat.",
    linkedStory: "US-201",
    linkedInterface: "INT-01",
    author: "2026_09_02_000007_create_revenue_cat_events_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: "PK del evento." },
      { id: "c2", name: "rc_event_id", type: "VARCHAR(255)", isPrimary: false, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: "ID único del webhook RevenueCat." },
      { id: "c3", name: "event_type", type: "VARCHAR(100)", isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: "Tipo de evento de suscripción." },
      { id: "c4", name: "app_user_id", type: "VARCHAR(255)", isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: "ID de usuario en app." },
      { id: "c5", name: "payload", type: "JSONB", isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: "Payload completo del webhook." }
    ]
  },
  {
    id: "TBL-PW-20",
    projectId: "pathway",
    tableName: "sugerencias",
    name: "Buzón de Sugerencias y Feedback",
    module: "Bitácora de Progreso",
    storageTarget: "PostgreSQL / MySQL (Laravel Backend)",
    storageLocation: "MySQL 8.0 (pathway.sugerencias)",
    syncStrategy: "Registro directo desde app móvil/web hacia backend Laravel.",
    status: "Aprobado por Arquitectura",
    description: "Recopila ideas, mejoras y comentarios enviados por usuarios desde Pathway.",
    linkedStory: "US-203",
    linkedInterface: "INT-06",
    author: "2026_11_19_000002_create_sugerencias_table.php",
    approvedAt: "2026-11-30",
    version: "v1.0",
    attributes: [
      { id: "c1", name: "id", type: "BIGINT", isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: "PK de sugerencia." },
      { id: "c2", name: "user_id", type: "BIGINT", isPrimary: false, isUnique: false, isNullable: false, foreignKey: "users(id)", defaultValue: null, description: "Usuario autor." },
      { id: "c3", name: "tipo", type: "VARCHAR(30)", isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: "idea | mejora | cambio | comentario | otro." },
      { id: "c4", name: "titulo", type: "VARCHAR(150)", isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: "Título breve." },
      { id: "c5", name: "mensaje", type: "TEXT", isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: "Detalle de la sugerencia." },
      { id: "c6", name: "prioridad", type: "VARCHAR(20)", isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: "baja | media | alta." },
      { id: "c7", name: "dispositivo", type: "VARCHAR(100)", isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: "android | web | ios." },
      { id: "c8", name: "estado", type: "VARCHAR(20)", isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'pendiente'", description: "pendiente | en_revision | planificado | implementado | descartado." }
    ]
  },

  // ══════════════════════════════════════════════════════════
  // PROYECTO: Sistema de Gestión & Ventas — id: "portal-admin"
  // Almacenamiento: PostgreSQL Relacional (Supabase Cloud)
  // ══════════════════════════════════════════════════════════
  {
    id: "TBL-04",
    projectId: "portal-admin",
    tableName: "tb_ventas_transacciones",
    name: "Ventas y Transacciones Comerciales",
    module: "Gestión & Monitoreo",
    storageTarget: "PostgreSQL (Supabase Cloud)",
    storageLocation: "Cluster PostgreSQL Administrado (AWS us-east-1 / Supabase)",
    syncStrategy: "Lectura/Escritura en tiempo real con WebSockets (Supabase Realtime) hacia el Dashboard.",
    status: "Aprobado por Arquitectura",
    description: "Centraliza todas las ventas del negocio para alimentar el '4. Dashboard' en tiempo real con ingresos, egresos, número de boleta y estado de pago.",
    linkedStory: "US-301",
    linkedInterface: "INT-04",
    author: "Carlos D.",
    approvedAt: "2026-11-20",
    version: "v2.0",
    attributes: [
      {
        id: "c1",
        name: "id",
        type: "UUID",
        isPrimary: true,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: "gen_random_uuid()",
        description: "ID de la transacción comercial."
      },
      {
        id: "c2",
        name: "codigo_comprobante",
        type: "VARCHAR(50)",
        isPrimary: false,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: null,
        description: "Número de boleta, factura o ticket de venta correlativo."
      },
      {
        id: "c3",
        name: "cliente_nombre",
        type: "VARCHAR(255)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "'Consumidor Final'",
        description: "Nombre o razón social del comprador."
      },
      {
        id: "c4",
        name: "monto_subtotal",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Monto base gravable sin impuestos."
      },
      {
        id: "c5",
        name: "monto_impuesto",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Impuesto al valor agregado (IGV / IVA)."
      },
      {
        id: "c6",
        name: "monto_total",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Monto neto total pagado por el cliente."
      },
      {
        id: "c7",
        name: "metodo_pago",
        type: "VARCHAR(50)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "'Efectivo'",
        description: "Efectivo, Tarjeta, Transferencia, Billetera Digital (Yape/Plin)."
      },
      {
        id: "c8",
        name: "estado_pago",
        type: "VARCHAR(30)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "'pagado'",
        description: "Estado de cobro: 'pagado', 'pendiente', 'anulado'."
      },
      {
        id: "c9",
        name: "cajero_admin_id",
        type: "UUID",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: "auth.users(id)",
        defaultValue: null,
        description: "Administrador o cajero que procesó la venta."
      },
      {
        id: "c10",
        name: "created_at",
        type: "TIMESTAMP WITH TIME ZONE",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "CURRENT_TIMESTAMP",
        description: "Timestamp exacto para graficar ventas del día en el Dashboard."
      }
    ]
  },
  {
    id: "TBL-05",
    projectId: "portal-admin",
    tableName: "tb_inventario_alertas",
    name: "Inventario de Productos & Alertas de Stock",
    module: "Gestión & Monitoreo",
    storageTarget: "PostgreSQL (Supabase Cloud)",
    storageLocation: "PostgreSQL con disparadores (Triggers) de alerta en Supabase",
    syncStrategy: "Eventos CDC (Change Data Capture) emiten notificaciones push al dashboard ante stock crítico.",
    status: "Aprobado por Arquitectura",
    description: "Catálogo de mercadería con control de existencias. Genera alertas de inventario críticas cuando el stock disponible es menor o igual al stock mínimo configurado.",
    linkedStory: "US-301",
    linkedInterface: "INT-04",
    author: "Carlos D.",
    approvedAt: "2026-11-20",
    version: "v2.0",
    attributes: [
      {
        id: "c1",
        name: "id",
        type: "UUID",
        isPrimary: true,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: "gen_random_uuid()",
        description: "Identificador único de producto."
      },
      {
        id: "c2",
        name: "sku",
        type: "VARCHAR(50)",
        isPrimary: false,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: null,
        description: "Código de barra o SKU único del artículo."
      },
      {
        id: "c3",
        name: "nombre_producto",
        type: "VARCHAR(255)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: null,
        description: "Denominación comercial del producto."
      },
      {
        id: "c4",
        name: "stock_actual",
        type: "INTEGER",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0",
        description: "Unidades físicas disponibles en almacén."
      },
      {
        id: "c5",
        name: "stock_minimo",
        type: "INTEGER",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "5",
        description: "Umbral para disparar alerta visual de agotamiento en el Dashboard."
      },
      {
        id: "c6",
        name: "precio_costo",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Costo unitario de adquisición para cálculo de egresos."
      },
      {
        id: "c7",
        name: "precio_venta",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Precio de venta al público en general."
      },
      {
        id: "c8",
        name: "alerta_activa",
        type: "BOOLEAN",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "false",
        description: "Calculado: true si stock_actual <= stock_minimo."
      },
      {
        id: "c9_trans",
        name: "ultima_transaccion_id",
        type: "UUID",
        isPrimary: false,
        isNullable: true,
        isUnique: false,
        foreignKey: "tb_ventas_transacciones(id)",
        defaultValue: null,
        description: "Llave foránea a la última transacción de venta que modificó el inventario disponible."
      }
    ]
  },

  // ══════════════════════════════════════════════════════════
  // PROYECTO: Core Banking & Impact Hub — id: "core-hub"
  // Almacenamiento: PostgreSQL Relacional + SQLite Móvil Rural
  // ══════════════════════════════════════════════════════════
  {
    id: "TBL-06",
    projectId: "core-hub",
    tableName: "tb_creditos_desembolsos",
    name: "Desembolsos de Crédito Comunitario",
    module: "Gestión de Crédito",
    storageTarget: "PostgreSQL Relacional (AWS RDS)",
    storageLocation: "Base de Datos Relacional Ledger con replicación multi-zona y cifrado AES-256",
    syncStrategy: "Almacenamiento transaccional ACID con verificación de firma hash SHA-256.",
    status: "Aprobado por Arquitectura",
    description: "Registra los contratos y desembolsos de microcrédito otorgados a comunidades rurales, vinculados a la validación biométrica del oficial de crédito.",
    linkedStory: "US-101",
    linkedInterface: "INT-07",
    author: "Sofía V.",
    approvedAt: "2026-11-15",
    version: "v2.4",
    attributes: [
      {
        id: "c1",
        name: "id",
        type: "UUID",
        isPrimary: true,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: "gen_random_uuid()",
        description: "Identificador global del crédito."
      },
      {
        id: "c2",
        name: "beneficiario_id",
        type: "UUID",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: "tb_beneficiarios(id)",
        defaultValue: null,
        description: "Identificador del productor o comunero receptor del crédito."
      },
      {
        id: "c3",
        name: "monto_capital",
        type: "DECIMAL(12,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "0.00",
        description: "Monto principal desembolsado en moneda local."
      },
      {
        id: "c4",
        name: "tasa_interes_anual",
        type: "DECIMAL(5,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "12.50",
        description: "Tasa de interés comunitaria preferencial."
      },
      {
        id: "c5",
        name: "plazo_meses",
        type: "INTEGER",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "12",
        description: "Número total de cuotas mensuales pactadas."
      },
      {
        id: "c6",
        name: "hash_firma_sha256",
        type: "VARCHAR(64)",
        isPrimary: false,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: null,
        description: "Sello criptográfico SHA-256 inmutable de la firma del desembolso."
      },
      {
        id: "c7",
        name: "estado_credito",
        type: "VARCHAR(30)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "'vigente'",
        description: "'vigente', 'cancelado', 'en_mora', 'desembolsado_offline'."
      }
    ]
  },
  {
    id: "TBL-07",
    projectId: "core-hub",
    tableName: "tb_validaciones_biometricas",
    name: "Validaciones Biométricas & Auditoría",
    module: "Autenticación & KYC",
    storageTarget: "PostgreSQL Relacional (AWS RDS)",
    storageLocation: "Tabla particionada por mes con almacenamiento de hash en frío",
    syncStrategy: "Sello temporal inmutable con validación de coordenadas satelitales GPS.",
    status: "Aprobado por Arquitectura",
    description: "Auditoría forense de biometría dactilar y facial para garantizar que los fondos comunitarios lleguen directamente al beneficiario legítimo en zonas rurales.",
    linkedStory: "US-102",
    linkedInterface: "INT-07",
    author: "Sofía V.",
    approvedAt: "2026-11-15",
    version: "v2.4",
    attributes: [
      {
        id: "c1",
        name: "id",
        type: "UUID",
        isPrimary: true,
        isNullable: false,
        isUnique: true,
        foreignKey: null,
        defaultValue: "gen_random_uuid()",
        description: "Identificador del registro biométrico."
      },
      {
        id: "c2",
        name: "credito_id",
        type: "UUID",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: "tb_creditos_desembolsos(id)",
        defaultValue: null,
        description: "Contrato de crédito asociado."
      },
      {
        id: "c3",
        name: "tipo_biometria",
        type: "VARCHAR(30)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "'huella_dactilar'",
        description: "'huella_dactilar', 'reconocimiento_facial', 'firma_grafica'."
      },
      {
        id: "c4",
        name: "score_coincidencia",
        type: "DECIMAL(5,2)",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "98.50",
        description: "Puntuación de match biométrico certificado (> 90.00% requerido)."
      },
      {
        id: "c5",
        name: "coordenadas_gps",
        type: "VARCHAR(100)",
        isPrimary: false,
        isNullable: true,
        isUnique: false,
        foreignKey: null,
        defaultValue: null,
        description: "Latitud y longitud capturadas al momento de la firma rural."
      },
      {
        id: "c6",
        name: "token_totp_verificado",
        type: "BOOLEAN",
        isPrimary: false,
        isNullable: false,
        isUnique: false,
        foreignKey: null,
        defaultValue: "true",
        description: "Validación de token de 6 dígitos fuera de línea."
      }
    ]
  },
  ...PATHRIMONIO_SITE_DATA_MODELS
];

// Helper to generate DDL SQL statement for a table
export function generateTableDDL(table) {
  if (!table) return "";
  
  const cols = (table.attributes || []).map(attr => {
    let line = `  ${attr.name.padEnd(24, ' ')} ${attr.type}`;
    if (attr.isPrimary) line += " PRIMARY KEY";
    if (!attr.isNullable && !attr.isPrimary) line += " NOT NULL";
    if (attr.isUnique && !attr.isPrimary) line += " UNIQUE";
    if (attr.defaultValue) line += ` DEFAULT ${attr.defaultValue}`;
    if (attr.foreignKey) line += ` REFERENCES ${attr.foreignKey}`;
    return line;
  });

  const commentSql = (table.attributes || [])
    .filter(attr => attr.description)
    .map(attr => `COMMENT ON COLUMN ${table.tableName}.${attr.name} IS '${attr.description.replace(/'/g, "''")}';`)
    .join('\n');

  return `-- ══════════════════════════════════════════════════════════
-- Entidad: ${table.name} (${table.tableName})
-- Motor: ${table.storageTarget}
-- Ubicación: ${table.storageLocation || 'Cloud Server'}
-- Estrategia: ${table.syncStrategy || 'Estándar'}
-- ══════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ${table.tableName} (
${cols.join(',\n')}
);

${commentSql}
`;
}

// Helper to generate full project SQL script
export function generateFullProjectSQL(tables = [], projectName = "Pathrimonio") {
  const header = `-- ══════════════════════════════════════════════════════════
-- PATHRIMONIO — SCRIPT DDL DE BASE DE DATOS
-- PROYECTO: ${projectName}
-- FECHA: ${new Date().toISOString()}
-- TABLAS INCLUIDAS: ${tables.length}
-- ══════════════════════════════════════════════════════════\n\n`;

  const body = tables.map(t => generateTableDDL(t)).join('\n-- --------------------------------------------------------\n\n');
  return header + body;
}

// Helper to generate PlantUML (.puml) Entity-Relationship diagram
export function generatePlantUML(tables = [], projectName = "Pathrimonio") {
  const cleanProjectName = (projectName || "Pathrimonio").replace(/[^a-zA-Z0-9_]/g, "_");
  
  const entities = tables.map(table => {
    const lines = [];
    lines.push(`entity "${table.tableName}" as ${table.tableName} {`);
    
    // Primary keys first
    const pks = (table.attributes || []).filter(a => a.isPrimary);
    const nonPks = (table.attributes || []).filter(a => !a.isPrimary);
    
    pks.forEach(pk => {
      lines.push(`  * **${pk.name}** : ${pk.type} <<PK>>`);
    });
    
    if (nonPks.length > 0 && pks.length > 0) {
      lines.push(`  --`);
    }
    
    nonPks.forEach(attr => {
      const requiredMark = attr.isNullable ? "  " : "  *";
      let fkTag = "";
      if (attr.foreignKey) fkTag = " <<FK>>";
      lines.push(`${requiredMark} ${attr.name} : ${attr.type}${fkTag}`);
    });
    
    lines.push(`}`);
    return lines.join('\n');
  }).join('\n\n');

  // Discover relationships from foreignKeys
  const relations = [];
  const externalEntities = new Set();
  const tableNames = new Set(tables.map(t => t.tableName));

  tables.forEach(table => {
    (table.attributes || []).forEach(attr => {
      if (attr.foreignKey) {
        // e.g. "tb_metas(id)" or "auth.users(id)"
        const match = attr.foreignKey.match(/^([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)?)/);
        if (match) {
          const target = match[1];
          const cleanTarget = target.replace(/\./g, "_");
          if (!tableNames.has(target)) {
            externalEntities.add(cleanTarget);
          }
          relations.push(`${cleanTarget} ||--o{ ${table.tableName} : "${attr.name}"`);
        }
      }
    });
  });

  const externalEntitiesBlock = Array.from(externalEntities).map(ext => 
    `entity "${ext}" as ${ext} <<(E,#334155) External>> {\n  * **id** : UUID\n}`
  ).join('\n\n');

  return `@startuml DER_${cleanProjectName}
!theme plain
skinparam linetype ortho
skinparam roundcorner 6
skinparam shadowing false
skinparam classFontSize 11
skinparam classFontName "Space Grotesk", monospace

' Configuración Visual de Entidades y Llaves
skinparam entity {
  BackgroundColor #0f172a
  BorderColor #38bdf8
  FontColor #f8fafc
  HeaderBackgroundColor #1e293b
}
skinparam arrowColor #10b981
skinparam arrowFontColor #94a3b8
skinparam arrowFontSize 10

title Diagrama Entidad-Relación (DER) — ${projectName}

${externalEntitiesBlock ? "' Entidades Externas Referenciadas\n" + externalEntitiesBlock + "\n\n" : ""}' Entidades del Software
${entities}

${relations.length > 0 ? "' Relaciones y Cardinalidad\n" + relations.join('\n') : "' Sin relaciones foráneas registradas"}

@enduml`;
}

// ══════════════════════════════════════════════════════════
// Parser de Scripts DDL SQL para importar tablas y atributos
// ══════════════════════════════════════════════════════════
export function parseSQLScript(
  sqlString,
  defaultProjectId = 'pathway',
  defaultModule = 'Gestión & Monitoreo',
  defaultStorage = 'PostgreSQL (Supabase Cloud)'
) {
  if (!sqlString || typeof sqlString !== 'string') return [];

  // 1. Extraer comentarios COMMENT ON COLUMN
  const columnComments = {};
  const commentRegex = /COMMENT\s+ON\s+COLUMN\s+(?:[a-zA-Z0-9_"`\[\]]+\.)?([a-zA-Z0-9_"`\[\]]+)\.([a-zA-Z0-9_"`\[\]]+)\s+IS\s+'((?:[^']|'')*)'/gi;
  let commentMatch;
  while ((commentMatch = commentRegex.exec(sqlString)) !== null) {
    const table = commentMatch[1].replace(/["`\[\]]/g, '').toLowerCase();
    const col = commentMatch[2].replace(/["`\[\]]/g, '').toLowerCase();
    const text = commentMatch[3].replace(/''/g, "'");
    if (!columnComments[table]) columnComments[table] = {};
    columnComments[table][col] = text;
  }

  // 2. Extraer comentarios COMMENT ON TABLE
  const tableComments = {};
  const tableCommentRegex = /COMMENT\s+ON\s+TABLE\s+(?:[a-zA-Z0-9_"`\[\]]+\.)?([a-zA-Z0-9_"`\[\]]+)\s+IS\s+'((?:[^']|'')*)'/gi;
  let tCommentMatch;
  while ((tCommentMatch = tableCommentRegex.exec(sqlString)) !== null) {
    const table = tCommentMatch[1].replace(/["`\[\]]/g, '').toLowerCase();
    const text = tCommentMatch[2].replace(/''/g, "'");
    tableComments[table] = text;
  }

  // 3. Limpiar comentarios de bloque /* ... */ y de línea -- ...
  const cleanSql = sqlString
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--.*$/gm, '');

  // 4. Buscar sentencias CREATE TABLE (soporta esquemas [dbo]., "public"., nucleo., etc. y opciones finales)
  const createTableRegex = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:[a-zA-Z0-9_"`\[\]]+\.)?([a-zA-Z0-9_"`\[\]]+)\s*\(([\s\S]*?)\)(?:[^;]*?)(?:;|\n\s*(?:CREATE|ALTER|DROP|COMMENT|INSERT)|$)/gi;
  const parsedTables = [];
  let tableMatch;

  while ((tableMatch = createTableRegex.exec(cleanSql)) !== null) {
    const rawTableName = tableMatch[1].replace(/["`\[\]]/g, '').trim().toLowerCase();
    const body = tableMatch[2].trim();

    // Generar título descriptivo a partir del nombre físico
    let cleanTitle = rawTableName.replace(/^tb_/i, '').replace(/_/g, ' ');
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);

    // Dividir líneas respetando paréntesis anidados (ej. DECIMAL(12,2))
    const lines = [];
    let currentLine = '';
    let parenDepth = 0;
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < body.length; i++) {
      const char = body[i];
      if ((char === "'" || char === '"') && body[i - 1] !== '\\') {
        if (!inQuotes) {
          inQuotes = true;
          quoteChar = char;
        } else if (char === quoteChar) {
          inQuotes = false;
        }
      }

      if (!inQuotes) {
        if (char === '(') parenDepth++;
        else if (char === ')') parenDepth--;
        else if (char === ',' && parenDepth === 0) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
          continue;
        }
      }
      currentLine += char;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    // Separar columnas de restricciones a nivel de tabla (PRIMARY KEY, FOREIGN KEY, etc.)
    const tableLevelPKs = new Set();
    const tableLevelFKs = {};
    const columnLines = [];

    lines.forEach(line => {
      const trimmed = line.trim();
      const upper = trimmed.toUpperCase();

      // PRIMARY KEY a nivel de tabla
      const pkMatch = trimmed.match(/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (pkMatch) {
        pkMatch[1].split(',').forEach(col => {
          tableLevelPKs.add(col.replace(/["`\[\]]/g, '').trim().toLowerCase());
        });
        return;
      }

      // FOREIGN KEY a nivel de tabla
      const fkMatch = trimmed.match(/^(?:CONSTRAINT\s+[a-zA-Z0-9_]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([^(]+)\(([^)]+)\)/i);
      if (fkMatch) {
        const col = fkMatch[1].replace(/["`\[\]]/g, '').trim().toLowerCase();
        const targetTable = fkMatch[2].replace(/["`\[\]]/g, '').trim();
        const targetCol = fkMatch[3].replace(/["`\[\]]/g, '').trim();
        tableLevelFKs[col] = `${targetTable}(${targetCol})`;
        return;
      }

      if (upper.startsWith('CONSTRAINT') || upper.startsWith('CHECK') || upper.startsWith('UNIQUE (')) {
        return;
      }

      columnLines.push(trimmed);
    });

    // Parsear cada columna
    const attributes = [];
    columnLines.forEach((colLine, idx) => {
      const tokens = colLine.split(/\s+/);
      if (tokens.length < 2) return;

      const colName = tokens[0].replace(/["`\[\]]/g, '').trim().toLowerCase();
      let remaining = colLine.slice(tokens[0].length).trim();

      // Detectar tipo de dato
      let dataType = 'VARCHAR(255)';
      if (/^TIMESTAMP\s+WITH\s+TIME\s+ZONE/i.test(remaining)) {
        dataType = 'TIMESTAMP WITH TIME ZONE';
        remaining = remaining.replace(/^TIMESTAMP\s+WITH\s+TIME\s+ZONE/i, '').trim();
      } else if (/^DOUBLE\s+PRECISION/i.test(remaining)) {
        dataType = 'DOUBLE PRECISION';
        remaining = remaining.replace(/^DOUBLE\s+PRECISION/i, '').trim();
      } else {
        const typeWithParenMatch = remaining.match(/^([a-zA-Z0-9_]+(?:\s*\([^)]+\))?)/i);
        if (typeWithParenMatch) {
          dataType = typeWithParenMatch[1].toUpperCase();
          remaining = remaining.slice(typeWithParenMatch[0].length).trim();
        } else {
          dataType = tokens[1].toUpperCase();
          remaining = remaining.slice(tokens[1].length).trim();
        }
      }

      const upperRest = remaining.toUpperCase();
      const isPrimary = upperRest.includes('PRIMARY KEY') || tableLevelPKs.has(colName);
      const isNullable = !isPrimary && !upperRest.includes('NOT NULL');
      const isUnique = upperRest.includes('UNIQUE') && !isPrimary;

      // Extraer DEFAULT
      let defaultValue = '';
      const defaultMatch = remaining.match(/DEFAULT\s+([^,;()]+(?:\([^)]*\))?|'[^']*')/i);
      if (defaultMatch) {
        defaultValue = defaultMatch[1].trim();
      } else if (/SERIAL/i.test(dataType)) {
        defaultValue = 'nextval(...)';
      }

      // Extraer REFERENCES inline
      let foreignKey = tableLevelFKs[colName] || '';
      if (!foreignKey) {
        const refMatch = remaining.match(/REFERENCES\s+([^(,;\s]+)\s*\(([^)]+)\)/i);
        if (refMatch) {
          foreignKey = `${refMatch[1].replace(/["`\[\]]/g, '').trim()}(${refMatch[2].replace(/["`\[\]]/g, '').trim()})`;
        }
      }

      const description = (columnComments[rawTableName] && columnComments[rawTableName][colName]) 
        || (isPrimary ? 'Identificador único inmutable' : foreignKey ? `Referencia foránea a ${foreignKey}` : '');

      attributes.push({
        id: `c_${idx + 1}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: colName,
        type: dataType,
        isPrimary,
        isNullable,
        isUnique,
        foreignKey: foreignKey || null,
        defaultValue: defaultValue || null,
        description
      });
    });

    if (attributes.length > 0) {
      parsedTables.push({
        id: `TBL-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}-${parsedTables.length + 1}`,
        projectId: defaultProjectId === 'all' ? 'pathway' : defaultProjectId,
        tableName: rawTableName,
        name: cleanTitle,
        module: defaultModule,
        storageTarget: defaultStorage,
        storageLocation: defaultStorage.includes('SQLite') 
          ? 'Sandbox Local Móvil (SQLCipher AES-256) + Sincronización Cloud' 
          : 'PostgreSQL Gestionado en Servidor Cloud',
        syncStrategy: defaultStorage.includes('SQLite')
          ? 'Offline-First con resolución de conflictos por timestamp'
          : 'Transacciones relacionales ACID',
        status: 'Aprobado por Arquitectura',
        description: tableComments[rawTableName] || `Entidad de datos para gestión de ${cleanTitle}`,
        linkedStory: null,
        linkedInterface: null,
        author: 'Importador SQL',
        isNewlyImported: true,
        approvedAt: new Date().toISOString().split('T')[0],
        version: 'v1.0',
        attributes
      });
    }
  }

  return parsedTables;
}
