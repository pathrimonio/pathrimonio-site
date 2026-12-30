# Documento de Diseño de Software (SDD) — Agente **Pathcom** (`pathrimonio.site`)

## 1. Propósito y Alcance

Este documento especifica la arquitectura técnica, el modelo de datos y las herramientas del agente **Pathcom** (*Pathrimonio Community & Operations Manager*) dentro de `pathrimonio.site`.

### Alcance de la v1

1. **Gestión de Proyectos y Sitio Web:** Administración asistida de proyectos activos de Pathrimonio Company (`site_projects`), borradores de contenido web y seguimiento de expedientes (Cotizador y Formalia).
2. **Registro Cronológico de Rutas (*Path Logs*):** Captura y visualización de avances paso a paso con **fecha y hora exacta** verificada en servidor (`recorded_at` en UTC + `client_timezone`), permitiendo ver el progreso real tal cual ocurre.
3. **Pathrimonio Market (Conocimiento Validado):** Conversión de registros de ruta en guías estructuradas (`market_paths`), calificación por pares (`path_validations`) y publicación de conocimiento validado con trazabilidad hacia los `path_logs` originales.
4. **Puente con Pathway:** Sincronización de métricas e insignias de progreso desde la app Pathway hacia `path_logs` sin duplicados.

### Fuera de alcance (Fase Futura)

* **Clubes específicos (ej. Pathrimonio Fit):** El módulo de clubes queda reservado únicamente como una extensión desacoplada (*feature flag* `pathcom_modules.clubs_enabled = false` en `platform_settings`) hasta definir su modelo operativo.

---

## 2. Arquitectura del Agente y Gobernanza

Pathcom opera mediante un router unificado serverless (`api/v1/pathcom.js`, manteniendo el límite de ≤ 12 Serverless Functions en Vercel Hobby) basado en **Tool Calling** con validación estricta de permisos (**RBAC**) en servidor y compuertas de aprobación humana (**Human-in-the-Loop**).

### 2.1 Matriz de Acceso por Rol (`portal_users.role` normalizado)

| Rol | Capacidades frente a Pathcom |
| --- | --- |
| **`guest`** | Consultar catálogo público de *Pathrimonio Market* y proyectos publicados (`is_published = true`). |
| **`user`** | Registrar sus avances de ruta (hora sellada en servidor), proponer rutas para *Pathrimonio Market* y calificar rutas de otros integrantes. |
| **`partner`** | Todo lo de `user` + consultar estado de sus proyectos contratados, créditos de socio y sincronizar avances con **Pathway**. |
| **`collaborator`** | Gestionar borradores (`DRAFT`) en `site_projects`, revisar expedientes de Formalia, moderar validaciones en *Pathrimonio Market* y encolar solicitudes CMS. |
| **`admin`** | Orquestación completa y aprobación/rechazo en `pathcom_action_queue` para publicar en producción o certificar `PATRIMONIO_VALIDADO`. |

### 2.2 Compuertas de Aprobación (*Human-in-the-Loop*)

* **Ejecución directa:** Consultas públicas/autorizadas, creación de `path_logs`, compilación en estado `DRAFT`/`PEER_REVIEW` y calificaciones comunitarias.
* **Cola de aprobación (`pathcom_action_queue`):** Publicar cambios en `site_projects` hacia la landing, promover un recurso a `PATRIMONIO_VALIDADO` con beneficios comerciales o modificar estados operativos.

---

### Respuestas sobre el estado de un proyecto

* **`projects_ops_tool.get_project_status`** reúne historias, tareas para agentes, planes, cambios de la bitácora, pantallas y buzón del proyecto elegido (`api/_lib/projectStatusSources.js`) y los redacta en `src/lib/pathcom/projectStatus.js`. Tareas y planes solo se leen para `collaborator` y `admin`.
* **Alcance:** con un proyecto elegido en el selector, las consultas se leen siempre de ese proyecto. Pedir otro devuelve `OUT_OF_PROJECT_SCOPE`; los demás se ven con «Todos los Proyectos».
* **Si el modelo contesta sin consultar**, recibe los datos que reconoció el router y redacta él la respuesta.
* **Si ningún modelo contesta**, se usa el resumen redactado por el portal, y el equipo ve en el chat la causa (`engine_notice`): clave rechazada, cuota agotada o falta de respuesta.

### Confirmación, límites y registro de la IA

