import React, { useState, useEffect, useMemo } from 'react';
import { ShieldAlert, SlidersHorizontal, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { riskGuardrailsService } from '@/services/riskGuardrailsService';
import { useToast } from '@/context/ToastContext';
import { formatCurrency } from '@/utils/formatters';
import { evaluateGuardrailStatus } from '@/utils/guardrails';

export { evaluateGuardrailStatus };

export function DailyRiskGuardrailsCard({ trades = [], patternProfiles = [], readOnly = false }) {
  const toast = useToast();
  const [rules, setRules] = useState({
    dailyMaxLoss: 150,
    maxTradesPerDay: 5,
    maxConsecutiveLosses: 3,
    strategyDrawdownAlert: 500,
    enabled: true,
  });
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

  const status = useMemo(
    () => evaluateGuardrailStatus(trades, patternProfiles, rules),
    [trades, patternProfiles, rules]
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
      currentText: formatCurrency(-status.todayLoss),
      limitText: `Limit ${formatCurrency(-rules.dailyMaxLoss)}`,
      ratio: status.lossRatio,
    },
    {
      label: 'Trades Today',
      currentText: `${status.todayCount}`,
      limitText: `Max ${rules.maxTradesPerDay} / day`,
      ratio: status.tradesRatio,
    },
    {
      label: 'Loss Streak Today',
      currentText: `${status.trailingLosses}`,
      limitText: `Max ${rules.maxConsecutiveLosses} in a row`,
      ratio: status.streakRatio,
    },
    {
      label: 'Max Strategy Drawdown',
      currentText: formatCurrency(-status.maxStrategyDrawdown),
      limitText: `Alert ${formatCurrency(-rules.strategyDrawdownAlert)}`,
      ratio: status.ddRatio,
    },
  ];

  return (
    <Card className="p-6 space-y-5 font-sans">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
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
          <div>
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              Daily Risk Guardrails
            </h2>
            <p className="text-xs text-muted-foreground">
              Today ({status.todayKey}) · Net P&amp;L:{' '}
              <span className={`font-mono font-semibold tabular-nums ${status.todayPnL >= 0 ? 'text-profit-text' : 'text-loss-text'}`}>
                {formatCurrency(status.todayPnL)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

          {!readOnly && (
            <Button variant="outline" size="sm" icon={SlidersHorizontal} onClick={openEditModal}>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {meters.map((m) => (
          <div key={m.label} className="rounded-lg border border-border bg-surface-low p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">{m.label}</span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {Math.min(Math.round(m.ratio * 100), 999)}%
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-base font-mono font-bold text-foreground tabular-nums">
                {m.currentText}
              </span>
              <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                {m.limitText}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${barColor(m.ratio)}`}
                style={{ width: `${Math.min(100, Math.max(0, m.ratio * 100))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <Modal
          isOpen={modalOpen}
          onClose={() => !saving && setModalOpen(false)}
          title="Edit Daily Risk Guardrails"
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSave} className="space-y-4 font-sans">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-foreground">Daily Max Loss ($)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={draft.dailyMaxLoss}
                  onChange={(e) => setDraft((p) => ({ ...p, dailyMaxLoss: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-foreground">Max Trades / Day</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.maxTradesPerDay}
                  onChange={(e) => setDraft((p) => ({ ...p, maxTradesPerDay: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-foreground">Max Consecutive Losses</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draft.maxConsecutiveLosses}
                  onChange={(e) => setDraft((p) => ({ ...p, maxConsecutiveLosses: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-foreground">Strategy DD Alert ($)</label>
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

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                Save Guardrails
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
