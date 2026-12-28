import { useCallback, useEffect, useRef, useState } from 'react';
import { getRepositoryData, linkTaskEvent, unlinkTaskEvent } from '../../../services/verificationService';

/** `data` es null mientras se consulta o si la persona no es del equipo: entonces no se muestra ningún nivel. */
export default function useWorkVerification(projectId, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestRef.current;
    const next = await getRepositoryData(projectId);
    if (requestId === requestRef.current) setData(next);
  }, [projectId, enabled]);

  useEffect(() => {
    setData(null);
    reload();
  }, [reload]);

  return {
    data: enabled ? data : null,
    reload,
    link: async (taskId, eventId) => {
      await linkTaskEvent(taskId, eventId);
      await reload();
    },
    unlink: async (linkId) => {
      await unlinkTaskEvent(linkId);
      await reload();
    }
  };
}
