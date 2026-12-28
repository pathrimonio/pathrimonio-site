import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDifferenceInputs } from '../../../services/differenceService';

export default function useDifferences(projectId, { enabled = true } = {}) {
  const [inputs, setInputs] = useState(null);
  const [error, setError] = useState('');
  const requestRef = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestRef.current;
    try {
      const next = await loadDifferenceInputs(projectId);
      if (requestId !== requestRef.current) return;
      setInputs(next);
      setError('');
    } catch (err) {
      if (requestId === requestRef.current) setError(err.message);
    }
  }, [projectId, enabled]);

  useEffect(() => {
    setInputs(null);
    reload();
  }, [reload]);

  return { inputs, error, reload };
}
