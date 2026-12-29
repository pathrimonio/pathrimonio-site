import { isPathcomStaffRole } from './rbacPolicy.js';

const PROVIDER_NAMES = { gemini: 'Google (Gemini)', openai: 'OpenAI', deepseek: 'DeepSeek' };

/** La misma clave falla igual en todos los modelos del proveedor: no tiene sentido seguir probándolos. */
export const isCredentialRejected = (log) =>
  log?.http_status === 401 || ([400, 403].includes(log?.http_status) && /api key/i.test(String(log?.error_message || '')));

function describeCause(log) {
  if (log.unusable_reason) return `${PROVIDER_NAMES[log.provider] || log.provider} respondió, pero su respuesta no se pudo usar (${log.error_message})`;
  const provider = PROVIDER_NAMES[log.provider] || log.provider;
  if (isCredentialRejected(log)) return `${provider} rechazó la clave de acceso configurada en el portal`;
  if (log.http_status === 429) return `se agotó la cuota de ${provider}`;
  return `${provider} no respondió`;
}

/** Aviso para el equipo cuando ningún modelo contestó. Sin intentos (sin proveedor configurado) no hay nada que avisar. */
export function buildEngineNotice(attemptLogs = [], actor = {}, { answeredWithData = false } = {}) {
  const failed = attemptLogs.filter((l) => !l.success);
  if (!failed.length) return null;
  if (!isPathcomStaffRole(actor?.roleCode)) {
    return answeredWithData ? 'La IA de Pathcom no está disponible ahora: esta respuesta sale directo de los datos del portal.' : null;
  }
  const log = failed.find(isCredentialRejected) || failed[failed.length - 1];
  return `La IA de Pathcom no está respondiendo: ${describeCause(log)}. Mientras tanto contesto solo con los datos del portal.`;
}

/** Las herramientas ya corrieron, pero el modelo no llegó a redactar: se muestra el resultado sin su explicación. */
export const buildUnfinishedNotice = () =>
  'La IA no terminó de redactar esta respuesta: te muestro el resultado directo de lo que se hizo en el portal.';

export function buildEngineDownReply({ actor = {}, contextProject = null }) {
  if (actor.roleCode === 'guest') {
    return 'Ahora mismo no puedo conversar libremente. Sí puedo mostrarte los proyectos publicados y las rutas de Pathrimonio Market.';
  }
  const scope = contextProject?.name && contextProject.id !== 'all' ? ` de ${contextProject.name}` : ' del proyecto';
  return `Ahora mismo no puedo responder a eso, porque la IA con la que converso no está disponible. Sí puedo contarte el estado${scope}, qué falta, los últimos cambios o sus procesos y flujos.`;
}
