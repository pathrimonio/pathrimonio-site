import React, { useEffect, useId, useRef, useState } from 'react';
import Button from './Button';
import Icon from './Icon';

/** Menú «Más»: las acciones secundarias de una vista. items: [{ id, label, icon, onSelect, danger }] */
export default function ActionMenu({ items, label = 'Más', size = 'md' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuId = useId();
  const visible = items.filter(Boolean);

  useEffect(() => {
    if (!open) return undefined;
    rootRef.current?.querySelector('[role="menuitem"]')?.focus();
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  if (visible.length === 0) return null;

  const close = () => {
    setOpen(false);
    rootRef.current?.querySelector('[aria-haspopup]')?.focus();
  };

  const onKeyDown = (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') setOpen(false);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const options = [...rootRef.current.querySelectorAll('[role="menuitem"]')];
    options[(options.indexOf(document.activeElement) + step + options.length) % options.length]?.focus();
  };

  return (
    <div ref={rootRef} className="relative shrink-0" onKeyDown={onKeyDown}>
      <Button variant="secondary" size={size} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined} onClick={() => setOpen((v) => !v)}>
        {label}
        <Icon name="expand_more" className="text-[16px]" />
      </Button>
      {open && (
        <ul id={menuId} role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-[13rem] rounded-lg border border-rule-strong bg-card py-1 shadow-elevation-modal">
          {visible.map((item) => (
            <li key={item.id} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
                className={`flex h-10 w-full items-center gap-2.5 px-3 text-left text-ui hover:bg-raised focus-visible:bg-raised max-sm:h-11 ${item.danger ? 'text-error' : 'text-ink'}`}
              >
                <Icon name={item.icon} className="text-[16px]" />
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
