const DOC_FILE = /\.mdx?$/i;
const ROOT_DOCS = /^(README|AGENTS|CLAUDE|CONTRIBUTING|ARCHITECTURE)\.mdx?$/i;

/** Documentos de un árbol sincronizado: lo que hay bajo una carpeta docs/ y los .md de cabecera en la raíz. */
export function listProjectDocNodes(nodes = []) {
  return nodes
    .filter((node) => !node.isDirectory && DOC_FILE.test(node.path || ''))
    .filter((node) => {
      const parts = String(node.path).split('/');
      if (parts.includes('node_modules')) return false;
      return parts.slice(0, -1).includes('docs') || (parts.length === 1 && ROOT_DOCS.test(parts[0]));
    })
    .sort((a, b) => `${a.rootName || ''}/${a.path}`.localeCompare(`${b.rootName || ''}/${b.path}`));
}
