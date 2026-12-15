import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../../../lib/supabase';
import {
  adoptFlowVersion,
  deleteProjectAnalysis,
  fetchProjectAnalysesAndVersions,
  rejectFlowVersion,
  saveFlowVersion,
  saveProjectAnalysis
} from '../../../lib/supabaseData';
import { FLOWS_CHANGED_EVENT } from '../../../lib/pathcom/flowsTool';

const upsertById = (list, item) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

// Sin copia en el navegador: los análisis son privados del proyecto y una propuesta
// solo vale si quedó guardada, así que cada acción espera la respuesta del servidor.
export default function useProjectAnalyses(projectId) {
  const [analyses, setAnalyses] = useState([]);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const enabled = isSupabaseConfigured && Boolean(projectId) && projectId !== 'all';

  useEffect(() => {
    if (!enabled) {
      setAnalyses([]);
      setVersions([]);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    fetchProjectAnalysesAndVersions(projectId)
      .then((data) => {
        if (cancelled) return;
        setAnalyses(data.analyses);
        setVersions(data.versions);
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, projectId, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const saveAnalysis = useCallback(async (analysis) => {
    const saved = await saveProjectAnalysis(analysis);
    setAnalyses((prev) => upsertById(prev, saved));
    return saved;
  }, []);

  const removeAnalysis = useCallback(async (id) => {
    await deleteProjectAnalysis(id);
    setAnalyses((prev) => prev.filter((a) => a.id !== id));
    setVersions((prev) => prev.map((v) => (v.analysisId === id ? { ...v, analysisId: null } : v)));
  }, []);

  const proposeVersion = useCallback(async (version) => {
    const saved = await saveFlowVersion(version);
    setVersions((prev) => upsertById(prev, saved));
    return saved;
  }, []);

  const rejectVersion = useCallback(async (id) => {
    const saved = await rejectFlowVersion(id);
    setVersions((prev) => upsertById(prev, saved));
    return saved;
  }, []);

  const adoptVersion = useCallback(
    async (id) => {
      const flow = await adoptFlowVersion(id);
      window.dispatchEvent(new CustomEvent(FLOWS_CHANGED_EVENT, { detail: { projectId } }));
      reload();
      return flow;
    },
    [projectId, reload]
  );

  return { enabled, analyses, versions, loading, error, reload, saveAnalysis, removeAnalysis, proposeVersion, rejectVersion, adoptVersion };
}
