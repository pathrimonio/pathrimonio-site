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

Las pantallas y la conexión con GitHub llegan en las fases siguientes del plan `PLAN-MY5V3L46K3`. Código: `src/lib/verification/`.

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
- Agrupación por plan: `groupTasksByPlan` en `src/lib/plans/planView.js`. Ordena por fase lo que se ve; no cambia el orden en que los agentes toman la cola
- Cierre por MCP: `mcp/workQueues.mjs` (`completeAgentTask`)
- Datos: sin tablas ni columnas nuevas. Las puertas se guardan en `agent_tasks.context_refs`; la evidencia y las revisiones, en `agent_tasks.result_details`.
