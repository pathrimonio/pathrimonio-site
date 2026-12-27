# Desarrollo con agentes y Claude Duet, registrado en PATHrimonio

**Estado:** aprobada; fase 0 en curso · **Fecha:** 24 de diciembre de 2026 · **Proyecto:** `pathrimonio-site`

## 1. Objetivo

Que todo el desarrollo hecho con agentes en los repositorios vinculados quede en PATHrimonio, desde la idea hasta producción, y que ningún plan empiece a programarse sin estar detallado y aprobado por una persona.

Se cumple cuando, para cualquier cambio en producción, el portal responde: qué problema resolvía, quién aprobó el plan, qué agente lo hizo, qué se comprobó, en qué pull request entró y cuándo se publicó.

## 2. Situación actual

Datos tomados el 24 de diciembre de 2026 de PATHrimonio, GitHub y los repositorios locales.

| Proyecto | PR fusionados en diciembre | Tareas creadas en el portal | Situación del registro |
| :--- | ---: | ---: | :--- |
| SiHay | 129 | 0 | Cierres detallados, pero escritos a mano por el agente |
| Crearticulo | 49 | 0 | 2 archivos y 0 firmas; el repositorio local no tiene `.pathrimonio.json` |
| Pathrimonio Site | 18 | 4 | 3 tareas siguen en cola desde el 8 de diciembre |
| Pathway (app y backend) | 0: se trabaja con commits directos | 0 | Dos repositorios de GitHub bajo una sola raíz |
| SMATAD | 0 | 0 | La ruta local documentada no existe en esta PC |

### Huecos encontrados

1. **Se programa sin plan.** 196 pull requests fusionados en el mes y solo 4 tareas creadas. No existe un registro de plan: la tarea nace ya lista para ejecutarse.
2. **El registro depende de que el agente se acuerde.** Ningún repositorio avisa a PATHrimonio de sus pull requests, resultados de CI o despliegues.
3. **Los datos de Git son texto libre.** El mismo dato aparece como `commit`, `merge`, `pr`, `git`, `branch` o `estado`, así que no se puede filtrar ni enlazar.
4. **El árbol refleja código sin fusionar.** El hook sincroniza cada edición sin guardar la rama. Una rama descartada deja sus archivos y firmas en el portal.
5. **Las sincronizaciones tapan los cierres.** 35 de los últimos 40 registros eran archivos sincronizados y 3 eran cierres de trabajo. La vista Actividad ya los ocultaba, pero después de aplicar el tope de filas, así que los cierres anteriores no llegaban a cargarse.
6. **El hook no reconoce el conector remoto.** Solo atiende `mcp__pathrimonio-files__*`. Si el cierre se registra por el conector de claude.ai, el aviso de pendientes sigue activo.
7. **Fuera de esta PC no se sincronizan archivos.** Las herramientas que leen el disco no existen en el conector remoto, por diseño.

## 3. Qué permite Claude Duet

Consultado el 24 de diciembre de 2026 en las páginas de Anthropic listadas al final.

| Tema | Lo que dicen las fuentes | Consecuencia para el diseño |
| :--- | :--- | :--- |
| Disponibilidad | Pro, Max, Ultra y Team; web, iOS, Android y Mac | No hay app de Windows documentada: en esta PC se usa desde la web |
| Conectores | Usa las apps conectadas en Claude. No aclaran si incluye conectores propios | **Hay que probarlo primero** con el conector de PATHrimonio |
| Claude Code | Puede iniciar sesiones y enviarles mensajes, con permiso | Sirve para coordinar; el código lo escribe Claude Code |
| Revisión en segundo plano | Cada pocas horas, más tareas programadas | No sirve como registro en tiempo real |
| Eventos de GitHub | No están documentados | El registro debe venir de GitHub, no de Duet |
| Aprobaciones | Pide permiso en acciones importantes; las rutinas no siempre preguntan | La aprobación del plan no puede depender de Duet |

**Conclusión:** Duet ayuda a preparar, coordinar y dar seguimiento. PATHrimonio guarda la verdad y GitHub aporta los hechos. Si Duet no admite el conector propio, el resto del diseño funciona igual con Claude o Claude Code.

## 4. Flujo propuesto

| Paso | Quién | Qué ocurre | Dónde queda |
| :--- | :--- | :--- | :--- |
| 1. Idea | Persona o Duet | Se describe el problema | Plan en `borrador` |
| 2. Detalle | Duet o Claude, con la persona | Se completan alcance, criterios, riesgos y dudas | Plan, versión nueva por cada cambio |
| 3. Aprobación | **Persona, en el portal** | Aprueba o devuelve con una nota | Quién, cuándo y qué versión |
| 4. Tareas | Portal | Al aprobar crea una tarea por fase del alcance, con puertas de calidad; un agente puede sumar las que falten | Tareas enlazadas al plan |
| 5. Desarrollo | Claude Code | Toma la tarea y trabaja en su rama | Tarea en curso, con rama y commits |
| 6. Integración | GitHub | Avisa del pull request, el CI y la fusión | Actividad del repositorio |
| 7. Evidencia | Claude Code | Cierra con evidencia por puerta | Tarea por revisar |
| 8. Revisión | **Persona, en el portal** | Aprueba o pide cambios | Revisión e historial |
| 9. Seguimiento | Duet | Resume avances, bloqueos y trabajo sin plan | Informe para la persona |

