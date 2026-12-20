import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { calculateStrategyEdge } from '@/utils/calculations';
import { formatCurrency } from '@/utils/formatters';
import {
  Archive,
  ArchiveRestore,
  Clock,
  Layers,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  Search,
  ArrowUpRight,
  ExternalLink,
} from 'lucide-react';

export function PatternListView({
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
  const [patternToDelete, setPatternToDelete] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'ARCHIVED'
  const [searchQuery, setSearchQuery] = useState('');

  const visiblePatterns = patterns.filter((pat) => {
    if (statusFilter === 'ACTIVE' && pat.isArchived) return false;
    if (statusFilter === 'ARCHIVED' && !pat.isArchived) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${pat.name || ''} ${pat.category || ''} ${pat.timeframe || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleDeleteClick = (pat) => {
    setPatternToDelete(pat);
  };

  const confirmDelete = () => {
    if (patternToDelete) {
      onDeletePattern(patternToDelete.id);
      setPatternToDelete(null);
    }
  };

  const deleteModalTradeCount = patternToDelete
    ? trades.filter((t) => t.patternId === patternToDelete.id).length
    : 0;

  return (
    <div className="flex flex-col gap-6 font-sans animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-[34px] tracking-[-0.02em] md:text-[40px] md:leading-[46px] md:tracking-[-0.025em] font-bold text-foreground">
            Strategies &amp; Setups
          </h1>
          <p className="text-[13px] leading-[19px] text-muted-foreground">
            Systematic setup definitions, mathematical edge analytics, and risk parameters
          </p>
        </div>

        {!readOnly && (
          <Button
            variant="primary"
            size="md"
            onClick={onAddPattern}
            icon={Plus}
            className="self-start md:self-auto"
          >
            Add Strategy
          </Button>
        )}
      </div>

      {/* Search & Active / Archived Filter Bar */}
      {!isLoading && patterns.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-card border border-border self-start">
            {[
              { id: 'ALL', label: `All (${patterns.length})` },
              { id: 'ACTIVE', label: `Active (${patterns.filter((p) => !p.isArchived).length})` },
              { id: 'ARCHIVED', label: `Archived (${patterns.filter((p) => p.isArchived).length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search setups..."
              className="w-full h-9 pl-8 pr-3 rounded-full border border-border bg-card text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      )}

      {/* Empty State */}
      {isLoading ? (
        <CardGridSkeleton cols={2} count={2} cardHeight="h-56" />
      ) : patterns.length === 0 ? (
        <div className="rounded-xl p-12 text-center flex flex-col items-center justify-center space-y-4 bg-card border border-border shadow-card">
          <div className="w-12 h-12 rounded-full bg-muted border border-border flex items-center justify-center text-foreground">
            <Layers className="w-5 h-5 text-foreground" />
          </div>
          <div>
            <h3 className="text-[22px] leading-[28px] tracking-[-0.015em] font-semibold text-foreground">
              No Strategies Created Yet
            </h3>
            <p className="text-[13px] leading-[19px] text-muted-foreground max-w-sm mt-1">
              Define your first trading setup with entry rules, stop loss criteria, and target logic to begin tracking statistical expectancy.
            </p>
          </div>
          {!readOnly && (
            <Button
              variant="primary"
              size="md"
              onClick={onAddPattern}
              icon={Plus}
            >
              Create Strategy
            </Button>
          )}
        </div>
      ) : visiblePatterns.length === 0 ? (
        <div className="rounded-xl p-10 text-center flex flex-col items-center justify-center space-y-3 bg-card border border-border shadow-card">
          <p className="text-sm font-semibold text-foreground">No setups match your filter</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setStatusFilter('ALL');
              setSearchQuery('');
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        /* Pattern Cards Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {visiblePatterns.map((pat) => {
            const patternTrades = trades.filter((t) => t.patternId === pat.id);
            const edge = calculateStrategyEdge(patternTrades);
            const stopRule = pat.stopLossRules || pat.stopLossRule;
            const targetRule = pat.targetRules || pat.targetRule;

            return (
              <Card
                key={pat.id}
                className={`p-6 h-full flex flex-col justify-between gap-4 relative group transition-all duration-150 rounded-xl font-sans ${
                  pat.isArchived
                    ? 'opacity-65 bg-surface-low dark:bg-muted/40 border-dashed border-border'
                    : 'bg-card border-border shadow-card hover:border-ring/40'
                }`}
              >
                {/* Top Card Content */}
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-2">
                      <h2 className="text-[22px] leading-[28px] tracking-[-0.015em] font-semibold text-foreground">
                        {pat.name}
                      </h2>

                      {/* Badges Row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground uppercase">
                          {pat.category}
                        </span>
                        <Badge
                          variant={pat.direction === 'BULLISH' ? 'profit' : 'loss'}
                          className="border-transparent px-3 py-1 text-[11px] leading-[14px] tracking-[0.03em] font-semibold"
                        >
                          {pat.direction === 'BULLISH' ? (
                            <TrendingUp className="w-3 h-3 mr-0.5 inline" />
                          ) : pat.direction === 'BEARISH' ? (
                            <TrendingDown className="w-3 h-3 mr-0.5 inline" />
                          ) : null}
                          {pat.direction}
                        </Badge>
                        <span className="font-mono text-[11px] leading-[15px] font-medium px-3 py-1 rounded-full bg-muted text-foreground inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {pat.timeframe}
                        </span>
                        {pat.targetRMultiple && (
                          <span className="font-mono text-[11px] leading-[15px] font-medium px-3 py-1 rounded-full bg-muted text-foreground">
                            Target: {pat.targetRMultiple}R
                          </span>
                        )}
                      </div>
                    </div>

                    {!readOnly && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditPattern(pat)}
                        title="Edit Strategy"
                        aria-label={`Edit ${pat.name}`}
                        className="w-8 h-8 rounded-full border border-border bg-surface-low dark:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteClick(pat)}
                        title="Delete Strategy"
                        aria-label={`Delete ${pat.name}`}
                        className="w-8 h-8 rounded-full border border-loss/30 bg-loss-surface flex items-center justify-center text-on-loss-surface hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    )}
                  </div>

                  {/* Rules Summary Description */}
                  {(pat.entryRules || stopRule || targetRule) && (
                    <div className="flex flex-col gap-2 text-[13px] leading-[19px] text-muted-foreground">
                      {pat.entryRules && (
                        <div className="px-3.5 py-2.5 rounded-md bg-surface-low dark:bg-muted border border-border">
                          <span className="font-semibold text-foreground">Entry: </span>
                          {pat.entryRules}
                        </div>
                      )}
                      {stopRule && (
                        <div className="px-3.5 py-2.5 rounded-md bg-surface-low dark:bg-muted border border-border">
                          <span className="font-semibold text-foreground">Stop: </span>
                          {stopRule}
                        </div>
                      )}
                      {targetRule && (
                        <div className="px-3.5 py-2.5 rounded-md bg-surface-low dark:bg-muted border border-border">
                          <span className="font-semibold text-foreground">Target: </span>
                          {targetRule}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mathematical Edge Metrics Panel */}
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] leading-[15px] font-medium text-muted-foreground tabular-nums">
                        <span className="text-profit-text font-semibold">{edge.passCount} Pass</span>
                        {' / '}
                        <span className="text-loss-text font-semibold">{edge.failCount} Fail</span>
                        {` (${edge.passRate.toFixed(0)}%)`}
                      </p>
                      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground uppercase">
                        {edge.verdict.label}
                      </span>
                    </div>

                    {/* Progress Bar of Pass / Fail */}
                    {edge.totalTrades > 0 && (
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden flex">
                        <div
                          style={{ width: `${edge.passRate}%` }}
                          className="bg-profit h-full transition-all"
                        />
                        <div
                          style={{ width: `${100 - edge.passRate}%` }}
                          className="bg-loss h-full transition-all"
                        />
                      </div>
                    )}

                    {/* Quantitative Metric Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-sans">
                      <div className="p-3 rounded-md bg-surface-low dark:bg-muted flex flex-col gap-1">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">NET P&amp;L</span>
                        <span className={`text-[15px] leading-[20px] font-semibold tabular-nums ${edge.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          {formatCurrency(edge.netPnL)}
                        </span>
                      </div>

                      <div className="p-3 rounded-md bg-surface-low dark:bg-muted flex flex-col gap-1">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">PROFIT FACTOR</span>
                        <span className="text-[15px] leading-[20px] font-semibold tabular-nums text-foreground">
                          {edge.profitFactor !== null
                            ? edge.profitFactor === Infinity
                              ? '∞'
                              : edge.profitFactor.toFixed(2)
                            : '—'}
                        </span>
                      </div>

                      <div className="p-3 rounded-md bg-surface-low dark:bg-muted flex flex-col gap-1">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">EXPECTANCY</span>
                        <span className={`text-[15px] leading-[20px] font-semibold tabular-nums ${edge.expectancy >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          {formatCurrency(edge.expectancy)}
                        </span>
                      </div>

                      <div className="p-3 rounded-md bg-surface-low dark:bg-muted flex flex-col gap-1">
                        <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">MAX DRAWDOWN</span>
                        <span className="text-[15px] leading-[20px] font-semibold tabular-nums text-loss-text">
                          {formatCurrency(-Math.abs(edge.maxDrawdown))}
                        </span>
                      </div>
                    </div>

                    {/* Rules compliance rate footer */}
                    {edge.totalTrades > 0 && (
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Discipline:</span>
                        <span className="text-profit-text font-semibold font-mono tabular-nums">{edge.rulesComplianceRate.toFixed(0)}% Rules Followed</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Bottom Footer */}
                <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {onSelectStrategyAnalytics ? (
                      <button
                        type="button"
                        onClick={() => onSelectStrategyAnalytics(pat.id)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] leading-[15px] font-medium text-primary hover:underline tabular-nums cursor-pointer"
                        title="Open Analytics filtered by this strategy"
                      >
                        <span>{patternTrades.length} trades recorded</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] leading-[15px] font-medium text-muted-foreground tabular-nums">
                        {patternTrades.length} trades recorded
                      </span>
                    )}

                    {pat.playbookUrl && (
                      <a
                        href={pat.playbookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-border bg-surface-low text-foreground hover:bg-muted transition-colors"
                      >
                        <span>Playbook</span>
                        <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {!readOnly && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleArchive(pat.id, pat.isArchived)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                    >
                      {pat.isArchived ? (
                        <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Archive className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{pat.isArchived ? 'Unarchive' : 'Archive'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditPattern(pat)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-border bg-surface-low dark:bg-muted text-xs font-medium text-foreground hover:bg-muted dark:hover:bg-surface-high transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(pat)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-loss/30 bg-loss-surface text-on-loss-surface text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {patternToDelete && (
        <Modal
          isOpen={Boolean(patternToDelete)}
          onClose={() => setPatternToDelete(null)}
          title="Delete Strategy"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 font-sans">
            {deleteModalTradeCount > 0 ? (
              <div className="space-y-3">
                <div className="p-4 rounded-md bg-surface-low dark:bg-muted border border-border text-foreground text-xs flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                  <div>
                    <p className="text-base font-semibold text-foreground">Cannot Delete Strategy With Associated Trades</p>
                    <p className="leading-relaxed text-muted-foreground mt-1">
                      This strategy has <strong className="text-foreground font-mono">{deleteModalTradeCount} logged trades</strong> in your journal. Deleting it would orphan those trade records and corrupt your win rate calculations.
                    </p>
                    <p className="text-xs text-muted-foreground pt-1.5">
                      <strong>Recommended:</strong> Click <strong>Archive</strong> instead to hide it from new trade entries while preserving your equity curve and history.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <Button variant="secondary" size="sm" onClick={() => setPatternToDelete(null)}>
                    Close
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      onToggleArchive(patternToDelete.id, false);
                      setPatternToDelete(null);
                    }}
                    icon={Archive}
                  >
                    Archive Strategy
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-foreground">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-foreground font-semibold">&quot;{patternToDelete.name}&quot;</strong>?
                </p>
                <p className="text-xs text-muted-foreground">
                  This setup has zero associated trades and will be permanently removed from your strategy library.
                </p>
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                  <Button variant="secondary" size="sm" onClick={() => setPatternToDelete(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={confirmDelete}
                    icon={Trash2}
                  >
                    Confirm Delete
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
