import { useEffect, useRef, useState } from 'react';

const VIEWPORT_MARGIN = 16;

// El mismo botón vive a la derecha del widget y, al envolverse la cabecera de la consola, a la izquierda:
// se elige el lado según el espacio real para que el panel no se salga de la pantalla.
export function usePopover(panelWidth) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) setAlignLeft(rect.right < panelWidth + VIEWPORT_MARGIN);
    setOpen((v) => !v);
    return !open;
  };

  return { open, toggle, rootRef, alignClass: alignLeft ? 'left-0' : 'right-0' };
}
