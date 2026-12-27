# MCP `pathrimonio-files` — Sincronización de Archivos y Métodos Abstractos

El servidor MCP **`pathrimonio-files`** (`mcp/pathrimonio-mcp-server.mjs`) conecta a los agentes que trabajan en los repositorios locales reales (`Pathway`, `SMATAD`, `Core Hub`, `Portal Admin`, etc.) con la base de datos de **Pathrimonio** en Supabase (`project_tree_nodes` y `file_records`).

Cada modificación realizada mediante MCP dispara eventos en **Supabase Realtime**, por lo que los cambios en archivos y firmas de métodos se reflejan de forma automática e inmediata en el portal web (**Archivos & Manifiestos** y **Arquitectura de Software**).

---

## 1. Principio Zero-Code Leakage

El servidor MCP **nunca sube el cuerpo ni la lógica interna** de los archivos:
- Lee el archivo local usando el compilador TypeScript AST (`ts.createSourceFile`) para `.ts/.tsx/.js/.jsx/.mjs/.cjs` y extractores estructurales para `.py`, `.sql`, `.go`, `.java`, `.kt`, `.cs`, `.json`.
- Extrae exclusivamente nombres, tipos (`method`, `function`, `class`, `component`, `hook`, `interface`, `type`, `enum`, `table`, `route`), firmas tipadas, línea y comentario JSDoc corto.
- Descarta por completo implementaciones, variables internas y secretos.

---

## 2. Herramientas MCP Disponibles

| Herramienta | Propósito para el agente |
| :--- | :--- |
| **`list_projects`** | Obtiene los `project_id`, `roots` existentes y conteo de archivos y registros. |
| **`get_project_tree`** | Consulta archivos/carpetas de `project_tree_nodes` (filtra por ruta, búsqueda o registros). |
| **`sync_modified_file`** | **Uso recomendado tras editar un archivo real:** extrae firmas desde disco, crea/actualiza el nodo y sincroniza `file_records` (altas, cambios y bajas de métodos) en una sola llamada. |
| **`upsert_file_node`** | Crea o actualiza un nodo de archivo/carpeta (creando carpetas padre) **sin borrar** sus `file_records`. |
| **`rename_or_move_file_node`** | Mueve o renombra un archivo o subárbol completo preservando sus UUIDs y métodos asociados. |
| **`delete_file_node`** | Elimina un archivo o subárbol obsoleto (`recursive: true`). |
| **`list_file_records`** | Lista métodos/registros de un archivo específico o busca en todo el proyecto. |
| **`upsert_file_records`** | Inserta o actualiza manualmente métodos o registros en un archivo (opcional `replace_existing_for_file: true`). |
| **`delete_file_record`** | Elimina un método o registro específico. |
| **`sync_directory_from_disk`** | Sincronización incremental de un directorio completo respetando `.gitignore` y carpetas ignoradas, opcionalmente extrayendo firmas y podando archivos borrados. |
| **`list_archify_artifacts`** | Lista los diagramas `.html` generados con la skill **`archify`** publicados para un proyecto en Supabase. |
| **`publish_archify_html`** | Publica en Supabase un `.html` autónomo generado por `archify` (ej. `F:\SMATAD\arquitectura_implementacion.html`) para renderizarlo en vivo en la subvista **Arquitectura de Software**. |
| **`register_repository`** | Da de alta un repositorio local en una sola llamada: crea o actualiza el proyecto, escribe `.pathrimonio.json` en su raíz y hace la primera sincronización del árbol (con firmas por defecto). No reasigna un repo ligado a otro proyecto sin `overwrite_config: true`. |
| **`delete_actor`**, **`delete_story`**, **`delete_data_model`**, **`delete_business_flow`**, **`delete_business_rule`** | Borran un requisito del proyecto. Sin `confirm` solo muestran la vista previa y quién lo referencia; con `confirm` igual al id (o al código / `table_name`) lo borran y guardan una copia en la bitácora. |
| **`create_agent_task`** | Encola una tarea en **Tareas para Agentes** con el mismo prompt y evaluación de riesgo del portal. Si el riesgo pide confirmación, no la crea hasta recibir `risk_confirmed: true`. Exige al menos un criterio de aceptación. |
| **`complete_agent_task`** | Cierra una tarea. Con `outcome: done` exige en `evidence` un elemento por puerta de calidad (`gate`, `status`, `detail`) y la deja **Por revisar** en el portal. Ver `docs/Calidad_Desarrollo_Portal.md`. |
| **`create_plan`**, **`update_plan`** | Preparan y completan un plan de desarrollo en borrador con los once puntos de la sección 5 de `docs/SDD_Desarrollo_con_Agentes_y_Claude_Duet.md`. `update_plan` combina los puntos enviados con lo guardado y nunca cambia el estado: si el plan estaba aprobado, crea una versión nueva y lo devuelve a revisión. |
| **`list_plans`**, **`get_plan`** | Consultan planes: estado, puntos que faltan, versiones y avance de sus tareas enlazadas. |
| **`submit_plan_for_review`** | Envía un borrador completo a revisión. Si está incompleto, responde qué puntos faltan y lo deja en borrador. |
| **`create_tasks_from_plan`** | Crea las tareas de un plan **aprobado**, enlazadas con `plan_id` y con el mismo prompt, riesgo y puertas de calidad que `create_agent_task`. Rechaza planes sin aprobar. Al aprobar, el portal ya crea una tarea por fase; si el plan tiene tareas, pide `add_to_existing: true` para no duplicarlas. |
| **`update_inbox_item_status`** | Cambia el estado de un reporte o sugerencia del buzón (`open`, `in_review`, `planned`, `resolved`, `dismissed`) y opcionalmente guarda la respuesta del equipo. |
| **`update_implementation_request_status`** | Avanza una solicitud de implementación (`enviada` … `entregada`) y agrega la entrada a su historial, igual que el portal. |

