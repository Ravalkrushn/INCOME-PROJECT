import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getAuthenticatedUser,
  loginAccount,
  observeAuthState,
  registerAccount,
  sendPasswordReset,
  signOutAccount,
  updateAccountProfile,
  updateAccountPassword,
} from '../services/authService';
import type { PublicUser } from '../types';

interface AuthContextValue {
  user: PublicUser | null;
  ready: boolean;
  error: string | null;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  register: (input: { fullName: string; email: string; password: string }) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateProfile: (input: { fullName: string; email: string }) => Promise<{ emailVerificationSent: boolean }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshUser = async () => {
    setUser(getAuthenticatedUser());
  };

  useEffect(() => {
    return observeAuthState(
      (account) => {
        setUser(account);
        setReady(true);
        if (account) setError(null);
      },
      (message) => {
        setError(message);
        setReady(true);
      },
    );
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    error,
    login: async (email, password, remember) => {
      const account = await loginAccount(email, password, remember);
      setUser(account);
      setError(null);
    },
    register: async (input) => {
      const account = await registerAccount(input);
      setUser(account);
      setError(null);
    },
    resetPassword: async (email) => {
      await sendPasswordReset(email);
    },
    updatePassword: async (currentPassword, newPassword) => {
      await updateAccountPassword(currentPassword, newPassword);
    },
    updateProfile: async (input) => {
      const result = await updateAccountProfile(input);
      setUser(result.user);
      return { emailVerificationSent: result.emailVerificationSent };
    },
    logout: async () => {
      await signOutAccount();
      setUser(null);
      setError(null);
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
