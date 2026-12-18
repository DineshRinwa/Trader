import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  BarChart3,
  Layers,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';

export function Sidebar({ activeTab, setActiveTab }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'calendar', label: 'Calendar View', icon: Calendar },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'patterns', label: 'Strategies', icon: Layers },
    { id: 'risk', label: 'Risk Profile', icon: ShieldAlert },
  ];

  return (
    <>
      <aside className="hidden md:flex w-[72px] h-full bg-[var(--color-surface)] border-r border-[var(--color-border)] flex-col items-center py-5 shrink-0 z-30 select-none font-sans">
        {/* Brand Monogram */}
        <button
          type="button"
          className="mb-6 w-10 h-10 rounded-[8px] border border-[var(--color-border-strong)] bg-[var(--color-surface-bordeaux)] flex items-center justify-center text-[var(--color-text-primary)] hover:bg-[var(--color-accent-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)]"
          title="Trading Journal & Performance Analytics"
          aria-label="Go to Dashboard"
          onClick={() => setActiveTab('dashboard')}
        >
          <TrendingUp className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Nav Items */}
        <nav className="flex flex-col items-center gap-2 w-full px-3" aria-label="Main Navigation">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <div key={item.id} className="relative group flex items-center justify-center w-full">
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -left-3 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-[var(--color-accent)] border-r border-[var(--color-border-strong)] rounded-r-[2px]"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full h-[42px] rounded-[8px] flex items-center justify-center transition-colors duration-150 relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] ${
                    isActive
                      ? 'bg-[var(--color-surface-bordeaux)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)]'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </button>

                <div className="absolute left-16 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-[var(--color-surface-raised)] text-[var(--color-text-primary)] text-xs font-medium rounded-[6px] shadow-popover whitespace-nowrap pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 border border-[var(--color-border)]">
                  {item.label}
                </div>
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--color-surface)] border-t border-[var(--color-border)] px-2 py-1.5 flex items-center justify-around shadow-popover"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[40px] px-2.5 py-1 rounded-[8px] text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[var(--color-surface-bordeaux)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
