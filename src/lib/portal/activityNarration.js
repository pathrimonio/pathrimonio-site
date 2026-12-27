import { buildNarration, capitalize, clean, firstSentence, joinNames, plural } from '../narration/script.js';

const WEEK_DAYS = 7;
const KIND_WORDS = { audit: ['cambio', 'cambios'], inbox: ['reporte del buzón', 'reportes del buzón'], progress: ['avance', 'avances'] };
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const dayKey = (date) => startOfDay(date).getTime();
// Los correos se ven en pantalla, pero en voz alta los oye quien esté cerca.
const spoken = (title) => firstSentence(clean(title).replace(EMAIL, 'una cuenta'), 260);

function describeCounts(entries) {
  return joinNames(
    Object.entries(KIND_WORDS)
      .map(([kind, words]) => [entries.filter((entry) => entry.kind === kind).length, words])
      .filter(([count]) => count > 0)
      .map(([count, [one, many]]) => plural(count, one, many))
  );
}

function dayLabel(date, today) {
  const diff = Math.round((dayKey(today) - dayKey(date)) / 86400000);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Ayer';
  return capitalize(new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(date));
}

/** `incomplete` avisa que la consulta llegó a su tope: el total de la semana puede ser mayor. */
export function activityNarration(feed, { now = new Date(), projectName = (id) => id, showProjects = false, incomplete = false } = {}) {
  const since = startOfDay(now);
  since.setDate(since.getDate() - (WEEK_DAYS - 1));
  const week = feed.filter((entry) => entry.at && new Date(entry.at) >= since);
  const today = week.filter((entry) => dayKey(new Date(entry.at)) === dayKey(now));
  const perProject = new Map();
  week.forEach((entry) => entry.projectId && perProject.set(entry.projectId, (perProject.get(entry.projectId) || 0) + 1));
  const projects = [...perProject].sort((a, b) => b[1] - a[1]).map(([id, count]) => `${projectName(id)}, ${count}`);
  const atLeast = incomplete ? 'Al menos ' : '';
  const place = (entry) => (showProjects && entry.projectId ? `${projectName(entry.projectId)}: ` : '');

  const days = [];
  week.forEach((entry) => {
    const date = new Date(entry.at);
    if (days.at(-1)?.key !== dayKey(date)) days.push({ key: dayKey(date), label: dayLabel(date, now), entries: [] });
    days.at(-1).entries.push(entry);
  });

  return buildNarration({
    heading: 'Al día con la actividad',
    brief: [
      { id: 'today', label: 'Hoy', text: today.length ? describeCounts(today) : 'Sin movimientos' },
      { id: 'week', label: 'Últimos 7 días', text: week.length ? `${atLeast}${describeCounts(week)}` : 'Sin movimientos' },
      showProjects && { id: 'projects', label: 'Por proyecto', text: projects.slice(0, 4).join('; ') },
      { id: 'last', label: 'Lo último', text: feed[0] && `${place(feed[0])}${spoken(feed[0].title)}` }
    ],
    full: week.length
      ? days.flatMap((day) => [`${day.label}, ${describeCounts(day.entries)}`, ...day.entries.map((entry) => `${place(entry)}${spoken(entry.title)}`)])
      : ['No hay movimientos en los últimos 7 días']
  });
}
