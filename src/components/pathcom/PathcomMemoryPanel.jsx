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
        className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--accent-border)] cursor-pointer"
      >
        <Brain size={13} className="text-[var(--accent-text)]" />
        <span className="font-mono text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">{memories.length}</span>
      </button>

      {open && (
        <div className={`absolute ${alignClass} top-full mt-2 z-30 w-[320px] max-h-[380px] overflow-y-auto p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl flex flex-col gap-2`}>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-[var(--text-primary)]">Memoria de Pathcom · {scopeLabel}</span>
            <span className="text-[10px] text-[var(--text-muted)]">
              Decisiones, preferencias y requisitos que Pathcom recuerda entre conversaciones. Pídele “recuerda que…” para agregar.
            </span>
          </div>

          {loading && <span className="text-[11px] text-[var(--text-secondary)]">Cargando memoria…</span>}
          {!loading && memories.length === 0 && (
            <span className="text-[11px] text-[var(--text-secondary)]">Aún no hay memorias en este alcance.</span>
          )}

          {memories.map((m) => (
            <div key={m.id} className="p-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-page)] flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[9px] font-semibold text-[var(--accent-text)]">
                    {MEMORY_TYPE_LABELS[m.type] || m.type}
                  </span>
                  {m.scope === 'personal' && (
                    <span className="px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-[9px] text-[var(--text-secondary)]">Personal</span>
                  )}
                  {m.pinned && <Pin size={10} className="text-amber-400" />}
                </div>
                {onForget && (
                  <button
                    type="button"
                    onClick={() => onForget(m)}
                    aria-label={`Olvidar ${m.title}`}
                    className="p-0.5 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              <span className="text-[11px] font-semibold text-[var(--text-primary)]">{m.title}</span>
              {m.content !== m.title && <span className="text-[11px] text-[var(--text-secondary)] whitespace-pre-line">{m.content}</span>}
              <span className="font-mono text-[9px] text-[var(--text-muted)]">
                {m.topic_key ? `${m.topic_key} · ` : ''}rev. {m.revision_count}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
