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
