import { useCallback, useEffect, useRef, useState } from 'react';
import {
  agentTaskSource,
  cancelAgentTask,
  createAgentTask,
  createPlanTasks,
  listAgentTasks,
  requeueAgentTask,
  reviewAgentTask,
  subscribeAgentTasks
} from '../../../services/agentTaskService';

const upsertById = (list, item) =>
  list.some((t) => t.id === item.id) ? list.map((t) => (t.id === item.id ? item : t)) : [item, ...list];

export default function useAgentTasks(projectId) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const next = await listAgentTasks(projectId);
      if (requestId !== requestRef.current) return;
      setTasks(next);
      setError(null);
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    reload();
    return subscribeAgentTasks(projectId, reload);
  }, [projectId, reload]);

  const run = async (action) => {
    const saved = await action();
    if (saved) setTasks((prev) => upsertById(prev, saved));
    return saved;
  };

  const createForPlan = async (planId, records) => {
    const saved = await createPlanTasks(planId, records);
    setTasks((prev) => saved.reduce(upsertById, prev));
    return saved;
  };

  return {
    tasks,
    loading,
    error,
    source: agentTaskSource(),
    reload,
    create: (record) => run(() => createAgentTask(record)),
    createForPlan,
    cancel: (id) => run(() => cancelAgentTask(id)),
    requeue: (id) => run(() => requeueAgentTask(id)),
    review: (task, patch) => run(() => reviewAgentTask(task, patch))
  };
}
