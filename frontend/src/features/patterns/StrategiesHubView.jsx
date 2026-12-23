import React, { useState, useEffect } from 'react';
import { Layers, ShieldAlert } from 'lucide-react';
import { PatternListView } from './PatternListView';
import { RiskProfileView } from '@/features/risk/RiskProfileView';

function readViewFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'risk' || params.get('tab') === 'risk') return 'risk';
  return 'setups';
}

export function StrategiesHubView({
  patterns = [],
  trades = [],
  isLoading = false,
  readOnly = false,
  onAddPattern,
  onEditPattern,
  onDeletePattern,
  onToggleArchive,
  onSelectStrategyAnalytics,
}) {
  const [activeView, setActiveView] = useState(readViewFromUrl);

  useEffect(() => {
    const handlePopState = () => setActiveView(readViewFromUrl());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSwitchView = (nextView) => {
    setActiveView(nextView);
    const params = new URLSearchParams(window.location.search);
    if (nextView === 'risk') {
      params.set('view', 'risk');
    } else {
      params.delete('view');
    }
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Top-Left Segmented Toggle */}
      <div className="flex items-center justify-start">
        <div
          role="tablist"
          aria-label="Strategies and Risk view"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-full bg-card border border-border shadow-card w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'setups'}
            onClick={() => handleSwitchView('setups')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeView === 'setups'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Setups</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'risk'}
            onClick={() => handleSwitchView('risk')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeView === 'risk'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Risk Profile</span>
          </button>
        </div>
      </div>

      {activeView === 'setups' ? (
        <PatternListView
          patterns={patterns}
          trades={trades}
          isLoading={isLoading}
          readOnly={readOnly}
          onAddPattern={onAddPattern}
          onEditPattern={onEditPattern}
          onDeletePattern={onDeletePattern}
          onToggleArchive={onToggleArchive}
          onSelectStrategyAnalytics={onSelectStrategyAnalytics}
        />
      ) : (
        <RiskProfileView
          patterns={patterns.filter((p) => !p.isArchived)}
          trades={trades}
          isLoading={isLoading}
          readOnly={readOnly}
          onSelectStrategyAnalytics={onSelectStrategyAnalytics}
        />
      )}
    </div>
  );
}
