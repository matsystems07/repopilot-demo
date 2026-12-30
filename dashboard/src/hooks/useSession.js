import { useCallback, useEffect, useState } from 'react';
import { fetchSession, logoutSession } from '../lib/api.js';

export function useSession() {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSession();
      const isAuth = Boolean(data?.authenticated);
      setAuthenticated(isAuth);
      setUser(isAuth ? data.user || null : null);
    } catch (err) {
      setAuthenticated(false);
      setUser(null);
      setError(err.message || 'Unable to verify session');
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } finally {
      setAuthenticated(false);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  return { loading, authenticated, user, error, refreshSession, logout };
}