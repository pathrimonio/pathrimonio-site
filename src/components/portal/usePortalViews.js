import { useEffect, useState } from 'react';

// Todo el portal viaja en un solo paquete que se pide una vez: si cada pestaña se cargara aparte,
// un despliegue nuevo dejaría sin sus archivos a quien ya estaba trabajando.
export default function usePortalViews(enabled) {
  const [state, setState] = useState({ views: null, failed: false });

  useEffect(() => {
    if (!enabled || state.views) return undefined;
    let active = true;
    import('./portalViews')
      .then((views) => active && setState({ views, failed: false }))
      .catch(() => active && setState({ views: null, failed: true }));
    return () => {
      active = false;
    };
  }, [enabled, state.views]);

  return state;
}
