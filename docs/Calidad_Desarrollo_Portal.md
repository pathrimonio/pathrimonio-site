# Calidad de software en el portal

**Misión del portal:** ser la herramienta práctica con la que el equipo técnico de PATHrimonio desarrolla software, desde el problema real de un negocio hasta una solución que funciona en producción.

Con IA, escribir código es rápido. Lo lento es comprobarlo, desplegarlo y mantenerlo. Por eso el control de calidad vive en **Tareas para Agentes**, por donde ya pasa el trabajo.

## El flujo

1. **Plantear.** Quien crea la tarea describe el problema real y para quién es, las instrucciones y al menos un criterio de aceptación.
2. **Definir las puertas.** El portal propone qué hay que comprobar según el texto, el contexto SDD y el riesgo. La persona puede ajustarlo.
3. **Construir.** El agente toma la tarea con `claim_agent_task` y recibe las puertas junto con el prompt.
4. **Entregar evidencia.** `complete_agent_task` rechaza el cierre como `done` si falta evidencia de alguna puerta. Lo que no se pudo comprobar se declara `pending`, con el motivo.
5. **Revisar.** La tarea queda **Por revisar**. Una persona la aprueba o pide cambios; con cambios vuelve a la cola y su nota queda en el prompt.

## Las puertas

| Puerta | Cuándo se pide | Quién la responde |
| :--- | :--- | :--- |
| Criterios de aceptación | Siempre | Agente |
| Pruebas | Siempre | Agente |
| Decisión técnica: por qué así y qué se descartó | Siempre | Agente |
| Base de datos | Tablas, migraciones o RLS | Agente |
| Seguridad y privacidad | Permisos, acceso o datos personales | Agente |
| Integraciones | API, webhook, ERP, CRM | Agente |
| Evaluación de IA (EVALs) | IA, RAG, prompts o Pathcom | Agente |
| Operación en producción | Despliegues o riesgo alto | Agente |
| Validación con un usuario real | Pantallas y formularios | Persona, al revisar |

Para aprobar con puertas pendientes hay que escribir cómo se comprobaron. Las tareas creadas antes de este cambio no tienen puertas y se cierran como antes, pero también pasan por revisión.

## Declarado y comprobado

Un estado del portal dice lo que alguien declaró. El nivel comprobado dice hasta dónde lo demuestran los hechos. Se calculan por separado y el estado guardado nunca se modifica.

**Lo declarado** se traduce a pendiente, en curso, hecho o descartado. Aprobar un diseño no es programarlo: lo aprobado cuenta como pendiente y se marca aparte. Una regla vigente cuenta como hecha. Un texto que no se reconoce queda «Sin clasificar».

**Lo comprobado** sube con cada hecho:

| Nivel | Qué lo demuestra |
| :--- | :--- |
| Sin prueba | No hay un cambio fusionado y enlazado |
| En el código | Está en la rama principal |
| Probado | Pasaron las pruebas automáticas |
| Publicado | Está en la versión que hay ahora en producción |
| Confirmado | Una persona comprobó que cumple, después del último cambio |

- La fusión, las pruebas y la publicación solo valen si vienen de GitHub, y la confirmación, de una persona. Lo que informa un agente no cuenta.
- Con las pruebas fallando no pasa de «En el código», aunque esté publicado.
- Si hay varios cambios, manda el menos comprobado. Revertir uno o volver a una versión anterior baja el nivel.
- Tras tres días sin señales del repositorio vuelve a «Sin prueba» y recuerda el último nivel conocido.

### En las tareas y los planes

Tareas para Agentes y Planes muestran, para el equipo, dos etiquetas: «Declarado» y «Comprobado», con el motivo y los enlaces (solo `https`) al PR, la ejecución o la publicación.

- **Tarea:** cuentan los cambios que citan su código, los enlazados a mano y las pruebas y publicaciones de esos repositorios. Un PR que cita solo el plan se avisa en la tarea, pero no sube su nivel.
- **Plan:** manda su tarea menos comprobada, sin contar las canceladas. Sin tareas, cuentan los cambios que citan el código del plan.
- **Confirmado:** sale de la aprobación de la tarea en la revisión, hecha después del último cambio.
- **Entregada sin subir:** tarea completada, con archivos declarados, repositorio registrado con señal reciente y ningún cambio que la cite. Puede haberse subido sin citar el código: para eso está el enlace a mano. Sin alguna de esas condiciones dice «Sin prueba» con el motivo.
- **Sin datos:** si las tablas no existen dice «La conexión con GitHub aún no está activa»; un fallo de red se dice como tal. En ambos casos no se muestra ningún nivel.

