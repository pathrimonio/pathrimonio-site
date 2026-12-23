import { LEGAL_ENTITY } from '../../config/siteConfig';

export const PATHWAY_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.pathrimonio.pathway.app';

export const PROPOSAL_URL = `https://wa.me/${LEGAL_ENTITY.whatsappDigits}?text=${encodeURIComponent(
  'Hola, quiero proponer una iniciativa para mi comunidad. Se trata de: '
)}`;

export const INITIATIVES = [
  {
    id: 'pathway',
    name: 'Pathway',
    line: 'amber',
    focus: 'Desarrollo personal',
    icon: '/assets/images/iniciativas/pathway-icono.webp',
    title: 'Convierte una meta en un camino con pasos.',
    text: 'Defines lo que quieres lograr, lo divides en hitos y actividades y ves cuánto avanzas. Sirve para estudiar, emprender, crear un hábito o cuidar tu salud.',
    features: [
      'Caminos con hitos, actividades y porcentaje de avance',
      'Bitácora de lo que vas logrando',
      'Comparte tu camino con un código para que otra persona lo siga'
    ],
    screenshot: {
      src: '/assets/images/iniciativas/pathway-inicio.webp',
      width: 746,
      height: 1614,
      alt: 'Inicio de Pathway: dos caminos activos, 53 % de avance general y los caminos «Desarrollar y lanzar Pathway» y «Hábito lectura» con su progreso.'
    },
    links: [
      { label: 'Abrir Pathway', href: 'https://pathrimonio-pathway.vercel.app/' },
      { label: 'Ver en Google Play', href: PATHWAY_PLAY_URL }
    ]
  },
  {
    id: 'sihay',
    name: 'SiHay',
    line: 'green',
    focus: 'Comercio y vida de barrio',
    icon: '/assets/images/iniciativas/sihay-icono.webp',
    title: 'Encuentra lo que hay cerca de ti.',
    text: 'Un mapa de los locales, catálogos y eventos de tu zona. Quien vive en el barrio encuentra lo que busca y los negocios de la cuadra se hacen visibles.',
    features: [
      'Locales cercanos por rubro, con los que están abiertos ahora',
      'Página propia para negocios, clubes, organizadores y medios',
      'Eventos de la zona y beneficios para clientes frecuentes'
    ],
    screenshot: {
      src: '/assets/images/iniciativas/sihay-mapa.webp',
      width: 780,
      height: 1688,
      alt: 'Mapa de SiHay en Miraflores con las bodegas y minimarkets a menos de 1,5 km.'
    },
    links: [{ label: 'Abrir SiHay', href: 'https://sihay.pathrimonio.site/' }]
  }
];
