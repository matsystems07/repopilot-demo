import { useCallback, useEffect, useState } from 'react';
import { fetchHealth } from '../lib/api.js';

export function useHealth() {
  const [status, setStatus] = useState('checking'); // checking | online | offline

  const check = useCallback(async () => {
    setStatus((prev) => (prev === 'online' ? prev : 'checking'));
    try {
      const data = await fetchHealth();
      setStatus(data?.status === 'ok' ? 'online' : 'offline');
    } catch {
      setStatus('offline');
    }
  }, []);

  useEffect(() => {
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, [check]);

  return { status, refreshHealth: check };
}