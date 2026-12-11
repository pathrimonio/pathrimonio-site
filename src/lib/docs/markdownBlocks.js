// Subconjunto de Markdown que usan los documentos de docs/. Se convierte a bloques y tokens
// (no a HTML) para que el visor arme elementos de React y ningún texto del documento se ejecute.

const FENCE = /^```(\S*)\s*$/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const RULE = /^(-{3,}|\*{3,}|_{3,})\s*$/;
const UL_ITEM = /^(\s*)[-*+]\s+(.*)$/;
const OL_ITEM = /^(\s*)\d+[.)]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

const splitRow = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

const startsBlock = (line) =>
  FENCE.test(line) || HEADING.test(line) || RULE.test(line) || UL_ITEM.test(line) || OL_ITEM.test(line) || QUOTE.test(line) || TABLE_ROW.test(line);

export function parseMarkdownBlocks(markdown = '') {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const fence = line.match(FENCE);
    if (fence) {
      const code = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) code.push(lines[i++]);
      i += 1;
      blocks.push({ type: 'code', lang: fence[1] || '', text: code.join('\n') });
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].replace(/\s+#+\s*$/, '') });
      i += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: 'rule' });
      i += 1;
      continue;
    }

    if (TABLE_ROW.test(line) && TABLE_DIVIDER.test(lines[i + 1] || '')) {
      const header = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) rows.push(splitRow(lines[i++]));
      blocks.push({ type: 'table', header, rows });
      continue;
    }

    if (UL_ITEM.test(line) || OL_ITEM.test(line)) {
      const ordered = OL_ITEM.test(line) && !UL_ITEM.test(line);
      const pattern = ordered ? OL_ITEM : UL_ITEM;
      const items = [];
      while (i < lines.length && pattern.test(lines[i])) {
        const [, indent, text] = lines[i].match(pattern);
        items.push({ depth: Math.floor(indent.replace(/\t/g, '  ').length / 2), text });
        i += 1;
        while (i < lines.length && lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && !UL_ITEM.test(lines[i]) && !OL_ITEM.test(lines[i])) {
          items[items.length - 1].text += ` ${lines[i].trim()}`;
          i += 1;
        }
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted = [];
      while (i < lines.length && QUOTE.test(lines[i])) quoted.push(lines[i++].match(QUOTE)[1]);
      blocks.push({ type: 'quote', text: quoted.join(' ').trim() });
      continue;
    }

    const paragraph = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) paragraph.push(lines[i++].trim());
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
  }

  return blocks;
}

// El guion bajo solo enfatiza fuera de palabras: snake_case como site_projects es texto normal.
const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*|(?<!\w)__[^_]+__(?!\w))|(\*[^*\s][^*]*\*|(?<!\w)_[^_\s][^_]*_(?!\w))|(\[[^\]]+\]\([^)\s]+\))/;

// Solo enlaces http(s), anclas y rutas relativas: un javascript: en un documento no debe llegar al href.
export const isSafeHref = (href) => /^(https?:\/\/|#|\/|\.{0,2}\/?[\w-])/i.test(href) && !/^\s*(javascript|data|vbscript):/i.test(href);

export function parseInline(text = '') {
  const tokens = [];
  let rest = String(text);
  while (rest) {
    const match = rest.match(INLINE);
    if (!match) {
      tokens.push({ type: 'text', text: rest });
      break;
    }
    if (match.index > 0) tokens.push({ type: 'text', text: rest.slice(0, match.index) });
    const [whole, code, strong, em, link] = match;
    if (code) tokens.push({ type: 'code', text: code.slice(1, -1) });
    else if (strong) tokens.push({ type: 'strong', children: parseInline(strong.slice(2, -2)) });
    else if (em) tokens.push({ type: 'em', children: parseInline(em.slice(1, -1)) });
    else if (link) {
      const [, label, href] = link.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      tokens.push(isSafeHref(href) ? { type: 'link', href, children: parseInline(label) } : { type: 'text', text: label });
    }
    rest = rest.slice(match.index + whole.length);
  }
  return tokens;
}
