# DESIGN.md — Sistema visual «Plano de rutas»

> **Estado: APROBADA por el usuario (2026-12-12).** En aplicación por etapas. Reemplaza como guía visual a `docs/SDD_Tokens_Diseno_Landing.md` y `docs/Guia_Paletas_Colores_HSL.md`. De esas guías se conservan dos reglas: el ámbar `#FFC000` y la prohibición de texto blanco sobre ámbar.

Un solo sistema para la landing pública (convencer a la PYME) y el portal operativo (trabajar todo el día). Hechos de producto en `PRODUCT.md`.

---

## 1. Auditoría de la UI actual

Capturas "antes": `.impeccable/review/antes/landing/` (1440 y 390 px, página completa) y `.impeccable/review/antes/portal/` (login, actores, Pathcom, actividad, historias, interfaces, arquitectura, flujos, datos).

### Lo que funciona y se conserva
- Tokens HSL con variables CSS y dos modos (`[data-theme]`), contraste base alto (~16:1).
- Ámbar reservado para la acción principal; nunca texto blanco sobre ámbar.
- Respeto a `prefers-reduced-motion`; tokens de movimiento ya definidos; `tabular-nums` en precios.
- Navegación del portal en bloques (`NAV_GROUPS`) con un orden claro.

### Problemas (por impacto)
1. **Genérico, sin identidad propia.** Fondo casi negro, glow ámbar, flecha 3D flotante y rejilla de tarjetas iguales: es el SaaS oscuro de siempre. Nada en la portada muestra el mecanismo del producto (cada rol con su pantalla) ni la trazabilidad SDD.
2. **Tipografía microscópica.** 2.043 usos de `text-[Npx]`: 718 de `11px` y 514 de `10px`. Etiquetas en mayúsculas con tracking en mono (183 casos) y `font-mono` en 872 lugares, aunque no haya código. En el portal se lee mal y cuesta escanear.
3. **Dos tipografías de entrenamiento por defecto** (Space Grotesk + Plus Jakarta Sans) y **dos sistemas de íconos** (Material Symbols en 76 archivos + lucide en 49). Si la fuente de íconos tarda en cargar, se ven ligaduras crudas como "arrow_back" o "login" (visto en el login).
4. **Color sin roles.** Hay 1.066 clases de color crudas (amber/emerald/sky/rose…) y 605 hex escritos a mano, además de 2.226 `[var(--…)]` en línea. El tailwind.config lleva una paleta Material sin usar (`surface-container-*`). El ámbar aparece en chips, bordes, íconos y badges a la vez, así que pierde fuerza como acción.
5. **Jerarquía plana en el portal.** Cada cabecera de vista apila título, badge, contadores, varias filas de botones ámbar del mismo peso, pestañas y filtros antes del contenido (Historias tiene 4 botones primarios). No hay una sola acción principal por vista.
6. **Estados vacíos y de error pobres.** Hay textos sueltos ("Todavía no hay actividad"), toasts de error técnicos ("No suitable key or wrong key type") y un "Cargando…" en mono.
7. **Accesibilidad.** Botones del menú lateral sin nombre accesible (el árbol a11y los expone vacíos), texto de 10 px por debajo de un tamaño legible y foco poco visible en controles ámbar sobre fondo claro.
8. **Móvil.** El banner de cookies tapa el CTA del hero en 390 px; las tarjetas de roles y precios se apilan en una columna muy larga (~11.800 px de alto).
9. **Ruido decorativo.** 43 usos de glow/drop-shadow/backdrop-blur, `rounded-2xl/3xl` mezclados con radios de 2 px y animación flotante infinita del hero.

---

## 2. Dirección: «Plano de rutas»

**Tesis.** Pathrimonio dibuja tu negocio como el plano del Metropolitano: cada rol es una línea de color, cada paso es una parada y la especificación es el recorrido. Rechaza el SaaS oscuro con glow ámbar y tarjetas iguales.

**Por qué encaja.** El producto *es* recorridos: el pedido pasa por Caja → Almacén → Despacho → Cobro, y la trazabilidad SDD va de Proceso → Historia → Interfaz → Dato → Archivo. El dueño de una PYME limeña lee planos de líneas todos los días, y el nombre (*Path*) lo sostiene sin volverse disfraz.

**Mundo propio (reconocible sin contenido):** esmalte de señalética claro o nocturno, líneas gruesas de color con paradas circulares, tipografía vial, códigos de estación en mono y ámbar solo en la parada activa y en la acción principal.

