import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft, ArrowLeftRight, BarChart3, ChevronLeft, ChevronRight, CircleHelp,
  LayoutDashboard, LogOut, Menu, PiggyBank, Settings, Shield, Wallet, X, HandCoins,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { updateSettings } from '../services/financeService';
import { Button, Notice } from './common';

const navigation = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Transactions', path: '/transactions', icon: ArrowLeftRight },
  { label: 'Add transaction', path: '/add-transaction', icon: ArrowDownLeft },
  { label: 'Wallets', path: '/wallets', icon: Wallet },
  { label: 'Budget planner', path: '/budget', icon: BarChart3 },
  { label: 'Savings goals', path: '/savings', icon: PiggyBank },
  { label: 'Borrow & lend', path: '/borrow-lend', icon: HandCoins },
  { label: 'Reports', path: '/reports', icon: BarChart3 },
  { label: 'Settings', path: '/settings', icon: Settings },
];

const titles: Record<string, string> = {
  '/dashboard': 'Overview',
  '/transactions': 'Transactions',
  '/add-transaction': 'Add transaction',
  '/wallets': 'Wallets',
  '/budget': 'Budget planner',
  '/savings': 'Savings goals',
  '/borrow-lend': 'Borrow & lend',
  '/reports': 'Reports & analytics',
  '/settings': 'Settings',
};

export function ProtectedLayout() {
  const { user, logout } = useAuth();
  const { data } = useFinance();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const title = titles[location.pathname] ?? 'Moneta';
  const isLight = data?.settings?.theme === 'light';

  const exit = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (reason) {
      setLogoutError(reason instanceof Error ? reason.message : 'Could not sign out.');
    }
  };

  return (
    <div className={`app-shell ${isLight ? 'theme-light' : ''}`}>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark">m</div>
          {!collapsed && <span className="brand-name">moneta<span>.</span></span>}
          <button className="collapse-button" aria-label="Collapse navigation" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
          <button className="mobile-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} /></button>
        </div>
        <div className="nav-caption">{!collapsed && 'WORKSPACE'}</div>
        <nav className="main-nav">
          {navigation.map(({ label, path, icon: Icon }) => (
            <NavLink key={path} to={path} title={collapsed ? label : undefined} onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {path === '/add-transaction' && !collapsed && <span className="nav-plus">+</span>}
            </NavLink>
          ))}
        </nav>
        {!collapsed && (
          <div className="sidebar-bottom">
            <div className="privacy-card"><Shield size={16} /><div><strong>Private by design</strong><span>Your financial data stays on this device.</span></div></div>
            <button className="help-link" onClick={() => window.alert('Firebase manages login only. Financial records stay locally in this browser. Export a backup from Settings to protect your data.')}>
              <CircleHelp size={16} /> Data & privacy
            </button>
          </div>
        )}
        <button className="sidebar-logout" onClick={() => void exit()} title="Log out"><LogOut size={18} /><span>{collapsed ? '' : 'Log out'}</span></button>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
            <div><div className="eyebrow">{new Intl.DateTimeFormat('en-IN', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</div><h2>{title}</h2></div>
          </div>
          <div className="topbar-actions">
            <button className="theme-toggle" onClick={() => void updateSettings({ theme: isLight ? 'dark' : 'light' })} aria-label={`Switch to ${isLight ? 'dark' : 'light'} mode`} aria-pressed={isLight}>
              <span>{isLight ? 'Light' : 'Dark'}</span>
              <span className={`theme-toggle-track ${isLight ? 'track-light' : ''}`} aria-hidden="true">
                <span className={`theme-toggle-knob ${isLight ? 'knob-light' : ''}`} />
              </span>
            </button>
            <div className="profile-chip"><div className="avatar">{user?.fullName.slice(0, 1).toUpperCase() ?? 'M'}</div><div className="profile-text"><strong>{user?.fullName}</strong><span>Personal account</span></div></div>
            <Button className="top-logout" variant="ghost" onClick={() => void exit()}><LogOut size={16} /></Button>
          </div>
        </header>
        <main className="content">{logoutError && <Notice>{logoutError}</Notice>}<Outlet /></main>
        <footer className="app-footer">Your finances, stored privately on this device <span>·</span> INR ₹</footer>
      </div>
    </div>
  );
}
