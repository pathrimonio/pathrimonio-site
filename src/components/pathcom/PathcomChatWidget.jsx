import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X, Maximize2, Bot } from 'lucide-react';
import {
  buildClientActor,
  fetchPathcomBootstrap,
  fetchPathcomChatHistory,
  fetchPathcomUsage,
  sendPathcomChat
} from '../../services/pathcomService';
import PathcomChatPanel from './PathcomChatPanel';
import PathcomTokenUsage from './PathcomTokenUsage';

const ROLE_DISPLAY = {
  guest: 'Visitante',
  user: 'Usuario',
  partner: 'Socio',
  collaborator: 'Colaborador',
  admin: 'Admin'
};

/**
 * Icono flotante persistente de chat y drawer compacto para interactuar con Pathcom.
 */
export default function PathcomChatWidget({
  currentUser = null,
  activeProjectId = null,
  workspaceData = null,
  onOpenFullPathcom,
  onSiteProjectsChange
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [actor, setActor] = useState(() => buildClientActor(currentUser));
  const [messages, setMessages] = useState([]);
  const [promptInput, setPromptInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [tokenUsage, setTokenUsage] = useState(null);
  const [tokenUsageLoading, setTokenUsageLoading] = useState(false);
  const [lastTurnUsage, setLastTurnUsage] = useState(null);

  const loadTokenUsage = async () => {
    setTokenUsageLoading(true);
    try {
      setTokenUsage(await fetchPathcomUsage());
    } finally {
      setTokenUsageLoading(false);
    }
  };

  // Las respuestas que llegan tras cambiar de proyecto pertenecen a otra conversación y no deben pintarse aquí.
  const chatProjectRef = useRef(activeProjectId);
  chatProjectRef.current = activeProjectId;
  const projectName = workspaceData?.activeProject?.id !== 'all' ? workspaceData?.activeProject?.name : null;

  const applyChatHistory = (history, historyActor, projectId) => {
    if (projectId !== chatProjectRef.current) return;
    setMessages(
      history?.length
        ? history
        : [
            {
              id: 'widget-welcome-pathcom',
              sender: 'assistant',
              content:
                historyActor.roleCode === 'guest'
                  ? 'Hola, soy Pathcom. Puedo mostrarte proyectos publicados en pathrimonio.site y rutas validadas en Pathrimonio Market.'
                  : `Hola ${historyActor.userName}, soy Pathcom (${ROLE_DISPLAY[historyActor.roleCode] || historyActor.roleCode}). Pregúntame o registra tu avance de hoy con hora exacta.`,
              tool_executions: []
            }
          ]
    );
  };

  const loadChatBootstrap = async () => {
    const projectId = activeProjectId;
    const data = await fetchPathcomBootstrap(currentUser, { projectId });
    setActor(data.actor);
    if (data.siteProjects?.length) {
      onSiteProjectsChange?.(data.siteProjects);
    }
    applyChatHistory(data.messages, data.actor, projectId);
    setHydrated(true);
    if (data.actor?.authenticated) loadTokenUsage();
  };

  useEffect(() => {
    setActor(buildClientActor(currentUser));
    if (isOpen) {
      loadChatBootstrap();
    } else {
      setHydrated(false);
    }
  }, [currentUser?.email, currentUser?.role]);

  useEffect(() => {
    if (isOpen && !hydrated) {
      loadChatBootstrap();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setHydrated(false);
      return;
    }
    const projectId = activeProjectId;
    fetchPathcomChatHistory(currentUser, projectId).then((history) => applyChatHistory(history, actor, projectId));
  }, [activeProjectId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleSendChat = async (textOverride = null) => {
    const text = String(textOverride ?? promptInput).trim();
    if (!text || chatBusy) return;
    if (!textOverride) setPromptInput('');

    setMessages((prev) => [
      ...prev,
      {
        id: `widget-u-${Date.now()}`,
        sender: 'user',
        content: text,
        tool_executions: []
      }
    ]);

    setChatBusy(true);
    const projectId = activeProjectId;
    const appendIfSameProject = (bubble) => {
      if (projectId === chatProjectRef.current) setMessages((prev) => [...prev, bubble]);
    };
    try {
      const res = await sendPathcomChat(text, currentUser, {
        projectId,
        projectName,
        projectRole: workspaceData?.viewer?.projectRole || null,
        workspaceData
      });
      appendIfSameProject({
        id: `widget-a-${Date.now()}`,
        sender: 'assistant',
        content: res.reply_text,
        tool_executions: res.tool_executions || [],
        rbac_denied: Boolean(res.rbac_denied)
      });
      if (res.usage) setLastTurnUsage(res.usage);
      if (actor.authenticated) loadTokenUsage();
      if ((res.tool_executions || []).some((t) => t.ok)) {
        const refreshed = await fetchPathcomBootstrap(currentUser);
        if (refreshed?.siteProjects) {
          onSiteProjectsChange?.(refreshed.siteProjects);
        }
      }
    } catch (err) {
      appendIfSameProject({
        id: `widget-err-${Date.now()}`,
        sender: 'assistant',
        content: err?.message || 'No se pudo conectar con Pathcom.',
        rbac_denied: err?.status === 403
      });
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-4 lg:bottom-6 lg:right-6 z-[75]">
      {isOpen ? (
        <section
          role="dialog"
          aria-label="Chat interactivo con Pathcom"
          className="w-[calc(100vw-2rem)] sm:w-[390px] max-h-[78vh] rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden flex flex-col animate-fadeIn"
        >
          <div className="relative z-20 px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] flex items-center justify-center shrink-0">
                <Bot size={15} strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    Pathcom
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-[var(--accent-soft)] border border-[var(--accent-border)] font-mono text-[9px] font-semibold text-[var(--accent-text)]">
                    {ROLE_DISPLAY[actor.roleCode] || actor.roleCode}
                  </span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] block truncate">
                  {projectName ? `Historial · ${projectName}` : 'Operaciones, rutas y Market'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {actor.authenticated && (
                <PathcomTokenUsage
                  usage={tokenUsage}
                  lastTurn={lastTurnUsage}
                  loading={tokenUsageLoading}
                  onRefresh={loadTokenUsage}
                />
              )}
              {onOpenFullPathcom && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenFullPathcom();
                  }}
                  title="Abrir vista completa de Pathcom"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-page)] transition-colors cursor-pointer"
                >
                  <Maximize2 size={12} />
                  <span className="hidden sm:inline">Expandir</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar chat con Pathcom"
                className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-page)] transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <PathcomChatPanel
            compact
            actor={actor}
            messages={messages}
            promptInput={promptInput}
            onPromptChange={setPromptInput}
            onSendChat={handleSendChat}
            chatBusy={chatBusy}
          />
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Abrir chat con Pathcom"
          title="Chatear con Pathcom"
          className="group inline-flex items-center gap-2.5 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-text-on-solid)] border border-black/10 shadow-xl px-3.5 py-3 sm:px-4 sm:py-2.5 transition-all duration-150 hover:scale-[1.04] active:scale-[0.96] cursor-pointer"
        >
          <span className="relative flex items-center justify-center">
            <MessageSquare size={18} strokeWidth={2.2} />
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--accent-primary)]"
            />
          </span>
          <span className="hidden sm:inline text-xs font-bold tracking-tight">
            Chat Pathcom
          </span>
        </button>
      )}
    </div>
  );
}
