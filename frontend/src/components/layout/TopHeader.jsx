import React, { useState, useEffect, useRef, useCallback } from 'react';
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
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { bybitService } from '@/services/bybitService';
import { formatUsdt } from '@/utils/formatters';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'notes-macro', label: 'Notes & Macro', icon: StickyNote },
  { id: 'patterns', label: 'Setups & Risk', icon: Layers },
];

export function TopHeader({
  activeTab = 'dashboard',
  setActiveTab,
  lastSyncAt = null,
}) {
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, logout } = useAuth();
  const toast = useToast();
  const [bybitStatus, setBybitStatus] = useState({ connected: false, checking: true });
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const statusInFlightRef = useRef(false);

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

  return (
    <>
      <header className="sticky top-0 z-30 -mx-4 md:-mx-6 px-4 md:px-6 pt-5 pb-3 bg-background/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-4 font-sans transition-colors duration-150">
        {/* Brand Mark */}
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full pr-2"
        >
          <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="block text-[21px] font-bold leading-none tracking-[-0.02em] text-foreground">
              Nag Funds
            </span>
            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground leading-tight">
              Bybit Journal
            </span>
          </span>
        </button>

        {/* Center Floating Pill Nav (Desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 p-1.5 rounded-full bg-card border border-border shadow-card"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Utility Cluster */}
        <div className="flex items-center gap-2">
          {bybitStatus.connected && (
            <div
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-card border border-border shadow-card"
              title="Bybit live auto-sync active"
            >
              <span className="w-2 h-2 rounded-full bg-profit shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium text-muted-foreground">Bybit</span>
              <span className="text-[13px] font-mono font-medium text-foreground tabular-nums">
                {bybitStatus.balance?.totalEquityUsdt != null || bybitStatus.balance?.totalEquity != null
                  ? formatUsdt(bybitStatus.balance.totalEquityUsdt ?? bybitStatus.balance.totalEquity)
                  : 'Connected'}
              </span>
            </div>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {/* Profile Button (Owner Only) */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label="Profile & Integrations"
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              title="Profile & Integrations"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                activeTab === 'profile'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-foreground border-border hover:bg-muted'
              }`}
            >
              <User className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          )}

          {/* Lock / Logout Button */}
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            aria-label="Lock session"
            title="Lock / Sign Out"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-card text-foreground border border-border hover:bg-muted transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Power className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile Floating Bottom Pill Nav */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40 flex items-center justify-around gap-1 p-1.5 rounded-full bg-card/95 backdrop-blur border border-border shadow-popover"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="truncate max-w-[58px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      <Modal
        isOpen={logoutModalOpen}
        onClose={() => !loggingOut && setLogoutModalOpen(false)}
        title="Confirm Sign Out"
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 font-sans">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Are you sure you want to sign out of Nag Funds Trading Journal?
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
                  toast.info('Session locked.');
                } finally {
                  setLoggingOut(false);
                  setLogoutModalOpen(false);
                }
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