**Aportes incorporados de los candidatos descartados** (cada uno es una regla del sistema):
- *Del autómata de papel:* el ámbar se reserva para la parada activa y la acción principal; las demás líneas quedan en tono tranquilo hasta activarse.
- *De la encuadernación expuesta:* cero brillos, degradados o 3D; la estructura (la línea) es el único ornamento.
- *Del catálogo numerado:* un solo sistema de códigos; cada pieza lleva su código (US-201, INT-PS-03) en el mismo formato.
- *Del código en vivo:* lo que va a cambiar se ve antes; la próxima parada se dibuja punteada hasta confirmarse (aprobaciones de Pathcom, pasos del cotizador).
- *Del contador nixie:* todas las cifras van en dígitos tabulares de ancho fijo, con relevo suave al cambiar.
- *De la página de manga:* la densidad sube por pasos fijos; cada nivel de superficie sube un paso, nunca intermedios.

**Alternativas que se pueden elegir en lugar de esta:**
- **Cuaderno de caja** (elección de Impeccable): columnas cuadriculadas, cifras a lápiz y un sello ámbar de "cuadrado". Es cercano a la PYME, pero previsible y anticuado en el portal técnico.
- **Lo de siempre:** SaaS oscuro con acento ámbar, hecho con esmero. Se parece a la versión actual.
- **Otra mano:** un sorteo nuevo de direcciones (más segura o más audaz).

---

## 3. Tipografía

Una sola familia vial, en dos voces:

| Rol | Fuente | Uso |
|---|---|---|
| Texto, UI y titulares | **Overpass** (300–800, variable) | Inspirada en la señalética vial (Highway Gothic): se lee de lejos, es compacta en tablas y queda firme en titulares grandes. |
| Códigos y cifras | **Overpass Mono** (400–600) | Solo para códigos de estación (US-201, INT-PS-03), rutas de archivo, firmas, SQL y montos. Nunca para etiquetas ni párrafos. |

Escala (rem; mínimo absoluto 12 px):

| Token | Tamaño / interlínea | Peso | Uso |
|---|---|---|---|
| `display` | clamp(2.5rem, 5vw, 4.5rem) / 1.02 | 800, tracking −0.03em | Hero de la landing |
| `h1` | 2.25rem / 1.1 | 750 | Títulos de sección (landing) |
| `h2` | 1.5rem / 1.2 | 700 | Título de vista (portal), subsecciones |
| `h3` | 1.125rem / 1.3 | 650 | Títulos de tarjeta y panel |
| `body` | 1rem / 1.55 | 400 | Texto corrido |
| `ui` | 0.875rem / 1.4 | 500 | Controles, celdas de tabla, menú |
| `caption` | 0.8125rem / 1.4 | 500 | Metadatos y ayudas |
| `code` | 0.8125rem / 1.4 | Mono 500 | Códigos y cifras |
| `line-label` | 0.75rem / 1.2, mayúsculas, tracking 0.06em | 700 | Solo nombres de bloque del menú y cabeceras de tabla. Nunca como etiqueta encima de un título: esas etiquetas se eliminan. |

Se retiran Space Grotesk, Plus Jakarta Sans y Material Symbols (todos los íconos pasan a `lucide-react`). Los tamaños `10px` y `11px` desaparecen.

---

## 4. Color

**Estrategia: paleta completa con roles.** Las líneas de color tienen significado (un rol o un bloque del menú) y el ámbar es la marca y la acción. La superficie es esmalte neutro; el color va en líneas y paradas, nunca en fondos de tarjeta.

**Escena física:** el dueño revisa la landing de día en el celular (modo claro natural); el equipo trabaja el portal horas frente al monitor (modo oscuro natural). Los dos modos son completos y conmutables con `pathrimonio_theme`. El modo inicial sigue siendo el de hoy (oscuro); cambiarlo por superficie toca la lógica del tema y queda como decisión abierta para la etapa 5.

### Neutros (esmalte)

| Token | Claro (día) | Oscuro (noche) |
|---|---|---|
| `--ground` | `#F6F5F2` | `#111214` |
| `--surface` | `#FFFFFF` | `#1A1C1F` |
| `--raised` | `#ECEAE4` | `#23262A` |
| `--rule` | `#D9D6CE` | `#2E3135` |
| `--rule-strong` (bordes de control, ≥3:1) | `#8A8D92` | `#5C6066` |
| `--ink` | `#15171A` (16,5:1) | `#F2F1EE` (16,6:1) |
| `--ink-2` | `#4A4D52` (7,8:1) | `#B9BBBE` (9,7:1) |
| `--muted` | `#676A6F` (5,0:1) | `#8E9196` (5,9:1) |

### Marca

