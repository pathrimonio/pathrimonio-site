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
import { toolCardLabel, visibleToolCards } from '../../lib/pathcom/toolCards';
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
  historyNotice = null,
  engineNotice = null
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
      className={`rounded-lg border border-rule bg-card flex flex-col ${
        compact ? 'h-full border-0 rounded-none overflow-hidden' : ''
      } ${fill ? 'flex-1 min-h-0' : ''}`}
    >
      {!compact && (
        <div className="relative z-20 px-4 py-3 rounded-t-[12px] border-b border-rule bg-raised flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <Bot size={15} className="text-amber-text" />
            <span>Consola Conversacional Pathcom</span>
          </div>
          <div className="flex items-center gap-2">
            {headerExtra}
            <span className="font-mono text-xs text-muted">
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
              className={`max-w-[90%] rounded-lg leading-relaxed whitespace-pre-line ${
                compact ? 'px-3 py-2 text-xs' : 'sm:max-w-[82%] px-4 py-3 text-xs sm:text-sm'
              } ${
                msg.sender === 'user'
                  ? 'bg-amber text-amber-on font-medium'
                  : msg.rbac_denied
                    ? 'bg-error/10 border border-error/35 text-ink'
                    : 'bg-ground border border-rule text-ink'
              }`}
            >
              {msg.content}
            </div>

            {narration.supported && msg.sender !== 'user' && msg.content && (
              <button
                type="button"
                onClick={() => narration.toggle(msg.id, msg.content)}
                aria-label={narration.speakingId === msg.id ? 'Detener la narración' : 'Escuchar esta respuesta'}
                className={`-mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] text-xs font-medium cursor-pointer transition-colors ${
                  narration.speakingId === msg.id
                    ? 'text-amber-text bg-amber/10'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {narration.speakingId === msg.id ? <Square size={10} /> : <Volume2 size={11} />}
                {narration.speakingId === msg.id ? 'Detener' : 'Escuchar'}
              </button>
            )}

            {visibleToolCards(msg.tool_executions).length > 0 && (
              <div className={`flex flex-col gap-1.5 ${compact ? 'max-w-[92%]' : 'max-w-[90%] sm:max-w-[82%]'}`}>
                {visibleToolCards(msg.tool_executions).map((exec, idx) => (
                  <div
                    key={`${msg.id}-tool-${idx}`}
                    className={`px-3 py-2 rounded-[8px] border text-xs flex items-start gap-2 ${
                      exec.ok && !exec.pending_confirmation
                        ? 'bg-ok/10 border-ok/30 text-ink'
                        : 'bg-warn/10 border-warn/35 text-ink'
                    }`}
                  >
                    {exec.ok && !exec.pending_confirmation ? (
                      <CheckCircle2 size={14} className="text-ok shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={14} className="text-warn shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                      <span className="text-xs font-bold text-ink-2 block">{toolCardLabel(exec)}</span>
                      <span>{exec.ok ? exec.summary : exec.error}</span>
                      {exec.data?.risk_assessment && (
                        <RiskAssessmentCard assessment={exec.data.risk_assessment} maxRisks={compact ? 3 : 5} />
                      )}
                      {exec.pending_confirmation && onSendChat && !chatBusy && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSendChat(`confirmo ${exec.data?.decision_id || ''}`.trim())}
                            className="px-2.5 py-1 rounded-[4px] bg-error/90 hover:bg-error text-xs font-bold text-ink cursor-pointer"
                          >
                            Confirmar cambio
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendChat(`cancelar ${exec.data?.decision_id || ''}`.trim())}
                            className="px-2.5 py-1 rounded-[4px] border border-rule text-xs font-semibold text-ink-2 cursor-pointer"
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

      <div className={`border-t border-rule bg-ground/60 flex flex-col gap-2.5 ${compact ? 'p-3' : 'p-4 gap-3 rounded-b-[12px]'}`}>
        {engineNotice && (
          <p role="status" className="text-xs leading-snug text-warn">
            {engineNotice}
          </p>
        )}
        {historyNotice && (
          <p role="status" className="text-xs leading-snug text-warn">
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
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-xs font-medium cursor-pointer transition-colors ${
                  narration.settings.autoplay
                    ? 'border-ink text-amber-text bg-amber/10'
                    : 'border-rule text-ink-2 hover:text-ink'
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
                className="inline-flex items-center px-1.5 py-1 rounded-[4px] border border-rule text-ink-2 hover:text-ink cursor-pointer"
              >
                <SlidersHorizontal size={12} />
              </button>
              {narration.speakingId && (
                <button
                  type="button"
                  onClick={narration.stop}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-xs font-medium text-amber-text cursor-pointer"
                >
                  <Square size={10} /> Detener
                </button>
              )}
            </div>
            {showVoiceSettings && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
                <label className="flex items-center gap-1.5 min-w-0">
                  Voz
                  <select
                    value={narration.activeVoice?.voiceURI || ''}
                    onChange={(e) => narration.updateSettings({ voiceURI: e.target.value || null })}
                    className="max-w-[200px] rounded-[4px] bg-card border border-rule px-1.5 py-1 text-xs text-ink"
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
                    className="rounded-[4px] bg-card border border-rule px-1.5 py-1 text-xs text-ink"
                  >
                    {NARRATION_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}×
                      </option>
                    ))}
                  </select>
                </label>
                {narration.voices.length === 0 && (
                  <span className="text-xs text-warn">Tu navegador no tiene voces en español instaladas; se usará la voz por defecto.</span>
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
            className={`flex-1 rounded-[8px] bg-card border border-rule-strong text-ink focus:outline-none focus:border-ink ${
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
