import React, { useEffect, useMemo, useState } from 'react';
import MarkdownDoc from './MarkdownDoc';
import { fetchRepoDoc, fetchRepoDocs } from '../../../services/pathcomService';
import { listProjectDocNodes } from '../../../lib/docs/projectDocs';
import { docNarration } from '../../../lib/docs/docNarration';
import NarrationBrief from '../narration/NarrationBrief';
import Icon from '../../ui/Icon';

// Solo el repositorio del sitio viaja con su docs/ en el despliegue; de los demás el MCP sincroniza
// nombres y firmas, nunca el contenido, así que de ellos se listan los documentos sin abrirlos.
const SITE_PROJECT_ID = 'pathrimonio-site';

function formatBytes(bytes = 0) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' }).format(new Date(iso));
  } catch {
    return '';
  }
}

function EmptyState({ icon = 'description', children }) {
  return (
    <div className="p-6 rounded-xl border border-dashed border-outline-variant text-center flex flex-col items-center gap-2">
      <Icon name={icon} className="text-[28px] text-on-surface-variant" />
      <p className="text-xs text-on-surface-variant max-w-md">{children}</p>
    </div>
  );
}

function SiteDocs() {
  const [docs, setDocs] = useState([]);
  const [docsDirPresent, setDocsDirPresent] = useState(true);
  const [listError, setListError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPath, setSelectedPath] = useState('');
  const [doc, setDoc] = useState(null);
  const [docError, setDocError] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const narration = useMemo(() => doc && docNarration(doc), [doc]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchRepoDocs().then((res) => {
      if (cancelled) return;
      setDocs(res.docs);
      setDocsDirPresent(res.docsDirPresent !== false);
      setListError(res.error ? res : null);
      setSelectedPath((prev) => prev || res.docs[0]?.path || '');
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return undefined;
    let cancelled = false;
    setDocLoading(true);
    setDocError(null);
    fetchRepoDoc(selectedPath).then((res) => {
      if (cancelled) return;
      setDoc(res.doc);
      setDocError(res.error || null);
      setDocLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedPath]);

  if (loading) return <EmptyState icon="hourglass_top">Leyendo docs/ del repositorio…</EmptyState>;

  if (listError) {
    const message = listError.status === 401 || listError.status === 403
      ? 'La documentación interna es solo para colaboradores y administradores con sesión iniciada.'
      : `No se pudo leer docs/: ${listError.error}. En desarrollo local con vite la API no corre; se ve en el sitio desplegado o con vercel dev.`;
    return <EmptyState icon="lock">{message}</EmptyState>;
  }

  if (!docsDirPresent) {
    return <EmptyState icon="cloud_off">La carpeta docs/ no viaja con este despliegue (está excluida en .vercelignore), así que aquí no hay documentos que leer.</EmptyState>;
  }

  if (docs.length === 0) return <EmptyState>Este repositorio no tiene documentos Markdown en docs/.</EmptyState>;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
      <nav aria-label="Documentos de docs/" className="flex flex-col gap-1 lg:sticky lg:top-4">
        {docs.map((item) => {
          const active = item.path === selectedPath;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => setSelectedPath(item.path)}
              aria-current={active ? 'true' : undefined}
              className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                active
                  ? 'bg-primary/10 border-primary/60'
                  : 'bg-surface-container-low border-outline-variant/70 hover:border-primary/40'
              }`}
            >
              <span className={`block font-space text-xs leading-snug ${active ? 'text-ink font-semibold' : 'text-on-surface'}`}>{item.title}</span>
              <span className="block font-mono text-xs text-on-surface-variant mt-0.5 truncate">
                {item.path} · {formatBytes(item.bytes)}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="min-w-0 p-4 sm:p-5 rounded-xl bg-surface-container-low border border-outline-variant/70">
        {docLoading && <p className="text-xs text-on-surface-variant">Abriendo documento…</p>}
        {!docLoading && docError && <p className="text-xs text-error">{docError}</p>}
        {!docLoading && doc && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-2 border-b border-outline-variant/50">
              <span className="font-mono text-xs text-on-surface-variant">{doc.path}</span>
              <span className="font-mono text-xs text-on-surface-variant">Actualizado {formatDate(doc.updated_at)}</span>
            </div>
            {doc.truncated && (
              <p className="mb-2 text-xs text-warn">Documento largo: se muestra solo el comienzo.</p>
            )}
            <div className="mb-4">
              <NarrationBrief narration={narration} groupLabel="Narración del documento" />
            </div>
            <MarkdownDoc markdown={doc.content} />
          </>
        )}
      </div>
    </div>
  );
}

function SyncedDocList({ treeNodes, projectName }) {
  const docNodes = useMemo(() => listProjectDocNodes(treeNodes), [treeNodes]);
  if (docNodes.length === 0) {
    return (
      <EmptyState>
        {projectName} no tiene documentos Markdown sincronizados en su árbol de archivos. Cuando un agente sincronice docs/ con el MCP aparecerán aquí.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-on-surface-variant">
        El MCP sincroniza los nombres de los documentos de {projectName}, no su contenido: ábrelos en su repositorio.
      </p>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
        {docNodes.map((node) => (
          <li key={node.id || `${node.rootName}/${node.path}`} className="px-3 py-2 rounded-lg bg-surface-container-low border border-outline-variant/70 flex items-center gap-2 min-w-0">
            <Icon name="description" className="text-[16px] text-primary shrink-0" />
            <span className="font-mono text-xs text-on-surface truncate" title={`${node.rootName} / ${node.path}`}>
              {node.rootName ? `${node.rootName} / ` : ''}{node.path}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function RepoDocsPanel({ projectId, projectName, treeNodes = [] }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Icon name="menu_book" className="text-primary text-[20px]" />
        <h2 className="font-space text-sm font-semibold text-ink">Documentos del repositorio</h2>
      </div>
      {projectId === SITE_PROJECT_ID ? <SiteDocs /> : <SyncedDocList treeNodes={treeNodes} projectName={projectName || projectId} />}
    </section>
  );
}
