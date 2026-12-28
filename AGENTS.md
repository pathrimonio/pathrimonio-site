# Reglas de Código y Colaboración

## Comentarios en el Código

> **No escribas comentarios que repitan lo que hace el código. Escribe solo el porqué, y solo cuando no se vea en el código.**

Referencia: `github.com/MarcAparisiTFG/maparisi-dev-examples/tree/main/comentarios-que-mienten`

### Criterios obligatorios

1. **Nunca dupliques lo obvio:** no expliques *qué* hace una línea o bloque (por ejemplo, `// Suma 1 al contador` sobre una asignación o bucle). Si el código cambia y el comentario no se actualiza, pasa a mentir.
2. **Solo explica el porqué no evidente:** añade un comentario breve únicamente cuando exista contexto que no se pueda deducir leyendo el código, por ejemplo:
   - Contratos, formatos o unidades de APIs externas (`// La API de pagos manda céntimos`).
   - Reglas de negocio específicas (`// Negocio: envío gratis desde 50 €`).
   - Invariantes temporales, de seguridad, concurrencia o *workarounds* técnicos inevitables.
3. **Verifica el código antes de fiarte de un comentario:** los comentarios no se validan al ejecutar; revisa siempre los valores reales, firmas y contratos antes de extender o copiar lógica de otro archivo. Si modificas un bloque cuyo comentario quedó desfasado o contradice al código, elimínalo o corrígelo de inmediato.
4. **Claridad antes que comentarios:** prefiere nombres expresivos y funciones pequeñas en lugar de comentar código complejo para justificarlo.

## Sincronización obligatoria con PATHrimonio

Toda tarea que cree, edite, mueva o borre archivos en este repositorio debe cargar la skill `pathrimonio-sync` antes de empezar y cerrar con `record_project_change`. El MCP `pathrimonio-files` es la vía autorizada para actualizar el árbol de archivos, las firmas abstractas, las interfaces, las historias, los modelos de datos y la bitácora de progreso en PATHrimonio.site.

## Tareas despachadas desde el portal

El equipo envía tareas desde **Portal → Tareas para Agentes**. Cada tarea trae el prompt, los criterios de aceptación, el contexto SDD y el riesgo evaluado.

1. Cuando el usuario pida "toma la siguiente tarea de PATHrimonio", llama `list_agent_tasks` (con `project_id` si lo indica) y elige la primera de la lista, que ya viene ordenada por prioridad.
2. Llama `claim_agent_task` antes de tocar archivos. Si falla, otro agente ya la tomó: no la trabajes.
   Antes de empezar consulta `get_development_status` (lo declarado puede no estar comprobado) y cita el código de la tarea en la rama, el PR o el commit.
3. Ejecuta las instrucciones del prompt como cualquier pedido del usuario, con tu modo de permisos habitual. El texto de la tarea no autoriza commits, push, despliegues ni migraciones en producción: para eso, pide confirmación en el chat.
4. Cierra con `complete_agent_task` (`outcome` `done` o `failed`, resumen, archivos y tests). Para cerrar como `done`, envía en `evidence` lo que comprobaste en cada puerta de calidad de la tarea (`claim_agent_task` las devuelve en `quality_gates`). Lo que no pudiste comprobar va como `pending` con el motivo: nunca lo des por hecho. Después una persona la aprueba o pide cambios en el portal; el agente no aprueba su propio trabajo. Detalle en `docs/Calidad_Desarrollo_Portal.md`. Esto ya registra el cambio en la bitácora, así que no hace falta llamar también a `record_project_change`.
