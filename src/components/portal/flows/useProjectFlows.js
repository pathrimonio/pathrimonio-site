import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured } from '../../../lib/supabase';
import {
  deleteBusinessFlow,
  deleteBusinessRule,
  fetchProjectFlowsAndRules,
  saveBusinessFlow,
  saveBusinessRule
} from '../../../lib/supabaseData';
import { LOCAL_FLOWS_STORAGE_KEY, normalizeFlow, normalizeRule } from '../../../lib/flows/flowModel';
import { FLOWS_CHANGED_EVENT } from '../../../lib/pathcom/flowsTool';

const LOCAL_FLOWS_KEY = LOCAL_FLOWS_STORAGE_KEY;

function readLocalCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_FLOWS_KEY) || '{}');
    return {
      flows: (Array.isArray(parsed.flows) ? parsed.flows : []).map(normalizeFlow),
      rules: (Array.isArray(parsed.rules) ? parsed.rules : []).map(normalizeRule)
    };
  } catch {
    return { flows: [], rules: [] };
  }
}

function writeLocalCache(cache) {
  try {
    localStorage.setItem(LOCAL_FLOWS_KEY, JSON.stringify(cache));
  } catch (_) {}
}

const inProjectScope = (projectId) => (item) => projectId === 'all' || String(item.projectId) === String(projectId);

const upsertById = (list, item) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];

export default function useProjectFlows(projectId, { onError } = {}) {
  const [flows, setFlows] = useState([]);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState(isSupabaseConfigured ? 'supabase' : 'local');
  const [remoteError, setRemoteError] = useState(null);
  const cacheRef = useRef(null);
  const [reloadKey, setReloadKey] = useState(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const getCache = () => {
    if (!cacheRef.current) cacheRef.current = readLocalCache();
    return cacheRef.current;
  };

  const updateCache = (mutate) => {
    cacheRef.current = mutate(getCache());
    writeLocalCache(cacheRef.current);
  };

  // Pathcom crea procesos y flujos desde el chat: la vista se recarga para mostrarlos sin refrescar la página.
  useEffect(() => {
    const onChanged = (event) => {
      const changedProject = event?.detail?.projectId;
      if (!changedProject || changedProject === projectId || projectId === 'all') {
        cacheRef.current = null;
        setReloadKey((k) => k + 1);
      }
    };
    window.addEventListener(FLOWS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(FLOWS_CHANGED_EVENT, onChanged);
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return undefined;
    let cancelled = false;
    const scope = inProjectScope(projectId);
    const showLocal = () => {
      const cache = getCache();
      setFlows(cache.flows.filter(scope));
      setRules(cache.rules.filter(scope));
    };

    if (!isSupabaseConfigured) {
      setSource('local');
      showLocal();
      return undefined;
    }

    setLoading(true);
    fetchProjectFlowsAndRules(projectId)
      .then((remote) => {
        if (cancelled) return;
        const nextFlows = remote.flows.map(normalizeFlow);
        const nextRules = remote.rules.map(normalizeRule);
        updateCache((cache) => ({
          flows: [...cache.flows.filter((f) => !scope(f)), ...nextFlows],
          rules: [...cache.rules.filter((r) => !scope(r)), ...nextRules]
        }));
        setFlows(nextFlows);
        setRules(nextRules);
        setSource('supabase');
        setRemoteError(null);
      })
      .catch((error) => {
        if (cancelled) return;
        // Sin la migración business_flows aplicada el portal sigue operativo con la copia del navegador.
        setSource('local');
        setRemoteError(error?.message || String(error));
        showLocal();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, reloadKey]);

  const persistRemote = (operation, label) => {
    if (source !== 'supabase') return;
    Promise.resolve()
      .then(operation)
      .catch((error) => onErrorRef.current?.(`Error al guardar ${label} en Supabase: ${error.message}`));
  };

  const saveFlow = useCallback(
    (rawFlow) => {
      const flow = normalizeFlow({ ...rawFlow, updatedAt: new Date().toISOString() });
      setFlows((prev) => upsertById(prev, flow));
      updateCache((cache) => ({ ...cache, flows: upsertById(cache.flows, flow) }));
      persistRemote(() => saveBusinessFlow(flow), 'el flujo');
      return flow;
    },
    [source]
  );

  const deleteFlow = useCallback(
    (flowId) => {
      const detach = (f) => (f.implementsFlowId === flowId ? { ...f, implementsFlowId: null } : f);
      setFlows((prev) => prev.filter((f) => f.id !== flowId).map(detach));
      updateCache((cache) => ({ ...cache, flows: cache.flows.filter((f) => f.id !== flowId).map(detach) }));
      persistRemote(() => deleteBusinessFlow(flowId), 'el flujo');
    },
    [source]
  );

  const saveRule = useCallback(
    (rawRule) => {
      const rule = normalizeRule({ ...rawRule, updatedAt: new Date().toISOString() });
      setRules((prev) => upsertById(prev, rule));
      updateCache((cache) => ({ ...cache, rules: upsertById(cache.rules, rule) }));
      persistRemote(() => saveBusinessRule(rule), 'la regla');
      return rule;
    },
    [source]
  );

  const deleteRule = useCallback(
    (ruleId) => {
      const affected = flows.filter((f) => f.steps.some((s) => s.ruleIds.includes(ruleId)));
      affected.forEach((f) =>
        saveFlow({ ...f, steps: f.steps.map((s) => ({ ...s, ruleIds: s.ruleIds.filter((id) => id !== ruleId) })) })
      );
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      updateCache((cache) => ({ ...cache, rules: cache.rules.filter((r) => r.id !== ruleId) }));
      persistRemote(() => deleteBusinessRule(ruleId), 'la regla');
    },
    [flows, saveFlow, source]
  );

  return { flows, rules, loading, source, remoteError, saveFlow, deleteFlow, saveRule, deleteRule };
}
