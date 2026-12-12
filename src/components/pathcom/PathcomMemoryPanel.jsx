import React from 'react';
import { Brain, Pin, Trash2 } from 'lucide-react';
import { MEMORY_TYPE_LABELS } from '../../lib/pathcom/memory';
import { usePopover } from './usePopover';

export default function PathcomMemoryPanel({ memories = [], loading = false, scopeLabel, onForget, onOpen }) {
  const { open, toggle, rootRef, alignClass } = usePopover(320);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (toggle()) onOpen?.();
        }}
        title="Memoria persistente de Pathcom en este proyecto"
        aria-expanded={open}
        className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-rule bg-ground hover:border-rule-strong cursor-pointer"
      >
        <Brain size={13} className="text-amber-text" />
        <span className="font-mono text-xs font-semibold text-ink-2 tabular-nums">{memories.length}</span>
      </button>

      {open && (
        <div className={`absolute ${alignClass} top-full mt-2 z-30 w-[320px] max-h-[380px] overflow-y-auto p-3 rounded-lg border border-rule bg-card  flex flex-col gap-2`}>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-ink">Memoria de Pathcom · {scopeLabel}</span>
            <span className="text-xs text-muted">
              Decisiones, preferencias y requisitos que Pathcom recuerda entre conversaciones. Pídele “recuerda que…” para agregar.
            </span>
          </div>

          {loading && <span className="text-xs text-ink-2">Cargando memoria…</span>}
          {!loading && memories.length === 0 && (
            <span className="text-xs text-ink-2">Aún no hay memorias en este alcance.</span>
          )}

          {memories.map((m) => (
            <div key={m.id} className="p-2.5 rounded-[8px] border border-rule bg-ground flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-raised border border-rule-strong text-xs font-semibold text-amber-text">
                    {MEMORY_TYPE_LABELS[m.type] || m.type}
                  </span>
                  {m.scope === 'personal' && (
                    <span className="px-1.5 py-0.5 rounded border border-rule text-xs text-ink-2">Personal</span>
                  )}
                  {m.pinned && <Pin size={10} className="text-warn" />}
                </div>
                {onForget && (
                  <button
                    type="button"
                    onClick={() => onForget(m)}
                    aria-label={`Olvidar ${m.title}`}
                    className="p-0.5 text-muted hover:text-error cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              <span className="text-xs font-semibold text-ink">{m.title}</span>
              {m.content !== m.title && <span className="text-xs text-ink-2 whitespace-pre-line">{m.content}</span>}
              <span className="font-mono text-xs text-muted">
                {m.topic_key ? `${m.topic_key} · ` : ''}rev. {m.revision_count}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
