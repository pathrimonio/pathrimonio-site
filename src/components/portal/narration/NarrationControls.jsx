import React, { useEffect } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import usePathcomNarration from '../../pathcom/usePathcomNarration';

const buttonClass =
  'min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded border border-outline-variant text-xs font-space text-on-surface-variant hover:text-ink inline-flex items-center gap-1.5 cursor-pointer';

/**
 * Botones de lectura en voz alta. `scripts` son los guiones que se ofrecen ({ id, label, getText });
 * `contentKey` identifica lo que hay en pantalla.
 */
export default function NarrationControls({ scripts, contentKey, groupLabel }) {
  const { supported, voices, speakingId, paused, progress, failed, speak, pause, resume, stop } = usePathcomNarration();

  // Si el contenido cambia durante la lectura, seguir leyendo sería narrar algo que ya no está en pantalla.
  useEffect(() => stop, [contentKey, stop]);

  if (!supported) {
    return <p className="self-center text-xs font-inter text-on-surface-variant">Este navegador no puede leer en voz alta.</p>;
  }

  if (!speakingId) {
    return (
      <>
        {scripts.map((script) => (
          <button key={script.id} type="button" onClick={() => speak(script.id, script.getText(), { maxChars: Infinity })} className={buttonClass}>
            <Volume2 size={14} aria-hidden="true" />
            {script.label}
          </button>
        ))}
        {failed && (
          <p role="alert" className="self-center text-xs font-inter text-warn">
            No se pudo reproducir la voz. Revisa que tu equipo tenga una voz instalada y vuelve a intentarlo.
          </p>
        )}
      </>
    );
  }

  return (
    <div role="group" aria-label={groupLabel} className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={paused ? resume : pause} className={buttonClass}>
        {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
        {paused ? 'Continuar' : 'Pausar'}
      </button>
      <button type="button" onClick={stop} className={buttonClass}>
        <Square size={12} aria-hidden="true" />
        Detener
      </button>
      <span className="text-xs font-mono text-on-surface-variant">
        {paused ? 'En pausa' : 'Leyendo'} · {progress}%
      </span>
      {voices.length === 0 && (
        <span className="text-xs font-inter text-warn">No hay voces en español instaladas; se usa la voz del sistema.</span>
      )}
    </div>
  );
}
