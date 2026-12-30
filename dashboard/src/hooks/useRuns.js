import { useCallback, useEffect, useState } from 'react';
import { fetchRuns } from '../lib/api.js';

export function useRuns() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refreshRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchRuns();
      const sorted = [...list].sort((a, b) => {
        const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
        const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
        return tb - ta;
      });
      setRuns(sorted);
    } catch (err) {
      setError(err.message || 'Failed to load run history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshRuns();
  }, [refreshRuns]);

  return { runs, loading, error, refreshRuns };
}