import React from 'react';
import { useFilters } from '@/context/FilterContext';
import { PERIOD_LABELS } from '@/constants/timeframes';
import { Filter } from 'lucide-react';

export function PatternFilterBar({ patterns = [] }) {
  const {
    selectedPatternId,
    setSelectedPatternId,
    selectedPeriod,
    setSelectedPeriod,
  } = useFilters();

  const activePatterns = patterns.filter((p) => !p.isArchived);

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2.5 bg-card border border-border rounded-lg font-sans shadow-sm">
      {/* Pattern Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mr-1 shrink-0">
          <Filter className="w-3.5 h-3.5 text-foreground" />
          <span className="text-xs">Strategy:</span>
        </div>
        <button
          onClick={() => setSelectedPatternId('ALL')}
          className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border ${
            selectedPatternId === 'ALL'
              ? 'bg-secondary text-secondary-foreground border-border shadow-sm'
              : 'bg-transparent text-muted-foreground border-transparent hover:text-foreground hover:bg-accent/50'
          }`}
        >
          All Strategies
        </button>
        {activePatterns.map((pat) => (
          <button
            key={pat.id}
            onClick={() => setSelectedPatternId(pat.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border ${
              selectedPatternId === pat.id
                ? 'bg-secondary text-secondary-foreground border-border shadow-sm'
                : 'bg-transparent text-muted-foreground border-transparent hover:text-foreground hover:bg-accent/50'
            }`}
          >
            {pat.name}
          </button>
        ))}
      </div>

      {/* Period Timeframe Selector */}
      <div className="flex items-center gap-1 bg-muted p-1 rounded-md border border-border shrink-0">
        {PERIOD_LABELS.map((item) => (
          <button
            key={item.value}
            onClick={() => setSelectedPeriod(item.value)}
            className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-all cursor-pointer ${
              selectedPeriod === item.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {item.value}
          </button>
        ))}
      </div>
    </div>
  );
}