## 5. Qué debe tener un plan antes de empezar

El portal no permite aprobar un plan si falta alguno de estos puntos:

- **Problema** y a quién afecta.
- **Resultado esperado**, medible.
- **Alcance:** qué incluye y qué queda fuera.
- **Contexto:** historias, pantallas, tablas, procesos y reglas que toca, o la indicación de que son nuevos.
- **Criterios de aceptación** verificables.
- **Decisión técnica:** opción elegida, alternativa descartada y motivo.
- **Riesgos**, con la evaluación que ya hace el portal.
- **Datos y seguridad:** migraciones, permisos y datos personales, o «no aplica» con su motivo.
- **Pruebas** que se harán.
- **Publicación:** cómo se despliega y cómo se revierte.
- **Preguntas abiertas:** ninguna sin responder.

### Trabajo sin plan

Un cambio pequeño puede ir como tarea directa si su riesgo es bajo, no toca datos ni permisos y tiene criterios de aceptación. Una urgencia puede empezar antes, pero queda marcada y debe regularizarse. Todo pull request sin plan ni tarea aparece en **Sin plan**, para enlazarlo o justificarlo.

## 6. Reglas de negocio nuevas

Se registrarán en el portal cuando se apruebe esta propuesta.

1. Una tarea de un plan solo se puede tomar si el plan está aprobado.
2. Solo una persona del equipo aprueba planes y revisiones, desde el portal. **El MCP no ofrece ninguna herramienta para aprobar.** El conector remoto actúa con la cuenta de la persona, así que ofrecerla permitiría que un agente aprobara en su nombre.
3. Cambiar un plan aprobado crea una versión nueva y exige aprobarla otra vez.
4. El estado de un pull request, su CI y su fusión solo los escribe GitHub, nunca el agente.
5. Las firmas y el árbol publicados corresponden a la rama principal. Lo que está en otras ramas se muestra aparte.
6. Nunca se guardan claves ni cuerpos de archivos.

## 7. Diseño técnico

### Tablas nuevas

| Tabla | Contenido principal |
| :--- | :--- |
| `development_plans` | Proyecto, título, contenido del punto 5, estado, versión, autor, quién aprobó y cuándo |
| `development_plan_versions` | Copia inmutable de cada versión y nota de devolución |
| `project_repositories` | Proyecto, repositorio de GitHub, rama principal, raíz del árbol. Un proyecto puede tener varios |
| `repository_events` | Entrega de GitHub, tipo, pull request, commit, rama, resultado, plan y tarea enlazados |

- `agent_tasks` suma `plan_id`, opcional para no afectar a las tareas existentes.
- Estados del plan: `draft`, `in_review`, `approved`, `in_progress`, `done`, `cancelled`.
- RLS como en `agent_tasks`: lee y escribe el equipo. `repository_events` es de solo lectura para las personas.
- El bloqueo de la regla 1 va también en la base de datos, no solo en la pantalla y el MCP.

### Registro desde GitHub

- Una GitHub App de solo lectura, instalada en los repositorios elegidos, avisa a una función nueva, `api/v1/github.js` (pasos en `docs/Conexion_GitHub.md`). El sitio usa 11 de las 12 funciones que permite su plan de Vercel, así que cabe, pero ocupa la última.
- Se valida la firma del aviso, se ignoran repetidos por su identificador y se responde sin guardar el contenido completo.
- Eventos: pull request, resultado de CI, push a la rama principal y despliegue.
- Se usa webhook y no GitHub Actions porque Pathway tuvo despliegues bloqueados por la facturación de Actions.
- El enlace con el trabajo se hace por el código `PLAN-…` o `TASK-…` en la rama o en la descripción del pull request.

### MCP y conector remoto

| Herramienta | Uso |
| :--- | :--- |
| `create_plan`, `update_plan` | Preparar y completar un borrador |
| `list_plans`, `get_plan` | Consultar planes, qué les falta y su avance |
| `submit_plan_for_review` | Enviarlo a revisión; responde qué falta si está incompleto |
| `create_tasks_from_plan` | Sumar tareas a un plan aprobado, o crearlas si no tiene |
| `get_development_status` | Avances, bloqueos, por revisar y sin plan, para el informe de Duet |

