// Catálogo completo del proyecto propio: Pathrimonio Site (Portal SDD, MCP AST & Visor Archify)
// Todos los elementos corresponden 1:1 con los componentes, tablas SQL, roles y flujos reales de f:\SITIO_PATHRIMONIO.

export const PATHRIMONIO_SITE_PROJECT = {
  id: 'pathrimonio-site',
  name: 'Pathrimonio Site — Portal SDD & Arquitectura',
  shortName: 'Pathrimonio Site',
  subtitle: 'Portal de Ingeniería SDD, Modelado UI/BD, Sincronización MCP & Visor Archify',
  description:
    'Plataforma web corporativa y workspace operativo de Pathrimonio (React 18 + Vite + Tailwind CSS + Supabase Realtime). Centraliza actores RBAC, historias de usuario, interfaces interactivas con hotspots y consumo de datos, modelado relacional DDL SQL, árbol real de código con extracción AST sin fuga de secretos (MCP pathrimonio-files) y renderizado interactivo de diagramas Archify (.html).',
  category: 'Plataforma Web / SaaS',
  icon: 'web',
  color: 'amber',
  status: 'En Producción (v1.3)',
  client: 'Pathrimonio Labs',
  version: 'v1.3.0',
  modules: [
    'Landing Corporativa & Portada',
    'FormalIA Studio & Preventa',
    'Agente Pathcom & Market',
    'Cumplimiento Legal & Cookies',
    'Autenticación & Control RBAC',
    'Manejo de Proyectos & Sync SDD',
    'Actores, Historias & Trazabilidad',
    'Interfaces Interactivas & Hotspots',
    'Modelado de Datos & DDL SQL',
    'Árbol de Archivos & MCP AST',
    'Arquitectura & Visor Archify (.html)'
  ]
};

export const PATHRIMONIO_SITE_ACTORS = [
  {
    id: 'ACT-PS-01',
    projectId: 'pathrimonio-site',
    name: 'Administrador Sistémico',
    category: 'Administración & Gerencia',
    avatarIcon: 'admin_panel_settings',
    color: 'amber',
    description:
      'Dueño técnico de Pathrimonio Site con acceso completo a los 10 módulos del portal, gestión de usuarios, definición de roles/permisos RBAC, membresías de proyecto y publicación de arquitectura.',
    permissionLevel: 'Acceso Total (Admin)',
    systemAreas: [
      'Autenticación & Control RBAC',
      'Configuración & Permisos',
      'Arquitectura & Visor Archify (.html)',
      'Modelado de Datos & DDL SQL'
    ],
    assignedWorker: 'admin@pathrimonio.org',
    assignedWorkerName: 'Administrador Sistémico',
    status: 'Activo',
    createdAt: '2026-11-24',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-02',
    projectId: 'pathrimonio-site',
    name: 'Arquitecto de Software',
    category: 'Auditoría & Control',
    avatarIcon: 'account_tree',
    color: 'emerald',
    description:
      'Responsable de validar las capas Clean/Hexagonal, esquemas DDL PostgreSQL, contratos abstractos sin fuga de código y diagramas interactivos HTML generados con la skill archify.',
    permissionLevel: 'Aprobador / PO',
    systemAreas: [
      'Arquitectura & Visor Archify (.html)',
      'Modelado de Datos & DDL SQL',
      'Árbol de Archivos & MCP AST'
    ],
    assignedWorker: 'jhan.lead@pathrimonio.org',
    assignedWorkerName: 'Arquitecto Principal Pathrimonio',
    status: 'Activo',
    createdAt: '2026-11-24',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-03',
    projectId: 'pathrimonio-site',
    name: 'Product Owner / Analista SDD',
    category: 'Operaciones & Ventas',
    avatarIcon: 'view_kanban',
    color: 'sky',
    description:
      'Especifica actores del negocio, historias de usuario con criterios DoD, prototipos de interfaces con hotspots y vinculación de campos de base de datos por pantalla.',
    permissionLevel: 'Operativo / Escritura',
    systemAreas: [
      'Actores, Historias & Trazabilidad',
      'Interfaces Interactivas & Hotspots'
    ],
    assignedWorker: 'sofia@pathrimonio.org',
    assignedWorkerName: 'Sofía V. (Product Owner)',
    status: 'Activo',
    createdAt: '2026-11-24',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-04',
    projectId: 'pathrimonio-site',
    name: 'Agente IA / MCP (pathrimonio-files)',
    category: 'Auditoría & Control',
    avatarIcon: 'smart_toy',
    color: 'violet',
    description:
      'Agente de programación conectado vía stdio MCP (mcp/pathrimonio-mcp-server.mjs) que escanea el árbol real del repositorio con TypeScript AST sin leer cuerpos privados ni secretos, actualizando nodos, métodos y diagramas HTML Archify en tiempo real.',
    permissionLevel: 'Operativo / Escritura',
    systemAreas: [
      'Árbol de Archivos & MCP AST',
      'Arquitectura & Visor Archify (.html)'
    ],
    assignedWorker: 'carlos@pathrimonio.org',
    assignedWorkerName: 'Servidor MCP pathrimonio-files v1.0',
    status: 'Activo',
    createdAt: '2026-11-24',
    isPrimaryRole: false
  },
  {
    id: 'ACT-PS-05',
    projectId: 'pathrimonio-site',
    name: 'Visitante Web / Prospecto B2B',
    category: 'Usuario Final / B2C',
    avatarIcon: 'public',
    color: 'rose',
    description:
      'Visitante público de https://www.pathrimonio.site que explora la propuesta SDD, mapea procesos en FormalIA Studio, configura preferencias de cookies, cotiza con consentimiento legal y consulta los documentos /legal/*.',
    permissionLevel: 'Consulta / Lectura',
    systemAreas: [
      'Landing Corporativa & Portada',
      'FormalIA Studio & Preventa',
      'Cumplimiento Legal & Cookies'
    ],
    assignedWorker: 'contacto@pathrimonio.site',
    assignedWorkerName: 'Audiencia Pública Web',
    status: 'Activo',
    createdAt: '2026-11-24',
    isPrimaryRole: false
  },
  // ── 5 Roles Oficiales RBAC del Sistema Pathrimonio.site ──
  {
    id: 'ACT-PS-06',
    projectId: 'pathrimonio-site',
    name: 'Visitante (guest)',
    category: 'Usuario Final / B2C',
    avatarIcon: 'travel_explore',
    color: 'cyan',
    description:
      'Usuario sin sesión que llega a la landing. Puede navegar la landing, usar el Cotizador Interactivo, probar FORMALIA Studio y descargar su primer diagrama. Límites: 5 turnos de IA por sesión (con límite diario por IP) y 1 lienzo temporal en localStorage.',
    permissionLevel: 'Consulta / Lectura',
    systemAreas: [
      'Landing Corporativa & Portada',
      'Cotizador Interactivo',
      'FORMALIA Studio (5 turnos IA / sesión)',
      'Descarga Primer Diagrama',
      'Cumplimiento Legal & Cookies'
    ],
    assignedWorker: 'visitante@pathrimonio.site',
    assignedWorkerName: 'Visitante sin sesión (5 IA/sesión)',
    status: 'Activo',
    createdAt: '2026-11-28',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-07',
    projectId: 'pathrimonio-site',
    name: 'Usuario Registrado (user)',
    category: 'Operaciones & Ventas',
    avatarIcon: 'person_check',
    color: 'sky',
    description:
      'Emprendedor o dueño de PYME que creó cuenta en FORMALIA o Portal. Crea Workspaces (techo 5) y lienzos permanentes (techo 20), edita manualmente sin límite, usa "Implementar en solución web" (historias, tema, maquetación) y envía cotizaciones. Cuota: 15 turnos IA diarios (reinicio 00:00 UTC) + 4 subvistas del Portal y Estado & Diffs.',
    permissionLevel: 'Operativo / Escritura',
    systemAreas: [
      'FORMALIA Studio (15 turnos IA / día)',
      'Workspaces (máx. 5) & Lienzos (máx. 20)',
      'Implementar en Solución Web',
      'Actores, Historias & Interfaces (4 subvistas)',
      'Estado & Diffs Web Post-Envío'
    ],
    assignedWorker: 'defaultgarcia906@gmail.com',
    assignedWorkerName: 'Emprendedor / Dueño de PYME',
    status: 'Activo',
    createdAt: '2026-11-28',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-08',
    projectId: 'pathrimonio-site',
    name: 'Socio / Cliente (partner)',
    category: 'Operaciones & Ventas',
    avatarIcon: 'handshake',
    color: 'emerald',
    description:
      'Empresa con membresía activa o desarrollo pactado en Pathrimonio. Incluye todo lo de Usuario Registrado + Panel de Socio: código de referido, Billetera de Créditos de Socio (canje/extensión de roles), estado de proyectos, talleres en vivo y beneficios en Pathway. Cuota ampliada: 45 turnos IA/día (00:00 UTC) y hasta 50 workspaces / 200 lienzos.',
    permissionLevel: 'Aprobador / PO',
    systemAreas: [
      'Panel de Socio & Código de Referido',
      'Billetera de Créditos & Canjes',
      'FORMALIA Studio (45 turnos IA / día)',
      'Talleres en Vivo & Beneficios Pathway',
      'Workspaces (máx. 50) & Lienzos (máx. 200)'
    ],
    assignedWorker: 'socio@pathrimonio.site',
    assignedWorkerName: 'Empresa con Membresía Activa',
    status: 'Activo',
    createdAt: '2026-11-28',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-09',
    projectId: 'pathrimonio-site',
    name: 'Colaborador (collaborator)',
    category: 'Auditoría & Control',
    avatarIcon: 'engineering',
    color: 'amber',
    description:
      'Equipo técnico interno, analistas y desarrolladores asignados por Administración. Ve cotizaciones entrantes, expedientes de FORMALIA (JSON, .puml, historias, web_blueprints, chats recopilados), aprueba/observa diffs web, y accede a Architecture (Archifly) y Files (métodos abstractos AST). Sin acceso a editar tarifas globales ni eliminar socios.',
    permissionLevel: 'Operativo / Escritura',
    systemAreas: [
      'Preventa, Cotizaciones & Diffs Web',
      'Expedientes FORMALIA (JSON/.puml/Blueprints)',
      'Arquitectura & Visor Archify (.html)',
      'Árbol de Archivos & MCP AST',
      'FORMALIA Studio (120 turnos IA / día)'
    ],
    assignedWorker: 'carlos@pathrimonio.org',
    assignedWorkerName: 'Equipo Técnico Pathrimonio',
    status: 'Activo',
    createdAt: '2026-11-28',
    isPrimaryRole: true
  },
  {
    id: 'ACT-PS-10',
    projectId: 'pathrimonio-site',
    name: 'Administrador (admin)',
    category: 'Administración & Gerencia',
    avatarIcon: 'shield_person',
    color: 'purple',
    description:
      'Dirección / Gerencia de Pathrimonio Company con control RBAC total: editar pricing-config global, aprobar pagos de referidos (disparar créditos en billeteras), publicar métricas de Impacto Comunitario (educación, deporte, valores), gestionar usuarios y auditar registros del sistema.',
    permissionLevel: 'Acceso Total (Admin)',
    systemAreas: [
      'Control Total RBAC & Usuarios',
      'Editor Tarifas (pricing-config)',
      'Aprobación Referidos & Créditos',
      'Publicador Impacto Comunitario',
      'Auditoría Global del Sistema'
    ],
    assignedWorker: 'admin@pathrimonio.org',
    assignedWorkerName: 'Dirección / Gerencia Pathrimonio',
    status: 'Activo',
    createdAt: '2026-11-28',
    isPrimaryRole: true
  }
];

