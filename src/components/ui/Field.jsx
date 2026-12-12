import React, { useId } from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Etiqueta visible + control + ayuda o error. El control recibe `id`, `aria-invalid`
 * y `aria-describedby` por render prop para no perder ningún atributo del llamador.
 */
export function Field({ label, hint, error, required = false, className = '', children }) {
  const id = useId();
  const messageId = `${id}-msg`;
  const message = error || hint;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-ui font-semibold text-ink">
          {label}
          {required && <span className="text-muted font-normal"> (obligatorio)</span>}
        </label>
      )}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': message ? messageId : undefined })}
      {message && (
        <p id={messageId} className={`flex items-start gap-1.5 text-caption ${error ? 'text-error' : 'text-muted'}`}>
          {error && <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />}
          {message}
        </p>
      )}
    </div>
  );
}

export function TextInput({ label, hint, error, required, className = '', ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(a11y) => <input className="field" required={required} {...a11y} {...rest} />}
    </Field>
  );
}

export function TextArea({ label, hint, error, required, className = '', ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(a11y) => <textarea className="field" required={required} {...a11y} {...rest} />}
    </Field>
  );
}

export function Select({ label, hint, error, required, className = '', options = [], ...rest }) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      {(a11y) => (
        <select className="field pr-8 appearance-none bg-[length:16px] bg-no-repeat bg-[right_0.625rem_center] select-chevron" required={required} {...a11y} {...rest}>
          {options.map((option) => {
            const value = typeof option === 'string' ? option : option.value;
            const text = typeof option === 'string' ? option : option.label;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
}
