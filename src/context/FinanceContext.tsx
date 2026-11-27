import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getFinanceSnapshot } from '../services/financeService';
import type { FinanceSnapshot } from '../types';

interface FinanceContextValue {
  data: FinanceSnapshot | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FinanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await getFinanceSnapshot());
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Local data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    window.addEventListener('finance:changed', reload);
    return () => window.removeEventListener('finance:changed', reload);
  }, [reload]);

  return <FinanceContext.Provider value={{ data, loading, error, reload }}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) throw new Error('useFinance must be used within FinanceProvider.');
  return context;
}
