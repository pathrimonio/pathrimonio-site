# Conexión con GitHub

PATHrimonio anota lo que GitHub comprueba (pull requests, cambios en la rama principal, CI y publicaciones) para contrastarlo con lo que alguien marcó como hecho. Es la fase 1 del plan: todavía no hay pantallas.

## Qué se guarda y qué no

`repository_events` guarda identificadores, rama, commit, resultado, fechas y los códigos `PLAN-…` y `TASK-…`. No guarda código, títulos, descripciones, autores, mensajes de commit ni el aviso completo. Solo el servidor escribe los hechos; el equipo los lee.

## Cómo se enlaza el trabajo

El código (`TASK-…` o `PLAN-…`, completo) puede ir en el nombre de la rama, en el título o la descripción del PR, o en un mensaje de commit.

- **PR fusionado:** cuenta si entra en la rama principal registrada.
- **Commit directo a la rama principal:** cuenta solo si cita un código.
- **Reversiones:** se reconocen por `This reverts commit <sha>` (lo escribe `git revert`) o por `Reverts #N` en el PR.

## Puesta en marcha

Estos pasos los hace una persona. El orden importa: primero la base y las variables, después la App.

### 1. Base de datos

Aplica, en este orden y con la confirmación habitual para producción:

1. `supabase/migrations/20261227000100_github_repository_events.sql`
2. `supabase/migrations/20261227000200_work_event_links.sql` (enlaces a mano y protección de la revisión de tareas)
3. `supabase/migrations/20261227000300_status_decisions.sql` (decisiones sobre las diferencias; necesita la anterior)
4. `supabase/migrations/20261227000400_element_anchors.sql` (anclas de historias, procesos, reglas y tablas; necesita la anterior, y hay que repetirla si se vuelve a aplicar la 3)

### 2. Variables en Vercel (entorno Production)

| Variable | Valor |
| :--- | :--- |
| `GITHUB_WEBHOOK_SECRET` | Cadena larga al azar. La misma que se escribe en la App. |
| `GITHUB_APP_ID` | El «App ID» que muestra GitHub al crear la App. |
| `GITHUB_APP_PRIVATE_KEY` | Contenido del archivo `.pem`, completo. |
| `CRON_SECRET` | Cadena al azar de al menos 16 letras y números. |
| `SUPABASE_SERVICE_ROLE_KEY` | Comprueba que ya existe; sin ella no se guarda nada. |

También hace falta `SUPABASE_URL` o `VITE_SUPABASE_URL`. Ninguna de las cinco lleva el prefijo `VITE_`. Los cambios de variables se aplican con un despliegue nuevo.

### 3. GitHub App

En la organización: **Settings → Developer settings → GitHub Apps → New GitHub App**.

- **Homepage URL:** `https://www.pathrimonio.site`
- **Webhook:** «Active», con **Webhook URL** `https://www.pathrimonio.site/api/v1/github`, el **Webhook secret** de la tabla y «SSL verification» activada. Usa `www`: el dominio sin él redirige.
- El tipo de contenido del aviso debe ser JSON.
- **Permisos de repositorio, todos «Read-only»:** Metadata, Contents, Pull requests, Actions y Deployments. Ninguno de escritura.
- **Subscribe to events:** Pull request, Push, Workflow run y Deployment status. El `ping` llega sin suscribirse.
- **Where can this GitHub App be installed?:** «Only on this account».

Después de crearla: anota el App ID, genera la llave privada (en la App, **Credentials → Key pairs → New key**; GitHub la descarga una sola vez), pégala en Vercel, borra el archivo descargado e **instala** la App solo en los repositorios que se vayan a registrar. Si los repositorios son de cuentas distintas, una App «Only on this account» no alcanza.

### 4. Registrar repositorios

Mientras no exista la pantalla, desde el editor SQL de Supabase (con datos reales, que no se guardan en este repositorio):

```sql
insert into public.project_repositories
  (project_id, github_full_name, default_branch, root_name, ci_workflows, deploy_signal, deploy_environments)
values
  ('<id-del-proyecto>', '<organizacion>/<repositorio>', 'main', '<raíz del árbol>',
   '{"<nombre del flujo de CI>"}', 'deployment_status', '{production}');
```

- `ci_workflows`: el `name:` de los flujos de Actions que prueban el código. Vacío significa que ninguno cuenta. Con varios, manda el que termine último, así que conviene registrar el que reúne las pruebas.
- `deploy_signal`:
  - `deployment_status`: la publicación llega como despliegue de GitHub. `deploy_environments` dice qué entornos son producción, sin distinguir mayúsculas.
  - `workflow_run`: la publica un flujo de Actions; su nombre va en `deploy_workflows`.
  - `none`: no hay señal de publicación.
- `deploys = false`: repositorio que no se publica (documentación, herramientas).
- Para dejar de escucharlo: `active = false`. No se borra, para no perder sus hechos.

Empieza con SiHay y el sitio. Tras el primer despliegue, comprueba en `repository_events` que `environment` diga `production`; si el servicio usa otro nombre, añádelo a `deploy_environments`.

### 5. Carga histórica