### Enlace a mano

Una persona del equipo une un cambio ya fusionado (por número de PR o commit) a una tarea, desde su detalle. No crea hechos ni cambia `repository_events`. La base exige que sea del mismo proyecto, fija quién y cuándo, y al quitarlo conserva el rastro (`work_event_links`).

La base rechaza el enlace, y también la escritura de una revisión de tarea, si la sesión usa la llave de servicio o un token de cliente OAuth (`client_id`), que es como entran los agentes por el conector remoto. El MCP no tiene herramienta para enlazar.

### Al cerrar una tarea por MCP

`complete_agent_task` admite `branch`, `commit` y `pull_request`. Se muestran como «El agente dice» y no entran en el cálculo.

### Límites conocidos

- Si una tarea tiene cambios en varios repositorios y solo alguno publica, se exige publicación a todos.
- De las pruebas se leen como mucho 1000 ejecuciones recientes por repositorio; un cambio más antiguo puede quedar en «En el código».

## Diferencias

La vista «Diferencias» del portal (solo equipo) muestra cada choque entre lo declarado y lo comprobado, con sus pruebas en GitHub. Las diferencias se calculan cada vez (`src/lib/verification/differences.js`); lo único que se guarda es la decisión.

| Diferencia | Cuándo aparece |
| --- | --- |
| Fusionado y aún sin cerrar | Hay trabajo fusionado o publicado y la tarea sigue en cola o en curso. Un plan en curso solo se propone como terminado cuando está publicado, o fusionado si su repositorio no se publica |
| Entregada sin subir | Declarada hecha y ningún cambio la cita |
| Cambio revertido | Declarada hecha y su cambio se revirtió |
| Última CI fallida | Declarada hecha y la última CI falló |
| Descartado con cambios fusionados | Cancelada o fallida, pero con cambios fusionados |
| Por revisar | Hecha y comprobada sin revisión de una persona. Va aparte y no cuenta en el menú |
| PR sin plan | Cambio fusionado que no cita plan ni tarea, agrupado por repositorio; los de la carga histórica van marcados |

Sin conexión, sin repositorio registrado o sin señal en 3 días no hay diferencia: se dice que no se puede comprobar.

### Decidir

- **Aceptar:** lo declarado pasa a coincidir con lo comprobado.
- **Corregir:** la persona elige otro estado permitido.
- **Justificar:** el estado no cambia y la diferencia deja de avisar; exige un motivo de 10 caracteres o más. No sube el nivel comprobado. Vuelve a avisar si cambia la clase, el estado, el nivel o aparece un hecho nuevo, o si la tarea se entrega otra vez.
- **PR sin plan:** se enlaza a una tarea (enlace a mano) o se justifica.

Cada decisión queda en `status_decisions` (quién, cuándo, estado anterior y nuevo, nivel visto y hechos usados) y en la bitácora de auditoría. La tabla solo admite añadir, y solo mediante `resolve_status_difference`, que exige una sesión de persona del equipo y comprueba que el estado no haya cambiado desde que se mostró. El MCP no tiene herramienta para escribirla.

La función respeta las reglas de estados: desde aquí no se aprueba un plan y un plan terminado solo se puede justificar. Una tarea que pasa a hecha así no recibe evidencia de puertas de calidad: queda «por revisar», con el origen anotado en `result_details.closed_by_difference`.

La fila de la tarea y el plan enlazan a su diferencia.

## Anclas: historias, procesos, reglas y tablas

Un **ancla** dice qué archivo de un repositorio registrado implementa un elemento (y, si se quiere, qué función debe seguir apareciendo en él). Se ven y se editan en el detalle de la historia, de la tabla, del proceso y de cada regla, junto a las etiquetas «Declarado» y «Comprobado». Las reglas que ya guardan su origen como `ruta#función` lo ofrecen para rellenar el ancla. No se guarda contenido de archivos.

**Qué demuestra y qué no:** un ancla demuestra que el archivo existe, pasó las pruebas y está publicado; no que cumpla la historia o la regla.

