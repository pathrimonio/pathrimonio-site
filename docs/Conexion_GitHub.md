# Conexión con GitHub

PATHrimonio anota lo que GitHub comprueba (pull requests, cambios en la rama principal, CI y publicaciones) para contrastarlo con lo que alguien marcó como hecho. Se ve en el portal, en **Diferencias** (resumen «Estado del desarrollo», diferencias y repositorios), y los agentes lo consultan con `get_development_status`. Cómo se calcula: `docs/Calidad_Desarrollo_Portal.md`.

## Qué se guarda y qué no

`repository_events` guarda identificadores, rama, commit, resultado, fechas y los códigos `PLAN-…` y `TASK-…`. No guarda código, títulos, descripciones, autores, mensajes de commit ni el aviso completo. Solo el servidor escribe los hechos; el equipo los lee.

## Cómo se enlaza el trabajo

El código (`TASK-…` o `PLAN-…`, completo) puede ir en el nombre de la rama, en el título o la descripción del PR, o en un mensaje de commit.

- **PR fusionado:** cuenta si entra en la rama principal registrada.
- **Commit directo a la rama principal:** cuenta solo si cita un código.
- **Reversiones:** se reconocen por `This reverts commit <sha>` (lo escribe `git revert`) o por `Reverts #N` en el PR.

## Puesta en marcha

Estos pasos los hace una persona, en este orden: base de datos, variables, App, código, repositorios, carga histórica y prueba.

### 1. Base de datos

En el editor SQL de Supabase, con la confirmación habitual para producción, en este orden (antes deben estar las de tareas y planes, `20261206000100` y `20261224001000`, y las que les siguen):

| # | Archivo en `supabase/migrations/` | Para qué |
| :--- | :--- | :--- |
| 1 | `20261227000100_github_repository_events.sql` | Repositorios y hechos de GitHub |
| 2 | `20261227000200_work_event_links.sql` | Enlaces a mano y protección de la revisión de tareas |
| 3 | `20261227000300_status_decisions.sql` | Decisiones sobre las diferencias |
| 4 | `20261227000400_element_anchors.sql` | Anclas de historias, procesos, reglas y tablas. Repetirla si se vuelve a aplicar la 3 |
| 5 | `20261227000500_agent_justifications.sql` | Los agentes ven qué diferencias ya están justificadas (sin el motivo ni quién) |

Sin la 2 a la 5 el portal funciona y avisa de qué falta.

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

### 4. Desplegar

Despliega el código con las variables ya puestas. El primer `ping` de la App debe responder 200 en **Advanced → Recent deliveries**.

### 5. Registrar repositorios

Portal → **Diferencias** → abajo, **Repositorios** → **Registrar repositorio**. Solo un administrador ve el botón. No se borran: se desactivan, para no perder sus hechos.

| Campo | Qué escribir |
| :--- | :--- |
| Repositorio | `organizacion/nombre` |
| Rama principal | La rama donde se fusiona lo que cuenta |
| Raíz en el portal | Opcional: nombre de la raíz del árbol de archivos |
| Flujos de CI | El `name:` de cada flujo que prueba el código, uno por línea. Vacío: nada cuenta como probado. Con varios manda el que termine último, así que conviene el que reúne las pruebas |
| Se publica en producción | Desmárcalo para documentación o herramientas |
| Cómo se reconoce la publicación | **GitHub Deployments** (indica los entornos de producción, sin distinguir mayúsculas), **un flujo de Actions** (indica su nombre) o **no se puede reconocer** |

Haz la carga histórica justo después de registrar: un repositorio activo sin señales deja todo su proyecto como «no se puede comprobar».

Empieza por uno o dos repositorios. Tras el primer despliegue, comprueba en `repository_events` que `environment` coincida con los entornos escritos.

### 6. Carga histórica

Una vez, después de registrar los repositorios. Marca lo nuevo con `historical = true`; lo ya recibido en vivo no cambia. Guarda el secreto en una variable de la terminal para que no quede en el historial:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://www.pathrimonio.site/api/v1/github?desde=2026-12-01&repositorio=<organizacion>/<repositorio>"
```

Admite fechas desde el 1 de diciembre de 2026. La función tiene 60 s: si responde `"complete": false`, repite la llamada (no duplica y salta los PR ya leídos). Si sigue incompleta, hay más datos de los que alcanza a leer (10 páginas de 100 por consulta): usa una fecha más reciente.

### 7. Comprobar con un PR real

1. Elige una tarea en curso y abre un PR pequeño con su código `TASK-…` en el título.
2. En **Diferencias**, el repositorio muestra una última señal reciente.
3. Fusiona. La tarea sube a «En el código» y aparece como diferencia «en el código, pero sigue abierta».
4. Con CI en verde y el despliegue terminado, sube a «Probado» y luego a «Publicado».
5. Compara número de PR, commit y fecha del portal con los de GitHub.
6. Pide a un agente `get_development_status` del proyecto: las cifras deben ser las del resumen.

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
4. Para borrar también lo de la base, en orden inverso, los archivos de `supabase/rollbacks/` del 5 al 1. El 5 no pierde datos; el 4 pierde las anclas; el 3, las decisiones guardadas (los estados que cambiaron no se deshacen); el 2 los enlaces a mano y el 1 los repositorios y hechos.

## Límites conocidos

- Sin credenciales de la App (o si GitHub no responde), una señal de CI o publicación abarca solo su commit; el repaso lo completa.
- Un PR fusionado con «rebase» puede dejar un hecho por cada commit reescrito que cite un código.
- Volver a una versión anterior desde el panel del servicio de alojamiento puede no crear un despliegue en GitHub.
- Una fusión hecha en la PC (`git merge`) y subida con `push` se anota commit por commit hasta que el repaso la agrupa.

## Pendiente de comprobar en real

Nada de esto se pudo probar sin la App ni un despliegue:

- Que la función reciba en Vercel el cuerpo sin alterar (usa la firma web `Request`). Si el `ping` responde 401 con el secreto bien copiado, revisar esto.
- Qué nombre de entorno envía cada servicio de publicación.
- Que el árbol, el último commit por ruta y el contenido respondan como se supone, y cuántas anclas caben en los 50 segundos del repaso.
- Cuánto tarda la carga histórica real.
- Que el guardado simultáneo del PR y su push una los códigos en el Postgres de producción (la función usa `ON CONFLICT`, pero la base de prueba tiene una sola conexión).

## Referencias

- [Eventos y permisos](https://docs.github.com/en/webhooks/webhook-events-and-payloads)
- [Validar la firma](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)
- [Reenviar avisos](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)
- [Proteger un cron en Vercel](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
