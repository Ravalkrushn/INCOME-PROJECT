import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getLocalAccount,
  loginAccount,
  registerAccount,
  resetLocalPassword,
} from '../services/authService';
import type { PublicUser } from '../types';

interface AuthContextValue {
  user: PublicUser | null;
  ready: boolean;
  error: string | null;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  register: (input: { fullName: string; email: string; password: string }) => Promise<void>;
  resetPassword: (email: string, newPassword: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = async () => {
    const account = await getLocalAccount();
    setUser(account);
  };

  useEffect(() => {
    const restore = async () => {
      try {
        const sessionEmail = sessionStorage.getItem('moneta-session') ?? localStorage.getItem('moneta-remembered-session');
        if (sessionEmail) {
          const account = await getLocalAccount();
          if (account?.email === sessionEmail) setUser(account);
          else {
            sessionStorage.removeItem('moneta-session');
            localStorage.removeItem('moneta-remembered-session');
          }
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Local account data could not be opened.');
      } finally {
        setReady(true);
      }
    };
    void restore();
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    error,
    login: async (email, password, remember) => {
      const account = await loginAccount(email, password);
      setUser(account);
      setError(null);
      sessionStorage.setItem('moneta-session', account.email);
      if (remember) localStorage.setItem('moneta-remembered-session', account.email);
      else localStorage.removeItem('moneta-remembered-session');
    },
    register: async (input) => {
      const account = await registerAccount(input);
      setUser(account);
      setError(null);
      sessionStorage.setItem('moneta-session', account.email);
    },
    resetPassword: async (email, newPassword) => {
      const account = await resetLocalPassword(email, newPassword);
      setUser(account);
      setError(null);
      sessionStorage.setItem('moneta-session', account.email);
      localStorage.removeItem('moneta-remembered-session');
    },
    logout: () => {
      sessionStorage.removeItem('moneta-session');
      localStorage.removeItem('moneta-remembered-session');
      setUser(null);
    },
    refreshUser,
  }), [user, ready, error]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
