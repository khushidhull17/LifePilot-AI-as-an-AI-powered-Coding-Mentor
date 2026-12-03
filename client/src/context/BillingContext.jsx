import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext.jsx';
import { api, errorMessage } from '../lib/api.js';

const BillingContext = createContext(null);

export function BillingProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const userId = user?._id || null;
  const loadedFor = useRef(null);

  const refresh = useCallback(
    async ({ quiet = false } = {}) => {
      if (!userId) {
        setSummary(null);
        setError('');
        return null;
      }
      if (!quiet) setLoading(true);
      try {
        const { data } = await api.get('/billing/me');
        setSummary(data);
        setError('');
        loadedFor.current = userId;
        return data;
      } catch (err) {
        setError(errorMessage(err));
        throw err;
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      loadedFor.current = null;
      setSummary(null);
      setError('');
      setLoading(false);
      return;
    }

    // Avoid hammering the billing endpoint on every route render. The page
    // and the sidebar both use this shared summary.
    if (loadedFor.current === userId) return;
    refresh().catch(() => {});
  }, [authLoading, refresh, userId]);

  useEffect(() => {
    const handleBalance = (event) => {
      const balance = Number(event.detail?.balance);
      if (!Number.isFinite(balance)) return;
      setSummary((current) =>
        current?.subscription
          ? {
              ...current,
              subscription: { ...current.subscription, tokenBalance: balance },
            }
          : current
      );
    };

    window.addEventListener('lifepilot:token-balance', handleBalance);
    return () => window.removeEventListener('lifepilot:token-balance', handleBalance);
  }, []);

  const value = useMemo(
    () => ({
      summary,
      loading,
      error,
      refresh,
      subscription: summary?.subscription || null,
    }),
    [summary, loading, error, refresh]
  );

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling() {
  const context = useContext(BillingContext);
  if (!context) throw new Error('useBilling must be used inside BillingProvider');
  return context;
}
