# Claude Haiku en PATHcom y registro automático de PR

## Qué hace

- **Chat PATHcom**: responde con Claude Haiku 5.5 (`claude-haiku-5-5`) cuando hay clave de Anthropic.
  Si Claude falla o se pasó el tope del día, sigue con Gemini, OpenAI o DeepSeek (las claves que haya) y,
  al final, con el enrutador sin IA. Solo usuarios con sesión iniciada usan Claude.
- **Registro automático**: cuando GitHub avisa que se unió un PR a la rama principal de un repositorio,
  `/api/v1/github-webhook` lo resume con Haiku y lo anota en la bitácora (`system_audit_logs`) del proyecto
  que corresponde, enlazando las historias, interfaces, modelos y flujos que toca. Si falta documentar algo
  nuevo, deja una sugerencia en el buzón del proyecto. Sin clave o pasado el tope, el PR se anota igual,
  con su título y archivos, sin IA.
- **Formalia y Archify siguen con Gemini**: son públicos y no deben gastar la cuenta de Anthropic.

## Variables de entorno (Vercel, solo servidor)

| Variable | Para qué | Por defecto |
|---|---|---|
| `ANTHROPIC_API_KEY` | Clave de Anthropic. Nunca con prefijo `VITE_`. | sin clave = no se usa Claude |
| `ANTHROPIC_MODEL` | Modelo de Claude | `claude-haiku-5-5` |
| `ANTHROPIC_EFFORT` | Esfuerzo (`low`, `medium`, `high`) | `low` |
| `PATHRIMONIO_AI_PROVIDER` | `gemini` vuelve a poner Gemini primero | Claude primero |
| `ANTHROPIC_DAILY_CALL_LIMIT` | Tope de llamadas a Claude por día (hora de Lima), chat y registro juntos. `0` lo apaga. | `300` |
| `PATHCOM_ANTHROPIC_GUESTS` | `1` deja que visitantes sin sesión usen Claude | no |
| `GITHUB_WEBHOOK_SECRET` | Secreto con el que GitHub firma el webhook | sin secreto = el webhook responde 503 |
| `PR_LOG_DAILY_LIMIT` | Tope de PR resumidos con IA por día | `40` |
| `GITHUB_TOKEN` | Token de solo lectura para ver los archivos de PR de repos privados | sin token = solo repos públicos |
| `PATHRIMONIO_REPO_PROJECTS` | Mapa JSON `{"org/repo": "id-del-proyecto"}` para repos cuyo nombre no coincide con el proyecto | se busca por id o carpeta raíz |

`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya existen y el registro automático las necesita.

## Webhook de GitHub

En la organización: Settings → Webhooks → Add webhook.

- Payload URL: `https://www.pathrimonio.site/api/v1/github-webhook` (con `www`: GitHub no sigue redirecciones)
- Content type: `application/json`
- Secret: el mismo valor de `GITHUB_WEBHOOK_SECRET`
- Eventos: solo **Pull requests**

Un reenvío del mismo PR no duplica la entrada: el id es `AUD-GH-<org>-<repo>-<número>`.

## Costo estimado

Haiku 5.5 cuesta US$ 0.10 por millón de tokens de entrada y US$ 0.50 por millón de salida. Un PR resumido
usa unos 5 000 a 15 000 tokens de entrada y 300 de salida: menos de US$ 0.002. El costo de cada registro
queda en `metadata.ai_cost_usd` y el uso diario en el panel de consumo de API.

## FORMALIA y Archify con sesión iniciada

- Todas las rutas de FORMALIA (`/api/v1/formalia/*` y `/api/v1/workspaces/*`) piden sesión iniciada. La cuenta sale del token de Supabase; ya no se acepta `user_id` ni `user_email` enviados por el navegador. Un lienzo solo lo abre su dueño o el equipo del portal.
- El chat de FORMALIA responde con Claude Haiku cuando hay `ANTHROPIC_API_KEY`, la persona inició sesión y no se pasó `ANTHROPIC_DAILY_CALL_LIMIT` (el mismo tope que PATHcom). Si no, sigue con Gemini y luego con el motor local. `FORMALIA_ANTHROPIC=0` la deja en Gemini; `PATHRIMONIO_AI_PROVIDER=gemini` pone Gemini primero en todo.
- Los planos web de FORMALIA (historias y maquetas) siguen con Gemini.
- Los diagramas de Archify ya no están en `public/`: viven en `private/archify` y se piden a `GET /api/v1/pathcom/archify` con sesión. Solo los ve el dueño o un miembro del proyecto, o el equipo del portal.
- La migración `20261214000100_archify_private.sql` quita la lectura anónima de `project_architecture_artifacts` en Supabase.
- El análisis con IA de Archify sigue usando la clave que cada persona escribe en su navegador; no gasta claves del servidor.