- `record_project_change` suma campos fijos para rama, commit, pull request, plan y tarea.
- `sync_modified_file` guarda rama y commit.
- La sincronización de cada archivo sigue dejando su registro, pero las consultas generales lo omiten antes de aplicar el tope de filas.
- El hook reconoce también el conector remoto y avisa si se edita sin una tarea tomada.

### Portal

- **Planes:** lista por estado, editor guiado con lo que falta, versiones y aprobación. «Narrar plan» lo lee en voz alta, con pausa, y dice qué falta.
- **Narración:** «En breve» muestra lo esencial y lo lee en voz alta, o lee el contenido completo, en Planes, Procesos y Flujos, Tareas para Agentes, Actividad, Historias y Documentos. Se arma con lo registrado, sin IA. No está en Reclamos, porque leería datos personales en voz alta.
- **Actividad del repositorio:** pull requests, CI y despliegues enlazados a su plan y tarea.
- **Sin plan:** trabajo que llegó de GitHub sin enlace.
- **Conexiones:** estado de cada repositorio, última señal recibida y qué falta configurar.

## 8. Fases y criterios de aceptación

### Fase 0. Cerrar huecos actuales

Sin migraciones.

- [ ] Se comprueba si Duet ve el conector de PATHrimonio y puede llamar a `list_projects`.
- [x] Crearticulo tiene `.pathrimonio.json` y su árbol y firmas aparecen en el portal.
- [x] SMATAD tiene una ruta local válida o consta que no se trabaja en esta PC. *No hay copia local; el código está en `pathrimonio/smatad` y su actividad se registrará desde GitHub en la fase 2.*
- [ ] Un cierre registrado por el conector remoto limpia el aviso de pendientes del hook. *El código está listo; falta ampliar el `matcher` en `~/.claude/settings.json`.*
- [x] La bitácora muestra los cierres sin quedar tapados por las sincronizaciones.
- [ ] Las tres tareas en cola desde el 8 de diciembre se hacen o se cancelan.

### Fase 1. Planes detallados

- [ ] Un plan incompleto no se puede enviar a revisión y dice qué le falta.
- [ ] No existe ninguna forma de aprobar un plan por el MCP, comprobado con una prueba.
- [ ] Una tarea de un plan sin aprobar no se puede tomar, ni con una llamada directa a la base de datos.
- [ ] Editar un plan aprobado crea una versión que vuelve a pedir aprobación.

### Fase 2. Registro automático desde GitHub

- [ ] Un pull request fusionado aparece en el portal sin que intervenga un agente.
- [ ] Un aviso con firma inválida se rechaza y uno repetido no se duplica.
- [ ] Un pull request sin código de plan o tarea aparece en **Sin plan**.
- [ ] Los seis repositorios muestran su última señal en **Conexiones**.

### Fase 3. Trabajo diario con Duet

- [ ] Hay una guía para conectar Duet y dos instrucciones listas para usar: preparar un plan e informar avances.
- [ ] Un cambio real recorre los nueve pasos del flujo y se puede seguir completo en el portal.
- [ ] El informe de Duet coincide con lo que muestra el portal.

## 9. Riesgos

| Riesgo | Respuesta |
| :--- | :--- |
| Duet no admite conectores propios | Se comprueba en la fase 0; el flujo funciona con Claude y Claude Code |
| Planificar frena los cambios pequeños | Vía de tarea directa para riesgo bajo |
| Un texto externo intenta dar órdenes al agente | Los textos de GitHub y del buzón se tratan como datos; solo una persona aprueba |
| Alguien falsifica avisos de GitHub | Firma obligatoria, con el secreto solo en Vercel |
| Se agota el límite de funciones de Vercel | Queda en 12 de 12; la siguiente deberá compartir función |

## 10. Decisiones tomadas

Aprobadas el 24 de diciembre de 2026.

| Decisión | Resolución |
| :--- | :--- |
| ¿Los cambios pequeños pueden ir sin plan? | Sí, con riesgo bajo y criterios de aceptación |
| ¿Con qué proyecto se prueba? | SiHay: es el de mayor actividad |
| ¿Quién aprueba los planes? | Administradores; los colaboradores preparan y revisan |
| ¿Se carga el historial anterior de GitHub? | Solo diciembre de 2026, marcado como histórico |

Antes de la fase 1 deben estar fusionados el [PR 21](https://github.com/pathrimonio/pathrimonio-site/pull/21) (puertas de calidad) y la corrección del control de riesgo, porque los planes usan ambos.

## Fuentes

- [Introducing Claude Duet](https://claude.com/blog/claude-duet)
- [Claude Duet: producto](https://claude.com/product/claude-duet)
- [Seguridad y privacidad de Claude Duet](https://claude.com/resources/articles/claude-duet-safety-privacy-and-security)
- [Get started with Claude Duet](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet)
- `docs/MCP_Remoto_Conector_Claude.md`, `docs/Calidad_Desarrollo_Portal.md`