### Planes de desarrollo: el MCP no aprueba

Ninguna herramienta aprueba un plan, ni con un estado en `update_plan` ni con `risk_confirmed`. El conector remoto actúa con la cuenta de la persona, así que ofrecerlo permitiría que un agente aprobara en su nombre; una persona administradora aprueba o devuelve el plan desde el portal. `tests/mcpDevelopmentPlans.test.mjs` recorre todas las herramientas registradas, en local y por el conector remoto, para comprobarlo.

`claim_agent_task` y `complete_agent_task` rechazan una tarea cuyo plan no está aprobado o en curso, con un mensaje que dice qué hacer; la base de datos también bloquea tomarla. En el conector remoto, las herramientas de planes son solo del equipo (colaboradores y administradores).

---

## 3. Flujo Recomendado para Agentes de Código

1. Al iniciar sesión en un proyecto real (ej. `F:\SMATAD\smatad-rn-prototype`), llama `list_projects` para confirmar `project_id` y `root_name`.
2. Cada vez que agregues, edites o elimines métodos en un archivo real, invoca:
   ```json
   {
     "project_id": "smatad",
     "repo_root": "F:\\SMATAD\\smatad-rn-prototype",
     "local_file_path": "F:\\SMATAD\\smatad-rn-prototype\\src\\services\\TripService.ts"
   }
   ```
   con la herramienta **`sync_modified_file`**.
3. Si renombras o mueves un archivo en el repo, llama **`rename_or_move_file_node`** para conservar su historial de registros abstractos.
4. Si eliminas un archivo del proyecto real, llama **`delete_file_node`**.

---

## 4. Configuración en Otros Repositorios / Agentes

En Antigravity ya queda registrado globalmente en:
- `C:\Users\jhan4\.gemini\antigravity\mcp_config.json`
- `C:\Users\jhan4\.gemini\config\mcp_config.json`

Para conectar otro cliente MCP (Cursor, Claude Code, Codex, o en otra máquina), copia `mcp/mcp_config.example.json` en `.mcp.json` del proyecto destino o define las variables de entorno:
- `PATHRIMONIO_SUPABASE_URL`
- `PATHRIMONIO_SUPABASE_SERVICE_ROLE_KEY` (o `PATHRIMONIO_SUPABASE_ANON_KEY` + `PATHRIMONIO_AGENT_EMAIL` + `PATHRIMONIO_AGENT_PASSWORD`).

## 5. Conector remoto para Claude

El mismo MCP corre en `https://www.pathrimonio.site/api/mcp` con inicio de sesión OAuth del portal, para usarlo como conector personalizado de Claude sin la PC local. Ver `docs/MCP_Remoto_Conector_Claude.md`.

## Hook de Claude Code

`mcp/hooks/pathrimonio-hook.mjs` sincroniza cada archivo editado y recuerda registrar el cierre. Se configura en `~/.claude/settings.json`:

| Evento | `matcher` | Comando |
| --- | --- | --- |
| `PostToolUse` | `Edit\|Write\|MultiEdit\|NotebookEdit` | `node "<repo>/mcp/hooks/pathrimonio-hook.mjs" post-edit` |
| `PostToolUse` | `mcp__.+__(record_project_change\|complete_agent_task\|sync_modified_file)` | `node "<repo>/mcp/hooks/pathrimonio-hook.mjs" post-mcp` |
| `Stop` | (sin `matcher`) | `node "<repo>/mcp/hooks/pathrimonio-hook.mjs" stop` |

El segundo `matcher` no nombra el servidor porque el conector de claude.ai aparece con un id distinto en cada cuenta. Con `mcp__pathrimonio-files__.*` solo se reconocen los cierres del MCP local.

`list_project_changes` y `get_project_overview` omiten las filas `mcp_file_sync`; para verlas, `list_project_changes` acepta `include_file_syncs: true`.
