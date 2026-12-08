import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  VolumeX,
  Square,
  SlidersHorizontal
} from 'lucide-react';
import { NARRATION_RATES } from '../../lib/pathcom/narration';
import RiskAssessmentCard from './risk/RiskAssessmentCard';
import PathcomThinkingIndicator from './PathcomThinkingIndicator';
import usePathcomNarration from './usePathcomNarration';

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
  fill = false,
  headerExtra = null,
  historyNotice = null
}) {
  const scrollEndRef = useRef(null);
  const narration = usePathcomNarration(messages);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const pendingPrompt = chatBusy ? [...messages].reverse().find((m) => m.sender === 'user')?.content || '' : '';

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, chatBusy]);

  return (
    <div
      className={`rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col ${
        compact ? 'h-full border-0 rounded-none overflow-hidden' : ''
      } ${fill ? 'flex-1 min-h-0' : ''}`}
    >
      {!compact && (
        <div className="relative z-20 px-4 py-3 rounded-t-[12px] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2">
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

      <div
        className={`p-4 space-y-3.5 overflow-y-auto flex-1 ${
          fill ? 'min-h-0 p-3.5' : compact ? 'max-h-[340px] sm:max-h-[380px] p-3.5' : 'sm:p-5 max-h-[460px]'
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

            {narration.supported && msg.sender !== 'user' && msg.content && (
              <button
                type="button"
                onClick={() => narration.toggle(msg.id, msg.content)}
                aria-label={narration.speakingId === msg.id ? 'Detener la narración' : 'Escuchar esta respuesta'}
                className={`-mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] text-[10px] font-medium cursor-pointer transition-colors ${
                  narration.speakingId === msg.id
                    ? 'text-[var(--accent-text)] bg-[var(--accent-primary)]/10'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {narration.speakingId === msg.id ? <Square size={10} /> : <Volume2 size={11} />}
                {narration.speakingId === msg.id ? 'Detener' : 'Escuchar'}
              </button>
            )}

            {Array.isArray(msg.tool_executions) && msg.tool_executions.length > 0 && (
              <div className={`flex flex-col gap-1.5 ${compact ? 'max-w-[92%]' : 'max-w-[90%] sm:max-w-[82%]'}`}>
                {msg.tool_executions.map((exec, idx) => (
                  <div
                    key={`${msg.id}-tool-${idx}`}
                    className={`px-3 py-2 rounded-[8px] border text-xs flex items-start gap-2 ${
                      exec.ok && !exec.pending_confirmation
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--text-primary)]'
                        : 'bg-amber-500/10 border-amber-500/35 text-[var(--text-primary)]'
                    }`}
                  >
                    {exec.ok && !exec.pending_confirmation ? (
                      <CheckCircle2 size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase font-bold text-[var(--text-secondary)] block">
                        {exec.tool_name} · {exec.operation}
                      </span>
                      <span>{exec.ok ? exec.summary : exec.error}</span>
                      {exec.data?.risk_assessment && (
                        <RiskAssessmentCard assessment={exec.data.risk_assessment} maxRisks={compact ? 3 : 5} />
                      )}
                      {exec.pending_confirmation && onSendChat && !chatBusy && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSendChat(`confirmo ${exec.data?.decision_id || ''}`.trim())}
                            className="px-2.5 py-1 rounded-[6px] bg-red-500/90 hover:bg-red-500 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Confirmar cambio
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendChat(`cancelar ${exec.data?.decision_id || ''}`.trim())}
                            className="px-2.5 py-1 rounded-[6px] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {chatBusy && <PathcomThinkingIndicator prompt={pendingPrompt} compact={compact || fill} />}
        <div ref={scrollEndRef} />
      </div>

      <div className={`border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 flex flex-col gap-2.5 ${compact ? 'p-3' : 'p-4 gap-3 rounded-b-[12px]'}`}>
        {historyNotice && (
          <p role="status" className="text-[10px] leading-snug text-amber-300">
            {historyNotice}
          </p>
        )}
        {narration.supported && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (narration.settings.autoplay) narration.stop();
                  narration.updateSettings({ autoplay: !narration.settings.autoplay });
                }}
                aria-pressed={narration.settings.autoplay}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border text-[11px] font-medium cursor-pointer transition-colors ${
                  narration.settings.autoplay
                    ? 'border-[var(--accent-primary)] text-[var(--accent-text)] bg-[var(--accent-primary)]/10'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {narration.settings.autoplay ? <Volume2 size={12} /> : <VolumeX size={12} />}
                {narration.settings.autoplay ? 'Narración activada' : 'Narrar respuestas'}
              </button>
              <button
                type="button"
                onClick={() => setShowVoiceSettings((v) => !v)}
                aria-expanded={showVoiceSettings}
                aria-label="Ajustes de voz"
                className="inline-flex items-center px-1.5 py-1 rounded-[6px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <SlidersHorizontal size={12} />
              </button>
              {narration.speakingId && (
                <button
                  type="button"
                  onClick={narration.stop}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium text-[var(--accent-text)] cursor-pointer"
                >
                  <Square size={10} /> Detener
                </button>
              )}
            </div>
            {showVoiceSettings && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <label className="flex items-center gap-1.5 min-w-0">
                  Voz
                  <select
                    value={narration.activeVoice?.voiceURI || ''}
                    onChange={(e) => narration.updateSettings({ voiceURI: e.target.value || null })}
                    className="max-w-[200px] rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {narration.voices.length === 0 && <option value="">Voz del sistema</option>}
                    {narration.voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  Velocidad
                  <select
                    value={narration.settings.rate}
                    onChange={(e) => narration.updateSettings({ rate: Number(e.target.value) })}
                    className="rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {NARRATION_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}×
                      </option>
                    ))}
                  </select>
                </label>
                {narration.voices.length === 0 && (
                  <span className="text-[10px] text-amber-300">Tu navegador no tiene voces en español instaladas; se usará la voz por defecto.</span>
                )}
              </div>
            )}
          </div>
        )}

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
