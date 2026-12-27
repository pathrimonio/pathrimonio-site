import { buildNarration, clean, firstSentence, joinNames, plural } from '../narration/script.js';
import { parseInline, parseMarkdownBlocks } from './markdownBlocks.js';

const plainTokens = (tokens) => tokens.map((token) => (token.children ? plainTokens(token.children) : token.text)).join('');
const plain = (text) => clean(plainTokens(parseInline(text)));

function blockLines(block) {
  if (block.type === 'code') return ['Aquí hay un bloque de código; míralo en pantalla'];
  if (block.type === 'rule') return [];
  if (block.type === 'list') return block.items.map((item) => plain(item.text));
  if (block.type === 'table') {
    const header = block.header.map(plain);
    return [
      `Tabla de ${plural(block.rows.length, 'fila', 'filas')}`,
      ...block.rows.map((row) =>
        row
          .map((cell, index) => [header[index], plain(cell)])
          .filter(([, value]) => value)
          .map(([name, value]) => (name ? `${name}: ${value}` : value))
          .join('; ')
      )
    ];
  }
  return [plain(block.text)];
}

export function docNarration(doc) {
  const blocks = parseMarkdownBlocks(doc.content);
  const first = blocks[0]?.type === 'heading' ? blocks[0] : null;
  const title = first ? plain(first.text) : clean(doc.title) || doc.path;
  const body = first ? blocks.slice(1) : blocks;
  const headings = body.filter((block) => block.type === 'heading');
  const topLevel = Math.min(...headings.map((block) => block.level));
  const sections = headings.filter((block) => block.level === topLevel).map((block) => plain(block.text));
  const intro = body.find((block) => block.type === 'paragraph');
  const partial = doc.truncated && 'Documento largo: solo está disponible el comienzo';
  return buildNarration({
    heading: `Documento: ${title}`,
    brief: [
      { id: 'about', label: 'De qué trata', text: intro && firstSentence(plain(intro.text), 260) },
      sections.length > 0 && { id: 'sections', label: 'Apartados', text: `${sections.length}: ${joinNames(sections, 8)}` },
      partial && { id: 'partial', label: 'Atención', text: partial }
    ],
    full: [partial, ...body.flatMap(blockLines), doc.truncated ? 'Hasta aquí llega lo disponible' : 'Fin del documento']
  });
}
