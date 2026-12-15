# Auditoría del modelo de datos (14-12-2026)

Base auditada: Supabase `bdwaxgeahswmaylyxjon`, esquema `public`, 47 tablas. Fuentes: el catálogo real (`pg_constraint`, `pg_indexes`, `pg_policies`), las migraciones de `supabase/migrations/` y los modelos que registra el portal en Modelado de Datos.

**Estado:** `20261216000100` se aplicó en producción el 15-12-2026 (registrada en el remoto como `20261215030250 modelo_relaciones`). `20261216000200` sigue sin aplicar.

## Hallazgos

### 1. `formalia_workspaces` es un duplicado vacío de `workspaces`

- Hay dos tablas de espacios de FormalIA. `workspaces` (20261126000400) tiene 8 filas y la usan la API, Pathcom, el MCP y las políticas de `canvases` y `web_blueprints`.
- `formalia_workspaces` (20261126000500) tiene 0 filas. Solo la escribía `createUserWorkspace` en `src/services/platformService.js`, una función que nada llama.
- Ninguna de las dos tenía llave foránea: `workspaces.project_id` era texto libre. Uno de sus 8 espacios apunta a un proyecto que no existe (`cli-transportes-del-norte-sac-fia-2026-4410`).

**Cambio:** se borra `formalia_workspaces` (solo si sigue vacía) y su código muerto. `workspaces.project_id` pasa a tener llave foránea a `projects`.

### 2. Columnas que referencian otra tabla sin llave foránea

| Columna | Huérfanas | Decisión |
| --- | --- | --- |
| `canvases.workspace_id` → `workspaces` | 0 | FK, on delete cascade |
| `canvases.session_id` → `formalia_sessions` | 2 | se ponen en null y FK on delete set null |
| `formalia_sessions.linked_quote_id` → `quotes` | 1 | se pone en null y FK on delete set null |
| `quotes.web_blueprint_id` → `web_blueprints` | 0 | FK on delete set null |
| `implementation_requests.quote_id` → `quotes` | 0 | FK on delete set null |
| `project_inbox_items.project_id` → `projects` | 0 | FK on delete cascade |
| `pathcom_chat_messages` / `pathcom_memories` / `pathcom_change_decisions` `.project_id` → `projects` | 0 | FK on delete cascade |
| `credit_redemptions.target_project_id` → `projects` | 0 | FK on delete set null |
| `business_flows.owner_actor_id` → `actors` | 0 | FK on delete set null |
| `agent_tasks.audit_log_id` → `system_audit_logs` | 0 | FK on delete set null |
| `workspaces.project_id` → `projects` | 1 | se pone en null y FK on delete set null (migración 2) |
| `formalia_sessions.project_id` → `projects` | 0 | FK on delete set null (migración 2) |

Estas columnas siguen sin llave foránea a propósito, y el portal las muestra como "relación lógica":

- `implementation_requests.project_id` guarda el proyecto **propuesto** (`cli-…`), que no existe hasta que el equipo lo crea. De ahí sale el espacio huérfano del punto 1.
- `formalia_sessions.workspace_id`, `web_blueprints.workspace_id`, `implementation_requests.session_id` y `.workspace_id`, y `ai_usage_ledger.session_id` y `.workspace_id`: un visitante sin cuenta tiene un espacio (`ws_general`, `ws_<negocio>_xxxx`) que solo se guarda en `workspaces` cuando pasa el lienzo a su cuenta. Con una llave foránea, esas escrituras fallarían.
- `business_flow_versions.flow_id`, `.owner_actor_id` e `.implements_flow_id` son una foto del proceso y deben sobrevivir al original (decisión de 20261215000100).
- `interface_data_usage.attribute_id` guarda el **nombre** de la columna, no el id de `data_model_attributes`. Esa tabla tiene llave primaria compuesta, así que el id no basta.
- Las columnas `*user_id` en texto mezclan ids de `auth.users` y de `portal_users`, así que no hay una sola tabla destino.

### 3. Llaves foráneas sin índice