| Token | Claro | Oscuro |
|---|---|---|
| `--amber` (relleno de acción y parada activa) | `#FFC000` | `#FFC000` |
| `--on-amber` | `#15171A` (10,9:1) | `#15171A` |
| `--amber-text` (texto y enlaces ámbar) | `#7A5600` (6,1:1) | `#FFC000` (11,4:1) |
| `--amber-tint` | `rgba(255,192,0,.14)` | `rgba(255,192,0,.12)` |

### Líneas (roles y bloques)

| Línea | Claro | Oscuro | Landing (rol) | Portal (bloque) |
|---|---|---|---|---|
| Ámbar | `#FFC000` (relleno) / `#7A5600` (texto) | `#FFC000` | Gerencia | Trabajo |
| Azul | `#2C67AA` | `#6AA3E3` | Almacén | Especificación |
| Verde | `#1A7A54` | `#45C08C` | Caja | Código |
| Magenta | `#B3325F` | `#E5739A` | Despacho | Comercial |
| Gris | `#6B6E73` | `#9A9DA2` | — | Administración |

Todas pasan AA como texto sobre `--ground`.

### Estados

`--ok` = verde de línea · `--info` = azul de línea · `--warn` `#8F5600` / `#F5B04A` · `--error` `#B42A35` / `#FF7A7A`. Un estado siempre lleva ícono y texto, nunca color solo.

### Reglas
- Ámbar solo en: la acción principal de cada vista o sección (una), la parada activa (menú, pestañas, pasos) y el interruptor de Tarifa Socio. Se quitan los badges, bordes e íconos ámbar decorativos.
- Las tarjetas no llevan fondo de color ni barras laterales. Si una entidad pertenece a una línea, lo dice con una parada de su color delante del título o con su chip de código.
- Prohibido: degradados, glows, `backdrop-blur` decorativo y sombras de color.

---

## 5. Espaciado, forma y elevación

- **Base 4 px:** `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96`. Las secciones de la landing usan 96 en escritorio y 64 en móvil; el portal usa 24 entre bloques y 16 dentro de paneles.
- **Radios:** 4 px para controles (placas de señal), 8 px para tarjetas y paneles, 999 px solo para paradas y chips de código. Se eliminan `rounded-2xl/3xl`.
- **Líneas:** 3 px en el portal (menú, pestañas, trazabilidad) y 6 px en la portada de la landing. Paradas de 10 px (12 px la activa, con anillo).
- **Elevación:** plana. Solo modales, popovers y el panel de Pathcom flotante llevan sombra neutra: `0 12px 32px -8px rgba(0,0,0,.28)` en claro y `.6` en oscuro.
- **Contenedor:** se conserva `.site-container` (bordes iguales); el texto corrido se limita a 68 caracteres de ancho.

---

## 6. Componentes base (etapa 2)

| Componente | Definición |
|---|---|
| **Botón primario** | Placa ámbar, texto `--on-amber` 600, radio 4, alto 40 (44 en móvil). Hover un 6 % más oscuro; al pulsar `scale(.97)`. Uno por vista. |
| **Botón secundario** | Fondo `--surface`, borde `--rule-strong`, texto `--ink`. |
| **Botón fantasma** | Sin borde, texto `--ink-2`; hover con fondo `--raised`. |
| **Input / select** | Alto 40, borde `--rule-strong`, radio 4, etiqueta visible arriba (`ui` 500). Error con ícono y texto debajo. |
| **Foco** | Anillo de 2 px `--ink` con separación de 2 px en claro y anillo `--amber` en oscuro. Siempre visible con teclado. |
| **Pestañas** | Fila sobre una línea de 1 px `--rule`. La activa dibuja un tramo de 3 px de su color de línea con una parada al inicio; la marca se desliza entre pestañas. Se mantienen `id`, `role="tab"` y `aria-selected`. |
| **Tarjeta** | `--surface`, borde `--rule`, radio 8, padding 16/20, parada de color opcional delante del título. Hover solo si es clicable: el borde pasa a `--rule-strong`, sin elevarse. |
| **Tabla** | Solo filetes horizontales, cabecera `caption` 700 en `--muted` y fija al hacer scroll, filas de 44, códigos en mono y cifras alineadas a la derecha en tabular. |
| **Chip de código** | Mono 500 `code`, píldora con borde `--rule`: `US-201`. |
| **Estado vacío** | Línea punteada que termina en una parada abierta ("próxima parada"), una frase que dice qué falta y una sola acción. |
| **Toast / error** | Ícono, una frase en lenguaje de negocio y el detalle técnico plegado en "Ver detalle". |
| **Indicador de recorrido** | Componente firma: una línea con paradas para el cotizador, la trazabilidad (Proceso → Historia → Interfaz → Dato → Archivo), los pasos de Pathcom y la portada. La próxima parada se dibuja punteada. |

