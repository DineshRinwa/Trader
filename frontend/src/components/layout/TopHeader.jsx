import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, LayoutGroup } from 'framer-motion';
import {
  TrendingUp,
  LayoutDashboard,
  Calendar,
  BarChart3,
  Layers,
  BookOpen,
  StickyNote,
  Sun,
  Moon,
  User,
  Power,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { bybitService } from '@/services/bybitService';
import { formatUsdt } from '@/utils/formatters';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: BarChart3 },
  { id: 'calendar', label: 'Calendar', mobileLabel: 'Calendar', icon: Calendar },
  { id: 'journal', label: 'Journal', mobileLabel: 'Journal', icon: BookOpen },
  { id: 'notes-macro', label: 'Notes & Macro', mobileLabel: 'Notes', icon: StickyNote },
  { id: 'patterns', label: 'Setups & Risk', mobileLabel: 'Setups', icon: Layers },
];

export function TopHeader({
  activeTab = 'dashboard',
  setActiveTab,
  lastSyncAt = null,
}) {
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, login, logout } = useAuth();
  const toast = useToast();
  const [bybitStatus, setBybitStatus] = useState({ connected: false, checking: true });
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showOwnerPassword, setShowOwnerPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [notchOpen, setNotchOpen] = useState(false);
  const notchTimerRef = useRef(null);
  const statusInFlightRef = useRef(false);

  const hideNotch = useCallback(() => {
    setNotchOpen(false);
    if (notchTimerRef.current) {
      clearTimeout(notchTimerRef.current);
      notchTimerRef.current = null;
    }
  }, []);

  const toggleNotch = useCallback(() => {
    setNotchOpen((prev) => {
      if (prev) {
        if (notchTimerRef.current) {
          clearTimeout(notchTimerRef.current);
          notchTimerRef.current = null;
        }
        return false;
      }
      if (notchTimerRef.current) clearTimeout(notchTimerRef.current);
      notchTimerRef.current = setTimeout(() => {
        setNotchOpen(false);
        notchTimerRef.current = null;
      }, 6000);
      return true;
    });
  }, []);

  useEffect(() => () => {
    if (notchTimerRef.current) clearTimeout(notchTimerRef.current);
  }, []);

  const fetchBybitStatus = useCallback(async () => {
    if (statusInFlightRef.current) return;
    statusInFlightRef.current = true;
    try {
      const st = await bybitService.getStatus();
      setBybitStatus({
        connected: Boolean(st.connected),
        environment: st.environment || 'demo',
        balance: st.balance,
        checking: false,
      });
    } finally {
      statusInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchBybitStatus();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchBybitStatus();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [fetchBybitStatus, lastSyncAt]);

  const rawEquity = bybitStatus.balance?.totalEquityUsdt ?? bybitStatus.balance?.totalEquity;
  const fullEquityText = rawEquity != null ? formatUsdt(rawEquity) : 'Live';
  const compactEquityText = (() => {
    if (rawEquity == null) return 'Live';
    const n = Number(rawEquity);
    if (!Number.isFinite(n)) return 'Live';
    if (Math.abs(n) >= 1000000) return `$${(n / 1000000).toFixed(2)}M`;
    if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(1)}k`;
    return `$${n.toFixed(2)}`;
  })();

  return (
    <>
      <header className="sticky top-0 z-30 -mx-4 md:-mx-6 px-4 md:px-6 pt-4 sm:pt-5 pb-3 bg-background/90 backdrop-blur-md flex items-center justify-between gap-2 xl:gap-4 font-sans transition-colors duration-150">
        {/* Brand Mark */}
        <button
          type="button"
          onClick={(e) => setActiveTab('dashboard', e.currentTarget.getBoundingClientRect())}
          className="flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full pr-1 sm:pr-2 shrink-0"
        >
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="block text-[18px] sm:text-[21px] font-bold leading-none tracking-[-0.02em] text-foreground whitespace-nowrap">
              Nag Funds
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-muted-foreground leading-tight whitespace-nowrap">
              Bybit Journal
            </span>
          </span>
        </button>

        {/* Center Floating Pill Nav (Desktop & Small Laptop) */}
        <LayoutGroup id="desktop-nav">
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-0.5 xl:gap-1 p-1 xl:p-1.5 rounded-full bg-card border border-border shadow-card shrink-0"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => setActiveTab(item.id, e.currentTarget.getBoundingClientRect())}
                aria-current={isActive ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 xl:gap-2 px-2.5 xl:px-4 py-2 rounded-full text-xs xl:text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isActive
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="desktop-nav-pill"
                    transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
                    className="absolute inset-0 rounded-full bg-primary shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`relative z-10 w-4 h-4 xl:w-[18px] xl:h-[18px] shrink-0 transition-transform duration-200 ${
                    isActive ? 'scale-105' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>
        </LayoutGroup>

        {/* Right Utility Cluster */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {bybitStatus.connected && (
            <button
              type="button"
              onClick={toggleNotch}
              aria-label={`Live Bybit balance: ${fullEquityText}`}
              aria-expanded={notchOpen}
              title={`Bybit Live: ${fullEquityText}`}
              className="inline-flex items-center gap-1.5 sm:gap-2 h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
            >
              <span
                className="w-2 h-2 rounded-full bg-profit animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="font-mono text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap xl:hidden">
                {compactEquityText}
              </span>
              <span className="hidden xl:inline font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                {fullEquityText}
              </span>
            </button>
          )}

          {typeof document !== 'undefined' &&
            bybitStatus.connected &&
            createPortal(
              <div
                role="status"
                aria-live="polite"
                aria-hidden={!notchOpen}
                className={`fixed top-3 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 ease-out ${notchOpen
                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 scale-75 -translate-y-4 pointer-events-none'
                  }`}
              >
                <button
                  type="button"
                  onClick={hideNotch}
                  className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#18181B] dark:bg-[#27272A] text-white border border-white/15 shadow-xl whitespace-nowrap cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-profit animate-pulse shrink-0" aria-hidden="true" />
                  <span className="text-xs font-medium text-white/75">Bybit Live</span>
                  <span className="font-mono text-[13px] font-semibold text-white tabular-nums">
                    {bybitStatus.balance?.totalEquityUsdt != null || bybitStatus.balance?.totalEquity != null
                      ? formatUsdt(bybitStatus.balance.totalEquityUsdt ?? bybitStatus.balance.totalEquity)
                      : 'Connected'}
                  </span>
                </button>
              </div>,
              document.body
            )}

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isDark ? (
              <Sun className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
            )}
          </button>

          {/* Profile & Session Controls */}
          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={(e) => setActiveTab('profile', e.currentTarget.getBoundingClientRect())}
                aria-label="Profile & Integrations"
                aria-current={activeTab === 'profile' ? 'page' : undefined}
                title="Profile & Integrations"
                className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${activeTab === 'profile'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-foreground border-border hover:bg-muted'
                  }`}
              >
                <User className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setLogoutModalOpen(true)}
                aria-label="Lock owner session"
                title="Switch to Read-Only Mode"
                className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Power className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOwnerPassword('');
                setShowOwnerPassword(false);
                setLoginModalOpen(true);
              }}
              aria-label="Owner Login"
              title="Owner Login (Edit Mode)"
              className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Lock className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Floating Bottom Pill Nav */}
      <LayoutGroup id="mobile-nav">
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40 flex items-center justify-between gap-0.5 p-1.5 rounded-full bg-card/95 backdrop-blur border border-border shadow-popover"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => setActiveTab(item.id, e.currentTarget.getBoundingClientRect())}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 px-1.5 py-1.5 rounded-full text-[10px] font-semibold transition-colors duration-200 active:scale-95 cursor-pointer min-w-0 ${
                isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-nav-pill"
                  transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
                  className="absolute inset-0 rounded-full bg-primary shadow-sm"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 ${
                  isActive ? 'scale-105' : ''
                }`}
                aria-hidden="true"
              />
              <span className="relative z-10 truncate max-w-full">{item.mobileLabel || item.label}</span>
            </button>
          );
        })}
      </nav>
      </LayoutGroup>

      <Modal
        isOpen={logoutModalOpen}
        onClose={() => !loggingOut && setLogoutModalOpen(false)}
        title="Switch to Read-Only Mode"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 font-sans">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Lock owner editing and return to public Proof-of-Work read-only mode?
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loggingOut}
              onClick={() => setLogoutModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={Power}
              isLoading={loggingOut}
              onClick={async () => {
                setLoggingOut(true);
                try {
                  await logout();
                  toast.info('Switched to read-only Proof-of-Work mode.');
                } finally {
                  setLoggingOut(false);
                  setLogoutModalOpen(false);
                }
              }}
            >
              Lock Session
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={loginModalOpen}
        onClose={() => !loggingIn && setLoginModalOpen(false)}
        title="Owner Login"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ownerPassword.trim()) {
              toast.warning('Please enter your owner password.');
              return;
            }
            setLoggingIn(true);
            try {
              const data = await login(ownerPassword);
              setOwnerPassword('');
              setLoginModalOpen(false);
              if (data.role === 'admin') {
                toast.success('Welcome back, Dinesh — edit mode unlocked.');
              } else {
                toast.info('Signed in with read-only access.');
              }
            } catch (err) {
              toast.error(err.message || 'Invalid password. Please try again.');
            } finally {
              setLoggingIn(false);
            }
          }}
          className="space-y-4 font-sans px-0.5"
        >
          <p className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
            Public visitors can view everything in read-only mode. Enter your owner password to unlock create, edit, and delete actions.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="owner-unlock-password" className="block text-xs font-semibold text-foreground">
              Owner Password
            </label>
            <div className="relative flex items-center">
              <input
                id="owner-unlock-password"
                type={showOwnerPassword ? 'text' : 'password'}
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                placeholder="Enter owner password..."
                autoFocus
                autoComplete="current-password"
                className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-border bg-surface-low text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowOwnerPassword((prev) => !prev)}
                className="absolute right-2.5 w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                aria-label={showOwnerPassword ? 'Hide password' : 'Show password'}
              >
                {showOwnerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loggingIn}
              onClick={() => setLoginModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" icon={Lock} isLoading={loggingIn} className="w-full sm:w-auto">
              {loggingIn ? 'Unlocking...' : 'Unlock'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