`interface_roles.actor_id`, `project_members.invited_by` y `business_flows.implements_flow_id` no tenían índice. Cada borrado del registro padre recorría la tabla entera. Ahora tienen índice, igual que cada columna nueva con llave foránea, incluido `project_id` en el chat y la memoria de Pathcom: sus índices empiezan por `user_id` y no sirven para el borrado en cascada.

### 4. Las políticas RLS no reflejaban la pertenencia al proyecto

En `workspaces`, `canvases`, `web_blueprints`, `formalia_sessions` y `formalia_artifact_versions` solo leían el dueño del espacio y el equipo. Un miembro del proyecto no veía los lienzos de su propio proyecto. Se añade una política de solo lectura con `can_read_project(...)`, la misma función que ya protege los requisitos. Las escrituras siguen pasando por la API con la service role.

El chat, la memoria y las decisiones de Pathcom siguen siendo solo del dueño, porque son personales. `implementation_requests` sigue igual: incluye notas técnicas internas, y abrirla a los miembros es una decisión de producto.

### 5. Otros hallazgos sin cambio en esta entrega

- **Tipos de usuario inconsistentes:** `formalia_sessions.user_id` es `uuid` con FK a `auth.users`, y el resto de las columnas `*user_id` son `text`, con dos espacios de ids. Unificarlos exige migrar datos y tocar Pathcom: queda propuesto.
- **`site_projects` frente a `projects`:** no son duplicados. `site_projects` es el portafolio público. Sus 3 filas tienen `client_partner_id` de demostración (`partner_…`) que no existen en `portal_users`.
- **`interface_data_usage`:** 184 de 261 filas tienen `data_model_id` en null y `attribute_id` con un nombre de columna. El enlace interfaz → tabla quedó suelto. Repararlo es un trabajo aparte.
- **Faltaban modelos en el portal:** `pathcom_memories`, `pathcom_change_decisions` y `business_rules` no estaban registrados. Ya lo están.

## Migraciones

1. `20261216000100_modelo_relaciones.sql`: borra `formalia_workspaces`, limpia las referencias rotas, añade 12 llaves foráneas y 10 índices, y crea las políticas de lectura por proyecto. No depende de cambios en el código.
2. `20261216000200_formalia_espacios_por_proyecto.sql`: añade las llaves foráneas `workspaces.project_id` y `formalia_sessions.project_id` a `projects`. **Requisito:** antes debe estar desplegada la API con `resolveStoredProjectId` (`api/_lib/store.js`, usada por `saveSession`). Esa función guarda `project_id = null` cuando el proyecto no existe. Con la API anterior, un lienzo ligado a un proyecto que solo vive en el navegador perdería en silencio su espacio y su proyecto. El cambio se coordinó con la sesión que edita Formalia y lo prueba `tests/storeProjectId.test.mjs`.

### Riesgo para los datos existentes

- Se ponen en null 2 `canvases.session_id`, 1 `formalia_sessions.linked_quote_id` y 1 `workspaces.project_id`. No se borra ninguna fila con datos.
- `formalia_workspaces` se borra solo si está vacía. Si no, la migración se detiene con un error.
- Con las cascadas nuevas, borrar un proyecto también borra su buzón y su chat, memoria y decisiones de Pathcom. Los espacios y lienzos de FormalIA se quedan, con `project_id` en null.

### Antes de aplicar: migraciones viejas pendientes

`supabase db push` intentaría aplicar dos migraciones de 35ee7b7 que el remoto no tiene registradas:

- `20261207000100_api_usage_user_attribution`: sus columnas ya existen en producción, así que es inocua.
- `20261208000100_formalia_close_public_access`: la reemplaza `20261211000100_formalia_rls_lockdown`, ya aplicada. Si corriera, volvería a crear una política abierta (`using (true)`) en `formalia_workspaces`.

Lo recomendado es marcar las dos como aplicadas sin ejecutarlas (`supabase migration repair --status applied 20261207000100 20261208000100`), o seguir aplicando las migraciones por el MCP de Supabase.

Lo mismo pasa con `20261216000100`: el remoto la registró con otro número de versión, así que `db push` intentaría correrla otra vez. Volver a correrla no rompe nada, porque todos sus pasos se pueden repetir, pero conviene incluirla en el mismo `repair`.
