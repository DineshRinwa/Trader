import React from 'react';
import { TrendingUp, Layers, Calendar, BarChart3, ShieldAlert, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function Navbar({ onAddPattern, onAddTrade, activeTab, setActiveTab }) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: TrendingUp },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'patterns', label: 'Patterns', icon: Layers },
    { id: 'risk', label: 'Risk Profile', icon: ShieldAlert },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 font-sans">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo & Brand */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg border border-border bg-card flex items-center justify-center text-foreground shadow-sm">
            <TrendingUp className="w-5 h-5 text-foreground" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-foreground">Trading Journal</h1>
            <p className="text-xs text-muted-foreground">Pattern Performance Tracker</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:inline-flex h-9 items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground font-sans">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-2 justify-center whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-pointer ${
                  isActive
                    ? 'bg-background text-foreground shadow-sm'
                    : 'hover:bg-background/50 hover:text-foreground text-muted-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onAddPattern}
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Pattern
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={onAddTrade}
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Log Trade
          </Button>
        </div>
      </div>
    </header>
  );
}
