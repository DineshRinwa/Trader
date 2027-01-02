import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardGridSkeleton } from '@/components/ui/Skeleton';
import { YouTubeThumbnailTrigger } from '@/components/ui/YouTubeVideo';
import { calculateStrategyEdge } from '@/utils/calculations';
import { formatCurrency } from '@/utils/formatters';
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Clock,
  Compass,
  Layers,
  Minus,
  Plus,
  Pencil,
  Search,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ExternalLink,
} from 'lucide-react';

function parseRulePoints(rawText) {
  if (!rawText || !String(rawText).trim()) return [];
  return String(rawText)
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

function getDirectionConfig(direction) {
  const dir = String(direction || 'BULLISH').toUpperCase();
  if (dir === 'BULLISH') {
    return {
      label: 'Bullish',
      className: 'bg-profit-surface text-profit-text',
      Icon: TrendingUp,
    };
  }
  if (dir === 'BEARISH') {
    return {
      label: 'Bearish',
      className: 'bg-loss-surface text-loss-text',
      Icon: TrendingDown,
    };
  }
  if (dir === 'NEUTRAL') {
    return {
      label: 'Neutral',
      className: 'bg-muted text-muted-foreground',
      Icon: Minus,
    };
  }
  return {
    label: 'Bullish / Bearish',
    className: 'bg-primary/10 text-primary',
    Icon: ArrowUpDown,
  };
}

function RulePointsBlock({ label, text, accentClass = 'bg-primary', maxVisible = 3 }) {
  const [expanded, setExpanded] = useState(false);
  const points = parseRulePoints(text);
  if (points.length === 0) return null;

  const isMulti = points.length > 1 || /^\s*(?:[•\-*]|\d+[.)])\s+/.test(String(text));
  const hasExtraPoints = isMulti && points.length > maxVisible;
  const visiblePoints = hasExtraPoints && !expanded ? points.slice(0, maxVisible) : points;
  const isLongParagraph = !isMulti && points[0].length > 165;

  return (
    <div className="pl-3 border-l-2 border-border/80 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground">
          {label}
        </span>
        {hasExtraPoints && (
          <span className="text-[10px] font-mono text-muted-foreground">
            {points.length} rules
          </span>
        )}
      </div>

      {isMulti ? (
        <ul className="space-y-1">
          {visiblePoints.map((pt, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[12px] sm:text-[13px] leading-[18px] text-muted-foreground"
            >
              <span
                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${accentClass}`}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">{pt}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p
          className={`text-[12px] sm:text-[13px] leading-[18px] text-muted-foreground break-words ${
            isLongParagraph && !expanded ? 'line-clamp-3' : ''
          }`}
        >
          {points[0]}
        </p>
      )}

      {(hasExtraPoints || isLongParagraph) && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
        >
          {expanded
            ? 'Show less'
            : hasExtraPoints
            ? `More (+${points.length - maxVisible})`
            : 'More'}
        </button>
      )}
    </div>
  );
}

export function PatternListView({
  patterns = [],
  trades = [],
  isLoading = false,
  readOnly = false,
  onAddPattern,
  onEditPattern,
  onToggleArchive,
  onSelectStrategyAnalytics,
}) {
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

  return (
    <div className="flex flex-col gap-6 font-sans animate-fade-in">
      {/* Page Header */}
      <div className="flex items-start sm:items-end justify-between gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <h1 className="text-[24px] leading-[30px] sm:text-[28px] sm:leading-[34px] tracking-[-0.02em] md:text-[40px] md:leading-[46px] md:tracking-[-0.025em] font-bold text-foreground">
            Strategies &amp; Setups
          </h1>
          <p className="text-[12px] sm:text-[13px] leading-[18px] sm:leading-[19px] text-muted-foreground">
            Setup rules, mathematical edge, and risk limits
          </p>
        </div>

        {!readOnly && (
          <Button
            variant="primary"
            size="sm"
            onClick={onAddPattern}
            icon={Plus}
            className="shrink-0 sm:h-10 sm:px-5 sm:text-sm"
          >
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add Strategy</span>
          </Button>
        )}
      </div>

      {/* Search & Active / Archived Filter Bar */}
      {!isLoading && patterns.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-full bg-card border border-border w-full sm:w-auto">
            {[
              { id: 'ALL', label: `All (${patterns.length})` },
              { id: 'ACTIVE', label: `Active (${patterns.filter((p) => !p.isArchived).length})` },
              { id: 'ARCHIVED', label: `Archived (${patterns.filter((p) => p.isArchived).length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center ${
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
            const dirMeta = getDirectionConfig(pat.direction);
            const DirIcon = dirMeta.Icon;
            const timeframes = String(pat.timeframe || '5m')
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean);
            const fullVerdictLabel = edge.verdict?.label || '';
            const mobileVerdictLabel =
              fullVerdictLabel
                .replace(/^Inconclusive\s*\(([^)]+)\)$/i, '$1')
                .replace(/^Inconclusive\s*[-–—:]?\s*/i, '')
                .trim() || fullVerdictLabel;

            return (
              <Card
                key={pat.id}
                className={`p-4 sm:p-5 h-full flex flex-col justify-between gap-4 relative group transition-all duration-150 rounded-2xl font-sans ${
                  pat.isArchived
                    ? 'opacity-65 bg-surface-low dark:bg-muted/40 border-dashed border-border'
                    : 'bg-card border-border/90 shadow-card hover:border-foreground/20'
                }`}
              >
                {/* Top Card Content */}
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-2 min-w-0">
                      <h2 className="text-lg sm:text-[20px] sm:leading-[26px] tracking-[-0.015em] font-semibold text-foreground break-words">
                        {pat.name}
                      </h2>

                      {/* Badges Row (X / Threads-style compact metadata pills) */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] leading-[14px] tracking-[0.02em] font-semibold px-2.5 py-1 rounded-full bg-muted text-muted-foreground uppercase">
                          {pat.category}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] leading-[14px] font-semibold ${dirMeta.className}`}
                        >
                          <DirIcon className="w-3 h-3" />
                          <span>{dirMeta.label}</span>
                        </span>
                        {timeframes.map((tf) => (
                          <span
                            key={tf}
                            className="font-mono text-[11px] leading-[14px] font-medium px-2.5 py-1 rounded-full bg-surface-low dark:bg-muted border border-border/70 text-foreground inline-flex items-center gap-1"
                          >
                            <Clock className="w-3 h-3 text-muted-foreground" />
                            {tf}
                          </span>
                        ))}
                        {pat.targetRMultiple && (
                          <span className="font-mono text-[11px] leading-[14px] font-medium px-2.5 py-1 rounded-full bg-muted text-foreground">
                            Target: {pat.targetRMultiple}R
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-3 py-1 rounded-full font-mono text-xs font-bold tabular-nums ${
                        edge.netPnL >= 0
                          ? 'bg-profit-surface text-profit-text'
                          : 'bg-loss-surface text-loss-text'
                      }`}
                    >
                      {formatCurrency(edge.netPnL)}
                    </span>
                  </div>

                  {/* Modern Thread / X-style Rules Feed */}
                  {(pat.entryRules || stopRule || targetRule || pat.idealMarket) && (
                    <div className="rounded-xl bg-surface-low/50 dark:bg-muted/40 border border-border/80 p-3.5 space-y-3">
                      <RulePointsBlock
                        label="Entry"
                        text={pat.entryRules}
                        accentClass="bg-primary"
                        maxVisible={3}
                      />
                      <RulePointsBlock
                        label="Stop Loss"
                        text={stopRule}
                        accentClass="bg-loss"
                        maxVisible={3}
                      />
                      <RulePointsBlock
                        label="Target (Exit)"
                        text={targetRule}
                        accentClass="bg-profit"
                        maxVisible={3}
                      />
                      {pat.idealMarket && (
                        <div className="pt-2 border-t border-border/70 flex items-start gap-2 text-[12px] sm:text-[13px] leading-[18px] text-muted-foreground">
                          <Compass className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="font-semibold text-foreground">Ideal Market: </span>
                            <span className="break-words">{pat.idealMarket}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mathematical Edge Metrics Panel */}
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-mono text-[11px] leading-[15px] font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                        <span className="text-profit-text font-semibold">{edge.passCount} Pass</span>
                        {' / '}
                        <span className="text-loss-text font-semibold">{edge.failCount} Fail</span>
                        {` (${edge.passRate.toFixed(0)}%)`}
                      </p>
                      <span className="text-[10px] sm:text-[11px] leading-[14px] tracking-[0.03em] font-semibold px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-muted text-muted-foreground uppercase whitespace-nowrap shrink-0">
                        <span className="sm:hidden">{mobileVerdictLabel}</span>
                        <span className="hidden sm:inline">{fullVerdictLabel}</span>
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
                      <div className="p-3 rounded-xl border border-border bg-surface-low/60 dark:bg-muted flex flex-col gap-1">
                        <span className="text-[10px] sm:text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">NET P&amp;L</span>
                        <span className={`text-sm sm:text-[15px] leading-[20px] font-semibold tabular-nums ${edge.netPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          {formatCurrency(edge.netPnL)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-border bg-surface-low/60 dark:bg-muted flex flex-col gap-1">
                        <span className="text-[10px] sm:text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">PROFIT FACTOR</span>
                        <span className="text-sm sm:text-[15px] leading-[20px] font-semibold tabular-nums text-foreground">
                          {edge.profitFactor !== null
                            ? edge.profitFactor === Infinity
                              ? '∞'
                              : edge.profitFactor.toFixed(2)
                            : '—'}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-border bg-surface-low/60 dark:bg-muted flex flex-col gap-1">
                        <span className="text-[10px] sm:text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">EXPECTANCY</span>
                        <span className={`text-sm sm:text-[15px] leading-[20px] font-semibold tabular-nums ${edge.expectancy >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                          {formatCurrency(edge.expectancy)}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl border border-border bg-surface-low/60 dark:bg-muted flex flex-col gap-1">
                        <span className="text-[10px] sm:text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-muted-foreground uppercase">MAX DD</span>
                        <span className="text-sm sm:text-[15px] leading-[20px] font-semibold tabular-nums text-loss-text">
                          {formatCurrency(-Math.abs(edge.maxDrawdown))}
                        </span>
                      </div>
                    </div>

                    {/* Rules compliance rate footer */}
                    {edge.totalTrades > 0 && (
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Discipline</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-profit-surface text-profit-text font-semibold font-mono text-[11px] tabular-nums">
                          {edge.rulesComplianceRate.toFixed(0)}% Rules Followed
                        </span>
                      </div>
                    )}

                    {pat.videoUrl && (
                      <YouTubeThumbnailTrigger
                        url={pat.videoUrl}
                        title={pat.name}
                        variant="thumbnail"
                        fullWidth
                      />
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
                  </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
