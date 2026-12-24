import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createDevelopmentPlan,
  developmentPlanSource,
  listDevelopmentPlans,
  subscribeDevelopmentPlans,
  updateDevelopmentPlan
} from '../../../services/developmentPlanService';

const upsertById = (list, item) =>
  list.some((p) => p.id === item.id) ? list.map((p) => (p.id === item.id ? item : p)) : [item, ...list];

export default function usePlans(projectId, { enabled = true } = {}) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const next = await listDevelopmentPlans(projectId);
      if (requestId !== requestRef.current) return;
      setPlans(next);
      setError(null);
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [projectId, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    reload();
    return subscribeDevelopmentPlans(projectId, reload);
  }, [projectId, reload, enabled]);

  const run = async (action) => {
    const saved = await action();
    if (saved) setPlans((prev) => upsertById(prev, saved));
    return saved;
  };

  return {
    plans,
    loading,
    error,
    source: developmentPlanSource(),
    reload,
    create: (record) => run(() => createDevelopmentPlan(record)),
    update: (plan, patch, actor) => run(() => updateDevelopmentPlan(plan, patch, actor))
  };
}
