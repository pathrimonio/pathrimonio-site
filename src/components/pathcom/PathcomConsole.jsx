import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Clock,
  Store,
  FolderGit2,
  ShieldCheck,
  ArrowLeft,
  Lock,
  BarChart3
} from 'lucide-react';
import {
  DEFAULT_PATHCOM_MODULE_FLAGS,
  applyPathcomIntelligenceAction,
  assessPathcomIntelligenceAction,
  detectBrowserTimezone,
  fetchPathcomDecisions,
  fetchPathcomBootstrap,
  fetchPathcomChatHistory,
  fetchPathcomIntelligence,
  fetchPathcomMemories,
  fetchPathcomUsage,
  forgetPathcomMemory,
  recordPathcomDecision,
  resolvePathcomApproval,
  sendPathcomChat,
  validateMarketPath
} from '../../services/pathcomService';
import PathTimeline from './PathTimeline';
import PathMarketView from './PathMarketView';
import PathcomChatPanel from './PathcomChatPanel';
import { toClientHistoryPayload } from '../../lib/pathcom/chatHistory';
import PathcomIntelligenceView from './PathcomIntelligenceView';
import PathcomTokenUsage from './PathcomTokenUsage';
import PathcomMemoryPanel from './PathcomMemoryPanel';
import RiskConfirmDialog from './risk/RiskConfirmDialog';
import ProjectsOpsTab from './console/ProjectsOpsTab';
import TimelineTab from './console/TimelineTab';
import { rememberActivityView } from '../../lib/portal/activityFeed';
import { isPathcomStaffRole } from '../../lib/pathcom/rbacPolicy';

const ROLE_DISPLAY = {
  guest: 'Visitante',
  user: 'Usuario',
  partner: 'Socio',
  collaborator: 'Colaborador',
  admin: 'Admin'
};

