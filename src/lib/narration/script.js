export const clean = (value) => String(value ?? '').trim();

export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export function joinNames(names, max = names.length) {
  const shown = names.slice(0, max);
  const parts = names.length > max ? [...shown, `${names.length - max} más`] : shown;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts.join('');
}

export function firstSentence(text, maxChars = 220) {
  const [line = ''] = clean(text).split('\n');
  const sentence = /^.+?[.!?](?=\s|$)/.exec(line)?.[0] || line;
  if (sentence.length <= maxChars) return sentence;
  const cut = sentence.slice(0, maxChars);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}…`;
}

export const toScript = (lines) => lines.filter(Boolean).join('\n');

/** Lo que consume NarrationBrief: las líneas que se ven y los dos guiones que se escuchan. */
export function buildNarration({ heading, brief, full }) {
  const lines = brief.filter((line) => line && line.text);
  return {
    lines,
    briefText: toScript([heading, ...lines.map((line) => `${line.label}: ${line.text}`)]),
    fullText: toScript([heading, ...full])
  };
}
