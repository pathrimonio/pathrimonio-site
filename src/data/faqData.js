import { FORMALIA_ENABLED } from '../config/siteConfig.js';

const ALL_FAQS = [
  {
    q: '¿Qué es Pathrimonio?',
    a: 'Es una compañía que busca el crecimiento comunitario aportando desarrollo de software. Impulsamos el desarrollo personal con Pathway, acercamos a los vecinos con los negocios y eventos de su zona con SiHay y buscamos sumar en iniciativas que mejoren la sociedad. También desarrollamos software a medida para negocios.'
  },
  {
    q: '¿Cómo propongo una iniciativa para mi comunidad?',
    a: 'Escríbenos por WhatsApp o por correo y cuéntanos qué quieres mejorar, para quién y qué te está frenando hoy. Revisamos contigo si Pathway o SiHay ya sirven o si hace falta desarrollar algo, y acordamos el alcance antes de empezar.'
  },
  {
    q: '¿Qué pasa si supero los 100 clientes activos en el mes?',
    a: 'Tu operación nunca se bloquea ni detiene tus ventas. Si superas el tramo base en un mes de alta demanda, el sistema sigue funcionando con normalidad y te avisamos con transparencia para evaluar si te conviene ampliar tu capacidad o mantenerte en tu plan actual.'
  },
  {
    q: '¿Qué pasa si pauso un rol promocional o de temporada?',
    a: 'No pierdes ni un solo registro, historial ni movimiento anterior. Puedes desactivar temporalmente un rol cuando termina tu campaña o temporada alta, dejar de pagarlo ese mes y reactivarlo exactamente donde quedó cuando lo vuelvas a necesitar.'
  },
  {
    q: '¿Cómo funciona la permanencia de 6 meses y el $0 de implementación?',
    a: 'En el modelo tradicional te cobran miles de dólares por adelantado antes de empezar. En nuestro Programa de Socios asumimos el 100% del diseño, configuración y puesta en marcha ($0 USD de entrada) a cambio de un compromiso mínimo de 6 meses bajo la Tarifa Socio de $1 USD/día por rol.'
  },
  {
    q: '¿Quién es dueño del sistema y de toda la información cargada?',
    a: 'Tú eres dueño absoluto de tu operación y tus registros. Nunca secuestramos tu información ni cobramos comisiones por tus ventas: puedes descargar tus listados, comprobantes e historial completo en formatos abiertos cuando lo desees.'
  },
  {
    q: '¿Qué hago si todavía no tengo claros mis procesos antes de cotizar?',
    requiresFormalia: true,
    a: 'Puedes entrar gratis a Formalia antes de cotizar nada. Solo cuentas en palabras simples cómo trabaja hoy tu equipo y obtienes al instante un diagrama ordenado por roles para entender qué pantallas necesitas realmente.'
  }
];

export const FAQS = ALL_FAQS.filter((faq) => FORMALIA_ENABLED || !faq.requiresFormalia).map(({ requiresFormalia, ...faq }) => faq);
