import React, { forwardRef } from 'react';

const VARIANT_CLASS = {
  primary: 'btn-accent',
  secondary: 'btn-secondary-ghost',
  ghost: 'btn-ghost'
};

const SIZE_CLASS = {
  sm: 'h-8 px-3 text-caption',
  md: 'h-10 px-4 text-ui max-sm:h-11',
  lg: 'h-12 px-6 text-body'
};

/**
 * Botón del sistema. `primary` es la única placa ámbar de una vista: usar una por pantalla.
 * `loading` mantiene el ancho y bloquea el doble envío.
 */
const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, loading = false, className = '', children, disabled, type = 'button', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${VARIANT_CLASS[variant] || VARIANT_CLASS.primary} ${SIZE_CLASS[size] || SIZE_CLASS.md} whitespace-nowrap ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="h-4 w-4 rounded-full border-2 border-current border-r-transparent animate-spin" aria-hidden="true" />
      ) : (
        Icon && <Icon size={16} strokeWidth={2} aria-hidden="true" />
      )}
      {children}
      {IconRight && !loading && <IconRight size={16} strokeWidth={2} aria-hidden="true" />}
    </button>
  );
});

export default Button;

/** Botón de solo ícono: el `label` es obligatorio porque es su único nombre accesible. */
export const IconButton = forwardRef(function IconButton({ icon: Icon, label, variant = 'ghost', className = '', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={`${VARIANT_CLASS[variant] || VARIANT_CLASS.ghost} h-9 w-9 max-sm:h-11 max-sm:w-11 p-0 ${className}`}
      {...rest}
    >
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
    </button>
  );
});