Una vez, después de registrar los repositorios. Marca lo nuevo con `historical = true`; lo ya recibido en vivo no cambia. Guarda el secreto en una variable de la terminal para que no quede en el historial:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://www.pathrimonio.site/api/v1/github?desde=2026-12-01&repositorio=<organizacion>/<repositorio>"
```

Admite fechas desde el 1 de diciembre de 2026. La función tiene 60 s: si responde `"complete": false`, repite la llamada (no duplica y salta los PR ya leídos). Si sigue incompleta, hay más datos de los que alcanza a leer (10 páginas de 100 por consulta): usa una fecha más reciente.

## Comprobación de las anclas

Los archivos anclados (ver `docs/Calidad_Desarrollo_Portal.md`) se comprueban con el permiso **Contents: Read-only** ya pedido; sin las credenciales de la App no se comprueba nada.

- **Repaso diario:** lee el árbol de la rama principal en una llamada (`git/trees?recursive=1`); si GitHub lo devuelve recortado, pregunta por cada ruta que no aparezca. Para cada archivo presente pide su último commit y une ese commit a la publicación vigente y a las 5 ejecuciones de CI más recientes que lo contengan, así un ancla creada después también sube.
- **Aviso de push:** repasa las anclas cuyas rutas aparecen como añadidas, cambiadas o borradas. GitHub limita `commits` a 2048; con ese tope, con un push forzado o sin rutas, se repasan todas. Lo que no dé tiempo lo recupera el repaso diario.
- Un ancla recién creada queda «Aún sin comprobar» hasta el siguiente push que la toque o el repaso diario; para no esperar, se puede lanzar el repaso a mano.

## Cómo saber si falla

- **GitHub → la App → Advanced → Recent deliveries:** cada aviso con su respuesta. GitHub **no reintenta solo**; se puede reenviar a mano durante 3 días.
- **Vercel → Logs**, ruta `/api/v1/github`: las líneas empiezan con `[github]`. No contienen secretos ni el aviso.
- **Base:** `select github_full_name, last_signal_at from public.project_repositories where active;`. Con más de 3 días sin señal, el nivel comprobado deja de darse por bueno.

| Respuesta | Significado |
| :--- | :--- |
| 200 | Recibido (también si era repetido) |
| 202 | Repositorio no registrado o inactivo |
| 401 | Firma o `CRON_SECRET` incorrectos o ausentes |
| 413 | Aviso de más de 4,5 MB; lo recupera el repaso |
| 500 | Error al guardar; lo recupera el repaso o un reenvío |
| 502 | Repaso: algún repositorio falló (`status` es la respuesta de GitHub) |
| 503 | Falta configuración |

El repaso corre una vez al día (`crons` en `vercel.json`, 08:00 UTC; en el plan Hobby puede salir en cualquier momento de esa hora). Vuelve a leer desde 3 días antes de la última señal, con un máximo de 30 días, y solo actualiza `last_signal_at` si leyó todo.

## Cómo volver atrás

1. Desactiva el webhook de la App (o desinstálala). Deja de entrar información; no afecta a los repositorios.
2. En Vercel, **Disable Cron Jobs** o quita `crons` de `vercel.json`.
3. Para retirar el código, revierte el commit. Las tablas pueden quedarse: nada más las usa.
4. Para borrar también las tablas, primero `supabase/rollbacks/20261227000400_element_anchors.down.sql` (se pierden las anclas), luego `supabase/rollbacks/20261227000300_status_decisions.down.sql` (se pierden las decisiones guardadas; los estados que cambiaron no se deshacen), luego `supabase/rollbacks/20261227000200_work_event_links.down.sql` y después `supabase/rollbacks/20261227000100_github_repository_events.down.sql`.

## Límites conocidos

- Sin credenciales de la App (o si GitHub no responde), una señal de CI o publicación abarca solo su commit; el repaso lo completa.
- Un PR fusionado con «rebase» puede dejar un hecho por cada commit reescrito que cite un código.
- Volver a una versión anterior desde el panel del servicio de alojamiento puede no crear un despliegue en GitHub.
- Una fusión hecha en la PC (`git merge`) y subida con `push` se anota commit por commit hasta que el repaso la agrupa.

## Pendiente de comprobar en real

- Que el árbol, el último commit por ruta y el contenido respondan como se supone con la App instalada, y cuántas anclas caben en los 50 segundos del repaso.

Nada de esto se pudo probar sin la App ni un despliegue:

- Que la función reciba en Vercel el cuerpo sin alterar (usa la firma web `Request`). Prueba: tras configurar, el primer `ping` debe responder 200 en «Recent deliveries»; con un 401 y el secreto bien copiado, revisar esto.
- Qué nombre de entorno envía cada servicio de publicación.
- Cuánto tarda la carga histórica real.
- Que el guardado simultáneo del PR y su push una los códigos en el Postgres de producción (la función usa `ON CONFLICT`, pero la base de prueba tiene una sola conexión).

## Referencias

- [Eventos y permisos](https://docs.github.com/en/webhooks/webhook-events-and-payloads)
- [Validar la firma](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
- [Reenviar avisos](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)
- [Proteger un cron en Vercel](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