### Portal
- **Menú lateral:** cada bloque de `NAV_GROUPS` es una línea vertical de su color, con un `line-label` como nombre y una parada por vista. La vista activa es la parada ámbar con anillo y el nombre en `--ink` 600. Los bloques plegables se conservan.
- **Cabecera de vista:** título `h2` y chip del código o proyecto en la primera fila; una sola acción primaria a la derecha y el resto en un menú "Más". Los contadores pasan a una fila de cifras tabulares, sin cajas.
- **Pathcom:** panel con fondo `--surface`. Cada mensaje es una parada en una línea temporal y las aprobaciones pendientes se dibujan punteadas.

### Landing
- **Hero:** a la izquierda el titular `display`, la promesa con el precio real y "Cotizar mi sistema". A la derecha el plano de una PYME con 4 líneas de rol y paradas reales (Pedido, Cobro, Stock, Ruta). Al pasar el cursor por un rol se ilumina su línea y aparece "su pantalla". Reemplaza a la flecha 3D, cuyo logo se mantiene en la barra.
- **Secciones:** roles, Formalia, socios y precio, cotizador, FAQ y pie, con ritmo de densidad alterno (una sección densa y una calmada). Se conservan todos los textos que usan los tests.

---

## 7. Movimiento

| Token | Valor | Uso |
|---|---|---|
| `--t-press` | 90 ms | Pulsar |
| `--t-quick` | 140 ms | Hover, color |
| `--t-base` | 220 ms | Pestañas, la marca de la parada activa, acordeones |
| `--t-enter` | 320 ms | Paneles, modales (la salida dura un 70 %) |
| `--t-draw` | 900 ms | Dibujo de la línea en la portada (una vez) |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entradas |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | La marca que se desliza |

- **Movimiento propio del mundo:** las líneas se dibujan (`stroke-dashoffset`) y la parada activa se desliza por la línea al cambiar de vista o pestaña. Se orquesta una sola vez y no hay hover decorativo disperso.
- Las cifras cambian con un relevo vertical de 4 px y fundido.
- Se retiran la flotación infinita del hero y los desenfoques de entrada.
- Con `prefers-reduced-motion` las líneas aparecen ya dibujadas, la marca salta sin deslizarse y solo quedan fundidos de 0 ms.
- Ninguna animación bloquea la interacción y todas se pueden interrumpir.

---

## 8. Accesibilidad y móvil

- AA en ambos modos (verificado en la tabla de color), foco visible y objetivos de 44 px en móvil.
- Nombre accesible en todos los botones de solo ícono (empezando por el menú lateral).
- El banner de cookies pasa a una barra inferior compacta que no tapa el CTA.
- En móvil la portada muestra un solo rol a la vez (selector de líneas) y las tarjetas de roles pasan a un carrusel con desplazamiento horizontal nativo.

---

## 9. Plan por etapas

1. ✅ Auditoría y dirección (este documento), aprobada.
2. ✅ Tokens en `src/index.css` y `tailwind.config.js` (alias de los tokens actuales para no romper nada a medio camino), fuentes y componentes base.
3. ✅ Landing, sección por sección.
4. ✅ Portal: menú, cabecera, Pathcom, Actividad, Historias, Interfaces, Arquitectura y el resto.
5. ✅ Pulido: movimiento, accesibilidad, móvil y los dos modos. Capturas en `.impeccable/review/etapa5/`.

### Íconos
`src/components/ui/Icon.jsx` traduce los nombres de Material Symbols a `lucide-react`. Esos nombres siguen guardados en la base de datos (íconos de proyecto, servicios, tipos) y en el código heredado. El ícono mide `1em`, así que las clases `text-[Npx]` fijan su tamaño. Un nombre desconocido se dibuja como un círculo neutro y no como texto suelto. Para un ícono nuevo, añade la pareja al mapa `ICONS`. La fuente de Material ya no se carga.

### Pendiente
- **Clases heredadas:** las clases Material (`surface-container-*`, `on-surface-variant`, `outline-variant`, `primary`) siguen como alias de los tokens. Conviene renombrarlas cuando se toque cada archivo.
- **Cabeceras de vista:** el menú «Más» para las acciones secundarias no está hecho; hoy van en fila como botones secundarios.
- **Pathcom:** los mensajes todavía no se dibujan como paradas de una línea temporal, ni las aprobaciones pendientes como tramos punteados.
- **Formalia:** `src/components/landing/formalia/*` lo edita otra sesión. Conserva colores crudos y `text-white`, y en modo claro tiene texto con poco contraste.

Fuera de alcance de los estilos: la lógica de `src/components/landing/formalia/*`, `src/lib/formalia/*`, `src/lib/pathcom/*` y `api/*` (allí solo se tocan clases).
