import React, { useState, useEffect, useMemo } from 'react';
import { ShieldAlert, SlidersHorizontal, AlertTriangle, CheckCircle2, Activity, Flame, TrendingDown } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { riskGuardrailsService } from '@/services/riskGuardrailsService';
import { bybitService } from '@/services/bybitService';
import { useGlobalData } from '@/context/GlobalDataContext';
import { useToast } from '@/context/ToastContext';
import { formatCurrency } from '@/utils/formatters';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { evaluateGuardrailStatus } from '@/utils/guardrails';

export { evaluateGuardrailStatus };

export function DailyRiskGuardrailsCard({
  trades = [],
  patternProfiles = [],
  accountEquityUsdt = null,
  readOnly = false,
}) {
  const toast = useToast();
  const { serverStatus } = useGlobalData();
  const [rules, setRules] = useState({
    dailyMaxLoss: 150,
    maxTradesPerDay: 5,
    maxConsecutiveLosses: 3,
    strategyDrawdownAlert: 500,
    enabled: true,
  });
  const [livePositions, setLivePositions] = useState([]);
  const [bybitConnected, setBybitConnected] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(rules);

  useEffect(() => {
    riskGuardrailsService
      .get()
      .then((data) => {
        if (data) setRules(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (serverStatus === 'disconnected') return undefined;
    let cancelled = false;
    let inFlight = false;

    const loadLivePositions = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await bybitService.getLiveOrdersAndPositions('linear');
        if (cancelled) return;
        setBybitConnected(Boolean(res?.connected));
        setLivePositions(Array.isArray(res?.positions) ? res.positions : []);
      } catch {
        // Non-fatal: keep last known state or closed-trade evaluation
      } finally {
        inFlight = false;
      }
    };

    loadLivePositions();
    const timer = setInterval(loadLivePositions, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [serverStatus]);

  const status = useMemo(
    () => evaluateGuardrailStatus(trades, patternProfiles, rules, undefined, livePositions),
    [trades, patternProfiles, rules, livePositions]
  );

  const openEditModal = () => {
    setDraft({
      dailyMaxLoss: rules.dailyMaxLoss,
      maxTradesPerDay: rules.maxTradesPerDay,
      maxConsecutiveLosses: rules.maxConsecutiveLosses,
      strategyDrawdownAlert: rules.strategyDrawdownAlert,
      enabled: rules.enabled,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await riskGuardrailsService.update(draft);
      setRules(updated);
      setModalOpen(false);
      toast.success('Daily risk guardrails updated.');
    } catch (err) {
      toast.error(err.message || 'Failed to save risk guardrails.');
    } finally {
      setSaving(false);
    }
  };

  const barColor = (ratio) => {
    if (!rules.enabled) return 'bg-muted-foreground/40';
    if (ratio >= 1) return 'bg-loss';
    if (ratio >= 0.75) return 'bg-warning';
    return 'bg-profit';
  };

  const meters = [
    {
      label: 'Daily Max Loss',
      icon: TrendingDown,
      value: status.todayLoss > 0 ? -status.todayLoss : 0,
      formatter: formatCurrency,
      limitText: `Limit ${formatCurrency(-rules.dailyMaxLoss)}`,
      ratio: status.lossRatio,
    },
    {
      label: 'Trades Today',
      icon: Activity,
      value: status.todayCount,
      formatter: (v) => `${Math.round(v)}`,
      limitText:
        status.openPositionCount > 0
          ? `${status.closedTodayCount} closed + ${status.openPositionCount} open / ${rules.maxTradesPerDay}`
          : `Max ${rules.maxTradesPerDay} / day`,
      ratio: status.tradesRatio,
    },
    {
      label: 'Loss Streak Today',
      icon: Flame,
      value: status.trailingLosses,
      formatter: (v) => `${Math.round(v)}`,
      limitText: `Max ${rules.maxConsecutiveLosses} in a row`,
      ratio: status.streakRatio,
    },
    {
      label: 'Max Strategy DD',
      icon: ShieldAlert,
      value: status.maxStrategyDrawdown > 0 ? -status.maxStrategyDrawdown : 0,
      formatter: formatCurrency,
      limitText: `Alert ${formatCurrency(-rules.strategyDrawdownAlert)}`,
      ratio: status.ddRatio,
    },
  ];

  const pctBadgeTone = (ratio) => {
    if (!rules.enabled) return 'bg-muted text-muted-foreground';
    if (ratio >= 1) return 'bg-loss-surface text-on-loss-surface';
    if (ratio >= 0.75) return 'bg-warning/15 text-warning';
    return 'bg-muted text-foreground';
  };

  return (
    <Card className="rounded-2xl bg-card border border-border p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-card font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-border/70">
        <div className="flex items-center gap-3.5">
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-border/50 ${
              status.level === 'breached'
                ? 'bg-loss-surface text-on-loss-surface'
                : status.level === 'warning'
                ? 'bg-warning/15 text-warning'
                : 'bg-profit-surface text-on-profit-surface'
            }`}
          >
            {status.level === 'breached' ? (
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            ) : status.level === 'safe' ? (
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] leading-[24px] font-semibold text-foreground tracking-tight">
                Daily Risk Guardrails
              </h2>
              <Badge
                variant={
                  status.level === 'breached'
                    ? 'loss'
                    : status.level === 'warning'
                    ? 'neutral'
                    : status.level === 'safe'
                    ? 'profit'
                    : 'neutral'
                }
              >
                {status.level === 'breached'
                  ? 'Limit Breached'
                  : status.level === 'warning'
                  ? 'Approaching Limit'
                  : status.level === 'disabled'
                  ? 'Guardrails Paused'
                  : 'Within Limits'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Session {status.todayKey} · {bybitConnected ? 'Bybit live + closed trades' : 'Closed trades only'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 w-full lg:w-auto">
          <div className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-surface-low dark:bg-muted/70 border border-border/70 text-xs">
            <span className="text-muted-foreground font-medium whitespace-nowrap">Today Net P&amp;L</span>
            <span className={`font-mono font-semibold tabular-nums whitespace-nowrap ${status.todayPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
              <AnimatedNumber value={status.todayPnL} formatter={formatCurrency} duration={550} />
            </span>
            {status.openPositionCount > 0 && (
              <span className="hidden sm:inline text-[11px] font-mono text-muted-foreground tabular-nums border-l border-border pl-2 whitespace-nowrap">
                Realized {formatCurrency(status.realizedTodayPnL)} · Live{' '}
                <span className={status.liveUnrealizedPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}>
                  {formatCurrency(status.liveUnrealizedPnL)}
                </span>
              </span>
            )}
          </div>

          {!readOnly && (
            <Button variant="outline" size="sm" icon={SlidersHorizontal} onClick={openEditModal} className="shrink-0">
              Edit Rules
            </Button>
          )}
        </div>
      </div>

      {status.breaches.length > 0 && (
        <AlertBanner
          type="error"
          message={status.breaches.join(' · ')}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
        {meters.map((m) => {
          const MeterIcon = m.icon;
          const pctValue = Math.min(Math.round(m.ratio * 100), 999);
          const isBreachedTile = rules.enabled && m.ratio >= 1;
          return (
            <div
              key={m.label}
              className={`rounded-xl border p-4 space-y-3 transition-all duration-200 ${
                isBreachedTile
                  ? 'border-loss/40 bg-loss-surface/20'
                  : 'border-border/70 bg-surface-low/80 dark:bg-muted/50 hover:border-border'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MeterIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-[0.04em] truncate">
                    {m.label}
                  </span>
                </div>
                <span className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${pctBadgeTone(m.ratio)}`}>
                  <AnimatedNumber value={pctValue} formatter={(v) => `${Math.round(v)}%`} duration={550} />
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[20px] leading-[26px] font-semibold text-foreground tabular-nums tracking-tight">
                  <AnimatedNumber value={m.value} formatter={m.formatter} duration={550} />
                </span>
                <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                  {m.limitText}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${barColor(m.ratio)}`}
                  style={{ width: `${Math.min(100, Math.max(0, m.ratio * 100))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <Modal
          isOpen={modalOpen}
          onClose={() => !saving && setModalOpen(false)}
          title="Edit Daily Risk Guardrails"
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSave} className="space-y-4 font-sans">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-foreground whitespace-nowrap">Daily Max Loss ($)</label>
                  {accountEquityUsdt > 0 && draft.dailyMaxLoss > 0 && (
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                      {((draft.dailyMaxLoss / accountEquityUsdt) * 100).toFixed(1)}% equity
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.dailyMaxLoss}
                  onChange={(e) => setDraft((p) => ({ ...p, dailyMaxLoss: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {accountEquityUsdt > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {[1, 2, 3, 5].map((pct) => {
                      const presetVal = Math.max(1, Math.round((accountEquityUsdt * pct) / 100));
                      const isActive = Number(draft.dailyMaxLoss) === presetVal;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              dailyMaxLoss: presetVal,
                            }))
                          }
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-mono transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'border-border bg-muted/60 hover:bg-muted text-foreground'
                          }`}
                        >
                          {pct}%
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground whitespace-nowrap">Max Trades / Day</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.maxTradesPerDay}
                  onChange={(e) => setDraft((p) => ({ ...p, maxTradesPerDay: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground whitespace-nowrap">Max Consecutive Losses</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.maxConsecutiveLosses}
                  onChange={(e) => setDraft((p) => ({ ...p, maxConsecutiveLosses: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground whitespace-nowrap">Strategy DD Alert ($)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.strategyDrawdownAlert}
                  onChange={(e) => setDraft((p) => ({ ...p, strategyDrawdownAlert: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(draft.enabled)}
                onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="w-4 h-4 rounded border-border accent-primary"
              />
              <span>Enable guardrail breach alerts</span>
            </label>

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setModalOpen(false)} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={saving} className="w-full sm:w-auto">
                Save Guardrails
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