export default function PathcomConsole({
  currentUser = null,
  isStandalonePage = false,
  workspaceData = null,
  onNavigatePortalTab,
  onRegisterActorFromPathcom,
  onBindDataFromPathcom,
  onFixDataModelFromPathcom,
  onAssignMemberFromPathcom,
  onDeprecateTableFromPathcom,
  onBackHome,
  onOpenPortal,
  onSiteProjectsChange,
  onNotify
}) {
  const [activeViewTab, setActiveViewTab] = useState('console');
  const [loading, setLoading] = useState(true);
  const [actor, setActor] = useState({ roleCode: 'guest', authenticated: false, userName: 'Visitante' });
  const [featureFlags, setFeatureFlags] = useState(DEFAULT_PATHCOM_MODULE_FLAGS);
  const [messages, setMessages] = useState([]);
  const [historyNotPersisted, setHistoryNotPersisted] = useState(false);
  const [engineNotice, setEngineNotice] = useState(null);
  const [logs, setLogs] = useState([]);
  const [marketPaths, setMarketPaths] = useState([]);
  const [siteProjects, setSiteProjects] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [standaloneIntelProjectId, setStandaloneIntelProjectId] = useState('all');
  // Dentro del portal el alcance lo fija el selector "Proyecto Activo"; un segundo selector aquí desincronizaba la auditoría.
  const isScopeLockedToWorkspace = Boolean(workspaceData?.activeProjectId);
  const selectedIntelProjectId = isScopeLockedToWorkspace ? workspaceData.activeProjectId : standaloneIntelProjectId;
  const workspaceProject = workspaceData?.activeProject || null;
  const viewer = workspaceData?.viewer || null;
  const teamSize = workspaceData?.teamMembers?.length || 0;
  const [intelligenceReport, setIntelligenceReport] = useState(null);
  const [intelLoading, setIntelLoading] = useState(false);

  const [tokenUsage, setTokenUsage] = useState(null);
  const [tokenUsageLoading, setTokenUsageLoading] = useState(false);
  const [lastTurnUsage, setLastTurnUsage] = useState(null);
  const [memories, setMemories] = useState([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [decisions, setDecisions] = useState([]);
  const [decisionsLoading, setDecisionsLoading] = useState(false);
  const [riskPrompt, setRiskPrompt] = useState(null);

  const [promptInput, setPromptInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  // Las respuestas que llegan tras cambiar de proyecto pertenecen a otra conversación y no deben pintarse aquí.
  const chatProjectRef = useRef(selectedIntelProjectId);
  chatProjectRef.current = selectedIntelProjectId;
  const hasActiveProject = Boolean(workspaceProject?.name && workspaceProject.id !== 'all');
  const chatScopeLabel = useMemo(() => {
    if (selectedIntelProjectId === 'all') return 'General';
    const project = (workspaceData?.projects || siteProjects).find((p) => String(p.id) === String(selectedIntelProjectId));
    return project?.name || workspaceProject?.name || selectedIntelProjectId;
  }, [selectedIntelProjectId, workspaceData?.projects, siteProjects, workspaceProject?.name]);

  const buildWelcomeMessage = (welcomeActor) => ({
    id: 'welcome-pathcom',
    sender: 'assistant',
    content:
      welcomeActor.roleCode === 'guest'
        ? 'Hola, soy Pathcom. Puedes explorar los proyectos publicados en pathrimonio.site y las rutas verificadas de Pathrimonio Market. Inicia sesión para registrar tus avances con hora exacta.'
        : `Hola ${welcomeActor.userName}, soy Pathcom (rol activo: ${ROLE_DISPLAY[welcomeActor.roleCode] || welcomeActor.roleCode}${hasActiveProject ? ` · proyecto ${workspaceProject.name}` : ''}). ¿Revisamos roles, vistas redundantes, datos sin mostrar o indicadores del proyecto?`,
    tool_executions: []
  });

  const applyChatHistory = (history, historyActor, projectId) => {
    if (projectId !== chatProjectRef.current) return;
    setMessages(history?.length ? history : [buildWelcomeMessage(historyActor)]);
  };

  // El HTML prerenderizado sale con la zona del servidor de build: leerla al montar evita que la hidratación falle.
  const [clientTz, setClientTz] = useState('America/Lima');
  useEffect(() => setClientTz(detectBrowserTimezone()), []);
  const isStaff = isPathcomStaffRole(actor.roleCode);
  const canSyncPathway = ['partner', 'collaborator', 'admin'].includes(actor.roleCode);
  const pendingCount = approvals.filter((a) => a.status === 'PENDING').length;

  const loadTokenUsage = async () => {
    setTokenUsageLoading(true);
    try {
      setTokenUsage(await fetchPathcomUsage());
    } finally {
      setTokenUsageLoading(false);
    }
  };

  const loadDecisions = async (projectId = selectedIntelProjectId) => {
    if (!currentUser) {
      setDecisions([]);
      return;
    }
    setDecisionsLoading(true);
    try {
      const res = await fetchPathcomDecisions(currentUser, projectId);
      if (projectId === chatProjectRef.current) setDecisions(res.decisions);
    } finally {
      setDecisionsLoading(false);
    }
  };

  const askRiskConfirmation = (assessment) =>
    new Promise((resolve) => {
      setRiskPrompt({
        assessment,
        resolve: (accepted) => {
          setRiskPrompt(null);
          resolve(accepted);
        }
      });
    });

  const loadMemories = async (projectId = selectedIntelProjectId) => {
    if (!currentUser) {
      setMemories([]);
      return;
    }
    setMemoriesLoading(true);
    try {
      const res = await fetchPathcomMemories(currentUser, projectId);
      if (projectId === chatProjectRef.current) setMemories(res.memories);
    } finally {
      setMemoriesLoading(false);
    }
  };

  const handleForgetMemory = async (memory) => {
    if (!window.confirm(`¿Olvidar "${memory.title}"? Pathcom dejará de usarla.`)) return;
    const removed = await forgetPathcomMemory(currentUser, memory.id);
    if (removed) setMemories((prev) => prev.filter((m) => m.id !== memory.id));
    onNotify?.(removed ? 'Memoria olvidada.' : 'No se pudo olvidar la memoria.');
  };

  // keepChat: tras una herramienta solo se refrescan datos; recargar el historial pisaría la conversación en pantalla.
  const loadBootstrap = async ({ keepChat = false } = {}) => {
    const projectId = selectedIntelProjectId;
    setLoading(true);
    try {
      const data = await fetchPathcomBootstrap(currentUser, { projectId });
      setActor(data.actor);
      setFeatureFlags(data.featureFlags || DEFAULT_PATHCOM_MODULE_FLAGS);
      setMarketPaths(data.marketPaths || []);
      setSiteProjects(data.siteProjects || []);
      setLogs(data.logs || []);
      setApprovals(data.approvals || []);
      onSiteProjectsChange?.(data.siteProjects || []);
      if (!keepChat) applyChatHistory(data.messages, data.actor, projectId);
    } finally {
      setLoading(false);
    }
  };

  const enrichedWorkspaceData = useMemo(() => {
    if (!workspaceData) return null;
    return {
      ...workspaceData,
      pathLogs: logs,
      marketPaths
    };
  }, [workspaceData, logs, marketPaths]);

  const loadIntelligence = async (projectScope = selectedIntelProjectId) => {
    if (!currentUser) {
      setIntelligenceReport(null);
      return;
    }
    setIntelLoading(true);
    try {
      const res = await fetchPathcomIntelligence(currentUser, {
        projectId: projectScope || 'all',
        focus: 'all',
        workspaceData: enrichedWorkspaceData
      });
      setIntelligenceReport(res?.report || null);
    } catch (_) {
      setIntelligenceReport(null);
    } finally {
      setIntelLoading(false);
    }
  };

  useEffect(() => {
    loadBootstrap();
    if (currentUser) loadTokenUsage();
  }, [currentUser?.email, currentUser?.role]);

  useEffect(() => {
    loadMemories(selectedIntelProjectId);
    loadDecisions(selectedIntelProjectId);
  }, [currentUser?.email, selectedIntelProjectId]);

  const isFirstChatScopeRef = useRef(true);
  useEffect(() => {
    if (isFirstChatScopeRef.current) {
      isFirstChatScopeRef.current = false;
      return;
    }
    const projectId = selectedIntelProjectId;
    // Mientras llega el historial nuevo, un mensaje rápido no debe viajar con la conversación del proyecto anterior.
    setMessages([]);
    fetchPathcomChatHistory(currentUser, projectId).then((history) => applyChatHistory(history, actor, projectId));
  }, [selectedIntelProjectId]);

  useEffect(() => {
    loadIntelligence(selectedIntelProjectId);
  }, [
    currentUser?.email,
    currentUser?.role,
    selectedIntelProjectId,
    workspaceData?.actors,
    workspaceData?.stories,
    workspaceData?.interfaces,
    workspaceData?.dataModels,
    workspaceData?.businessFlows,
    workspaceData?.businessRules,
    workspaceData?.teamMembers,
    workspaceData?.viewer,
    logs.length,
    marketPaths.length
  ]);

  const handleSendChat = async (textOverride = null) => {
    const text = String(textOverride ?? promptInput).trim();
    if (!text || chatBusy) return;
    if (!textOverride) setPromptInput('');
    const history = toClientHistoryPayload(messages);

    const userBubble = {
      id: `local-u-${Date.now()}`,
      sender: 'user',
      content: text,
      tool_executions: []
    };
    setMessages((prev) => [...prev, userBubble]);
    setChatBusy(true);
    const projectId = selectedIntelProjectId;
    const appendIfSameProject = (bubble) => {
      if (projectId === chatProjectRef.current) setMessages((prev) => [...prev, bubble]);
    };
    try {
      const res = await sendPathcomChat(text, currentUser, {
        projectId: selectedIntelProjectId,
        projectName: workspaceProject?.name || null,
        projectRole: viewer?.projectRole || null,
        workspaceData: enrichedWorkspaceData,
        history
      });
      setHistoryNotPersisted(res.history_persisted === false);
      setEngineNotice(res.engine_notice || null);
      appendIfSameProject({
        id: `local-a-${Date.now()}`,
        sender: 'assistant',
        content: res.reply_text,
        tool_executions: res.tool_executions || [],
        rbac_denied: Boolean(res.rbac_denied)
      });
      if (res.usage) setLastTurnUsage(res.usage);
      if (currentUser) loadTokenUsage();
      if ((res.tool_executions || []).some((t) => t.ok && t.tool_name === 'memory_tool')) loadMemories(projectId);
      if ((res.tool_executions || []).some((t) => t.data?.risk_assessment || t.tool_name === 'change_risk_tool')) loadDecisions(projectId);
      // El servidor ya persistió la limpieza; el portal mantiene sus tablas en memoria y debe reflejarla.
      const cleanup = (res.tool_executions || []).find(
        (t) => t.ok && t.operation === 'cleanup_redundant_tables' && t.data?.applied?.length
      );
      if (cleanup && onDeprecateTableFromPathcom) {
        const appliedIds = new Set(cleanup.data.applied.map((a) => String(a.id)));
        for (const finding of cleanup.data.deprecable || []) {
          if (appliedIds.has(String(finding.redundant.id))) await onDeprecateTableFromPathcom(finding);
        }
      }
      if ((res.tool_executions || []).some((t) => t.ok && t.tool_name !== 'memory_tool')) {
        await loadBootstrap({ keepChat: true });
      }
    } catch (err) {
      appendIfSameProject({
        id: `local-err-${Date.now()}`,
        sender: 'assistant',
        content: err?.message || 'No se pudo procesar la consulta en Pathcom.',
        rbac_denied: err?.status === 403
      });
    } finally {
      setChatBusy(false);
    }
  };




  const handleResolveApproval = async (payload) => {
    const res = await resolvePathcomApproval(payload, currentUser);
    if (res?.site_projects) {
      setSiteProjects(res.site_projects);
      onSiteProjectsChange?.(res.site_projects);
    }
    onNotify?.(`Solicitud ${payload.id} marcada como ${payload.status}.`);
    await loadBootstrap();
  };

  // En el portal, App aplica los cambios en su estado (y los persiste); fuera de él se usa la API del servidor.
  // Mismo criterio que el chat: con riesgo alto o crítico se muestran impacto y mitigaciones y se pide confirmar.
  const runIntelligenceAction = async ({ applyInPortal, serverPayload, successMessage, errorMessage }) => {
    const payload = serverPayload();
    const assessment = assessPathcomIntelligenceAction(payload, enrichedWorkspaceData);
    const confirmed = assessment?.requiresConfirmation ? await askRiskConfirmation(assessment) : true;
    if (!confirmed) {
      await recordPathcomDecision(currentUser, { payload, status: 'cancelled', assessment, resultSummary: 'Cancelado en Inteligencia' });
      onNotify?.('Cambio cancelado: no se modificó nada.');
      loadDecisions(selectedIntelProjectId);
      return;
    }
    try {
      if (applyInPortal) {
        await applyInPortal();
        // El servidor registra sus propias ejecuciones; las aplicadas en el portal se registran aquí.
        await recordPathcomDecision(currentUser, { payload, status: 'executed', assessment, resultSummary: successMessage });
      } else {
        const res = await applyPathcomIntelligenceAction({ ...payload, risk_confirmed: Boolean(assessment?.requiresConfirmation) }, currentUser);
        onNotify?.(res?.summary || successMessage);
      }
      await loadIntelligence(selectedIntelProjectId);
    } catch (err) {
      if (applyInPortal) await recordPathcomDecision(currentUser, { payload, status: 'failed', assessment, resultSummary: err?.message || errorMessage });
      onNotify?.(err?.message || errorMessage);
    } finally {
      loadDecisions(selectedIntelProjectId);
    }
  };

  const handleRegisterMissingActor = (ghost) =>
    runIntelligenceAction({
      applyInPortal: onRegisterActorFromPathcom && (() => onRegisterActorFromPathcom(ghost.suggestedActor)),
      serverPayload: () => ({
        operation: 'register_missing_actor',
        project_id: ghost.projectId,
        name: ghost.roleName,
        kind: ghost.suggestedActor?.kind || 'business',
        category: ghost.suggestedActor?.category || 'Operativo',
        permission_level: ghost.suggestedActor?.permissionLevel || 'Operación Estándar',
        system_areas: ghost.suggestedActor?.systemAreas || [],
        description: ghost.suggestedActor?.description
      }),
      successMessage: `Rol "${ghost.roleName}" registrado en Actores & Roles.`,
      errorMessage: 'No se pudo crear la ficha del rol.'
    });

  const handleBindDataField = (field) =>
    runIntelligenceAction({
      applyInPortal: onBindDataFromPathcom && (() => onBindDataFromPathcom(field)),
      serverPayload: () => ({
        operation: 'bind_data_to_interface',
        interface_id: field.targetInterfaceId,
        data_model_id: field.dataModelId,
        attribute_id: field.attributeId,
        table_name: field.tableName,
        table_label: field.tableLabel,
        attribute: field.attribute,
        data_type: field.dataType,
        is_primary: field.isPrimary,
        foreign_key: field.foreignKey
      }),
      successMessage: `Campo "${field.tableName}.${field.attribute}" vinculado a la interfaz.`,
      errorMessage: 'No se pudo vincular el campo a la interfaz.'
    });

  const handleApplySchemaFix = (fix) =>
    runIntelligenceAction({
      applyInPortal: onFixDataModelFromPathcom && (() => onFixDataModelFromPathcom(fix)),
      serverPayload: () => ({
        operation: 'apply_data_model_fix',
        data_model_id: fix.dataModelId,
        attribute: fix.attribute,
        fix_type: fix.fixType,
        foreign_key: fix.foreignKey
      }),
      successMessage: `Relación estructural actualizada en ${fix.attribute}.`,
      errorMessage: 'No se pudo aplicar la mejora en el modelado de datos.'
    });

  const handleDeprecateRedundantTable = (finding) =>
    runIntelligenceAction({
      applyInPortal:
        onDeprecateTableFromPathcom &&
        (async () => {
          await onDeprecateTableFromPathcom(finding);
          onNotify?.(`"${finding.redundant.tableName}" marcada como obsoleta; usa "${finding.canonical.tableName}".`);
        }),
      serverPayload: () => ({
        operation: 'cleanup_redundant_tables',
        project_id: selectedIntelProjectId,
        data_model_ids: [finding.redundant.id],
        apply: true
      }),
      successMessage: 'Limpieza procesada.',
      errorMessage: 'No se pudo retirar la tabla redundante.'
    });

  const handleAssignMember = async (payload) => {
    if (!onAssignMemberFromPathcom) return;
    await onAssignMemberFromPathcom(payload);
    onNotify?.(`${payload.member.name || payload.member.email} asignado al rol.`);
  };

  const priorityCount = intelligenceReport?.priorityActions?.length || 0;
  const timelineInPortal = Boolean(onNavigatePortalTab);
  const openFullTimeline = () => {
    if (!timelineInPortal) {
      setActiveViewTab('timeline');
      return;
    }
    rememberActivityView('progress');
    onNavigatePortalTab('activity');
  };
  const navTabs = [
    { id: 'console', label: 'Consola Pathcom', icon: Bot },
    {
      id: 'intelligence',
      label: `Inteligencia & Gobernanza${priorityCount ? ` (${priorityCount})` : ''}`,
      icon: BarChart3
    },
    // Dentro del portal los avances con hora viven en Actividad, junto al buzón y la bitácora.
    ...(timelineInPortal ? [] : [{ id: 'timeline', label: `Línea de Tiempo (${logs.length})`, icon: Clock }]),
    { id: 'market', label: `Pathrimonio Market (${marketPaths.length})`, icon: Store },
    {
      id: 'ops',
      label: isStaff ? `Proyectos & Aprobaciones (${pendingCount})` : `Proyectos Activos (${siteProjects.length})`,
      icon: isStaff ? ShieldCheck : FolderGit2
    }
  ];

  return (
    <section className="w-full py-10 sm:py-14">
      <div className="site-container">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
          <div>
            {isStandalonePage && onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-ink mb-3 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Volver al inicio</span>
              </button>
            )}
            <h1 className="text-h1 text-ink max-w-[30ch]">
              Operaciones, Rutas Cronológicas y Pathrimonio Market
            </h1>
            <p className="text-body text-ink-2 mt-2 max-w-[68ch]">
              Registra avances reales con hora exacta sellada en servidor, compila conocimiento validado por pares y gestiona proyectos con aprobación humana.
            </p>
            <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-caption text-ink-2">
              <div className="flex items-center gap-1.5"><dt className="text-muted">Agente</dt><dd className="code-chip !py-0">PATHCOM · V1</dd></div>
              <div className="flex items-center gap-1.5"><dt className="text-muted">Rol</dt><dd className="font-semibold text-ink">{ROLE_DISPLAY[actor.roleCode] || actor.roleCode}</dd></div>
              <div className="flex items-center gap-1.5"><dt className="text-muted">Zona horaria</dt><dd className="tabular-nums">{clientTz}</dd></div>
              <div className="flex items-center gap-1.5"><dt className="text-muted">Clubes (Fit)</dt><dd>{featureFlags.clubs_enabled ? 'Activo' : 'Fase Futura'}</dd></div>
            </dl>
            {isScopeLockedToWorkspace && workspaceProject && (
              <div className="mt-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-[8px] border border-rule-strong bg-raised text-xs text-ink">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <FolderGit2 size={13} className="text-amber-text" />
                  <span>{workspaceProject.id === 'all' ? 'Todos los proyectos' : workspaceProject.name}</span>
                </span>
                {viewer && (
                  <span className="text-ink-2">
                    {viewer.name}
                    {viewer.projectRole ? ` · ${viewer.projectRole} en el proyecto` : ''}
                  </span>
                )}
                <span className="text-muted font-mono tabular-nums">
                  {teamSize} miembro(s) en el equipo
                </span>
              </div>
            )}
          </div>

          {!actor.authenticated && onOpenPortal && (
            <button
              type="button"
              onClick={onOpenPortal}
              className="btn-accent h-10 px-4 text-ui shrink-0"
            >
              <Lock size={16} aria-hidden="true" />
              <span>Iniciar sesión para registrar avances</span>
            </button>
          )}
        </div>

        <div role="tablist" aria-label="Secciones de Pathcom" className="flex flex-wrap items-end gap-x-6 mb-6 border-b border-rule">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeViewTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveViewTab(tab.id)}
                className={`relative -mb-px inline-flex h-11 items-center gap-2 text-ui transition-colors duration-[var(--t-quick)] ${
                  active
                    ? 'text-ink font-semibold after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-amber'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs font-mono text-ink-2">
            Cargando consola de Pathcom y registros cronológicos...
          </div>
        ) : (
          <>
            {activeViewTab === 'console' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8">
                  <PathcomChatPanel
                    actor={actor}
                    messages={messages}
                    promptInput={promptInput}
                    onPromptChange={setPromptInput}
                    onSendChat={handleSendChat}
                    chatBusy={chatBusy}
                    engineNotice={engineNotice}
                    historyNotice={
                      historyNotPersisted
                        ? 'El servidor no pudo guardar este historial; queda guardado solo en este navegador.'
                        : null
                    }
                    headerExtra={
                      actor.authenticated && (
                        <>
                          <span
                            title="El historial de mensajes se guarda por proyecto"
                            className="px-1.5 py-0.5 rounded bg-raised border border-rule-strong font-mono text-xs font-semibold text-amber-text"
                          >
                            Historial · {chatScopeLabel}
                          </span>
                          <PathcomMemoryPanel
                            memories={memories}
                            loading={memoriesLoading}
                            scopeLabel={chatScopeLabel}
                            onForget={handleForgetMemory}
                            onOpen={() => loadMemories()}
                          />
                          <PathcomTokenUsage
                            usage={tokenUsage}
                            lastTurn={lastTurnUsage}
                            loading={tokenUsageLoading}
                            onRefresh={loadTokenUsage}
                          />
                        </>
                      )
                    }
                  />
                </div>

                <div className="lg:col-span-4 flex flex-col gap-4">
                  {actor.authenticated && intelligenceReport && (
                    <div className="p-5 rounded-lg border border-rule-strong bg-card flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-ink flex items-center gap-1.5">
                          <BarChart3 size={14} className="text-amber-text" />
                          <span>Salud SDD & BI</span>
                        </span>
                        <span className="font-mono text-xs font-bold text-amber-text">
                          {intelligenceReport.businessIntelligence.globalScore}/100
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2 rounded bg-ground border border-rule">
                          <span className="text-muted block">Roles sin ficha</span>
                          <strong className="font-mono text-ink">
                            {intelligenceReport.rolesGovernance.ghostRoles.length}
                          </strong>
                        </div>
                        <div className="p-2 rounded bg-ground border border-rule">
                          <span className="text-muted block">Vistas solapadas</span>
                          <strong className="font-mono text-ink">
                            {intelligenceReport.viewRedundancies.redundantPairs.length}
                          </strong>
                        </div>
                        <div className="p-2 rounded bg-ground border border-rule">
                          <span className="text-muted block">Datos sin UI</span>
                          <strong className="font-mono text-ink">
                            {intelligenceReport.dataVisibility.unexposedCount}
                          </strong>
                        </div>
                        <div className="p-2 rounded bg-ground border border-rule">
                          <span className="text-muted block">Modelo BD</span>
                          <strong className="font-mono text-ink">
                            {intelligenceReport.dataModelHealth.schemaHealthScore}%
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveViewTab('intelligence')}
                        className="text-xs text-amber-text font-semibold hover:underline self-start cursor-pointer"
                      >
                        Abrir diagnóstico y mejoras →
                      </button>
                    </div>
                  )}

                  <div className="p-5 rounded-lg border border-rule bg-card flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-ink">
                        Últimos registros con hora
                      </span>
                      <button
                        type="button"
                        onClick={openFullTimeline}
                        className="text-xs text-amber-text font-semibold hover:underline cursor-pointer"
                      >
                        Ver todo →
                      </button>
                    </div>
                    <PathTimeline compact logs={logs.slice(0, 3)} />
                  </div>
                </div>
              </div>
            )}

            {activeViewTab === 'intelligence' && (
              <PathcomIntelligenceView
                report={intelligenceReport}
                loading={intelLoading}
                actor={actor}
                projects={workspaceData?.projects || siteProjects}
                interfaces={workspaceData?.interfaces || []}
                teamMembers={workspaceData?.teamMembers || []}
                selectedProjectId={selectedIntelProjectId}
                onProjectChange={isScopeLockedToWorkspace ? null : setStandaloneIntelProjectId}
                onAssignMember={onAssignMemberFromPathcom ? handleAssignMember : null}
                onDeprecateRedundantTable={handleDeprecateRedundantTable}
                onNotify={onNotify}
                onRefresh={() => loadIntelligence(selectedIntelProjectId)}
                onAskPathcom={async (cmd) => {
                  setActiveViewTab('console');
                  await handleSendChat(cmd);
                }}
                onNavigatePortalTab={onNavigatePortalTab}
                onRegisterMissingActor={handleRegisterMissingActor}
                onBindDataToInterface={handleBindDataField}
                onApplyDataModelFix={handleApplySchemaFix}
                onRequireAuth={onOpenPortal}
                decisions={decisions}
                decisionsLoading={decisionsLoading}
                onRefreshDecisions={() => loadDecisions(selectedIntelProjectId)}
              />
            )}

            {activeViewTab === 'timeline' && !timelineInPortal && (
              <TimelineTab
                actor={actor}
                logs={logs}
                currentUser={currentUser}
                canSyncPathway={canSyncPathway}
                onOpenPortal={onOpenPortal}
                onNotify={onNotify}
                onDataChanged={loadBootstrap}
              />
            )}

            {activeViewTab === 'market' && (
              <PathMarketView
                marketPaths={marketPaths}
                actor={actor}
                onValidatePath={async (id, payload) => {
                  await validateMarketPath(id, payload, currentUser);
                  onNotify?.('Validación por pares registrada correctamente.');
                  await loadBootstrap();
                }}
                onRunAgentCommand={async (cmd) => {
                  setActiveViewTab('console');
                  await handleSendChat(cmd);
                }}
                onRequireAuth={onOpenPortal}
                onNotify={onNotify}
              />
            )}

            {activeViewTab === 'ops' && (
              <ProjectsOpsTab
                actor={actor}
                siteProjects={siteProjects}
                approvals={approvals}
                isStaff={isStaff}
                currentUser={currentUser}
                onResolveApproval={handleResolveApproval}
                onNotify={onNotify}
                onDataChanged={loadBootstrap}
              />
            )}
          </>
        )}
      </div>
      <RiskConfirmDialog
        assessment={riskPrompt?.assessment || null}
        onConfirm={() => riskPrompt?.resolve(true)}
        onCancel={() => riskPrompt?.resolve(false)}
      />
    </section>
  );
}