- **Proponer y confirmar:** un agente propone por MCP (`propose_element_anchor`); se ve como «Propuesta, sin confirmar» y no cuenta. Solo cuenta cuando una persona del equipo la confirma en el portal. La base pone quién y cuándo. Una ancla no se edita: se quita (queda el rastro) y se crea otra.
- **Existencia:** la comprueba solo el servidor y la guarda en `anchor_checks`, que ninguna cuenta del portal puede escribir. Un fallo de la API de GitHub nunca la da por desaparecida: queda como «No se pudo comprobar». La ruta distingue mayúsculas, así que un renombrado cuenta como desaparecida.
- **Nivel:** cada archivo anclado y presente vale como un cambio fusionado con el último commit que lo tocó; las pruebas y publicaciones que contienen ese commit lo suben. Con varias anclas manda la menos comprobada. Una ausente, sin comprobar o comprobada hace más de 3 días deja el elemento «Sin prueba», con el motivo. Un ancla no da el nivel «Confirmado».
- **Migraciones:** una tabla anclada a su migración dice si consta aplicada. Solo se afirma cuando su nombre figura en el registro de migraciones de la base del portal; si no figura (otra base, o aplicada a mano) se dice que el archivo no lo prueba. No baja el nivel.
- **Sin ancla:** dice «Sin prueba». No entra como diferencia: la vista «Diferencias» resume por proyecto y tipo cuántos elementos declarados como hechos no tienen ancla y permite anclarlos ahí mismo.

Diferencias que salen de las anclas confirmadas:

| Diferencia | Cuándo aparece |
| --- | --- |
| Hecho, pero el archivo desapareció | Declarado hecho y un archivo (o su función) ya no está en la rama principal |
| Anclado, con la CI fallida | Declarado hecho y las pruebas de sus anclas fallan |
| Anclas publicadas y aún pendiente | Pendiente, en curso o aprobado, con todas sus anclas publicadas (o en la rama principal si el repositorio no se publica). Propone «Implementada» en historias y tablas y «Vigente» en reglas |

En los procesos solo se puede justificar o abrir «Procesos»: su estado cambia con propuestas de versión, que no se saltan. Una justificación deja de valer si cambia el commit, la presencia o la lista de anclas.

## Estado del desarrollo

El resumen de **Diferencias** y la herramienta `get_development_status` del MCP usan el mismo cálculo (`src/lib/verification/status.js`). Cada elemento no descartado cae en un solo grupo: publicado, en el código sin publicar, solo declarado hecho, hecho que no se puede comprobar, o pendiente. «Necesita una decisión» suma las diferencias abiertas y los cambios sin plan; las entregas por revisar se cuentan aparte.

La herramienta es de solo lectura, en el MCP remoto es del equipo, y no entrega nombres ni motivos. Las listas se recortan con aviso; los totales van completos.

## De dónde sale cada punto

| Idea de los videos | Cómo se aplica |
| :--- | :--- |
| Resolver problemas reales de un negocio | Campo «Problema real que resuelve» |
| Llevar a producción y operar es lo difícil | Puerta de operación |
| Fundamentos, arquitectura y el porqué de las decisiones | Puerta de decisión técnica |
| Revisar y probar siguen siendo clave | Puerta de pruebas y revisión de una persona |
| Diseñar bien la base de datos | Puerta de base de datos |
| Validar con usuarios reales | Puerta de usuario real |
| RAG, agentes y EVALs | Puerta de EVALs |
| Integraciones con ERP y CRM, seguridad y privacidad | Puertas de integraciones y de seguridad |
| Fábrica de software sin perder el control manual | El agente entrega y una persona aprueba |

Quedaron fuera los temas de carrera (sueldos, mercado laboral, viajes, portafolio) y los modelos locales, porque no cambian la calidad de lo que se entrega.

Fuentes: resúmenes de [Forward Deployed Engineer](https://www.youtube.com/watch?v=foTmvzJ5NKo) y del [directo de Nicolás Schurmann](https://www.youtube.com/watch?v=J4r5Y8Zav4Y).

## Dónde vive

- Reglas: `src/lib/agentTasks/qualityGates.js`
- Formulario y revisión: `src/components/portal/agentTasks/`
- Agrupación por plan: `groupTasksByPlan` en `src/lib/plans/planView.js`. La cola se toma por prioridad, antigüedad y, si empatan, número de fase
- Cierre por MCP: `mcp/workQueues.mjs` (`completeAgentTask`)
- Datos: las puertas se guardan en `agent_tasks.context_refs`; la evidencia, las revisiones y lo que el agente dice haber subido, en `agent_tasks.result_details`.
- Nivel comprobado: `src/lib/verification/` (cálculo y lectura) y `src/components/portal/verification/` (pantallas). Enlaces a mano: `supabase/migrations/20261227000200_work_event_links.sql`
- Diferencias: `src/components/portal/differences/`, `src/services/differenceService.js` y `supabase/migrations/20261227000300_status_decisions.sql`.
- Anclas: `src/lib/verification/elements.js`, `src/components/portal/verification/ElementAnchors.jsx`, `api/_lib/github/anchors.js` y `supabase/migrations/20261227000400_element_anchors.sql`.
