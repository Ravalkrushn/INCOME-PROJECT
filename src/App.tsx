import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { ProtectedLayout } from './components/AppShell';
import { FinanceIntro } from './components/FinanceIntro';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { FinancePages } from './pages/FinancePages';

export default function App() {
  return (
    <AuthProvider>
      <FinanceProvider>
        <AppContent />
      </FinanceProvider>
    </AuthProvider>
  );
}

function AppContent() {
  const [introPlaying, setIntroPlaying] = useState(true);

  return (
    <>
      <AppRoutes />
      {introPlaying && <FinanceIntro onComplete={() => setIntroPlaying(false)} />}
    </>
  );
}

function AppRoutes() {
  const { user, ready, error: authError } = useAuth();
  const { loading, error } = useFinance();
  if (authError) return <div className="auth-loading"><div className="error-card">Firebase sign-in could not be restored: {authError}<button onClick={() => window.location.reload()}>Reload</button></div></div>;
  if (!ready || (user && loading)) return <div className="auth-loading">Opening your private workspace…</div>;
  if (user && error) return <div className="auth-loading"><div className="error-card">Local data could not be opened: {error}<button onClick={() => window.location.reload()}>Reload</button></div></div>;
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={user ? <ProtectedLayout /> : <Navigate to="/login" replace />}>
        <Route path="/dashboard" element={<FinancePages page="dashboard" />} />
        <Route path="/transactions" element={<FinancePages page="transactions" />} />
        <Route path="/add-transaction" element={<FinancePages page="add-transaction" />} />
        <Route path="/wallets" element={<FinancePages page="wallets" />} />
        <Route path="/budget" element={<FinancePages page="budget" />} />
        <Route path="/savings" element={<FinancePages page="savings" />} />
        <Route path="/borrow-lend" element={<FinancePages page="borrow-lend" />} />
        <Route path="/reports" element={<FinancePages page="reports" />} />
        <Route path="/settings" element={<FinancePages page="settings" />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