* **Confirmar un cambio:** el servidor lo lee del mensaje de la persona (`risk/riskGate.js`), no de lo que pida el modelo. Una decisión creada en el mismo mensaje no se puede confirmar. Con varias pendientes hay que escribir el código `DEC-…` o «confirmo todos». Pedir otra vez el mismo cambio reemplaza la decisión anterior.
* **Nada que confirmar:** si el objetivo no existe o no hay nada que cambiar, el servidor responde `CHANGE_NOT_POSSIBLE` y no deja una decisión pendiente.
* **Respuestas que se contradicen:** `agent/replyGuard.js` detecta si la respuesta pide «confirmo» sin una decisión pendiente o afirma un cambio que ninguna herramienta aplicó. Se devuelve una vez al modelo para que llame a la herramienta que falta; si insiste, se quitan esas frases. Los avisos del sistema no vuelven al modelo en el historial.
* **Roles repetidos:** `merge_duplicate_actors` une las fichas con el mismo nombre y tipo (`actorMerge.js`). Mueve procesos, pantallas y vínculos a la ficha que queda y al final elimina las demás. `register_missing_actor` no crea una ficha si el rol ya existe.
* **Rol de un proceso:** `flows_tool.reassign_role` cambia el responsable de los pasos, también de los que solo nombran el rol en su texto (`flowRoles.js`).
* **Respuestas inservibles:** `agent/llmResponse.js` revisa `finishReason` y `blockReason`. Vacía, cortada o mal formada: un reintento y luego el siguiente modelo. Bloqueada: siguiente modelo. Si ya se aplicó un cambio no se prueba otro modelo.
* **Modelos:** la cadena, el nivel de razonamiento y la espera de cada uno están en `agent/geminiModels.js`. `PATHCOM_GEMINI_MODEL` antepone otro.
* **Tiempo:** 50 s por turno (`agent/turnBudget.js`), dentro de los 60 s de `vercel.json`.
* **Topes:** mensajes diarios por rol (`USER_ROLE_LIMITS`), 12.000 caracteres por mensaje y, si se define `PATHCOM_DAILY_TOKEN_CAP`, tokens diarios de todo el chat. Al llegar al tope se responde con los datos del portal, sin IA.
* **Clave:** solo en el servidor (`GEMINI_API_KEY`), enviada en el encabezado. `npm run check:bundle` falla si el sitio compilado contiene una clave.
* **Registro:** `api_usage_logs.call_details` guarda motivo de fin, tokens de razonamiento y en caché, herramientas y versiones de prompt y código. No guarda mensajes ni argumentos.
* **Evaluaciones:** `npm run eval:pathcom` corre los casos de `evals/pathcom/cases.mjs` contra el modelo real. Úsalo antes de cambiar de modelo o de reglas, y sube `PROMPT_VERSION` al cambiar las reglas.

## 3. Modelo de Datos Relacional (`supabase/migrations/20261128020000_pathcom_v1.sql`)

* `public.path_logs` — registros cronológicos con `recorded_at` (`TIMESTAMPTZ` sellado en servidor), `client_timezone`, `duration_minutes`, `progress_percent`, `source` (`WEB` | `PATHWAY`) y `market_path_id`.
* `public.market_paths` — guías compiladas (`steps_json`) con estados `DRAFT` | `PEER_REVIEW` | `VALIDATED`, `avg_rating` y `validations_count`.
* `public.path_validations` — calificaciones 1–5 y reseñas ponderadas (`validator_weight`) de la comunidad.
* `public.site_projects` — proyectos públicos con columnas espejo `draft_name`, `draft_status`, `draft_summary` y `cms_state` (`DRAFT` | `PUBLISHED`).
* `public.pathcom_action_queue` — cola auditable (`PENDING` | `APPROVED` | `REJECTED`).
* `public.pathcom_chat_messages` — historial conversacional persistente de Pathcom por usuario.

---

## 4. Implementación Modular

* **Política y Herramientas Declarativas:** `src/lib/pathcom/rbacPolicy.js`, `src/lib/pathcom/toolExecutor.js`, `src/lib/pathcom/agentEngine.js`
* **Servidor y Persistencia:** `api/v1/pathcom.js`, `api/_lib/pathcomStore.js`, `vercel.json` (rewrites `/api/v1/pathcom/*`, `/api/v1/paths/*`, `/api/v1/market/*`)
* **Cliente y UI:** `src/services/pathcomService.js`, `src/components/pathcom/PathcomConsole.jsx`, `PathTimeline.jsx`, `PathMarketView.jsx`, `PathcomApprovalsQueue.jsx`
