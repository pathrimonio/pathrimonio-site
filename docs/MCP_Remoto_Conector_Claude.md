# MCP remoto de PATHrimonio como conector de Claude

El MCP `pathrimonio-files` también corre como servidor remoto en `https://www.pathrimonio.site/api/mcp`. Así Claude (web, escritorio, móvil y Cowork) lo usa como **conector personalizado** sin que la PC con el MCP local esté prendida y sin compartir contraseñas: cada persona autoriza el acceso una sola vez con su cuenta del portal.

## Cómo funciona

- **Transporte:** Streamable HTTP del SDK de MCP, sin estado. Cada `POST` crea un servidor MCP nuevo con las mismas herramientas que el MCP local (`mcp/pathrimonio-mcp-server.mjs` las registra en `mcp/toolRegistry.mjs` y ambos modos las comparten).
- **Autorización:** OAuth 2.1 con el **servidor OAuth de Supabase Auth**, el mismo login del portal. El MCP es solo el *resource server*: publica sus metadatos (RFC 9728) en `/api/mcp?resource_metadata=1` (también en `/.well-known/oauth-protected-resource/api/mcp`), responde `401` con `WWW-Authenticate` y valida cada token con Supabase Auth.
- **Permisos:** las herramientas usan un cliente de Supabase con la llave anon y el token de la persona, así que RLS ve a esa persona y nunca a `service_role`. Además el servidor aplica los roles del portal:
  - Administrador y Colaborador: todas las herramientas en todos los proyectos.
  - Otros roles: solo proyectos propios o donde son miembros; escriben solo como propietario o editor. `list_projects` muestra solo esos proyectos.
  - Invitados y cuentas sin perfil en `portal_users`: sin acceso.
- **Bitácora:** si una herramienta acepta `agent_name` y no se envía, el cambio queda a nombre del correo de quien autorizó el conector.
- **No disponibles en remoto** (leen el disco o un navegador de la PC local): `sync_modified_file`, `sync_directory_from_disk`, `upload_interface_image`, `capture_interface_screenshot` y `register_repository`. También se rechazan argumentos con rutas locales (`local_file_path`, `html_file_path`, `repo_root`, `file_path`, `directory_path`). Para eso sigue el MCP local.

## 1. Supabase: activar el servidor OAuth

1. **Authentication → URL Configuration:** el *Site URL* debe ser `https://www.pathrimonio.site`.
2. **Authentication → OAuth Server:** activa el servidor OAuth 2.1 y pon como *Authorization path* `/oauth/consent`. Esa página ya existe en el sitio (`src/components/oauth/OAuthConsentPage.jsx`): pide iniciar sesión con la cuenta del portal y muestra *Autorizar* o *Rechazar*.
3. **Authentication → OAuth Apps → Add a new client:**
   - Nombre: `Claude`
   - Tipo: **Public** (sin secreto)
   - Redirect URI: `https://claude.ai/api/mcp/auth_callback`
   - Guarda el **Client ID** que muestra Supabase.

Alternativa: activar el registro dinámico de clientes en la misma pantalla. Claude se registraría solo y no habría que copiar el Client ID, pero cualquiera podría registrar clientes (igual necesitarían iniciar sesión y autorizar). La opción recomendada es el cliente manual.

## 2. Vercel: variables de entorno

El MCP remoto reutiliza las variables que el sitio ya tiene: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (o `SUPABASE_URL` y `SUPABASE_ANON_KEY`). No usa `SUPABASE_SERVICE_ROLE_KEY`.

| Variable | Obligatoria | Valor |
| --- | --- | --- |
| `PATHRIMONIO_MCP_ALLOWED_CLIENT_IDS` | Recomendada | Client ID del paso 1.3. Solo se aceptan tokens emitidos para ese cliente (varios separados por coma). |
| `PATHRIMONIO_MCP_RESOURCE_URL` | No | URL pública del MCP. Por defecto `https://www.pathrimonio.site/api/mcp`. Debe ser idéntica a la que se pega en Claude. |
| `PATHRIMONIO_MCP_SCOPES` | No | Scopes que se piden a Supabase. Por defecto `email`. |

No hace falta ninguna migración: las tablas, RLS y la función `is_portal_staff()` ya existen.

## 3. Desplegar y comprobar

Al unir el PR a `master`, Vercel despliega `api/mcp.js`. La función importa la carpeta `mcp/`, así que `.vercelignore` no debe excluirla. Para no pasar el límite de 12 funciones del plan Hobby, `robots.txt` y `sitemap.xml` comparten ahora la función `api/seo.js`.

Comprobaciones rápidas:

```bash
# Debe responder 401 con WWW-Authenticate: Bearer resource_metadata="…"
curl -i -X POST https://www.pathrimonio.site/api/mcp

# Debe devolver resource = https://www.pathrimonio.site/api/mcp y el servidor de Supabase
curl https://www.pathrimonio.site/api/mcp?resource_metadata=1
```

Usa siempre `www.pathrimonio.site`: el dominio sin `www` redirige y Claude exige que la URL coincida exactamente.

## 4. Agregarlo en Claude

1. En Claude, abre **Settings → Connectors** (o **Customize → Connectors**) y elige **Add custom connector**.
2. Nombre: `PATHrimonio`. URL: `https://www.pathrimonio.site/api/mcp`.
3. En **Advanced settings**, pega el Client ID del paso 1.3 en *OAuth Client ID* y deja el secreto vacío.
4. Pulsa **Connect**: se abre la página de consentimiento de PATHrimonio. Inicia sesión con tu cuenta del portal y pulsa **Autorizar**.

Desde entonces Claude usa el conector en cualquier conversación. El token dura una hora y Claude lo renueva solo con el refresh token que entrega Supabase. Para revocar el acceso, desconecta el conector en Claude o borra la autorización en Supabase.

Claude Code usa otra redirección (`http://localhost:<puerto>/callback`, con puerto variable). Como Supabase exige coincidencia exacta, para Claude Code hace falta el registro dinámico de clientes; si no, sigue usando el MCP local.

## Archivos

- `api/mcp.js`: función de Vercel.
- `mcp/remote/httpHandler.mjs`: 401, metadatos, validación del token y transporte HTTP.
- `mcp/remote/remoteActor.mjs`: identidad y rol del portal a partir del token.
- `mcp/remote/toolPolicy.mjs`: qué herramientas y proyectos puede usar cada rol.
- `mcp/remote/remoteServer.mjs`: arma el servidor MCP por petición.
- `mcp/requestContext.mjs`: entrega a las herramientas el cliente de Supabase de la petición.
- `tests/mcpRemote.test.mjs`: pruebas con Supabase y SDK falsos.
