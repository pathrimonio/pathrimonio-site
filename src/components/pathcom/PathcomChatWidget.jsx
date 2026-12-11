import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, X, Maximize2, Bot, PanelRightClose, PanelRightOpen } from 'lucide-react';
import {
  buildClientActor,
  fetchPathcomBootstrap,
  fetchPathcomChatHistory,
  fetchPathcomUsage,
  sendPathcomChat
} from '../../services/pathcomService';
import { toClientHistoryPayload } from '../../lib/pathcom/chatHistory';
import PathcomChatPanel from './PathcomChatPanel';
import PathcomTokenUsage from './PathcomTokenUsage';
import { PATHBOT_WIDTH } from '../portal/usePortalLayout';

const ROLE_DISPLAY = {
  guest: 'Visitante',
  user: 'Usuario',
  partner: 'Socio',
  collaborator: 'Colaborador',
  admin: 'Admin'
};

/**
 * Pathcom en el portal: barra lateral derecha comprimible en pantallas anchas (`docked`)
 * o botón flotante con drawer compacto en pantallas chicas.
 */
export default function PathcomChatWidget({
  currentUser = null,
  activeProjectId = null,
  workspaceData = null,
  onOpenFullPathcom,
  onSiteProjectsChange,
  docked = false,
  collapsed = false,
  onCollapsedChange
}) {
  const [floatingOpen, setFloatingOpen] = useState(false);
  const isOpen = docked ? !collapsed : floatingOpen;
  const setIsOpen = (open) => (docked ? onCollapsedChange?.(!open) : setFloatingOpen(open));
  const [hydrated, setHydrated] = useState(false);
  const [actor, setActor] = useState(() => buildClientActor(currentUser));
  const [messages, setMessages] = useState([]);
  const [promptInput, setPromptInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [tokenUsage, setTokenUsage] = useState(null);
  const [tokenUsageLoading, setTokenUsageLoading] = useState(false);
  const [lastTurnUsage, setLastTurnUsage] = useState(null);
  const [historyNotPersisted, setHistoryNotPersisted] = useState(false);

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
    // Sin hidratar todavía, la carga inicial la hace el efecto de apertura (la barra acoplada nace abierta).
    if (isOpen && hydrated) {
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

  // La barra lateral no se cierra con Escape: esa tecla la usan los modales del portal que se abren encima.
  useEffect(() => {
    if (!isOpen || docked) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setFloatingOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, docked]);

  const handleSendChat = async (textOverride = null) => {
    const text = String(textOverride ?? promptInput).trim();
    if (!text || chatBusy) return;
    if (!textOverride) setPromptInput('');
    const history = toClientHistoryPayload(messages);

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
        workspaceData,
        history
      });
      setHistoryNotPersisted(res.history_persisted === false);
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

  const header = (
    <div
      className={`relative z-20 px-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-2 ${
        docked ? 'h-14 shrink-0' : 'py-2.5'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-full bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] flex items-center justify-center shrink-0">
          <Bot size={15} strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--text-primary)] truncate">Pathcom</span>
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
          <PathcomTokenUsage usage={tokenUsage} lastTurn={lastTurnUsage} loading={tokenUsageLoading} onRefresh={loadTokenUsage} />
        )}
        {onOpenFullPathcom && (
          <button
            type="button"
            onClick={() => {
              if (!docked) setFloatingOpen(false);
              onOpenFullPathcom();
            }}
            title="Abrir vista completa de Pathcom"
            aria-label="Abrir vista completa de Pathcom"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-page)] transition-colors cursor-pointer"
          >
            <Maximize2 size={12} />
            {!docked && <span className="hidden sm:inline">Expandir</span>}
          </button>
        )}
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label={docked ? 'Comprimir panel de Pathcom' : 'Cerrar chat con Pathcom'}
          title={docked ? 'Comprimir panel' : 'Cerrar'}
          className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-page)] transition-colors cursor-pointer"
        >
          {docked ? <PanelRightClose size={15} /> : <X size={15} />}
        </button>
      </div>
    </div>
  );

  const panel = (
    <PathcomChatPanel
      compact
      fill={docked}
      actor={actor}
      messages={messages}
      promptInput={promptInput}
      onPromptChange={setPromptInput}
      onSendChat={handleSendChat}
      chatBusy={chatBusy}
      historyNotice={historyNotPersisted ? 'El servidor no pudo guardar este historial; queda guardado solo en este navegador.' : null}
    />
  );

  if (docked) {
    const dockClass =
      'fixed top-0 right-0 bottom-0 z-30 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] flex flex-col';
    if (!isOpen) {
      return (
        <aside aria-label="Pathcom comprimido" className={`${dockClass} items-center gap-3 py-3`} style={{ width: PATHBOT_WIDTH.collapsed }}>
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Expandir panel de Pathcom"
            title="Expandir Pathcom"
            className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            <PanelRightOpen size={16} />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            tabIndex={-1}
            aria-hidden="true"
            className="flex flex-col items-center gap-2 cursor-pointer group"
          >
            <span className="relative w-8 h-8 rounded-full bg-[var(--accent-primary)] text-[var(--accent-text-on-solid)] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Bot size={15} strokeWidth={2.2} />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)]" />
            </span>
            <span className="text-[11px] font-bold tracking-wide text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] [writing-mode:vertical-rl] rotate-180">
              Pathcom
            </span>
          </button>
        </aside>
      );
    }
    return (
      <aside aria-label="Chat con Pathcom" className={dockClass} style={{ width: PATHBOT_WIDTH.expanded }}>
        {header}
        {panel}
      </aside>
    );
  }

  return (
    <div className="fixed bottom-5 right-4 lg:bottom-6 lg:right-6 z-[75]">
      {isOpen ? (
        <section
          role="dialog"
          aria-label="Chat interactivo con Pathcom"
          className="w-[calc(100vw-2rem)] sm:w-[390px] max-h-[78vh] rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden flex flex-col animate-fadeIn"
        >
          {header}
          {panel}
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
          <span className="hidden sm:inline text-xs font-bold tracking-tight">Chat Pathcom</span>
        </button>
      )}
    </div>
  );
}
