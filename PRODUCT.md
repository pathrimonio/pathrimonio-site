# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primario (landing pública):** dueño o gerente de una PYME de Perú y Latinoamérica que hoy opera con WhatsApp, cuadernos y Excel. Quiere ordenar su negocio por roles (caja, almacén, despacho, gerencia) sin pagar una implementación cara. Decide desde el celular o una laptop, entre turnos.
- **Secundario (portal operativo):** el equipo de Pathrimonio, socios y colaboradores (analistas, arquitectos, desarrolladores y agentes IA vía MCP) que especifican y siguen proyectos de software: procesos, historias, interfaces, modelos de datos, árbol de archivos y arquitectura. Trabajan sesiones largas frente a escritorio.

## Product Purpose

Pathrimonio construye software a medida para la economía real con una metodología SDD (especificación antes que código). La landing debe convencer a la PYME de cotizar o mapear su negocio; el portal es la mesa de trabajo donde la especificación vive, se aprueba y se sincroniza con el código real.

**Misión del portal:** ser la herramienta práctica con la que el equipo técnico de Pathrimonio desarrolla software, desde el problema real de un negocio hasta una solución que funciona en producción. Los agentes aceleran la construcción; la calidad se sostiene con evidencia y con una persona que revisa (`docs/Calidad_Desarrollo_Portal.md`).

Éxito: la PYME entiende en segundos qué recibe y cuánto cuesta (desde 1 USD/día por rol, 0 USD de implementación con el Programa de Socios) y pulsa "Cotizar mi sistema"; el equipo encuentra y actualiza cualquier pieza del proyecto sin perderse.

## Positioning

Cada colaborador trabaja solo en la pantalla de su rol, con permisos y auditoría reales, y el software se especifica de forma trazable (proceso → historia → interfaz → dato → archivo) antes de escribirse. Precio por rol activo al día, no licencias por usuario.

## Operating Context

- Landing: visitas desde móvil en Perú; decisión de compra de un dueño no técnico; cotizador interactivo, Formalia (apagado en producción con `FORMALIA_ENABLED`), FAQ, libro de reclamaciones y documentos legales peruanos (Ley 29733, Ley 29571).
- Portal: navegación en bloques (`NAV_GROUPS`: Trabajo, Especificación, Código, Comercial, Administración), panel lateral del agente Pathcom, Supabase Realtime y sincronización MCP con repositorios reales.

## Capabilities and Constraints

- Stack: React 18 + Vite 6 + Tailwind 3 + Supabase; páginas legales prerenderizadas (SSG).
- No se cambian lógica de negocio, datos, rutas, `id` de pestañas, atributos `aria-*` ni los textos que usan los tests.
- Modo claro y oscuro, ambos obligatorios, con la clave `pathrimonio_theme`.
- Idioma: español.

## Brand Commitments

- Nombre: Pathrimonio / PATHRIMONIO COMPANY.
- Logotipo con la flecha ascendente (`logo_pathrimonio.png`, `logo_blanco_pathrimonio.png`, banners) — obligatorio.
- Ámbar institucional `#FFC000` — obligatorio. Nunca texto blanco sobre ámbar; sobre fondo claro el ámbar no se usa como texto (variante oscura accesible).

## Evidence on Hand

- Precios y reglas reales en `src/data/pricingRules.js` (Tarifa Socio 1 USD/día por rol, 30 USD/mes por rol).
- Proyectos reales del ecosistema: Pathway, SMATAD, Core Hub, Formalia Studio, SiHay, Crearticulo.
- Sin testimonios, logos de clientes ni métricas de impacto verificadas: no inventarlos.

## Product Principles

1. Cada rol ve solo lo suyo: la claridad por rol es el producto.
2. Especificar antes de construir, y que todo sea trazable.
3. Precio honesto y pequeño, explicado en lenguaje de negocio, no de software.
4. El portal es una herramienta de trabajo diario: densidad legible antes que decoración.
5. Nada está hecho sin evidencia: el agente entrega lo que comprobó y una persona aprueba.

## Accessibility & Inclusion

WCAG 2.2 AA en ambos modos; `prefers-reduced-motion` respetado; objetivos táctiles de 44 px en móvil.