export const PATHRIMONIO_SITE_STORIES = [
  {
    id: 'US-PS-01',
    projectId: 'pathrimonio-site',
    module: 'Autenticación & Control RBAC',
    priority: 'Bloqueante',
    status: 'Aprobado por PO',
    role: 'Administrador Sistémico',
    action:
      'autenticar usuarios mediante Supabase Auth, asignar roles configurables en matriz RBAC y gestionar membresías por proyecto',
    benefit:
      'cada integrante visualice únicamente los proyectos y pestañas del portal autorizadas según su perfil real.',
    criteria: [
      { id: 'c1', text: 'Login seguro con Supabase Auth (persistSession y autoRefreshToken)', checked: true },
      { id: 'c2', text: 'Matriz editable de permisos por rol en AdminUsersView', checked: true },
      { id: 'c3', text: 'Control de miembros en project_members (owner, editor, viewer)', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: 'permissions_rbac_matrix.json',
    author: 'Administrador Sistémico',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-02',
    projectId: 'pathrimonio-site',
    module: 'Actores, Historias & Trazabilidad',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Product Owner / Analista SDD',
    action:
      'documentar actores del negocio, historias de usuario en formato Rol-Acción-Beneficio y checklist DoD enlazados a proyectos reales',
    benefit:
      'todo el equipo de desarrollo y los agentes IA trabajen sobre especificaciones trazables y verificables.',
    criteria: [
      { id: 'c1', text: 'Alta y edición de actores y asignaciones en portal_users', checked: true },
      { id: 'c2', text: 'Persistencia de historias y story_criteria ordenados por posición', checked: true },
      { id: 'c3', text: 'Consolidación automática en Backlog y Sprints & Ciclos', checked: true }
    ],
    attachmentsCount: 0,
    attachmentName: null,
    author: 'Sofía V.',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-03',
    projectId: 'pathrimonio-site',
    module: 'Interfaces Interactivas & Hotspots',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Product Owner / Analista SDD',
    action:
      'registrar fichas UI/UX con imágenes de mockups, hotspots interactivos y trazabilidad directa a columnas de tablas en Supabase',
    benefit:
      'el diseñador, desarrollador y cliente naveguen de forma visual cada botón y dato requerido en cada pantalla.',
    criteria: [
      { id: 'c1', text: 'Hotspots sobre imágenes con coordenadas normalizadas x/y/width/height', checked: true },
      { id: 'c2', text: 'Mapeo en interface_data_usage hacia atributos de data_models', checked: true },
      { id: 'c3', text: 'Mapeo de roles por interfaz en interface_roles', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: 'hotspot_overlay_spec.png',
    author: 'Elena Morales',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-04',
    projectId: 'pathrimonio-site',
    module: 'Modelado de Datos & DDL SQL',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Arquitecto de Software',
    action:
      'modelar tablas relacionales, importar scripts DDL SQL automáticamente y generar diagramas Entidad-Relación (DER)',
    benefit:
      'la estructura de almacenamiento en PostgreSQL y SQLite quede documentada con llaves primarias, foráneas y tipos exactos.',
    criteria: [
      { id: 'c1', text: 'Parser DDL SQL con extracción de COMMENT ON COLUMN y FOREIGN KEY', checked: true },
      { id: 'c2', text: 'Generador automático de scripts CREATE TABLE y PlantUML DER', checked: true },
      { id: 'c3', text: 'Persistencia en data_models y data_model_attributes', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: '20261121000100_init.sql',
    author: 'Arquitecto Principal',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-05',
    projectId: 'pathrimonio-site',
    module: 'Árbol de Archivos & MCP AST',
    priority: 'Bloqueante',
    status: 'Aprobado por PO',
    role: 'Agente IA / MCP (pathrimonio-files)',
    action:
      'escanear archivos reales del repositorio con TypeScript AST y sincronizar nodos y firmas abstractas hacia Supabase Realtime vía MCP',
    benefit:
      'el portal refleje en vivo los archivos y métodos modificados por los agentes sin exponer cuerpos de funciones ni secretos.',
    criteria: [
      { id: 'c1', text: 'Servidor MCP stdio con 12 tools registradas y pruebas E2E en verde', checked: true },
      { id: 'c2', text: 'Bloqueo estricto de fuga de código (solo firma, tipo, línea y JSDoc)', checked: true },
      { id: 'c3', text: 'Actualización en tiempo real en ProjectTreeView y TreeFileDetailModal', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: 'MCP_Registro_Archivos_y_Metodos.md',
    author: 'Carlos D.',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-06',
    projectId: 'pathrimonio-site',
    module: 'Arquitectura & Visor Archify (.html)',
    priority: 'Bloqueante',
    status: 'Aprobado por PO',
    role: 'Arquitecto de Software',
    action:
      'renderizar diagramas interactivos HTML generados por la skill archify dentro de la subvista Arquitectura de Software con soporte de localhost, carga local y Supabase Realtime',
    benefit:
      'se pueda inspeccionar, filtrar vistas guiadas, cambiar tema oscuro/claro y exportar arquitecturas sin salir del portal.',
    criteria: [
      { id: 'c1', text: 'Tabla project_architecture_artifacts con publicación en Realtime', checked: true },
      { id: 'c2', text: 'Puente dev localhost POST /api/archify/sync + CLI archify.mjs', checked: true },
      { id: 'c3', text: 'Iframe responsivo de ancho completo con selector multi-diagrama', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: 'pathrimonio-site-architecture.html',
    author: 'Arquitecto Principal',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-07',
    projectId: 'pathrimonio-site',
    module: 'Landing Corporativa & Portada',
    priority: 'Media',
    status: 'Aprobado por PO',
    role: 'Visitante Web / Prospecto B2B',
    action:
      'explorar el manifiesto SDD, los pilares tecnológicos y calcular un estimado interactivo de desarrollo con acceso directo al portal',
    benefit:
      'clientes y aliados comprendan el valor diferencial de Pathrimonio y puedan iniciar contacto o entrar al workspace.',
    criteria: [
      { id: 'c1', text: 'Soporte de tema oscuro/claro persistido en pathrimonio_theme', checked: true },
      { id: 'c2', text: 'Estimador interactivo basado en pricingRules.js y pantallas configurables', checked: true },
      { id: 'c3', text: 'Sección técnica interactiva ArchitectureSection con vista de doble modo AST', checked: true }
    ],
    attachmentsCount: 0,
    attachmentName: null,
    author: 'Jhan C.',
    createdAt: 'Hoy',
    image: null
  },
  {
    id: 'US-PS-08',
    projectId: 'pathrimonio-site',
    module: 'FormalIA Studio & Preventa',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Visitante Web / Prospecto B2B',
    action:
      'describir mi operación comercial en lenguaje natural dentro de FormalIA Studio para generar un mapa de carriles por rol, identificar cuellos manuales y precargar el cotizador',
    benefit:
      'pueda exportar mi diagrama (PNG/PDF/PlantUML) y enviar una cotización precisa sin crear cuenta previa.',
    criteria: [
      { id: 'c1', text: 'Sesiones formalia_sessions recopiladas (5 turnos/sesión visitante, 15/día usuario, 45/día socio)', checked: true },
      { id: 'c2', text: 'Renderizado multi-vista: Carriles React Flow, Macroprocesos y Cuellos de Botella', checked: true },
      { id: 'c3', text: 'Handoff automático POST /api/v1/quotes con precarga en Paso 2 del Cotizador', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: '20261125000100_formalia_sessions.sql',
    author: 'Jhan C.',
    createdAt: '2026-11-25',
    image: null
  },
  {
    id: 'US-PS-09',
    projectId: 'pathrimonio-site',
    module: 'Cumplimiento Legal & Cookies',
    priority: 'Bloqueante',
    status: 'Aprobado por PO',
    role: 'Visitante Web / Prospecto B2B',
    action:
      'acceder a los documentos legales (/legal/*), otorgar o revocar cookies no esenciales con bloqueo previo real y rastrear páginas SSG en buscadores',
    benefit:
      'el sitio cumpla con la Ley N.º 29733, Indecopi, estándares GDPR sin dark patterns y correcta indexación técnica en Google.',
    criteria: [
      { id: 'c1', text: '4 rutas SSG pre-renderizadas en HTML (/legal/aviso-legal, privacidad, cookies y libro-reclamaciones)', checked: true },
      { id: 'c2', text: 'Opt-in estricto con ConsentGatedScript, Google Consent Mode v2 y revocación con purga de cookies', checked: true },
      { id: 'c3', text: 'Checkbox obligatorio de Privacidad en Cotizador/Libro + /robots.txt, /sitemap.xml y JSON-LD', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: '20261125000200_quotes_privacy_consent.sql',
    author: 'Jhan C.',
    createdAt: '2026-11-25',
    image: null
  },
  {
    id: 'US-PS-10',
    projectId: 'pathrimonio-site',
    module: 'FormalIA Studio & Preventa',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Visitante (guest)',
    action:
      'navegar la landing, usar el Cotizador Interactivo, probar FORMALIA Studio con 5 turnos de IA por sesión en 1 lienzo temporal y descargar mi primer diagrama',
    benefit:
      'validar el alcance operativo de mi negocio sin barrera de registro y conservar mis avances al crear cuenta o iniciar sesión.',
    criteria: [
      { id: 'c1', text: 'Cuota estricta de 5 turnos IA por sesión + límite diario por IP en api/v1/formalia/quota', checked: true },
      { id: 'c2', text: '1 lienzo temporal persistido en localStorage y recopilado en formalia_sessions', checked: true },
      { id: 'c3', text: 'Reclamo automático al iniciar sesión asignando el lienzo al usuario y proyecto', checked: true }
    ],
    attachmentsCount: 0,
    attachmentName: null,
    author: 'Jhan C.',
    createdAt: '2026-11-28',
    image: null
  },
  {
    id: 'US-PS-11',
    projectId: 'pathrimonio-site',
    module: 'Autenticación & Control RBAC',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Usuario Registrado (user)',
    action:
      'crear hasta 5 workspaces y 20 lienzos permanentes con 15 turnos diarios de IA, editar manualmente sin límite, ejecutar "Implementar en solución web" y enviar cotizaciones',
    benefit:
      'tener un proyecto propio en el Portal con las 4 subvistas iniciales y seguimiento visual de diferencias post-envío.',
    criteria: [
      { id: 'c1', text: '15 turnos IA diarios (reinicio 00:00 UTC) y techo anti-abuso de 5 workspaces / 20 lienzos', checked: true },
      { id: 'c2', text: 'Acceso exclusivo a Actores, Historias, Interfaces, FORMALIA y Estado & Diffs de proyectos propios', checked: true },
      { id: 'c3', text: 'Snapshot inmutable al enviar implementación web con resaltado visual de cambios posteriores', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: '20261126000500_rbac_five_roles_platform.sql',
    author: 'Jhan C.',
    createdAt: '2026-11-28',
    image: null
  },
  {
    id: 'US-PS-12',
    projectId: 'pathrimonio-site',
    module: 'Autenticación & Control RBAC',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Socio / Cliente (partner)',
    action:
      'acceder al Panel de Socio con mi código de referido, gestionar mi Billetera de Créditos para canjear o extender roles, ver talleres en vivo y mapear procesos con cuota de 45 turnos IA diarios',
    benefit:
      'escalar todos los flujos de mi empresa aprovechando beneficios en Pathway y recompensas por referidos aprobados.',
    criteria: [
      { id: 'c1', text: '45 turnos IA diarios (00:00 UTC) y techo ampliado a 50 workspaces / 200 lienzos', checked: true },
      { id: 'c2', text: 'Panel de Socio con código de referido, Billetera USD, canjes en credit_redemptions y talleres', checked: true },
      { id: 'c3', text: 'Vinculación directa de beneficios y membresía activa en Pathway', checked: true }
    ],
    attachmentsCount: 0,
    attachmentName: null,
    author: 'Jhan C.',
    createdAt: '2026-11-28',
    image: null
  },
  {
    id: 'US-PS-13',
    projectId: 'pathrimonio-site',
    module: 'Actores, Historias & Trazabilidad',
    priority: 'Alta',
    status: 'Aprobado por PO',
    role: 'Colaborador (collaborator)',
    action:
      'inspeccionar cotizaciones entrantes y expedientes de FORMALIA (JSON, .puml, historias, web_blueprints, chats), revisar/aprobar diffs post-envío y operar Architecture (Archifly) y Files (AST)',
    benefit:
      'ejecutar preventa técnica, análisis y desarrollo sin acceso de riesgo a modificar tarifas globales ni eliminar socios.',
    criteria: [
      { id: 'c1', text: 'Acceso habilitado a Preventa & Cotizaciones, Architecture (Archifly) y Files (AST)', checked: true },
      { id: 'c2', text: 'Revisión y aprobación/observación de solicitudes web y diffs de clientes', checked: true },
      { id: 'c3', text: 'Bloqueo estricto de edición de pricing-config, aprobación de referidos y eliminación de socios', checked: true }
    ],
    attachmentsCount: 0,
    attachmentName: null,
    author: 'Jhan C.',
    createdAt: '2026-11-28',
    image: null
  },
  {
    id: 'US-PS-14',
    projectId: 'pathrimonio-site',
    module: 'Autenticación & Control RBAC',
    priority: 'Bloqueante',
    status: 'Aprobado por PO',
    role: 'Administrador (admin)',
    action:
      'editar la configuración global de tarifas (pricing-config), aprobar pagos de referidos para abonar créditos, publicar métricas de Impacto Comunitario, administrar usuarios y auditar el sistema',
    benefit:
      'mantener el gobierno financiero, operativo y de seguridad RBAC completo sobre toda la plataforma pathrimonio.site.',
    criteria: [
      { id: 'c1', text: 'Editor de pricing-config reflejado en tiempo real en Cotizador y PartnershipSection', checked: true },
      { id: 'c2', text: 'Aprobación de referidos con abono atómico en wallet de Socio y registro en system_audit_logs', checked: true },
      { id: 'c3', text: 'Publicación en vivo de métricas de Educación, Deporte y Valores hacia la Landing Pública', checked: true }
    ],
    attachmentsCount: 1,
    attachmentName: '20261128000100_pathrimonio_site_rbac_actors_stories.sql',
    author: 'Administrador Sistémico',
    createdAt: '2026-11-28',
    image: null
  }
];

export const PATHRIMONIO_SITE_DATA_MODELS = [
  {
    id: 'TBL-PS-01',
    projectId: 'pathrimonio-site',
    tableName: 'projects',
    name: 'Catálogo de Proyectos del Portal',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.projects)',
    syncStrategy: 'CRUD REST + Supabase Realtime (postgres_changes) y caché local de respaldo.',
    status: 'Aprobado por Arquitectura',
    description:
      'Tabla maestra con los productos y proyectos gestionados dentro de Pathrimonio (Pathway, Core Hub, Gestión ERP, SMATAD y Pathrimonio Site).',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-03',
    author: '20261121000100_init.sql + 20261126000500',
    approvedAt: '2026-11-30',
    version: 'v1.2',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Slug identificador único del proyecto (ej. pathrimonio-site).' },
      { id: 'c2', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre completo visible del proyecto.' },
      { id: 'c3', name: 'short_name', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Etiqueta compacta para selector y tarjetas.' },
      { id: 'c4', name: 'category', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Categoría tecnológica del software.' },
      { id: 'c5', name: 'status', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Estado operativo o sprint actual.' },
      { id: 'c6', name: 'modules', type: 'TEXT[]', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'", description: 'Catálogo de módulos funcionales del proyecto.' },
      { id: 'c7', name: 'version', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Versión semántica actual del proyecto.' },
      { id: 'c8', name: 'owner_email', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Correo propietario para proyectos de socios/clientes.' },
      { id: 'c9', name: 'owner_user_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'ID del usuario propietario.' },
      { id: 'c10', name: 'source_type', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'internal'", description: 'Origen: internal | client_submission.' }
    ]
  },
  {
    id: 'TBL-PS-02',
    projectId: 'pathrimonio-site',
    tableName: 'portal_users',
    name: 'Perfiles y Roles del Portal',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.portal_users)',
    syncStrategy: 'Autenticación delegada a Supabase Auth; perfiles y permisos cacheados en React state.',
    status: 'Aprobado por Arquitectura',
    description: 'Directorio de cuentas de equipo y clientes con rol RBAC, referidos y billetera de créditos (las credenciales viven en auth.users).',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261121000100_init.sql + 20261126000500',
    approvedAt: '2026-11-30',
    version: 'v1.2',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Identificador del perfil (ej. u1).' },
      { id: 'c2', name: 'email', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Correo vinculado con auth.users.' },
      { id: 'c3', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre mostrado en cabecera y auditoría.' },
      { id: 'c4', name: 'role', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Rol canónico RBAC (Admin, Colaborador, Socio / Cliente, Usuario Registrado).' },
      { id: 'c5', name: 'permissions', type: 'TEXT[]', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'", description: 'Lista de capacidades habilitadas.' },
      { id: 'c6', name: 'organization', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Empresa u organización del integrante.' },
      { id: 'c7', name: 'status', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'active'", description: 'Estado de la cuenta: active | suspended.' },
      { id: 'c8', name: 'referral_code', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: true, foreignKey: null, defaultValue: null, description: 'Código único de referido de socio.' },
      { id: 'c9', name: 'referred_by_code', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Código del socio que refirió esta cuenta.' },
      { id: 'c10', name: 'credit_balance_usd', type: 'NUMERIC(10,2)', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Saldo en USD disponible en billetera de créditos.' },
      { id: 'c11', name: 'bonus_role_months', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Meses de rol bonificados acumulados.' },
      { id: 'c12', name: 'partner_since', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Fecha de alta como Socio / Cliente.' },
      { id: 'c13', name: 'source', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: "'portal'", description: 'Origen de registro: portal | formalia | referral.' }
    ]
  },
  {
    id: 'TBL-PS-03',
    projectId: 'pathrimonio-site',
    tableName: 'project_members',
    name: 'Membresías por Proyecto',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.project_members)',
    syncStrategy: 'Unicidad (project_id, user_id) con cascada en delete.',
    status: 'Aprobado por Arquitectura',
    description: 'Tabla puente que vincula cuentas de portal_users con los proyectos autorizados y su nivel de acceso.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261122000100_project_members.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: 'gen_random_uuid()', description: 'PK UUID.' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto asignado.' },
      { id: 'c3', name: 'user_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'portal_users(id)', defaultValue: null, description: 'Usuario miembro.' },
      { id: 'c4', name: 'role', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'viewer'", description: 'owner | editor | viewer.' }
    ]
  },
  {
    id: 'TBL-PS-04',
    projectId: 'pathrimonio-site',
    tableName: 'actors',
    name: 'Actores y Roles de Negocio',
    module: 'Actores, Historias & Trazabilidad',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.actors)',
    syncStrategy: 'Upsert directo desde ActorBuilder con propagación a interface_roles.',
    status: 'Aprobado por Arquitectura',
    description: 'Catálogo de actores operativos o externos de cada software documentado en el portal.',
    linkedStory: 'US-PS-02',
    linkedInterface: 'INT-PS-04',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Código de actor (ej. ACT-PS-01).' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c3', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre funcional del actor.' },
      { id: 'c4', name: 'permission_level', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nivel de autoridad dentro del software.' },
      { id: 'c5', name: 'system_areas', type: 'TEXT[]', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'", description: 'Módulos sobre los cuales opera.' }
    ]
  },
  {
    id: 'TBL-PS-05',
    projectId: 'pathrimonio-site',
    tableName: 'stories',
    name: 'Historias de Usuario (US)',
    module: 'Actores, Historias & Trazabilidad',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.stories)',
    syncStrategy: 'Upsert transaccional acompañado de reemplazo ordenado de story_criteria.',
    status: 'Aprobado por Arquitectura',
    description: 'Requerimientos funcionales bajo estructura Como [rol] quiero [acción] para [beneficio].',
    linkedStory: 'US-PS-02',
    linkedInterface: 'INT-PS-05',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Código de historia (ej. US-PS-01).' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto dueño.' },
      { id: 'c3', name: 'module', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Módulo funcional.' },
      { id: 'c4', name: 'priority', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Prioridad (Bloqueante, Alta, Media, Baja).' },
      { id: 'c5', name: 'status', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Estado de aprobación PO.' },
      { id: 'c6', name: 'role', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Rol solicitante.' },
      { id: 'c7', name: 'action', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Capacidad deseada.' }
    ]
  },
  {
    id: 'TBL-PS-06',
    projectId: 'pathrimonio-site',
    tableName: 'story_criteria',
    name: 'Criterios de Aceptación (DoD)',
    module: 'Actores, Historias & Trazabilidad',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.story_criteria)',
    syncStrategy: 'Sincronización ordenada por columna position.',
    status: 'Aprobado por Arquitectura',
    description: 'Checklist verificable de Definition of Done perteneciente a cada historia en public.stories.',
    linkedStory: 'US-PS-02',
    linkedInterface: 'INT-PS-05',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'story_id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: 'stories(id)', defaultValue: null, description: 'FK hacia la historia padre.' },
      { id: 'c2', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Identificador local del criterio.' },
      { id: 'c3', name: 'text', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Condición verificable.' },
      { id: 'c4', name: 'checked', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'Estado cumplido / pendiente.' },
      { id: 'c5', name: 'position', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Orden visual.' }
    ]
  },
  {
    id: 'TBL-PS-07',
    projectId: 'pathrimonio-site',
    tableName: 'interfaces',
    name: 'Especificaciones de Interfaces UI/UX',
    module: 'Interfaces Interactivas & Hotspots',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.interfaces)',
    syncStrategy: 'Persistencia con serialización JSON de hotspots e imágenes multipantalla.',
    status: 'Aprobado por Arquitectura',
    description: 'Fichas detalladas de cada pantalla web o móvil con objetivo, reglas de negocio, plataforma, historia vinculada y hotspots.',
    linkedStory: 'US-PS-03',
    linkedInterface: 'INT-PS-06',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID de interfaz (ej. INT-PS-01).' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c3', name: 'number', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Numeración jerárquica de pantalla.' },
      { id: 'c4', name: 'title', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Título visible de la interfaz.' },
      { id: 'c5', name: 'module', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Módulo funcional.' },
      { id: 'c6', name: 'platform', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Web / Desktop, Mobile o Web & Mobile.' },
      { id: 'c7', name: 'linked_story_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: 'stories(id)', defaultValue: null, description: 'Historia de usuario trazada.' },
      { id: 'c8', name: 'ultima_fecha_modificacion', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha exacta de la última modificación para ordenamiento y auditoría.' }
    ]
  },
  {
    id: 'TBL-PS-08',
    projectId: 'pathrimonio-site',
    tableName: 'interface_roles',
    name: 'Roles Autorizados por Interfaz',
    module: 'Interfaces Interactivas & Hotspots',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.interface_roles)',
    syncStrategy: 'Reemplazo limpio al guardar ficha de interfaz resolviendo actor_id.',
    status: 'Aprobado por Arquitectura',
    description: 'Relación N:M entre interfaces UI/UX y los actores de negocio autorizados a operarlas.',
    linkedStory: 'US-PS-03',
    linkedInterface: 'INT-PS-06',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'interface_id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: 'interfaces(id)', defaultValue: null, description: 'PK compuesta hacia interfaces.' },
      { id: 'c2', name: 'role_name', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre del rol en la interfaz.' },
      { id: 'c3', name: 'actor_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: 'actors(id)', defaultValue: null, description: 'Referencia al actor oficial.' }
    ]
  },
  {
    id: 'TBL-PS-09',
    projectId: 'pathrimonio-site',
    tableName: 'data_models',
    name: 'Modelado de Tablas y Almacenamiento',
    module: 'Modelado de Datos & DDL SQL',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.data_models)',
    syncStrategy: 'Unicidad (project_id, table_name); alimentado manualmente o por parseSQLScript.',
    status: 'Aprobado por Arquitectura',
    description: 'Especificación lógica y física de cada tabla perteneciente a los proyectos administrados.',
    linkedStory: 'US-PS-04',
    linkedInterface: 'INT-PS-08',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID de modelo de datos.' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c3', name: 'table_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre físico SQL de la tabla.' },
      { id: 'c4', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre descriptivo en lenguaje de negocio.' },
      { id: 'c5', name: 'storage_target', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Motor destino (PostgreSQL, SQLite, etc.).' }
    ]
  },
  {
    id: 'TBL-PS-10',
    projectId: 'pathrimonio-site',
    tableName: 'data_model_attributes',
    name: 'Atributos y Restricciones de Tablas',
    module: 'Modelado de Datos & DDL SQL',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.data_model_attributes)',
    syncStrategy: 'Sincronizado en bloque por data_model_id manteniendo orden position.',
    status: 'Aprobado por Arquitectura',
    description: 'Definición de columnas, tipos SQL, PK, NOT NULL, UNIQUE, FOREIGN KEY y valor por defecto.',
    linkedStory: 'US-PS-04',
    linkedInterface: 'INT-PS-08',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'data_model_id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: 'data_models(id)', defaultValue: null, description: 'Tabla padre.' },
      { id: 'c2', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'ID de columna dentro de la tabla.' },
      { id: 'c3', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre de columna SQL.' },
      { id: 'c4', name: 'data_type', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Tipo SQL (UUID, TEXT, JSONB, etc.).' },
      { id: 'c5', name: 'is_primary', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'Indicador de clave primaria.' },
      { id: 'c6', name: 'foreign_key', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Referencia foránea destino.' }
    ]
  },
  {
    id: 'TBL-PS-11',
    projectId: 'pathrimonio-site',
    tableName: 'interface_data_usage',
    name: 'Trazabilidad de Datos por Interfaz',
    module: 'Interfaces Interactivas & Hotspots',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.interface_data_usage)',
    syncStrategy: 'Snapshot denormalizado vinculado opcionalmente a data_models.',
    status: 'Aprobado por Arquitectura',
    description: 'Registra exactamente qué esquema, tabla y campo consume o modifica cada pantalla del software.',
    linkedStory: 'US-PS-03',
    linkedInterface: 'INT-PS-06',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: 'gen_random_uuid()', description: 'PK UUID.' },
      { id: 'c2', name: 'interface_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'interfaces(id)', defaultValue: null, description: 'Interfaz consumidora.' },
      { id: 'c3', name: 'data_model_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: 'data_models(id)', defaultValue: null, description: 'Tabla vinculada.' },
      { id: 'c4', name: 'schema_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Esquema PostgreSQL.' },
      { id: 'c5', name: 'table_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Tabla referenciada.' },
      { id: 'c6', name: 'attribute_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Columna utilizada en UI.' }
    ]
  },
  {
    id: 'TBL-PS-12',
    projectId: 'pathrimonio-site',
    tableName: 'files',
    name: 'Entregables y Documentos del Proyecto',
    module: 'Árbol de Archivos & MCP AST',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.files)',
    syncStrategy: 'Registro directo desde FileUploader.',
    status: 'Aprobado por Arquitectura',
    description: 'Repositorio de artefactos documentales, builds, scripts SQL, actas y manifiestos de cada proyecto.',
    linkedStory: 'US-PS-05',
    linkedInterface: 'INT-PS-10',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID de entregable (ej. FILE-PS-01).' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c3', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre del documento o artefacto.' },
      { id: 'c4', name: 'category', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Categoría documental.' },
      { id: 'c5', name: 'format', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Extensión (sql, md, html, json, etc.).' }
    ]
  },
  {
    id: 'TBL-PS-13',
    projectId: 'pathrimonio-site',
    tableName: 'project_tree_nodes',
    name: 'Árbol Real de Carpetas y Archivos (MCP)',
    module: 'Árbol de Archivos & MCP AST',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.project_tree_nodes)',
    syncStrategy: 'RPC upsert_project_tree_nodes + Supabase Realtime para sincronización incremental sin perder UUIDs.',
    status: 'Aprobado por Arquitectura',
    description: 'Estructura jerárquica real de carpetas y archivos del repositorio sincronizada vía Web File Picker o servidor MCP.',
    linkedStory: 'US-PS-05',
    linkedInterface: 'INT-PS-09',
    author: '20261123000100_project_tree.sql',
    approvedAt: '2026-11-24',
    version: 'v1.1',
    attributes: [
      { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: 'gen_random_uuid()', description: 'PK UUID preservado al mover archivos.' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto asociado.' },
      { id: 'c3', name: 'root_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Carpeta raíz importada.' },
      { id: 'c4', name: 'path', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Ruta POSIX relativa desde root_name.' },
      { id: 'c5', name: 'is_directory', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'Diferencia carpetas de archivos.' },
      { id: 'c6', name: 'record_count', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Conteo sincronizado vía trigger al modificar file_records.' }
    ]
  },
  {
    id: 'TBL-PS-14',
    projectId: 'pathrimonio-site',
    tableName: 'file_records',
    name: 'Métodos y Contratos Abstractos por Archivo',
    module: 'Árbol de Archivos & MCP AST',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.file_records)',
    syncStrategy: 'Actualizado por MCP AST (abstractExtractor.mjs) y reflejado en tiempo real vía supabase_realtime.',
    status: 'Aprobado por Arquitectura',
    description: 'Catálogo de funciones, clases, componentes React, hooks, interfaces, rutas y tablas dentro de cada archivo real sin código fuente privado.',
    linkedStory: 'US-PS-05',
    linkedInterface: 'INT-PS-09',
    author: '20261123000100_project_tree.sql',
    approvedAt: '2026-11-24',
    version: 'v1.1',
    attributes: [
      { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: 'gen_random_uuid()', description: 'PK UUID.' },
      { id: 'c2', name: 'node_id', type: 'UUID', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'project_tree_nodes(id)', defaultValue: null, description: 'Archivo al que pertenece.' },
      { id: 'c3', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c4', name: 'record_type', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'method | function | class | component | hook | table | route.' },
      { id: 'c5', name: 'name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre calificado del símbolo.' },
      { id: 'c6', name: 'signature', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Firma abstracta tipada sin implementación.' },
      { id: 'c7', name: 'line_number', type: 'INTEGER', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Línea exacta de declaración.' }
    ]
  },
  {
    id: 'TBL-PS-15',
    projectId: 'pathrimonio-site',
    tableName: 'project_architecture_artifacts',
    name: 'Diagramas Interactivos Archify (.html)',
    module: 'Arquitectura & Visor Archify (.html)',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.project_architecture_artifacts)',
    syncStrategy: 'Publicado por MCP (publish_archify_html) o Vite localhost bridge + Supabase Realtime.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena los documentos HTML autónomos generados por la skill archify 3.3.0 para renderizarlos dentro de SoftwareArchitectureView.',
    linkedStory: 'US-PS-06',
    linkedInterface: 'INT-PS-07',
    author: '20261124000200_archify_artifacts.sql',
    approvedAt: '2026-11-24',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'UUID', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: 'gen_random_uuid()', description: 'PK UUID.' },
      { id: 'c2', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto propietario.' },
      { id: 'c3', name: 'slug', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Slug único dentro del proyecto.' },
      { id: 'c4', name: 'title', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Título del diagrama interactivo.' },
      { id: 'c5', name: 'html_content', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'HTML completo autónomo generado por archify.' },
      { id: 'c6', name: 'generator_version', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Versión de archify (ej. archify 3.3.0).' }
    ]
  },
  {
    id: 'TBL-PS-16',
    projectId: 'pathrimonio-site',
    tableName: 'formalia_sessions',
    name: 'Sesiones y Lienzos Formalia',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.formalia_sessions)',
    syncStrategy: 'API serverless /api/v1/formalia/sessions + fallback localStorage; retención permanente si saved_to_account = true.',
    status: 'Aprobado por Arquitectura',
    description: 'Persiste el grafo incremental ProcessGraphJSON, historial de chat, snapshots de versiones, archivos y vínculo a espacio de trabajo o cuenta.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261125000100..20261126000500',
    approvedAt: '2026-11-30',
    version: 'v2.0',
    attributes: [
      { id: 'c1', name: 'session_id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID de sesión/lienzo (ej. FIA-2026-XXXX).' },
      { id: 'c2', name: 'process_graph', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Grafo canónico de actores, pasos, conexiones y cuellos de botella.' },
      { id: 'c3', name: 'messages', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Historial conversacional completo de la sesión.' },
      { id: 'c4', name: 'turns_count', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Contador de turnos consumidos.' },
      { id: 'c5', name: 'completeness_score', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Porcentaje de completitud del diagrama (0..100).' },
      { id: 'c6', name: 'linked_quote_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Cotización asociada tras conversión.' },
      { id: 'c7', name: 'user_id', type: 'UUID', isPrimary: false, isNullable: true, isUnique: false, foreignKey: 'auth.users(id)', defaultValue: null, description: 'Usuario Supabase Auth propietario (null si es anónima).' },
      { id: 'c8', name: 'user_email', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Correo de la cuenta que guardó el lienzo.' },
      { id: 'c9', name: 'user_name', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre visible del autor.' },
      { id: 'c10', name: 'process_name', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre del proceso mapeado.' },
      { id: 'c11', name: 'saved_to_account', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'True cuando se guardó permanentemente en la cuenta.' },
      { id: 'c12', name: 'workspace_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Espacio de trabajo asociado.' },
      { id: 'c13', name: 'workspace_name', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre legible del espacio de trabajo.' },
      { id: 'c14', name: 'project_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Proyecto del portal vinculado si aplica.' },
      { id: 'c15', name: 'canvas_title', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Título del lienzo.' },
      { id: 'c16', name: 'versions', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Snapshots v1..vN del diagrama.' },
      { id: 'c17', name: 'generated_files', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Artefactos generados (.puml, .json, PNG, PDF).' },
      { id: 'c18', name: 'expires_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "(now() + interval '7 days')", description: 'Expiración automática para sesiones temporales.' }
    ]
  },
  {
    id: 'TBL-PS-17',
    projectId: 'pathrimonio-site',
    tableName: 'quotes',
    name: 'Cotizaciones & Consentimiento de Privacidad',
    module: 'Landing Corporativa & Portada',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.quotes)',
    syncStrategy: 'Endpoint POST /api/v1/quotes con RLS que exige privacy_policy_accepted = true.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena cotizaciones del Estimador con handoff de Formalia, blueprint web, asignación técnica y consentimiento legal auditado.',
    linkedStory: 'US-PS-09',
    linkedInterface: 'INT-PS-01',
    author: '20261125000100..20261126000500',
    approvedAt: '2026-11-30',
    version: 'v1.2',
    attributes: [
      { id: 'c1', name: 'quote_id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID único de cotización.' },
      { id: 'c2', name: 'formalia_session_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: 'formalia_sessions(session_id)', defaultValue: null, description: 'Sesión Formalia vinculada.' },
      { id: 'c3', name: 'web_blueprint_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Blueprint web de workspace asociado.' },
      { id: 'c4', name: 'pricing_summary', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Desglose mensual, diario y setup fee.' },
      { id: 'c5', name: 'lead_contact', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Nombre, WhatsApp y correo de contacto.' },
      { id: 'c6', name: 'user_email', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Correo del solicitante autenticado.' },
      { id: 'c7', name: 'user_id', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'ID de usuario solicitante.' },
      { id: 'c8', name: 'assigned_to', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Colaborador técnico asignado en preventa.' },
      { id: 'c9', name: 'tech_notes', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Notas técnicas internas de evaluación.' },
      { id: 'c10', name: 'privacy_policy_accepted', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'Aceptación explícita de Política de Privacidad.' },
      { id: 'c11', name: 'privacy_policy_version', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'2026-11'", description: 'Versión legal aceptada.' },
      { id: 'c12', name: 'accepted_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Marca temporal exacta de aceptación.' }
    ]
  },
  {
    id: 'TBL-PS-18',
    projectId: 'pathrimonio-site',
    tableName: 'complaints',
    name: 'Hojas del Libro de Reclamaciones Virtual',
    module: 'Cumplimiento Legal & Cookies',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.complaints)',
    syncStrategy: 'Endpoint POST /api/v1/complaints con código único LR-2026-XXXXXX y aceptación obligatoria de privacidad.',
    status: 'Aprobado por Arquitectura',
    description: 'Registro oficial de Reclamos y Quejas conforme a Ley N.º 29571 (Indecopi, Perú).',
    linkedStory: 'US-PS-09',
    linkedInterface: 'INT-PS-15',
    author: '20261125000250_quotes_privacy_consent.sql',
    approvedAt: '2026-11-25',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'complaint_code', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Código de hoja (LR-2026-XXXXXX).' },
      { id: 'c2', name: 'record_type', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Reclamo | Queja.' },
      { id: 'c3', name: 'consumer_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre o razón social del consumidor.' },
      { id: 'c4', name: 'document_number', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'DNI / CE / RUC.' },
      { id: 'c5', name: 'privacy_policy_accepted', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'false', description: 'Aceptación de Política de Privacidad.' },
      { id: 'c6', name: 'accepted_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Timestamp de aceptación.' }
    ]
  },
  {
    id: 'TBL-PS-19',
    projectId: 'pathrimonio-site',
    tableName: 'interface_modules',
    name: 'Catálogo de Módulos de Interfaces',
    module: 'Interfaces Interactivas & Hotspots',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.interface_modules)',
    syncStrategy: 'Catálogo global compartido en selector de Interfaces del Portal.',
    status: 'Aprobado por Arquitectura',
    description: 'Catálogo global editable de módulos funcionales usados para agrupar interfaces UI/UX.',
    linkedStory: 'US-PS-03',
    linkedInterface: 'INT-PS-06',
    author: '20261121000100_init.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'name', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Nombre único del módulo de interfaz.' },
      { id: 'c2', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación del módulo.' }
    ]
  },
  {
    id: 'TBL-PS-20',
    projectId: 'pathrimonio-site',
    tableName: 'formalia_artifact_versions',
    name: 'Versiones y Artefactos Formalia',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.formalia_artifact_versions)',
    syncStrategy: 'Snapshot automático por turno en /api/v1/formalia/sessions/:id/message y exportaciones.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena historial versionado de archivos generados en Formalia (.puml, .json, PNG, PDF, transcripciones y handoffs).',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261125000200_formalia_versions.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'Identificador de versión del artefacto.' },
      { id: 'c2', name: 'session_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: 'formalia_sessions(session_id)', defaultValue: null, description: 'Sesión de Formalia propietaria.' },
      { id: 'c3', name: 'version_number', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '1', description: 'Número secuencial de versión.' },
      { id: 'c4', name: 'version_label', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'v1'", description: 'Etiqueta legible (ej. v1).' },
      { id: 'c5', name: 'artifact_kind', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Tipo: snapshot | puml | json | png | pdf | chat_transcript | handoff_stories.' },
      { id: 'c6', name: 'file_name', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Nombre del archivo exportado.' },
      { id: 'c7', name: 'mime_type', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'text/plain'", description: 'Tipo MIME.' },
      { id: 'c8', name: 'content_text', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Contenido textual (PlantUML, JSON, Markdown).' },
      { id: 'c9', name: 'data_url', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Carga binaria serializada para PNG/PDF.' },
      { id: 'c10', name: 'size_bytes', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Tamaño en bytes.' },
      { id: 'c11', name: 'change_summary', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Resumen del cambio del turno.' },
      { id: 'c12', name: 'chat_turns_at', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Turno en que se generó.' },
      { id: 'c13', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' }
    ]
  },
  {
    id: 'TBL-PS-21',
    projectId: 'pathrimonio-site',
    tableName: 'api_usage_logs',
    name: 'Telemetría de Consumo de APIs IA',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.api_usage_logs)',
    syncStrategy: 'Registro automático desde endpoints Formalia/Pathcom hacia panel Admin.',
    status: 'Aprobado por Arquitectura',
    description: 'Bitácora diaria por clave conectada (sin exponer secretos) con tokens de entrada/salida, latencia y códigos HTTP.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000100_api_usage_telemetry.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isNullable: false, isUnique: true, foreignKey: null, defaultValue: null, description: 'ID único del evento de uso.' },
      { id: 'c2', name: 'usage_date', type: 'DATE', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "((now() at time zone 'America/Lima')::date)", description: 'Fecha local Lima de consumo.' },
      { id: 'c3', name: 'key_id', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Identificador lógico de la clave (server_gemini, etc.).' },
      { id: 'c4', name: 'key_label', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Etiqueta legible de la clave.' },
      { id: 'c5', name: 'key_fingerprint', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "''", description: 'Huella enmascarada de la API key.' },
      { id: 'c6', name: 'provider', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Proveedor: gemini | openai | deepseek.' },
      { id: 'c7', name: 'model', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: null, description: 'Modelo invocado.' },
      { id: 'c8', name: 'source_module', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'formalia'", description: 'Módulo origen (formalia | pathcom | archifly).' },
      { id: 'c9', name: 'scope', type: 'TEXT', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'server'", description: 'Alcance: server | client_byok.' },
      { id: 'c10', name: 'http_status', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '200', description: 'Código HTTP devuelto por el proveedor.' },
      { id: 'c11', name: 'success', type: 'BOOLEAN', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'true', description: 'Resultado exitoso o fallido.' },
      { id: 'c12', name: 'prompt_tokens', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Tokens de entrada.' },
      { id: 'c13', name: 'output_tokens', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Tokens de salida.' },
      { id: 'c14', name: 'total_tokens', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Suma total de tokens.' },
      { id: 'c15', name: 'latency_ms', type: 'INTEGER', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: '0', description: 'Latencia de respuesta en milisegundos.' },
      { id: 'c16', name: 'rate_limit_info', type: 'JSONB', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Cabeceras de rate limit reportadas.' },
      { id: 'c17', name: 'error_message', type: 'TEXT', isPrimary: false, isNullable: true, isUnique: false, foreignKey: null, defaultValue: null, description: 'Mensaje de error si falló.' },
      { id: 'c18', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isNullable: false, isUnique: false, foreignKey: null, defaultValue: 'now()', description: 'Timestamp de registro.' }
    ]
  },
  {
    id: 'TBL-PS-22',
    projectId: 'pathrimonio-site',
    tableName: 'api_key_quotas',
    name: 'Límites Configurados por Clave API',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.api_key_quotas)',
    syncStrategy: 'Configuración administrada desde vista Admin API Usage.',
    status: 'Aprobado por Arquitectura',
    description: 'Define topes diarios de peticiones, RPM y tokens por clave de proveedor IA.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000100_api_usage_telemetry.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'key_id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'Clave lógica (server_gemini, etc.).' },
      { id: 'c2', name: 'provider', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Proveedor IA.' },
      { id: 'c3', name: 'label', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Nombre descriptivo.' },
      { id: 'c4', name: 'tier', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'free'", description: 'Nivel de plan: free | tier1 | custom.' },
      { id: 'c5', name: 'daily_request_limit', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '1500', description: 'Tope diario de solicitudes.' },
      { id: 'c6', name: 'rpm_limit', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '15', description: 'Solicitudes por minuto.' },
      { id: 'c7', name: 'daily_token_limit', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '250000', description: 'Tope diario de tokens.' },
      { id: 'c8', name: 'notes', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Observaciones operativas.' },
      { id: 'c9', name: 'updated_by', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Último administrador que actualizó.' },
      { id: 'c10', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de actualización.' }
    ]
  },
  {
    id: 'TBL-PS-23',
    projectId: 'pathrimonio-site',
    tableName: 'workspaces',
    name: 'Espacios de Trabajo Formalia v2',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.workspaces)',
    syncStrategy: 'Sincronización automática desde saveSession cuando el usuario guarda en su cuenta.',
    status: 'Aprobado por Arquitectura',
    description: 'Agrupa múltiples lienzos y blueprints web bajo un negocio o proyecto del usuario.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000400_formalia_v2_quotas_blueprints.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del workspace (ej. ws_proj_... o ws_general).' },
      { id: 'c2', name: 'owner_user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID del propietario.' },
      { id: 'c3', name: 'owner_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del propietario.' },
      { id: 'c4', name: 'name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Nombre del negocio o espacio.' },
      { id: 'c5', name: 'industry', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: "'otro_sector'", description: 'Rubro operativo.' },
      { id: 'c6', name: 'project_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Proyecto del portal asociado si aplica.' },
      { id: 'c7', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' },
      { id: 'c8', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-24',
    projectId: 'pathrimonio-site',
    tableName: 'canvases',
    name: 'Lienzos de Procesos por Workspace',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.canvases)',
    syncStrategy: 'Upsert relacional ligado a formalia_sessions y workspaces.',
    status: 'Aprobado por Arquitectura',
    description: 'Índice relacional de lienzos BPMN/carriles asociados a un workspace y sesión Formalia.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000400_formalia_v2_quotas_blueprints.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del lienzo.' },
      { id: 'c2', name: 'workspace_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: 'workspaces(id)', defaultValue: null, description: 'Workspace contenedor.' },
      { id: 'c3', name: 'session_id', type: 'TEXT', isPrimary: false, isUnique: true, isNullable: true, foreignKey: 'formalia_sessions(session_id)', defaultValue: null, description: 'Sesión Formalia origen.' },
      { id: 'c4', name: 'title', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'Lienzo principal'", description: 'Título del lienzo.' },
      { id: 'c5', name: 'process_graph_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Último grafo del proceso.' },
      { id: 'c6', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-25',
    projectId: 'pathrimonio-site',
    tableName: 'ai_usage_ledger',
    name: 'Libro Mayor de Turnos IA (Cuotas v2)',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.ai_usage_ledger)',
    syncStrategy: 'Auditoría por turno consumido en PROCESS_CHAT, STORY_GEN y UI_LAYOUT.',
    status: 'Aprobado por Arquitectura',
    description: 'Registro inmutable de turnos IA consumidos por usuario, correo o IP hasheada para aplicar cuotas 5/15/45.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000400_formalia_v2_quotas_blueprints.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del asiento de consumo.' },
      { id: 'c2', name: 'user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID de usuario autenticado.' },
      { id: 'c3', name: 'user_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del usuario.' },
      { id: 'c4', name: 'ip_hash', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Hash SHA-256 de la IP cliente.' },
      { id: 'c5', name: 'session_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Sesión Formalia asociada.' },
      { id: 'c6', name: 'workspace_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Workspace asociado.' },
      { id: 'c7', name: 'action_type', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'PROCESS_CHAT | STORY_GEN | UI_LAYOUT.' },
      { id: 'c8', name: 'usage_date_utc', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Fecha UTC YYYY-MM-DD.' },
      { id: 'c9', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: 'now()', description: 'Timestamp del turno.' }
    ]
  },
  {
    id: 'TBL-PS-26',
    projectId: 'pathrimonio-site',
    tableName: 'web_blueprints',
    name: 'Blueprints Web Generados por Workspace',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.web_blueprints)',
    syncStrategy: 'Endpoint /api/v1/workspaces/:id/blueprint (GET/PATCH/POST stories|layout).',
    status: 'Aprobado por Arquitectura',
    description: 'Consolida lienzos fuente, historias de usuario generadas, paleta de tema y pantallas UI de la solución web.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000400_formalia_v2_quotas_blueprints.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del blueprint.' },
      { id: 'c2', name: 'workspace_id', type: 'TEXT', isPrimary: false, isUnique: true, isNullable: false, foreignKey: 'workspaces(id)', defaultValue: null, description: 'Workspace propietario (1:1).' },
      { id: 'c3', name: 'source_canvas_ids', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'IDs de lienzos compilados.' },
      { id: 'c4', name: 'user_stories_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Historias de usuario generadas.' },
      { id: 'c5', name: 'theme_config_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Configuración de tema visual.' },
      { id: 'c6', name: 'ui_screens_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Maquetas de pantallas web por rol.' },
      { id: 'c7', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-27',
    projectId: 'pathrimonio-site',
    tableName: 'formalia_workspaces',
    name: 'Workspaces Permanentes Formalia (RBAC)',
    module: 'FormalIA Studio & Preventa',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.formalia_workspaces)',
    syncStrategy: 'Sincronización de espacios por usuario autenticado.',
    status: 'Aprobado por Arquitectura',
    description: 'Catálogo de espacios de trabajo permanentes de Formalia asociados por cuenta y proyecto.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del espacio permanente.' },
      { id: 'c2', name: 'user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID del usuario propietario.' },
      { id: 'c3', name: 'user_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Correo propietario.' },
      { id: 'c4', name: 'name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Nombre del workspace.' },
      { id: 'c5', name: 'industry', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Rubro empresarial.' },
      { id: 'c6', name: 'project_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Proyecto vinculado.' },
      { id: 'c7', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' },
      { id: 'c8', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de actualización.' }
    ]
  },
  {
    id: 'TBL-PS-28',
    projectId: 'pathrimonio-site',
    tableName: 'formalia_daily_usage',
    name: 'Cuotas Diarias de Turnos IA (UTC)',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.formalia_daily_usage)',
    syncStrategy: 'Contador diario con clave compuesta "${subject_key}_${usage_date_utc}".',
    status: 'Aprobado por Arquitectura',
    description: 'Controla los límites diarios de turnos IA según rol RBAC (5 visitante / 15 usuario / 45 socio / 120 colaborador).',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-13',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'Clave diaria compuesta subject_key + fecha UTC.' },
      { id: 'c2', name: 'usage_date_utc', type: 'DATE', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "(now() at time zone 'utc')::date", description: 'Fecha UTC de reinicio.' },
      { id: 'c3', name: 'subject_key', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Identificador del sujeto (user_id, email o ip_hash).' },
      { id: 'c4', name: 'user_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo asociado.' },
      { id: 'c5', name: 'role_code', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'user'", description: 'Rol RBAC efectivo.' },
      { id: 'c6', name: 'turns_used', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '0', description: 'Turnos consumidos en el día.' },
      { id: 'c7', name: 'daily_limit', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '15', description: 'Límite diario asignado al rol.' },
      { id: 'c8', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Último consumo.' }
    ]
  },
  {
    id: 'TBL-PS-29',
    projectId: 'pathrimonio-site',
    tableName: 'implementation_requests',
    name: 'Solicitudes de Implementación Web & Diff',
    module: 'Manejo de Proyectos & Sync SDD',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.implementation_requests)',
    syncStrategy: 'Flujo enviado desde Formalia ("Implementar en solución web") y revisado por Colaborador/Admin.',
    status: 'Aprobado por Arquitectura',
    description: 'Gestiona solicitudes de implementación de clientes, snapshot enviado, diffs post-envío pendientes e historial de estados.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID único de la solicitud.' },
      { id: 'c2', name: 'user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID de usuario solicitante.' },
      { id: 'c3', name: 'user_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Correo del solicitante.' },
      { id: 'c4', name: 'user_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre del solicitante.' },
      { id: 'c5', name: 'project_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: 'projects(id)', defaultValue: null, description: 'Proyecto destino generado en el portal.' },
      { id: 'c6', name: 'session_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Sesión Formalia origen.' },
      { id: 'c7', name: 'workspace_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Workspace origen.' },
      { id: 'c8', name: 'quote_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Cotización vinculada.' },
      { id: 'c9', name: 'title', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Título de la solicitud.' },
      { id: 'c10', name: 'company_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Empresa del cliente.' },
      { id: 'c11', name: 'status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'enviada'", description: 'Estado: enviada | en_revision | pago_confirmado | en_desarrollo | entregada.' },
      { id: 'c12', name: 'web_blueprint', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Blueprint web enviado.' },
      { id: 'c13', name: 'submitted_snapshot', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Línea base congelada al enviar.' },
      { id: 'c14', name: 'pending_modifications', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Cambios detectados post-envío pendientes de revisión.' },
      { id: 'c15', name: 'status_history', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Bitácora de transiciones de estado.' },
      { id: 'c16', name: 'tech_notes', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Notas del equipo técnico.' },
      { id: 'c17', name: 'assigned_collaborator', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Colaborador asignado.' },
      { id: 'c18', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' },
      { id: 'c19', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-30',
    projectId: 'pathrimonio-site',
    tableName: 'referral_records',
    name: 'Registro de Referidos de Socios',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.referral_records)',
    syncStrategy: 'Gestionado desde Panel de Socio y aprobación Admin.',
    status: 'Aprobado por Arquitectura',
    description: 'Registra empresas referidas por socios, montos pagados y créditos/meses bonificados tras aprobación.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del referido.' },
      { id: 'c2', name: 'referrer_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Correo del socio referente.' },
      { id: 'c3', name: 'referrer_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre del socio referente.' },
      { id: 'c4', name: 'referral_code', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Código aplicado.' },
      { id: 'c5', name: 'referred_company', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Empresa referida.' },
      { id: 'c6', name: 'referred_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo de la empresa referida.' },
      { id: 'c7', name: 'payment_amount_usd', type: 'NUMERIC(10,2)', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '30', description: 'Pago base en USD.' },
      { id: 'c8', name: 'credits_awarded_usd', type: 'NUMERIC(10,2)', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '30', description: 'Crédito acreditado al socio.' },
      { id: 'c9', name: 'role_months_awarded', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '1', description: 'Meses de rol otorgados.' },
      { id: 'c10', name: 'status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'pendiente_pago'", description: 'Estado: pendiente_pago | aprobado | rechazado.' },
      { id: 'c11', name: 'approved_by', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Administrador aprobador.' },
      { id: 'c12', name: 'approved_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Fecha de aprobación.' },
      { id: 'c13', name: 'notes', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Notas del referido.' },
      { id: 'c14', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de registro.' }
    ]
  },
  {
    id: 'TBL-PS-31',
    projectId: 'pathrimonio-site',
    tableName: 'credit_redemptions',
    name: 'Canjes de Billetera de Créditos',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.credit_redemptions)',
    syncStrategy: 'Transacción registrada al canjear créditos desde Panel de Socio.',
    status: 'Aprobado por Arquitectura',
    description: 'Historial de canjes de créditos USD de socios por meses de rol o extensiones de proyecto.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del canje.' },
      { id: 'c2', name: 'partner_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Correo del socio.' },
      { id: 'c3', name: 'credits_used_usd', type: 'NUMERIC(10,2)', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Monto canjeado en USD.' },
      { id: 'c4', name: 'role_months_extended', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '1', description: 'Meses extendidos.' },
      { id: 'c5', name: 'target_project_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Proyecto beneficiado.' },
      { id: 'c6', name: 'note', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Detalle del canje.' },
      { id: 'c7', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha del canje.' }
    ]
  },
  {
    id: 'TBL-PS-32',
    projectId: 'pathrimonio-site',
    tableName: 'platform_settings',
    name: 'Configuración Global de Plataforma',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.platform_settings)',
    syncStrategy: 'Lectura pública en landing y escritura autenticada desde Admin.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena parámetros globales en JSONB: pricing_config, community_impact, partner_workshops y pathcom_modules (feature flags).',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'key', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'Clave de configuración (pricing_config, pathcom_modules, etc.).' },
      { id: 'c2', name: 'value', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Valor JSONB de configuración.' },
      { id: 'c3', name: 'updated_by', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del administrador.' },
      { id: 'c4', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-33',
    projectId: 'pathrimonio-site',
    tableName: 'system_audit_logs',
    name: 'Bitácora de Auditoría del Sistema',
    module: 'Autenticación & Control RBAC',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.system_audit_logs)',
    syncStrategy: 'Append-only con Realtime replica identity full.',
    status: 'Aprobado por Arquitectura',
    description: 'Registra eventos críticos administrativos, cambios de tarifas, sincronizaciones SDD y aprobaciones.',
    linkedStory: 'US-PS-01',
    linkedInterface: 'INT-PS-12',
    author: '20261126000500_rbac_five_roles_platform.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID único del evento de auditoría.' },
      { id: 'c2', name: 'actor_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del actor que ejecutó la acción.' },
      { id: 'c3', name: 'actor_role', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Rol RBAC al momento de la acción.' },
      { id: 'c4', name: 'action_type', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Tipo de acción auditada.' },
      { id: 'c5', name: 'target_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID del recurso afectado.' },
      { id: 'c6', name: 'summary', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Resumen legible de la operación.' },
      { id: 'c7', name: 'metadata', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Metadatos estructurados.' },
      { id: 'c8', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha exacta del evento.' }
    ]
  },
  {
    id: 'TBL-PS-34',
    projectId: 'pathrimonio-site',
    tableName: 'market_paths',
    name: 'Rutas Validadas de Pathrimonio Market',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.market_paths)',
    syncStrategy: 'Compiladas desde path_logs y validadas por pares mediante Pathcom.',
    status: 'Aprobado por Arquitectura',
    description: 'Guías operativas estructuradas publicadas en Pathrimonio Market con calificación promedio y certificación.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID de ruta (ej. MP-2026-001).' },
      { id: 'c2', name: 'author_user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del autor.' },
      { id: 'c3', name: 'author_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre del autor.' },
      { id: 'c4', name: 'author_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del autor.' },
      { id: 'c5', name: 'title', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Título de la guía.' },
      { id: 'c6', name: 'category', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'Operación PYME'", description: 'Categoría operativa.' },
      { id: 'c7', name: 'summary', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Resumen ejecutivo.' },
      { id: 'c8', name: 'steps_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Secuencia de pasos cronológicos.' },
      { id: 'c9', name: 'status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'DRAFT'", description: 'Estado: DRAFT | PEER_REVIEW | VALIDATED.' },
      { id: 'c10', name: 'is_patrimonio_validated', type: 'BOOLEAN', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'false', description: 'Sello oficial PATRIMONIO_VALIDADO.' },
      { id: 'c11', name: 'avg_rating', type: 'NUMERIC(3,2)', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '0', description: 'Promedio ponderado de reseñas.' },
      { id: 'c12', name: 'validations_count', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '0', description: 'Total de validaciones.' },
      { id: 'c13', name: 'total_duration_minutes', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '0', description: 'Duración acumulada de la ruta.' },
      { id: 'c14', name: 'published_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Fecha de publicación.' },
      { id: 'c15', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' },
      { id: 'c16', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-35',
    projectId: 'pathrimonio-site',
    tableName: 'path_logs',
    name: 'Registros Cronológicos de Ruta (Pathcom)',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.path_logs)',
    syncStrategy: 'Sello temporal asignado estrictamente en servidor + deduplicación Pathway.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena cada avance individual registrado vía web o importado de Pathway con hora exacta UTC y zona horaria local.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del registro (LOG-YYYY-XXXX).' },
      { id: 'c2', name: 'user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del integrante.' },
      { id: 'c3', name: 'user_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del integrante.' },
      { id: 'c4', name: 'user_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre visible.' },
      { id: 'c5', name: 'market_path_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: 'market_paths(id)', defaultValue: null, description: 'Ruta del Market a la que pertenece.' },
      { id: 'c6', name: 'title', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Título del avance.' },
      { id: 'c7', name: 'content', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Detalle del avance realizado.' },
      { id: 'c8', name: 'recorded_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Marca de tiempo UTC verificada por servidor.' },
      { id: 'c9', name: 'client_timezone', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'America/Lima'", description: 'Zona horaria IANA del usuario.' },
      { id: 'c10', name: 'duration_minutes', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Duración invertida en minutos.' },
      { id: 'c11', name: 'progress_percent', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '0', description: 'Avance acumulado (0..100).' },
      { id: 'c12', name: 'source', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'WEB'", description: 'Origen: WEB | PATHWAY.' },
      { id: 'c13', name: 'external_ref_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Referencia externa para deduplicar Pathway.' },
      { id: 'c14', name: 'verified_timestamp', type: 'BOOLEAN', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'true', description: 'Indica sello temporal verificado.' },
      { id: 'c15', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de creación.' }
    ]
  },
  {
    id: 'TBL-PS-36',
    projectId: 'pathrimonio-site',
    tableName: 'path_validations',
    name: 'Validaciones por Pares de Market',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.path_validations)',
    syncStrategy: 'Restricción unique(market_path_id, validator_user_id) y recálculo de rating.',
    status: 'Aprobado por Arquitectura',
    description: 'Calificaciones (1-5) y reseñas de integrantes sobre rutas de Pathrimonio Market con peso por rol.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID de validación.' },
      { id: 'c2', name: 'market_path_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: 'market_paths(id)', defaultValue: null, description: 'Ruta validada.' },
      { id: 'c3', name: 'validator_user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del validador.' },
      { id: 'c4', name: 'validator_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre visible del validador.' },
      { id: 'c5', name: 'validator_role', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Rol RBAC del validador.' },
      { id: 'c6', name: 'score', type: 'INTEGER', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Puntaje de 1 a 5.' },
      { id: 'c7', name: 'feedback', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "''", description: 'Comentario de validación.' },
      { id: 'c8', name: 'validator_weight', type: 'NUMERIC(4,2)', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: '1.0', description: 'Peso del voto (1.0 o 1.5).' },
      { id: 'c9', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de validación.' }
    ]
  },
  {
    id: 'TBL-PS-37',
    projectId: 'pathrimonio-site',
    tableName: 'site_projects',
    name: 'Proyectos Publicados en Landing (CMS)',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.site_projects)',
    syncStrategy: 'Borradores en draft_* y publicación únicamente vía pathcom_action_queue APPROVED.',
    status: 'Aprobado por Arquitectura',
    description: 'Gestiona proyectos visibles en la portada de pathrimonio.site con separación entre versión en vivo y borrador CMS.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-01',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'Slug del proyecto en landing.' },
      { id: 'c2', name: 'name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Nombre público actual.' },
      { id: 'c3', name: 'client_partner_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'ID de socio propietario.' },
      { id: 'c4', name: 'status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'DISCOVERY'", description: 'DISCOVERY | IN_PROGRESS | LIVE.' },
      { id: 'c5', name: 'public_summary', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "''", description: 'Resumen visible en portada.' },
      { id: 'c6', name: 'draft_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nombre propuesto en borrador.' },
      { id: 'c7', name: 'draft_status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Estado propuesto en borrador.' },
      { id: 'c8', name: 'draft_summary', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Resumen propuesto en borrador.' },
      { id: 'c9', name: 'cms_state', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'PUBLISHED'", description: 'Estado CMS: DRAFT | PUBLISHED.' },
      { id: 'c10', name: 'is_published', type: 'BOOLEAN', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'false', description: 'Indica si aparece en la landing pública.' },
      { id: 'c11', name: 'updated_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Última actualización.' }
    ]
  },
  {
    id: 'TBL-PS-38',
    projectId: 'pathrimonio-site',
    tableName: 'pathcom_action_queue',
    name: 'Cola de Aprobación Human-in-the-Loop',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.pathcom_action_queue)',
    syncStrategy: 'Compuerta de aprobación obligatoria antes de publicar CMS o certificar Market.',
    status: 'Aprobado por Arquitectura',
    description: 'Cola auditable de acciones críticas propuestas por Pathcom que requieren aprobación humana de collaborator o admin.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID de solicitud en cola (PAQ-YYYY-XXXX).' },
      { id: 'c2', name: 'requested_by_user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del solicitante.' },
      { id: 'c3', name: 'requested_by_email', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Correo del solicitante.' },
      { id: 'c4', name: 'requested_by_role', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Rol RBAC solicitante.' },
      { id: 'c5', name: 'tool_name', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Herramienta origen (site_cms_tool, market_curator_tool).' },
      { id: 'c6', name: 'action_summary', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Descripción de la acción pendiente.' },
      { id: 'c7', name: 'payload_json', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'{}'::jsonb", description: 'Carga propuesta y estado previo.' },
      { id: 'c8', name: 'status', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'PENDING'", description: 'PENDING | APPROVED | REJECTED.' },
      { id: 'c9', name: 'reviewed_by', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Revisor humano.' },
      { id: 'c10', name: 'review_note', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Nota de revisión.' },
      { id: 'c11', name: 'reviewed_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: true, foreignKey: null, defaultValue: null, description: 'Fecha de resolución.' },
      { id: 'c12', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Fecha de encolado.' }
    ]
  },
  {
    id: 'TBL-PS-39',
    projectId: 'pathrimonio-site',
    tableName: 'pathcom_chat_messages',
    name: 'Historial Conversacional de Pathcom',
    module: 'Agente Pathcom & Market',
    storageTarget: 'PostgreSQL (Supabase Cloud)',
    storageLocation: 'Supabase Cloud (public.pathcom_chat_messages)',
    syncStrategy: 'Persistencia por turno en /api/v1/pathcom/chat.',
    status: 'Aprobado por Arquitectura',
    description: 'Almacena mensajes de usuario y respuestas del agente Pathcom junto a las ejecuciones de herramientas auditadas.',
    linkedStory: 'US-PS-08',
    linkedInterface: 'INT-PS-13',
    author: '20261128020000_pathcom_v1.sql',
    approvedAt: '2026-11-30',
    version: 'v1.0',
    attributes: [
      { id: 'c1', name: 'id', type: 'TEXT', isPrimary: true, isUnique: true, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID único del mensaje.' },
      { id: 'c2', name: 'user_id', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'ID del usuario conversante.' },
      { id: 'c3', name: 'role_code', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Rol RBAC efectivo del turno.' },
      { id: 'c4', name: 'sender', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Emisor: user | assistant.' },
      { id: 'c5', name: 'content', type: 'TEXT', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: null, description: 'Contenido textual del mensaje.' },
      { id: 'c6', name: 'tool_executions', type: 'JSONB', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: "'[]'::jsonb", description: 'Resultados de herramientas ejecutadas.' },
      { id: 'c7', name: 'rbac_denied', type: 'BOOLEAN', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'false', description: 'True si alguna acción fue bloqueada por RBAC.' },
      { id: 'c8', name: 'created_at', type: 'TIMESTAMPTZ', isPrimary: false, isUnique: false, isNullable: false, foreignKey: null, defaultValue: 'now()', description: 'Timestamp del mensaje.' }
    ]
  }
];

export const PATHRIMONIO_SITE_INTERFACES = [
  {
    id: 'INT-PS-01',
    projectId: 'pathrimonio-site',
    number: '1',
    title: 'Landing Corporativa, Estimador SDD & Consentimiento',
    fullName: '1. Landing Corporativa, Estimador SDD & Consentimiento',
    module: 'Landing Corporativa & Portada',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'landing',
    fields: {
      objetivo:
        'Presentar la metodología SDD de Pathrimonio, la arquitectura Zero-Code Leakage, acceso a FormalIA Studio y permitir estimar alcance/costo con consentimiento legal auditado.',
      contenido:
        'Navbar con selector de tema Oscuro/Claro, Hero (con CTA a /formalia), RolesSection, ArchitectureSection, PartnershipSection, ImpactPathwayBento, InteractiveEstimator (Paso 4 con checkbox obligatorio de Política de Privacidad), FAQSection, Footer (/legal/* y botón Configurar cookies) y ContactModal.',
      reglas:
        'Paleta 60-30-10 en landing (60% Gray #2B2D31, 30% Silver #D9DADC, 10% Yellow #FFC93C CTA) con alternancia Silver en pathrimonio_theme; bloquea envío en POST /api/v1/quotes sin privacy_policy_accepted = true y se renderiza con HTML SSG pre-generado.',
      detalles:
        'Componentes activos: Navbar.jsx, Hero.jsx, RolesSection.jsx, ArchitectureSection.jsx, PartnershipSection.jsx, ImpactPathwayBento.jsx, InteractiveEstimator.jsx, FAQSection.jsx, Footer.jsx, ContactModal.jsx y api/v1/quotes.js. (Retirados del render: Pillars, Manifesto, FutureProducts, PathwaySection, ServicesSection, CommunityImpactSection).'
    },
    roles: ['Visitante Web / Prospecto B2B', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-17:c1', tableId: 'TBL-PS-17', tableName: 'quotes', tableLabel: 'Cotizaciones & Consentimiento de Privacidad', schema: 'public', attribute: 'quote_id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-17:c5', tableId: 'TBL-PS-17', tableName: 'quotes', tableLabel: 'Cotizaciones & Consentimiento de Privacidad', schema: 'public', attribute: 'privacy_policy_accepted', type: 'BOOLEAN', isPrimary: false }
    ],
    linkedStory: 'US-PS-07',
    author: 'Jhan C.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-26',
    ultima_fecha_modificacion: '2026-11-26T05:40:00-05:00',
    version: 'v1.3'
  },
  {
    id: 'INT-PS-02',
    projectId: 'pathrimonio-site',
    number: '2',
    title: 'Acceso al Portal & Auth Supabase',
    fullName: '2. Acceso al Portal & Auth Supabase',
    module: 'Autenticación & Control RBAC',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'login',
    fields: {
      objetivo:
        'Autenticar de forma segura a los colaboradores del portal contra Supabase Auth resolviendo sus permisos y proyectos autorizados.',
      contenido:
        'Formulario de correo electrónico, contraseña, alternancia Crear Cuenta / Iniciar Sesión y retorno a portada.',
      reglas:
        'Las sesiones utilizan persistSession + autoRefreshToken de @supabase/supabase-js; nunca se almacenan contraseñas en portal_users.',
      detalles: 'Implementado en LoginPage.jsx, authConfig.js y supabase.js.'
    },
    roles: ['Administrador Sistémico', 'Arquitecto de Software', 'Product Owner / Analista SDD'],
    dataUsage: [
      { key: 'TBL-PS-02:c2', tableId: 'TBL-PS-02', tableName: 'portal_users', tableLabel: 'Perfiles y Roles del Portal', schema: 'public', attribute: 'email', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-02:c4', tableId: 'TBL-PS-02', tableName: 'portal_users', tableLabel: 'Perfiles y Roles del Portal', schema: 'public', attribute: 'role', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-01',
    author: 'Administrador Sistémico',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T11:20:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-03',
    projectId: 'pathrimonio-site',
    number: '3',
    title: 'Workspace Portal, Header & Sidebar',
    fullName: '3. Workspace Portal, Header & Sidebar',
    module: 'Autenticación & Control RBAC',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'dashboard',
    fields: {
      objetivo:
        'Orquestar la navegación lateral responsiva (Sidebar), cabecera contextual, selector global de proyectos, enrutamiento SSG (/formalia, /legal/*) y creación de nuevos softwares.',
      contenido:
        'Sidebar fija en escritorio y drawer en móvil (incluyendo pestaña FormalIA Studio), ProjectSelector, NewProjectModal, Header con UserMenu, theme toggle y Toast de estado.',
      reglas:
        'El área principal ocupa 100% del ancho disponible (w-full px-3 sm:px-4 lg:px-5) filtrando proyectos según project_members.',
      detalles: 'Implementado en App.jsx, Sidebar.jsx, Header.jsx, ProjectSelector.jsx, NewProjectModal.jsx y FormalIAPortalView.jsx.'
    },
    roles: ['Administrador Sistémico', 'Arquitecto de Software', 'Product Owner / Analista SDD'],
    dataUsage: [
      { key: 'TBL-PS-01:c1', tableId: 'TBL-PS-01', tableName: 'projects', tableLabel: 'Catálogo de Proyectos del Portal', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-01:c2', tableId: 'TBL-PS-01', tableName: 'projects', tableLabel: 'Catálogo de Proyectos del Portal', schema: 'public', attribute: 'name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-03:c2', tableId: 'TBL-PS-03', tableName: 'project_members', tableLabel: 'Membresías por Proyecto', schema: 'public', attribute: 'project_id', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-01',
    author: 'Jhan C.',
    reviewedBy: 'Product Owner',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T14:20:00-05:00',
    version: 'v1.1'
  },
  {
    id: 'INT-PS-04',
    projectId: 'pathrimonio-site',
    number: '4',
    title: 'Matriz de Actores & Roles de Negocio',
    fullName: '4. Matriz de Actores & Roles de Negocio',
    module: 'Actores, Historias & Trazabilidad',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'actors',
    fields: {
      objetivo:
        'Definir los roles humanos y sistémicos de cada proyecto, áreas autorizadas con popover informativo, responsable asignado y nivel de permisos.',
      contenido:
        'ActorsControlsBar con BusinessAreasPopover, SectionInfoPopover (i) en cabecera, cuadrícula ActorFeed / ActorCard (icono superior optimizado), modal ActorBuilder y ActorDetailModal.',
      reglas:
        'Cada actor se vincula posteriormente con las interfaces UI/UX mediante public.interface_roles y contabiliza áreas únicas cubiertas en vivo.',
      detalles: 'Componentes: ActorFeed.jsx, ActorCard.jsx, ActorBuilder.jsx, ActorDetailModal.jsx, BusinessAreasPopover.jsx, SectionInfoPopover.jsx.'
    },
    roles: ['Administrador Sistémico', 'Product Owner / Analista SDD'],
    dataUsage: [
      { key: 'TBL-PS-04:c1', tableId: 'TBL-PS-04', tableName: 'actors', tableLabel: 'Actores y Roles de Negocio', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-04:c3', tableId: 'TBL-PS-04', tableName: 'actors', tableLabel: 'Actores y Roles de Negocio', schema: 'public', attribute: 'name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-04:c4', tableId: 'TBL-PS-04', tableName: 'actors', tableLabel: 'Actores y Roles de Negocio', schema: 'public', attribute: 'permission_level', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-02',
    author: 'Sofía V.',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T15:30:00-05:00',
    version: 'v1.2'
  },
  {
    id: 'INT-PS-05',
    projectId: 'pathrimonio-site',
    number: '5',
    title: 'Tablero de Historias de Usuario (US)',
    fullName: '5. Tablero de Historias de Usuario (US)',
    module: 'Actores, Historias & Trazabilidad',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'stories',
    fields: {
      objetivo:
        'Registrar, filtrar y aprobar historias de usuario con su lista interactiva de criterios de aceptación (DoD), popover de ayuda (i) y adjuntos.',
      contenido:
        'ControlsBar con filtros por módulo/prioridad/estado, SectionInfoPopover (i), StoryFeed, StoryBuilder y StoryDetailModal.',
      reglas:
        'Los criterios marcados se persisten en story_criteria conservando el orden exacto de checklist.',
      detalles: 'Componentes: StoryFeed.jsx, StoryBuilder.jsx, StoryDetailModal.jsx, ControlsBar.jsx, SectionInfoPopover.jsx.'
    },
    roles: ['Product Owner / Analista SDD', 'Arquitecto de Software'],
    dataUsage: [
      { key: 'TBL-PS-05:c1', tableId: 'TBL-PS-05', tableName: 'stories', tableLabel: 'Historias de Usuario (US)', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-05:c5', tableId: 'TBL-PS-05', tableName: 'stories', tableLabel: 'Historias de Usuario (US)', schema: 'public', attribute: 'status', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-06:c3', tableId: 'TBL-PS-06', tableName: 'story_criteria', tableLabel: 'Criterios de Aceptación (DoD)', schema: 'public', attribute: 'text', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-02',
    author: 'Sofía V.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T17:10:00-05:00',
    version: 'v1.1'
  },
  {
    id: 'INT-PS-06',
    projectId: 'pathrimonio-site',
    number: '6',
    title: 'Catálogo de Interfaces, Hotspots & Orden en Vivo',
    fullName: '6. Catálogo de Interfaces, Hotspots & Orden en Vivo',
    module: 'Interfaces Interactivas & Hotspots',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'interfaces',
    fields: {
      objetivo:
        'Documentar interfaces UI/UX, superponer hotspots interactivos, registrar ultima_fecha_modificacion, ordenar por "Últimas modificadas" y sincronizar cambios vía Supabase Realtime y MCP.',
      contenido:
        'InterfaceControlsBar, InterfaceFeed con selector de orden (Últimas modificadas, Número, Prioridad, Estado, Código ID), chip temporal en InterfaceCard, InterfaceBuilder, InterfaceDetailModal, InterfaceHotspotOverlay y DataUsagePicker.',
      reglas:
        'Cada creación, edición, duplicación o cambio de estado actualiza ultima_fecha_modificacion (trigger BEFORE UPDATE en Postgres); herramientas MCP list_interfaces, upsert_interface y delete_interface mantienen el catálogo sincronizado.',
      detalles:
        'Componentes: InterfaceFeed.jsx, InterfaceCard.jsx, InterfaceBuilder.jsx, InterfaceDetailModal.jsx, InterfaceHotspotOverlay.jsx, supabaseData.js y mcp/pathrimonio-mcp-server.mjs.'
    },
    roles: ['Product Owner / Analista SDD', 'Arquitecto de Software', 'Agente IA / MCP (pathrimonio-files)'],
    dataUsage: [
      { key: 'TBL-PS-07:c1', tableId: 'TBL-PS-07', tableName: 'interfaces', tableLabel: 'Especificaciones de Interfaces UI/UX', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-07:c4', tableId: 'TBL-PS-07', tableName: 'interfaces', tableLabel: 'Especificaciones de Interfaces UI/UX', schema: 'public', attribute: 'title', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-07:c8', tableId: 'TBL-PS-07', tableName: 'interfaces', tableLabel: 'Especificaciones de Interfaces UI/UX', schema: 'public', attribute: 'ultima_fecha_modificacion', type: 'TIMESTAMPTZ', isPrimary: false },
      { key: 'TBL-PS-08:c2', tableId: 'TBL-PS-08', tableName: 'interface_roles', tableLabel: 'Roles Autorizados por Interfaz', schema: 'public', attribute: 'role_name', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-11:c6', tableId: 'TBL-PS-11', tableName: 'interface_data_usage', tableLabel: 'Trazabilidad de Datos por Interfaz', schema: 'public', attribute: 'attribute_name', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-03',
    author: 'Elena Morales',
    reviewedBy: 'Product Owner',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T20:10:00-05:00',
    version: 'v1.2'
  },
  {
    id: 'INT-PS-07',
    projectId: 'pathrimonio-site',
    number: '7',
    title: 'Arquitectura de Software & Visor Archify (.html)',
    fullName: '7. Arquitectura de Software & Visor Archify (.html)',
    module: 'Arquitectura & Visor Archify (.html)',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'architecture',
    fields: {
      objetivo:
        'Renderizar directamente en el portal los diagramas interactivos .html generados por la skill archify 3.3, junto a capas Clean, contratos MCP, matriz DoD y diagnóstico IA.',
      contenido:
        'Botón "Sincronizar con archify", selector multi-diagrama, <iframe> fullscreen/embed responsivo, alternador oscuro/claro, carga de .html local y pestañas Capas/C4/Métodos/Trazabilidad/Salud.',
      reglas:
        'Prioridad de fuentes: Sync Localhost (/api/archify/sync) > Supabase Realtime (project_architecture_artifacts) > Bundle estático /archify/manifest.json.',
      detalles: 'Implementado en SoftwareArchitectureView.jsx, archiflyAiService.js y vite.config.js.'
    },
    roles: ['Arquitecto de Software', 'Administrador Sistémico', 'Agente IA / MCP (pathrimonio-files)'],
    dataUsage: [
      { key: 'TBL-PS-15:c3', tableId: 'TBL-PS-15', tableName: 'project_architecture_artifacts', tableLabel: 'Diagramas Interactivos Archify (.html)', schema: 'public', attribute: 'slug', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-15:c5', tableId: 'TBL-PS-15', tableName: 'project_architecture_artifacts', tableLabel: 'Diagramas Interactivos Archify (.html)', schema: 'public', attribute: 'html_content', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-14:c6', tableId: 'TBL-PS-14', tableName: 'file_records', tableLabel: 'Métodos y Contratos Abstractos por Archivo', schema: 'public', attribute: 'signature', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-06',
    author: 'Arquitecto Principal',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T19:00:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-08',
    projectId: 'pathrimonio-site',
    number: '8',
    title: 'Arquitectura de Datos, Importador SQL & DER',
    fullName: '8. Arquitectura de Datos, Importador SQL & DER',
    module: 'Modelado de Datos & DDL SQL',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'database',
    fields: {
      objetivo:
        'Gestionar el catálogo completo de tablas por proyecto, importar scripts DDL .sql en un clic y visualizar el Diagrama Entidad-Relación (DER).',
      contenido:
        'DataModelControlsBar, DataModelFeed, DataModelBuilder, DataModelDetailModal, SQLScriptModal (parser SQL real) y DERModal.',
      reglas:
        'Detecta automáticamente PK, NOT NULL, UNIQUE, FOREIGN KEY y DEFAULT generando DDL SQL y PlantUML listos para copiar o descargar.',
      detalles: 'Componentes: DataModelFeed.jsx, DataModelBuilder.jsx, SQLScriptModal.jsx, DERModal.jsx.'
    },
    roles: ['Arquitecto de Software', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-09:c3', tableId: 'TBL-PS-09', tableName: 'data_models', tableLabel: 'Modelado de Tablas y Almacenamiento', schema: 'public', attribute: 'table_name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-10:c3', tableId: 'TBL-PS-10', tableName: 'data_model_attributes', tableLabel: 'Atributos y Restricciones de Tablas', schema: 'public', attribute: 'name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-10:c4', tableId: 'TBL-PS-10', tableName: 'data_model_attributes', tableLabel: 'Atributos y Restricciones de Tablas', schema: 'public', attribute: 'data_type', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-04',
    author: 'Arquitecto Principal',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T16:30:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-09',
    projectId: 'pathrimonio-site',
    number: '9',
    title: 'Explorador de Árbol de Archivos & Métodos AST (MCP)',
    fullName: '9. Explorador de Árbol de Archivos & Métodos AST (MCP)',
    module: 'Árbol de Archivos & MCP AST',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'files_tree',
    fields: {
      objetivo:
        'Inspeccionar el árbol de carpetas y archivos del proyecto real junto con cada método, clase, hook, componente y tabla registrada vía MCP o importador de carpeta.',
      contenido:
        'FilesControlsBar (acceso rápido a "Arquitectura archify"), ProjectTreeView en panel dividido, buscador global y modal TreeFileDetailModal para editar/ver métodos.',
      reglas:
        'Sincronizado vía Supabase Realtime; cambios desde agentes de código con sync_modified_file o sync_directory_from_disk aparecen sin recargar (excluyendo dist-ssr).',
      detalles: 'Implementado en ProjectTreeView.jsx, TreeFileDetailModal.jsx, FolderImportModal.jsx, mcp/abstractExtractor.mjs y mcp/pathrimonio-mcp-server.mjs.'
    },
    roles: ['Agente IA / MCP (pathrimonio-files)', 'Arquitecto de Software', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-13:c4', tableId: 'TBL-PS-13', tableName: 'project_tree_nodes', tableLabel: 'Árbol Real de Carpetas y Archivos (MCP)', schema: 'public', attribute: 'path', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-13:c6', tableId: 'TBL-PS-13', tableName: 'project_tree_nodes', tableLabel: 'Árbol Real de Carpetas y Archivos (MCP)', schema: 'public', attribute: 'record_count', type: 'INTEGER', isPrimary: false },
      { key: 'TBL-PS-14:c5', tableId: 'TBL-PS-14', tableName: 'file_records', tableLabel: 'Métodos y Contratos Abstractos por Archivo', schema: 'public', attribute: 'name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-14:c6', tableId: 'TBL-PS-14', tableName: 'file_records', tableLabel: 'Métodos y Contratos Abstractos por Archivo', schema: 'public', attribute: 'signature', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-05',
    author: 'Carlos D.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T11:15:00-05:00',
    version: 'v1.1'
  },
  {
    id: 'INT-PS-10',
    projectId: 'pathrimonio-site',
    number: '10',
    title: 'Entregables, Manifiestos & Subida de Archivos',
    fullName: '10. Entregables, Manifiestos & Subida de Archivos',
    module: 'Árbol de Archivos & MCP AST',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'files_grid',
    fields: {
      objetivo:
        'Catalogar entregables clave del software (builds APK/AAB, especificaciones PRD, SQL DDLs, actas aprobadas) con exportación de manifiesto JSON.',
      contenido:
        'Vista alternable Lista / Árbol, FileFeed, FileCard, FileUploader drag-and-drop y FileDetailModal con previsualización.',
      reglas: 'Clasifica estado (Vigente/Oficial, Aprobado por Cliente, Borrador) y calcula peso total del proyecto.',
      detalles: 'Componentes: FileFeed.jsx, FileCard.jsx, FileUploader.jsx, FileDetailModal.jsx.'
    },
    roles: ['Product Owner / Analista SDD', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-12:c1', tableId: 'TBL-PS-12', tableName: 'files', tableLabel: 'Entregables y Documentos del Proyecto', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-12:c3', tableId: 'TBL-PS-12', tableName: 'files', tableLabel: 'Entregables y Documentos del Proyecto', schema: 'public', attribute: 'name', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-12:c5', tableId: 'TBL-PS-12', tableName: 'files', tableLabel: 'Entregables y Documentos del Proyecto', schema: 'public', attribute: 'format', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-05',
    author: 'Sofía V.',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T14:00:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-11',
    projectId: 'pathrimonio-site',
    number: '11',
    title: 'Backlog, Sprints & Docs de Arquitectura',
    fullName: '11. Backlog, Sprints & Docs de Arquitectura',
    module: 'Actores, Historias & Trazabilidad',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'analytics',
    fields: {
      objetivo:
        'Proveer vistas de planificación ágil (Backlog consolidado y Sprints) junto a la documentación de estándares SDD del portal.',
      contenido:
        'Subvistas BacklogView, SprintsView y DocsView renderizadas a ancho completo dentro del workspace.',
      reglas:
        'Las tarjetas del backlog toman dinámicamente las historias del proyecto activo.',
      detalles: 'Implementado en src/components/portal/ExtraViews.jsx.'
    },
    roles: ['Product Owner / Analista SDD', 'Arquitecto de Software'],
    dataUsage: [
      { key: 'TBL-PS-05:c1', tableId: 'TBL-PS-05', tableName: 'stories', tableLabel: 'Historias de Usuario (US)', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true }
    ],
    linkedStory: 'US-PS-02',
    author: 'Sofía V.',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-24',
    ultima_fecha_modificacion: '2026-11-24T12:15:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-12',
    projectId: 'pathrimonio-site',
    number: '12',
    title: 'Administración de Usuarios, Permisos & Consumo API',
    fullName: '12. Administración de Usuarios, Permisos & Consumo API',
    module: 'Autenticación & Control RBAC',
    status: 'Aprobado por Cliente',
    platform: 'Web / Desktop',
    image: null,
    imagePlaceholder: 'settings',
    fields: {
      objetivo:
        'Configurar la matriz de acceso por rol, gestionar miembros de proyectos y monitorear el consumo diario de API junto a los límites de cuota por clave conectada.',
      contenido:
        'Panel RBAC en AdminUsersView, modal InviteProjectMemberModal y tablero AdminApiUsageView con estado de claves (Servidor Vercel y BYOK), consumo RPD/TPD/RPM, probe sin costo y bitácora de auditoría.',
      reglas:
        'Solo usuarios con permiso canManageUsers / rol Admin pueden modificar accesos, membresías, probar claves conectadas o ajustar topes diarios (/api/v1/admin/api-usage); cero fuga de secretos.',
      detalles: 'Componentes: AdminUsersView.jsx, AdminApiUsageView.jsx, apiUsageService.js, api/v1/admin/api-usage.js, InviteProjectMemberModal.jsx, permissionsConfig.js.'
    },
    roles: ['Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-02:c1', tableId: 'TBL-PS-02', tableName: 'portal_users', tableLabel: 'Perfiles y Roles del Portal', schema: 'public', attribute: 'id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-03:c3', tableId: 'TBL-PS-03', tableName: 'project_members', tableLabel: 'Membresías por Proyecto', schema: 'public', attribute: 'user_id', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-03:c4', tableId: 'TBL-PS-03', tableName: 'project_members', tableLabel: 'Membresías por Proyecto', schema: 'public', attribute: 'role', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-01',
    author: 'Administrador Sistémico',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-26',
    ultima_fecha_modificacion: '2026-11-26T16:43:00-05:00',
    version: 'v1.1'
  },
  {
    id: 'INT-PS-13',
    projectId: 'pathrimonio-site',
    number: '13',
    title: 'FormalIA Studio — Workbench & Grafo de Proceso',
    fullName: '13. FormalIA Studio — Workbench & Grafo de Proceso',
    module: 'FormalIA Studio & Preventa',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'formalia',
    fields: {
      objetivo:
        'Permitir a prospectos y consultores modelar procesos operativos en lenguaje natural y convertirlos en un ProcessGraphJSON, Mermaid y Markdown SDD con handoff directo al Cotizador.',
      contenido:
        'Ruta pública SSG (/formalia) y vista integrada en portal (FormalIAPortalView): FormalIAWorkspace split-screen con FormalIAChatPanel, FormalIACanvasPanel y FormalIAEngineeringModal.',
      reglas:
        'Sesiones anónimas limitadas a 15 turnos con expiración a 7 días en public.formalia_sessions; motor LLM conversacional multi-turno (Gemini 3.1/3) que identifica primero intención/alcance antes de crear nodos y soporta actualización/eliminación incremental, bifurcaciones, Mermaid/Markdown y to-quote.',
      detalles:
        'Componentes: FormalIAWorkspace.jsx, FormalIAChatPanel.jsx, FormalIACanvasPanel.jsx, FormalIAEngineeringModal.jsx, FormalIAPortalView.jsx, extractorEngine.js (LLM conversacional + historial), schema.js (graph_patch CRUD), compilers.js y api/v1/formalia/*.'
    },
    roles: ['Visitante Web / Prospecto B2B', 'Product Owner / Analista SDD', 'Arquitecto de Software'],
    dataUsage: [
      { key: 'TBL-PS-16:c1', tableId: 'TBL-PS-16', tableName: 'formalia_sessions', tableLabel: 'Sesiones Conversacionales Anónimas FormalIA', schema: 'public', attribute: 'session_id', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-16:c2', tableId: 'TBL-PS-16', tableName: 'formalia_sessions', tableLabel: 'Sesiones Conversacionales Anónimas FormalIA', schema: 'public', attribute: 'process_graph', type: 'JSONB', isPrimary: false },
      { key: 'TBL-PS-16:c5', tableId: 'TBL-PS-16', tableName: 'formalia_sessions', tableLabel: 'Sesiones Conversacionales Anónimas FormalIA', schema: 'public', attribute: 'expires_at', type: 'TIMESTAMPTZ', isPrimary: false }
    ],
    linkedStory: 'US-PS-08',
    author: 'Jhan C.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-26',
    ultima_fecha_modificacion: '2026-11-26T14:51:00-05:00',
    version: 'v1.1'
  },
  {
    id: 'INT-PS-14',
    projectId: 'pathrimonio-site',
    number: '14',
    title: 'Centro de Documentos Legales SSG (/legal/*)',
    fullName: '14. Centro de Documentos Legales SSG (/legal/*)',
    module: 'Cumplimiento Legal & Cookies',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'legal',
    fields: {
      objetivo:
        'Publicar rutas estáticas pre-renderizadas (SSG) para Aviso Legal, Política de Privacidad (Ley N.º 29733 / derechos ARCO) y Política de Cookies.',
      contenido:
        'LegalLayout minimalista (max-w-3xl, tokens Claro/Oscuro), LegalPageRouter y vistas dedicadas LegalAvisoPage, LegalPrivacidadPage y LegalCookiesPage con botón directo a preferencias de cookies.',
      reglas:
        'Pre-renderizadas vía scripts/prerender.mjs y src/entry-server.jsx para responder HTML completo (HTTP 200 OK) indexable sin esperar hidratación JS, junto a api/seo.js (robots.txt y sitemap.xml).',
      detalles:
        'Implementado en LegalLayout.jsx, LegalPageRouter.jsx, LegalAvisoPage.jsx, LegalPrivacidadPage.jsx, LegalCookiesPage.jsx, siteConfig.js y scripts/prerender.mjs.'
    },
    roles: ['Visitante Web / Prospecto B2B', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-17:c5', tableId: 'TBL-PS-17', tableName: 'quotes', tableLabel: 'Cotizaciones & Consentimiento de Privacidad', schema: 'public', attribute: 'privacy_policy_accepted', type: 'BOOLEAN', isPrimary: false },
      { key: 'TBL-PS-17:c6', tableId: 'TBL-PS-17', tableName: 'quotes', tableLabel: 'Cotizaciones & Consentimiento de Privacidad', schema: 'public', attribute: 'privacy_policy_version', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-09',
    author: 'Jhan C.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T18:30:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-15',
    projectId: 'pathrimonio-site',
    number: '15',
    title: 'Libro de Reclamaciones Virtual (Indecopi)',
    fullName: '15. Libro de Reclamaciones Virtual (Indecopi)',
    module: 'Cumplimiento Legal & Cookies',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'complaints',
    fields: {
      objetivo:
        'Registrar oficialmente Reclamos y Quejas de consumidores peruanos conforme a la Ley N.º 29571 generando constancia con código único LR-2026-XXXXXX.',
      contenido:
        'Formulario accesible en /legal/libro-reclamaciones con tipo (Reclamo/Queja), datos del consumidor (DNI/CE/RUC), bien o servicio, monto reclamado, detalle/pedido y checkbox de privacidad.',
      reglas:
        'Persiste en public.complaints vía POST /api/v1/complaints exigiendo privacy_policy_accepted = true y entregando código de hoja trazable.',
      detalles:
        'Componentes: LegalLibroReclamacionesPage.jsx, api/v1/complaints.js y migración 20261125000200_quotes_privacy_consent.sql.'
    },
    roles: ['Visitante Web / Prospecto B2B', 'Administrador Sistémico'],
    dataUsage: [
      { key: 'TBL-PS-18:c1', tableId: 'TBL-PS-18', tableName: 'complaints', tableLabel: 'Hojas del Libro de Reclamaciones Virtual', schema: 'public', attribute: 'complaint_code', type: 'TEXT', isPrimary: true },
      { key: 'TBL-PS-18:c2', tableId: 'TBL-PS-18', tableName: 'complaints', tableLabel: 'Hojas del Libro de Reclamaciones Virtual', schema: 'public', attribute: 'record_type', type: 'TEXT', isPrimary: false },
      { key: 'TBL-PS-18:c5', tableId: 'TBL-PS-18', tableName: 'complaints', tableLabel: 'Hojas del Libro de Reclamaciones Virtual', schema: 'public', attribute: 'privacy_policy_accepted', type: 'BOOLEAN', isPrimary: false }
    ],
    linkedStory: 'US-PS-09',
    author: 'Jhan C.',
    reviewedBy: 'Administrador Sistémico',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T19:05:00-05:00',
    version: 'v1.0'
  },
  {
    id: 'INT-PS-16',
    projectId: 'pathrimonio-site',
    number: '16',
    title: 'Gestor Real de Cookies & Banner Opt-in Estricto',
    fullName: '16. Gestor Real de Cookies & Banner Opt-in Estricto',
    module: 'Cumplimiento Legal & Cookies',
    status: 'Aprobado por Cliente',
    platform: 'Web & Mobile',
    image: null,
    imagePlaceholder: 'consent',
    fields: {
      objetivo:
        'Garantizar bloqueo previo real de scripts de analítica y marketing (GA4 / Meta Pixel / Tag Manager) hasta que el usuario otorgue consentimiento explícito sin dark patterns.',
      contenido:
        'Banner flotante CookieBanner con tres botones simétricos ("Aceptar todas", "Rechazar no esenciales", "Configurar") y CookiePreferencesModal con switches granulares y reapertura desde Footer o /legal/cookies.',
      reglas:
        'ConsentGatedScript solo inyecta scripts en el DOM si consent.analytics o consent.marketing === true; almacena contrato JSON v1.0 en cookie/storage pathrimonio-consent y revoca trackers al instante.',
      detalles:
        'Implementado en src/context/ConsentContext.jsx, CookieBanner.jsx, CookiePreferencesModal.jsx, ConsentGatedScript.jsx y ConsentTrackers.jsx.'
    },
    roles: ['Visitante Web / Prospecto B2B'],
    dataUsage: [
      { key: 'TBL-PS-17:c6', tableId: 'TBL-PS-17', tableName: 'quotes', tableLabel: 'Cotizaciones & Consentimiento de Privacidad', schema: 'public', attribute: 'privacy_policy_version', type: 'TEXT', isPrimary: false }
    ],
    linkedStory: 'US-PS-09',
    author: 'Jhan C.',
    reviewedBy: 'Arquitecto de Software',
    approvedAt: '2026-11-25',
    ultima_fecha_modificacion: '2026-11-25T19:45:00-05:00',
    version: 'v1.0'
  }
];

export const PATHRIMONIO_SITE_FILES = [
  {
    id: 'FILE-PS-01',
    projectId: 'pathrimonio-site',
    name: '20261121000100_init.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 11240,
    sizeFormatted: '11.0 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Arquitecto Principal',
    uploadedAt: '2026-11-21',
    description:
      'Esquema relacional base de Pathrimonio Site en PostgreSQL (projects, portal_users, actors, stories, story_criteria, interfaces, interface_roles, data_models, data_model_attributes, interface_data_usage, files) con triggers y políticas RLS.',
    tags: ['PostgreSQL', 'Supabase', 'RLS', 'Esquema Base'],
    linkedEntity: 'US-PS-04 (Modelado de Datos & DDL SQL)',
    downloadUrl: '#file-ps-init',
    contentPreview: 'CREATE TABLE IF NOT EXISTS public.projects (...); -- + 11 tablas núcleo SDD'
  },
  {
    id: 'FILE-PS-02',
    projectId: 'pathrimonio-site',
    name: '20261123000100_project_tree.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 5120,
    sizeFormatted: '5.0 KB',
    version: 'v1.1',
    status: 'Vigente / Oficial',
    uploadedBy: 'Carlos D.',
    uploadedAt: '2026-11-23',
    description:
      'Tablas project_tree_nodes y file_records junto a triggers de conteo automático (record_count) y RPC replace_project_tree para indexar repositorios sin exponer cuerpos.',
    tags: ['Project Tree', 'AST', 'File Records', 'Triggers'],
    linkedEntity: 'US-PS-05 (Árbol de Archivos & MCP AST)',
    downloadUrl: '#file-ps-tree',
    contentPreview: 'CREATE TABLE IF NOT EXISTS public.project_tree_nodes (...); CREATE TABLE IF NOT EXISTS public.file_records (...);'
  },
  {
    id: 'FILE-PS-03',
    projectId: 'pathrimonio-site',
    name: '20261124000100_mcp_sync_realtime.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 4480,
    sizeFormatted: '4.4 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Carlos D.',
    uploadedAt: '2026-11-24',
    description:
      'Habilita Supabase Realtime en file_records, project_tree_nodes y projects más RPC upsert_project_tree_nodes para preservar node_id UUID al actualizar desde MCP.',
    tags: ['Realtime', 'MCP', 'Upsert RPC'],
    linkedEntity: 'US-PS-05 (Árbol de Archivos & MCP AST)',
    downloadUrl: '#file-ps-realtime',
    contentPreview: 'ALTER PUBLICATION supabase_realtime ADD TABLE public.file_records, public.project_tree_nodes;'
  },
  {
    id: 'FILE-PS-04',
    projectId: 'pathrimonio-site',
    name: '20261124000200_archify_artifacts.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 1960,
    sizeFormatted: '1.9 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Arquitecto Principal',
    uploadedAt: '2026-11-24',
    description:
      'Crea public.project_architecture_artifacts con publicación Realtime para almacenar y renderizar los diagramas interactivos HTML generados por archify.',
    tags: ['Archify', 'HTML', 'Realtime', 'Supabase'],
    linkedEntity: 'US-PS-06 (Visor Archify)',
    downloadUrl: '#file-ps-archify-sql',
    contentPreview: 'CREATE TABLE IF NOT EXISTS public.project_architecture_artifacts (...);'
  },
  {
    id: 'FILE-PS-05',
    projectId: 'pathrimonio-site',
    name: 'MCP_Registro_Archivos_y_Metodos.md',
    category: 'Documentación & PRD',
    format: 'md',
    sizeBytes: 4120,
    sizeFormatted: '4.0 KB',
    version: 'v1.2',
    status: 'Vigente / Oficial',
    uploadedBy: 'Carlos D.',
    uploadedAt: '2026-11-25',
    description:
      'Guía oficial del servidor MCP pathrimonio-files (15 herramientas para sincronizar archivos, firmas AST sin fuga de código, diagramas HTML Archify e interfaces UI/UX).',
    tags: ['MCP', 'Documentación', 'AST', 'Archify', 'Interfaces'],
    linkedEntity: 'US-PS-03 / US-PS-05 / US-PS-06',
    downloadUrl: '#file-ps-mcp-doc',
    contentPreview: 'Servidor MCP pathrimonio-files: list_projects, sync_modified_file, list_interfaces, upsert_interface, delete_interface...'
  },
  {
    id: 'FILE-PS-06',
    projectId: 'pathrimonio-site',
    name: 'pathrimonio-site-architecture.html',
    category: 'Arquitectura & SQL',
    format: 'html',
    sizeBytes: 958584,
    sizeFormatted: '936.1 KB',
    version: 'archify 3.3.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Skill archify CLI',
    uploadedAt: '2026-11-24',
    description:
      'Diagrama interactivo showcase de la arquitectura de Pathrimonio Site compilado y validado con archify 3.3.0.',
    tags: ['Archify', 'Diagrama Interactivo', 'HTML', 'Showcase'],
    linkedEntity: 'US-PS-06 / INT-PS-07',
    downloadUrl: '/archify/pathrimonio-site-architecture.html',
    contentPreview: '<!DOCTYPE html><html lang="es"><meta name="generator" content="archify 3.3.0">...'
  },
  {
    id: 'FILE-PS-07',
    projectId: 'pathrimonio-site',
    name: '20261125000100_formalia_sessions.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 2480,
    sizeFormatted: '2.4 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Jhan C.',
    uploadedAt: '2026-11-25',
    description:
      'Migración SQL para sesiones anónimas de FormalIA Studio (formalia_sessions) con ProcessGraphJSON, expiración a 7 días y políticas de acceso seguro.',
    tags: ['PostgreSQL', 'FormalIA', 'JSONB', 'Preventa'],
    linkedEntity: 'US-PS-08 / INT-PS-13',
    downloadUrl: '#file-ps-formalia-sql',
    contentPreview: 'CREATE TABLE IF NOT EXISTS public.formalia_sessions (...);'
  },
  {
    id: 'FILE-PS-08',
    projectId: 'pathrimonio-site',
    name: '20261125000200_quotes_privacy_consent.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 3620,
    sizeFormatted: '3.5 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Jhan C.',
    uploadedAt: '2026-11-25',
    description:
      'Tablas public.quotes (con privacy_policy_accepted, privacy_policy_version y accepted_at) y public.complaints (Libro de Reclamaciones Indecopi).',
    tags: ['PostgreSQL', 'Privacidad', 'Ley 29733', 'Indecopi'],
    linkedEntity: 'US-PS-09 / INT-PS-15',
    downloadUrl: '#file-ps-legal-sql',
    contentPreview: 'CREATE TABLE IF NOT EXISTS public.quotes (...); CREATE TABLE IF NOT EXISTS public.complaints (...);'
  },
  {
    id: 'FILE-PS-09',
    projectId: 'pathrimonio-site',
    name: '20261125000300_interfaces_ultima_modificacion.sql',
    category: 'Arquitectura & SQL',
    format: 'sql',
    sizeBytes: 1740,
    sizeFormatted: '1.7 KB',
    version: 'v1.0',
    status: 'Vigente / Oficial',
    uploadedBy: 'Jhan C.',
    uploadedAt: '2026-11-25',
    description:
      'Agrega ultima_fecha_modificacion a public.interfaces con trigger automático BEFORE INSERT/UPDATE, índice de ordenamiento y publicación Realtime.',
    tags: ['PostgreSQL', 'Realtime', 'Trigger', 'Interfaces'],
    linkedEntity: 'US-PS-03 / INT-PS-06',
    downloadUrl: '#file-ps-interfaces-mod-sql',
    contentPreview: 'ALTER TABLE public.interfaces ADD COLUMN IF NOT EXISTS ultima_fecha_modificacion TIMESTAMPTZ NOT NULL DEFAULT now();'
  }
];

export const PATHRIMONIO_SITE_ARCHITECTURE = {
  projectId: 'pathrimonio-site',
  projectName: 'Pathrimonio Site — Portal SDD & Arquitectura',
  architecturePattern: 'Modular React Portal + SSG Legal/FormalIA + MCP AST Bridge + Supabase Realtime + Archify HTML',
  version: 'v1.2.0',
  synthesizedBy: 'archify Engine v3.3 (AST & HTML Mode)',
  lastAnalyzed: '2026-11-25T20:10:00-05:00',
  tokenSavingsPercent: 96.4,
  auditStatus: 'Certificada (Cero Fuga de Código + Opt-in Cookies)',
  summary:
    'Plataforma web corporativa (con SSG pre-renderizado para /formalia y /legal/*), Gestor Real de Cookies sin dark patterns y workspace SDD completo en React 18, Vite y Tailwind CSS sobre Supabase PostgreSQL + Realtime y Vercel Serverless (/api/v1/*). Integra servidor MCP de 15 herramientas AST/Interfaces para mantener trazabilidad viva sin exposición de secretos.',
  metrics: {
    layersCount: 4,
    abstractMethodsCount: 72,
    tracedStoriesPercent: 100,
    tokenReductionRatio: '21.5x',
    offlineReadiness: 'SSG Prerender + Respaldo Local JSON / HTML + Supabase Cloud',
    dipCompliance: '100% Separación UI / Servicios / Datos / Serverless / MCP'
  },
  layers: [
    {
      id: 'presentation',
      name: 'Capa 1: Presentación Web & Portal SDD',
      badge: 'UI/UX',
      colorClass: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
      description:
        'Componentes React de landing corporativa y subpantallas operativas de ancho completo (Actores, Historias, Interfaces/Hotspots, Datos/DER, Árbol de Archivos y Visor Interactivo Archify).',
      components: [
        {
          name: 'App (Root Workspace Orchestrator)',
          path: 'src/App.jsx',
          type: 'screen',
          abstractMethods: [
            { symbol: 'App', signature: 'export default function App(): JSX.Element', visibility: 'public', isAsync: false, line: 105, doc: 'Enruta Landing vs Portal, tema dark/light, estado de workspace y suscripciones Realtime.' },
            { symbol: 'handleSaveArchitectureArtifact', signature: 'handleSaveArchitectureArtifact(artifactPayload: ArchifyArtifact): Promise<ArchifyArtifact>', visibility: 'public', isAsync: true, line: 702, doc: 'Persiste un .html de Archify y actualiza el estado del portal.' }
          ]
        },
        {
          name: 'SoftwareArchitectureView',
          path: 'src/components/portal/SoftwareArchitectureView.jsx',
          type: 'screen',
          abstractMethods: [
            { symbol: 'handleSyncArchify', signature: 'handleSyncArchify(customPathOverride?: string): Promise<void>', visibility: 'public', isAsync: true, line: 340, doc: 'Sincroniza desde localhost bridge / Supabase / bundle estático y renderiza el iframe Archify.' },
            { symbol: 'handleLocalHtmlUpload', signature: 'handleLocalHtmlUpload(event: ChangeEvent<HTMLInputElement>): Promise<void>', visibility: 'public', isAsync: true, line: 410, doc: 'Carga un .html local generado con archify, lo renderiza y lo publica en Supabase.' },
            { symbol: 'prepareArchifySrcDoc', signature: 'prepareArchifySrcDoc(rawHtml: string, opts?: { theme: string; embed: boolean }): string', visibility: 'public', isAsync: false, line: 18, doc: 'Inyecta preferencia de tema y modo embed antes de montar el srcDoc del iframe.' }
          ]
        },
        {
          name: 'ProjectTreeView & InterfaceHotspotOverlay',
          path: 'src/components/portal/ProjectTreeView.jsx',
          type: 'component',
          abstractMethods: [
            { symbol: 'ProjectTreeView', signature: 'export default function ProjectTreeView(props: TreeProps): JSX.Element', visibility: 'public', isAsync: false, line: 15, doc: 'Explorador de carpetas/archivos con insignia Live Sync MCP y detalle de métodos.' },
            { symbol: 'InterfaceHotspotOverlay', signature: 'export default function InterfaceHotspotOverlay(props: OverlayProps): JSX.Element', visibility: 'public', isAsync: false, line: 1, doc: 'Renderiza zonas clicables sobre mockups enlazadas a pantallas o columnas DDL.' }
          ]
        }
      ]
    },
    {
      id: 'application',
      name: 'Capa 2: Servicios, RBAC & Puentes de Sincronización',
      badge: 'USE CASES',
      colorClass: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
      description:
        'Control de acceso RBAC, puente Vite localhost (/api/archify/sync), cliente de datos Supabase e integración opcional con proveedores de IA (Gemini / OpenAI / DeepSeek).',
      components: [
        {
          name: 'archifyLocalDevPlugin (Vite Bridge)',
          path: 'vite.config.js',
          type: 'service',
          abstractMethods: [
            { symbol: 'archifyLocalDevPlugin', signature: 'archifyLocalDevPlugin(): VitePlugin', visibility: 'private', isAsync: false, line: 112, doc: 'Middleware exclusivo de localhost POST /api/archify/sync que escanea .html/.archify y ejecuta archify.mjs.' },
            { symbol: 'parseArchifyHtmlMeta', signature: 'parseArchifyHtmlMeta(filePath: string, projectId: string): ArchifyArtifact', visibility: 'private', isAsync: false, line: 78, doc: 'Extrae título, versión del generador, slug normalizado y tamaño en bytes.' }
          ]
        },
        {
          name: 'archiflyAiService & ExportUtils',
          path: 'src/services/archiflyAiService.js',
          type: 'service',
          abstractMethods: [
            { symbol: 'analyzeArchitectureWithAi', signature: 'export async function analyzeArchitectureWithAi(params: AiAnalysisParams): Promise<AiResult>', visibility: 'public', isAsync: true, line: 169, doc: 'Sintetiza capas y contratos mediante API IA externa o motor determinista offline.' },
            { symbol: 'parseSQLScript', signature: 'export function parseSQLScript(sqlString: string, defaultProjectId?: string): DataModel[]', visibility: 'public', isAsync: false, line: 951, doc: 'Parser DDL SQL para poblar el modelador de datos desde scripts PostgreSQL.' }
          ]
        }
      ]
    },
    {
      id: 'domain',
      name: 'Capa 3: Reglas RBAC, Contratos SDD & Extracción AST',
      badge: 'DOMAIN',
      colorClass: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
      description:
        'Reglas de permisos RBAC, parser AST basado en TypeScript Compiler sin exposición de cuerpos y modelos iniciales del ecosistema Pathrimonio.',
      components: [
        {
          name: 'AbstractExtractor (AST Zero-Code Leakage)',
          path: 'mcp/abstractExtractor.mjs',
          type: 'entity',
          abstractMethods: [
            { symbol: 'extractAbstractRecordsFromFile', signature: 'export function extractAbstractRecordsFromFile(filePath: string, extension?: string): FileRecord[]', visibility: 'public', isAsync: false, line: 410, doc: 'Extrae clases, métodos, componentes React, hooks, SQL DDL y endpoints sin incluir implementaciones.' },
            { symbol: 'scanLocalDirectory', signature: 'export function scanLocalDirectory(repoRoot: string, opts?: ScanOptions): DirectoryScanResult', visibility: 'public', isAsync: false, line: 540, doc: 'Recorre un proyecto respetando carpetas ignoradas y límites seguros de lectura.' }
          ]
        },
        {
          name: 'PermissionsConfig & PricingRules',
          path: 'src/auth/permissionsConfig.js',
          type: 'entity',
          abstractMethods: [
            { symbol: 'SYSTEM_MODULES', signature: 'export const SYSTEM_MODULES: ModuleDescriptor[]', visibility: 'public', isAsync: false, line: 6, doc: 'Definición canónica de módulos y permisos RBAC por rol.' }
          ]
        }
      ]
    },
    {
      id: 'infrastructure',
      name: 'Capa 4: Persistencia Supabase, Realtime & Servidor MCP',
      badge: 'INFRA',
      colorClass: 'text-purple-400 border-purple-500/30 bg-purple-500/10',
      description:
        'Repositorios PostgreSQL en Supabase (19 tablas con RLS y Realtime), endpoints Vercel Serverless (/api/v1/*), servidor MCP stdio de 15 herramientas y páginas SSG desplegadas en Edge.',
      components: [
        {
          name: 'PathrimonioFilesMcpServer',
          path: 'mcp/pathrimonio-mcp-server.mjs',
          type: 'adapter',
          abstractMethods: [
            { symbol: 'sync_modified_file', signature: 'tool sync_modified_file(project_id, local_file_path, repo_root): Promise<McpResult>', visibility: 'public', isAsync: true, line: 720, doc: 'Indexa un archivo modificado y sincroniza sus métodos abstractos en Supabase Realtime.' },
            { symbol: 'sync_directory_from_disk', signature: 'tool sync_directory_from_disk(project_id, directory_path, prune_missing): Promise<McpResult>', visibility: 'public', isAsync: true, line: 890, doc: 'Sincronización incremental del repositorio completo hacia project_tree_nodes y file_records.' },
            { symbol: 'publish_archify_html', signature: 'tool publish_archify_html(project_id, html_file_path, slug, is_primary): Promise<McpResult>', visibility: 'public', isAsync: true, line: 1085, doc: 'Publica un .html de Archify directamente en Supabase para renderizarlo en el portal.' },
            { symbol: 'upsert_interface', signature: 'tool upsert_interface(project_id, id, title, ultima_fecha_modificacion, ...): Promise<McpResult>', visibility: 'public', isAsync: true, line: 1255, doc: 'Registra o actualiza especificaciones UI/UX con sello ultima_fecha_modificacion en Realtime.' }
          ]
        },
        {
          name: 'SupabaseDataClient',
          path: 'src/lib/supabaseData.js',
          type: 'repository',
          abstractMethods: [
            { symbol: 'fetchWorkspace', signature: 'export async function fetchWorkspace(): Promise<WorkspaceSnapshot>', visibility: 'public', isAsync: true, line: 250, doc: 'Carga inicial paralela de proyectos, historias, interfaces, modelos, actores y archivos.' },
            { symbol: 'fetchInterfaces', signature: 'export async function fetchInterfaces(): Promise<InterfaceSpec[]>', visibility: 'public', isAsync: true, line: 277, doc: 'Refresca interfaces con roles, campos trazados y ultima_fecha_modificacion.' },
            { symbol: 'fetchProjectArchitectureArtifacts', signature: 'export async function fetchProjectArchitectureArtifacts(projectId: string): Promise<ArchifyArtifact[]>', visibility: 'public', isAsync: true, line: 728, doc: 'Recupera los diagramas interactivos .html almacenados para el proyecto activo.' }
          ]
        }
      ]
    }
  ],
  mermaidDiagram: `flowchart TD
  subgraph Presentation["Capa 1: UI Web React 18 + Vite + SSG"]
    UI_Portal["App / Workspace Portal (11 Vistas)"]
    UI_FormalIA["FormalIA Studio (/formalia)"]
    UI_Legal["Legal SSG + ConsentManager (/legal/*)"]
    UI_Arch["SoftwareArchitectureView (Visor Archify HTML)"]
    UI_Tree["ProjectTreeView (Árbol + Métodos AST)"]
  end

  subgraph Application["Capa 2: Servicios, Consent & API"]
    Srv_Vite["Vite Dev Middleware (/api/archify/sync)"]
    Srv_API["Vercel Serverless (/api/v1/formalia, quotes, complaints)"]
    Srv_Data["supabaseData.js + Parser DDL SQL"]
  end

  subgraph Domain["Capa 3: AST & Reglas Zero-Code Leakage"]
    Dom_AST["abstractExtractor.mjs (TypeScript AST)"]
    Dom_RBAC["permissionsConfig.js (RBAC)"]
  end

  subgraph Infrastructure["Capa 4: MCP + Supabase Cloud + Archify CLI"]
    MCP_Srv["pathrimonio-mcp-server.mjs (15 Tools stdio)"]
    CLI_Arch["archify.mjs v3.3.0 (Render HTML Showcase)"]
    DB_Supa[("Supabase PostgreSQL 15 (19 Tablas + Realtime)")]
  end

  UI_Arch -->|localhost| Srv_Vite
  UI_Portal -->|CRUD / Realtime| Srv_Data
  UI_FormalIA -->|REST| Srv_API
  UI_Legal -->|REST / Consent| Srv_API
  UI_Tree -->|live subscription| DB_Supa
  Srv_Vite -->|invoca| CLI_Arch
  Srv_API -->|persiste| DB_Supa
  MCP_Srv -->|usa| Dom_AST
  MCP_Srv -->|escribe AST, Interfaces & HTML| DB_Supa
  Srv_Data -->|SQL / Auth| DB_Supa`,
  traceabilityMatrix: [
    {
      storyId: 'US-PS-05',
      storyTitle: 'Sincronización de árbol real y métodos abstractos vía MCP AST',
      interfaceId: 'INT-PS-09',
      interfaceName: 'Explorador de Árbol de Archivos & Métodos AST (MCP)',
      abstractMethod: 'AbstractExtractor.extractAbstractRecordsFromFile(...)',
      domainModel: 'project_tree_nodes + file_records',
      doDCriterion: 'Reflejo inmediato en Realtime sin exponer cuerpos de funciones ni secretos.',
      status: 'Auditado'
    },
    {
      storyId: 'US-PS-06',
      storyTitle: 'Renderizado interactivo de diagramas Archify (.html) en Arquitectura',
      interfaceId: 'INT-PS-07',
      interfaceName: 'Arquitectura de Software & Visor Archify (.html)',
      abstractMethod: 'SoftwareArchitectureView.handleSyncArchify(...)',
      domainModel: 'project_architecture_artifacts',
      doDCriterion: 'Renderizado en iframe responsivo con puente localhost, carga local y Realtime.',
      status: 'Auditado'
    },
    {
      storyId: 'US-PS-04',
      storyTitle: 'Modelado relacional DDL y generación DER',
      interfaceId: 'INT-PS-08',
      interfaceName: 'Arquitectura de Datos, Importador SQL & DER',
      abstractMethod: 'parseSQLScript(...)',
      domainModel: 'data_models + data_model_attributes',
      doDCriterion: 'Extracción automática de tablas, tipos, PK y FK desde migraciones PostgreSQL.',
      status: 'Auditado'
    },
    {
      storyId: 'US-PS-08',
      storyTitle: 'FormalIA Studio conversacional y extracción de ProcessGraphJSON',
      interfaceId: 'INT-PS-13',
      interfaceName: 'FormalIA Studio — Workbench & Grafo de Proceso',
      abstractMethod: 'FormalIAWorkspace / extractorEngine.extractProcessGraph(...)',
      domainModel: 'formalia_sessions + quotes',
      doDCriterion: 'Handoff automático a Cotizador y exportación Mermaid/Markdown con sesión a 7 días.',
      status: 'Auditado'
    },
    {
      storyId: 'US-PS-09',
      storyTitle: 'Cumplimiento legal SSG, bloqueo previo de cookies e Indecopi',
      interfaceId: 'INT-PS-14',
      interfaceName: 'Centro Legal SSG / Libro Indecopi / Gestor Cookies',
      abstractMethod: 'ConsentProvider / ConsentGatedScript / prerender()',
      domainModel: 'quotes + complaints',
      doDCriterion: 'Zero-tracking pre-consentimiento, HTTP 200 SSG en /legal/* y registro LR Indecopi.',
      status: 'Auditado'
    }
  ],
  diagnostics: {
    dipCompliance: '100% — Separación clara entre UI React, puentes de sincronización, AST de dominio e infraestructura Supabase.',
    zeroLeakageScore: '100% — abstractExtractor.mjs descarta cuerpos de funciones y secretos.',
    offlineReadiness: 'Híbrida — Respaldo local de catálogos + /archify/manifest.json con sincronización Supabase Realtime.',
    cyclomaticComplexity: '1.3 (Promedio modular)',
    recommendations: [
      'Mantener ejecutado sync_directory_from_disk vía MCP cuando se creen o refactoricen componentes principales en src/ o mcp/.',
      'Regenerar y publicar pathrimonio-site-architecture.html vía publish_archify_html al añadir nuevos subsistemas.'
    ]
  }
};
