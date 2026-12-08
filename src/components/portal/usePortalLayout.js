import { useCallback, useEffect, useState } from 'react';

export const PORTAL_LAYOUT_STORAGE_KEY = 'portal_layout_v1';
const DEFAULT_LAYOUT = { menuCollapsed: false, pathbotCollapsed: false };

// Por debajo de este ancho el menú es un cajón móvil y Pathbot vuelve a ser el botón flotante:
// con ambas barras abiertas el contenido quedaría demasiado angosto.
export const PATHBOT_DOCK_MEDIA = '(min-width: 1280px)';
export const MENU_WIDTH = { expanded: '16rem', collapsed: '4rem' };
export const PATHBOT_WIDTH = { expanded: '380px', collapsed: '3rem' };

function readLayout() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PORTAL_LAYOUT_STORAGE_KEY) || '{}');
    return {
      menuCollapsed: parsed.menuCollapsed === true,
      pathbotCollapsed: parsed.pathbotCollapsed === true
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function useMediaQuery(query) {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export default function usePortalLayout() {
  const [layout, setLayout] = useState(() => (typeof window === 'undefined' ? DEFAULT_LAYOUT : readLayout()));

  const update = useCallback((patch) => {
    setLayout((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PORTAL_LAYOUT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* modo privado sin almacenamiento: la preferencia dura solo esta visita */
      }
      return next;
    });
  }, []);

  return {
    ...layout,
    setMenuCollapsed: (menuCollapsed) => update({ menuCollapsed }),
    setPathbotCollapsed: (pathbotCollapsed) => update({ pathbotCollapsed })
  };
}
