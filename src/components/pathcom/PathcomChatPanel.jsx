import React, { useEffect, useRef } from 'react';
import {
  Bot,
  Send,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { getQuickActionsForRole } from '../../lib/pathcom/rbacPolicy';

/**
 * Panel conversacional reutilizable de Pathcom (usado en /pathcom, Portal y widget flotante).
 */
export default function PathcomChatPanel({
  actor,
  messages = [],
  promptInput,
  onPromptChange,
  onSendChat,
  chatBusy = false,
  compact = false,
  headerExtra = null
}) {
  const scrollEndRef = useRef(null);
  const quickActions = getQuickActionsForRole(actor?.roleCode || 'guest');
  const visibleQuickActions = compact ? quickActions.slice(0, 4) : quickActions;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, chatBusy]);

  return (
    <div
      className={`rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col ${
        compact ? 'h-full border-0 rounded-none' : ''
      }`}
    >
      {!compact && (
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Bot size={15} className="text-[var(--accent-text)]" />
            <span>Consola Conversacional Pathcom</span>
          </div>
          <div className="flex items-center gap-2">
            {headerExtra}
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              Tool Calling + RBAC en servidor
            </span>
          </div>
        </div>
      )}

      {/* Historial de mensajes */}
      <div
        className={`p-4 space-y-3.5 overflow-y-auto flex-1 ${
          compact ? 'max-h-[340px] sm:max-h-[380px] p-3.5' : 'sm:p-5 max-h-[460px]'
        }`}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col gap-2 ${
              msg.sender === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[90%] rounded-[10px] leading-relaxed whitespace-pre-line ${
                compact ? 'px-3 py-2 text-xs' : 'sm:max-w-[82%] px-4 py-3 text-xs sm:text-sm'
              } ${
                msg.sender === 'user'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] font-medium'
                  : msg.rbac_denied
                    ? 'bg-red-500/10 border border-red-500/35 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
              }`}
            >
              {msg.content}
            </div>

            {Array.isArray(msg.tool_executions) && msg.tool_executions.length > 0 && (
              <div className={`flex flex-col gap-1.5 ${compact ? 'max-w-[92%]' : 'max-w-[90%] sm:max-w-[82%]'}`}>
                {msg.tool_executions.map((exec, idx) => (
                  <div
                    key={`${msg.id}-tool-${idx}`}
                    className={`px-3 py-2 rounded-[8px] border text-xs flex items-start gap-2 ${
                      exec.ok
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--text-primary)]'
                        : 'bg-amber-500/10 border-amber-500/35 text-[var(--text-primary)]'
                    }`}
                  >
                    {exec.ok ? (
                      <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <span className="font-mono text-[10px] uppercase font-bold text-[var(--text-secondary)] block">
                        {exec.tool_name} · {exec.operation}
                      </span>
                      <span>{exec.ok ? exec.summary : exec.error}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={scrollEndRef} />
      </div>

      {/* Acciones rápidas + barra de envío */}
      <div className={`border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 flex flex-col gap-2.5 ${compact ? 'p-3' : 'p-4 gap-3'}`}>
        <div className="flex flex-wrap gap-1.5">
          {visibleQuickActions.map((qa) => (
            <button
              key={qa.id}
              type="button"
              disabled={chatBusy}
              onClick={() => onSendChat?.(qa.prompt)}
              className="px-2.5 py-1 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {qa.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSendChat?.();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => onPromptChange?.(e.target.value)}
            placeholder={
              actor?.authenticated
                ? 'Ej: Registrar avance: Cierre de caja (40 min, 75%)'
                : 'Pregunta sobre Market o proyectos publicados...'
            }
            className={`flex-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] ${
              compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs sm:text-sm'
            }`}
          />
          <button
            type="submit"
            disabled={chatBusy || !String(promptInput || '').trim()}
            aria-label="Enviar mensaje a Pathcom"
            className={`btn-accent inline-flex items-center gap-1.5 font-bold cursor-pointer disabled:opacity-50 shrink-0 ${
              compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs'
            }`}
          >
            <Send size={13} />
            <span>{chatBusy ? '...' : compact ? '' : 'Enviar'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
