import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { listRepoDocs, readRepoDoc } from '../api/_lib/repoDocs.js';
import { isSafeHref, parseInline, parseMarkdownBlocks } from '../src/lib/docs/markdownBlocks.js';
import { listProjectDocNodes } from '../src/lib/docs/projectDocs.js';

function withRepo(fn) {
  const root = mkdtempSync(join(tmpdir(), 'repodocs-'));
  try {
    mkdirSync(join(root, 'docs', 'skills'), { recursive: true });
    writeFileSync(join(root, 'docs', 'SDD_Agente.md'), '# Agente **Pathcom**\n\nTexto.');
    writeFileSync(join(root, 'docs', 'skills', 'SKILL.md'), 'sin título\n');
    writeFileSync(join(root, 'docs', 'secret-notes.md'), '# No');
    writeFileSync(join(root, 'docs', 'keys.md'), '# Claves\napi_key = "abcdefghijklmnop"\n');
    writeFileSync(join(root, 'docs', 'imagen.png'), 'x');
    writeFileSync(join(root, 'README.md'), '# Fuera de docs');
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('lista solo los Markdown de docs/, con título y sin archivos de secretos', () => {
  withRepo((root) => {
    const docs = listRepoDocs(root);
    assert.deepEqual(docs.map((d) => d.path), ['docs/keys.md', 'docs/SDD_Agente.md', 'docs/skills/SKILL.md'].sort((a, b) => a.localeCompare(b)));
    assert.equal(docs.find((d) => d.path === 'docs/SDD_Agente.md').title, 'Agente Pathcom');
    assert.equal(docs.find((d) => d.path === 'docs/skills/SKILL.md').title, 'SKILL');
  });
});

test('no abre nada fuera de docs/ y oculta claves en el contenido', () => {
  withRepo((root) => {
    assert.equal(readRepoDoc(root, '../README.md'), null);
    assert.equal(readRepoDoc(root, 'README.md'), null);
    assert.equal(readRepoDoc(root, 'docs/../README.md'), null);
    assert.equal(readRepoDoc(root, 'docs/secret-notes.md'), null);
    const doc = readRepoDoc(root, ['docs', 'keys.md'].join('\\'));
    assert.ok(doc.content.includes('[REDACTADO]'));
    assert.ok(!doc.content.includes('abcdefghijklmnop'));
  });
});

test('el Markdown se convierte en bloques: títulos, tablas, listas, código y citas', () => {
  const blocks = parseMarkdownBlocks([
    '# Título', '', 'Párrafo en', 'dos líneas.', '', '| Rol | Puede |', '| --- | --- |', '| `admin` | todo |', '',
    '* uno', '  * anidado', '1. primero', '', '```js', 'const a = 1;', '```', '> cita', '---'
  ].join('\n'));
  assert.deepEqual(blocks.map((b) => b.type), ['heading', 'paragraph', 'table', 'list', 'list', 'code', 'quote', 'rule']);
  assert.equal(blocks[1].text, 'Párrafo en dos líneas.');
  assert.deepEqual(blocks[2].rows, [['`admin`', 'todo']]);
  assert.equal(blocks[3].items[1].depth, 1);
  assert.equal(blocks[4].ordered, true);
  assert.equal(blocks[5].text, 'const a = 1;');
});

test('el texto en línea respeta snake_case y descarta enlaces peligrosos', () => {
  const tokens = parseInline('usa site_projects y **market_paths**');
  assert.deepEqual(tokens.map((t) => t.type), ['text', 'strong']);
  assert.equal(tokens[0].text, 'usa site_projects y ');
  assert.equal(isSafeHref('javascript:alert(1)'), false);
  assert.equal(isSafeHref('https://pathrimonio.site'), true);
  assert.ok(!parseInline('[x](javascript:void)').some((t) => t.type === 'link'));
});

test('de otros proyectos se listan los documentos sincronizados del árbol', () => {
  const nodes = [
    { path: 'docs/guia.md', rootName: 'Pathway' },
    { path: 'README.md', rootName: 'Pathway' },
    { path: 'src/README.md', rootName: 'Pathway' },
    { path: 'node_modules/x/docs/a.md', rootName: 'Pathway' },
    { path: 'docs', rootName: 'Pathway', isDirectory: true }
  ];
  assert.deepEqual(listProjectDocNodes(nodes).map((n) => n.path), ['docs/guia.md', 'README.md']);
});
