import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { bybitService } from '@/services/bybitService';
import { tradeService } from '@/services/tradeService';
import { formatCurrency, formatDate } from '@/utils/formatters';
import {
  Zap,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Check,
  ShieldCheck,
  ShieldAlert,
  Clock,
} from 'lucide-react';

export function BybitTradeAttributionCard({
  dateString,
  existingTrades = [],
  patterns = [],
  onTradeImported,
}) {
  const [bybitStatus, setBybitStatus] = useState({ connected: false, checking: true });
  const [bybitTrades, setBybitTrades] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedStrategies, setSelectedStrategies] = useState({});
  const [rulesCompliance, setRulesCompliance] = useState({});
  const [importingTradeId, setImportingTradeId] = useState(null);
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  // Check connection and load Bybit trades for this date
  const loadBybitData = async () => {
    setIsLoading(true);
    setFeedbackMsg(null);
    try {
      const status = await bybitService.getStatus();
      setBybitStatus({
        connected: Boolean(status.connected),
        environment: status.environment || 'demo',
        balance: status.balance,
        checking: false,
      });

      if (status.connected) {
        const trades = await bybitService.getTradesForDate(dateString);
        setBybitTrades(trades);

        // Pre-fill strategy selections for trades that match existing database trades
        const initialStrategies = {};
        const initialRules = {};

        trades.forEach((bTrade) => {
          // Check if trade is already linked in existingTrades
          const matched = existingTrades.find(
            (t) =>
              t.notes?.includes(bTrade.id) ||
              (t.symbol === bTrade.symbol &&
                Math.abs(Number(t.entry) - Number(bTrade.entryPrice)) < 0.001 &&
                Math.abs(Number(t.exit) - Number(bTrade.exitPrice)) < 0.001)
          );

          if (matched) {
            initialStrategies[bTrade.id] = matched.patternId;
            initialRules[bTrade.id] = matched.notes?.includes('[Rule Violation]') ? false : true;
          } else {
            // Default to first active pattern if available
            const activePats = patterns.filter((p) => !p.isArchived);
            if (activePats.length > 0) {
              initialStrategies[bTrade.id] = activePats[0].id;
            }
            initialRules[bTrade.id] = true;
          }
        });

        setSelectedStrategies(initialStrategies);
        setRulesCompliance(initialRules);
      }
    } catch (err) {
      console.warn('[BybitAttribution] Error loading data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBybitData();
  }, [dateString]);

  // Strategy Dropdown Options
  const activePatterns = patterns.filter((p) => !p.isArchived);
  const strategyOptions = activePatterns.map((p) => ({
    value: p.id,
    label: p.name,
    icon: Sparkles,
    badge: p.category || p.timeframe,
  }));

  // Handle linking/importing a Bybit trade into the app database
  const handleImportTrade = async (bTrade) => {
    const patternId = selectedStrategies[bTrade.id];
    if (!patternId) {
      alert('Please select a Strategy/Pattern for this trade first.');
      return;
    }

    const rulesFollowed = rulesCompliance[bTrade.id] !== false;
    setImportingTradeId(bTrade.id);

    try {
      const noteContent = `Imported from Bybit ${bybitStatus.environment?.toUpperCase() || 'DEMO'}. OrderId: ${bTrade.id}. ${
        rulesFollowed ? '[Rules Followed]' : '[Rule Violation / Emotional]'
      } Net PnL: ${formatCurrency(bTrade.netPnL)}. Fees: $${bTrade.fee}.`;

      await tradeService.create({
        patternId,
        symbol: bTrade.symbol,
        direction: bTrade.side?.toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG',
        dateClosed: dateString,
        entry: Number(bTrade.entryPrice),
        exit: Number(bTrade.exitPrice),
        quantity: Number(bTrade.qty),
        fees: Number(bTrade.fee || 0),
        timeframe: bTrade.timeframe || '5m',
        notes: noteContent,
      });

      setFeedbackMsg(`✓ Linked ${bTrade.symbol} trade to strategy successfully!`);
      setTimeout(() => setFeedbackMsg(null), 4000);

      if (onTradeImported) {
        await onTradeImported();
      }
      await loadBybitData();
    } catch (err) {
      console.error('Error importing Bybit trade:', err);
      alert('Failed to link trade: ' + err.message);
    } finally {
      setImportingTradeId(null);
    }
  };

  return (
    <div className="rounded-xl p-5 sm:p-6 space-y-5 animate-fade-in font-sans bg-card border border-border shadow-sm">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-secondary border border-border flex items-center justify-center text-foreground">
            <Zap className="w-4 h-4 text-foreground" />
          </div>
          <div>
            <h4 className="text-base sm:text-lg font-semibold text-foreground tracking-tight flex items-center gap-2">
              Bybit Closed Trades &amp; Strategy Attribution
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live trades fetched directly from Bybit exchange API for {formatDate(dateString, 'MMMM dd, yyyy')}.
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div className="flex items-center gap-2">
          {bybitStatus.connected ? (
            <span className="text-xs px-2.5 py-1 rounded-md bg-profit/10 border border-profit/25 text-profit-text font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-profit" />
              Bybit {bybitStatus.environment === 'demo' ? 'Demo' : 'Live'}
            </span>
          ) : (
            <span className="text-xs px-2.5 py-1 rounded-md bg-secondary border border-border text-muted-foreground font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              API Disconnected
            </span>
          )}
        </div>
      </div>

      {/* Success Feedback Alert */}
      {feedbackMsg && (
        <div className="p-3.5 rounded-lg bg-profit/10 border border-profit/25 text-profit-text text-xs flex items-center gap-2 animate-fade-in font-medium font-sans">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Disconnected state notice */}
      {!bybitStatus.connected && !bybitStatus.checking && (
        <div className="p-4 sm:p-5 rounded-lg bg-surface-low border border-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-sans">
          <div className="space-y-1">
            <p className="font-semibold text-foreground flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Bybit API Keys Not Connected
            </p>
            <p className="text-muted-foreground text-xs">
              To auto-sync closed trades, set <code className="text-foreground bg-muted px-1 py-0.5 rounded font-mono">BYBIT_API_KEY</code> and <code className="text-foreground bg-muted px-1 py-0.5 rounded font-mono">BYBIT_API_SECRET</code> in your <code className="text-foreground bg-muted px-1 py-0.5 rounded font-mono">backend/.env</code> file.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadBybitData}
            disabled={isLoading}
            className="text-xs shrink-0"
          >
            Retry Connection
          </Button>
        </div>
      )}

      {/* Trades List Section */}
      {bybitStatus.connected && (
        <div>
          {bybitTrades.length === 0 ? (
            <div className="p-8 rounded-lg bg-surface-low border border-border text-center space-y-2 font-sans">
              <Clock className="w-7 h-7 text-muted-foreground mx-auto" />
              <p className="text-xs font-semibold text-foreground">
                No Closed Trades Found on Bybit for This Date
              </p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                No executed spot/perpetual trades were returned by the Bybit API for this 24-hour UTC window.
              </p>
            </div>
          ) : (
            <div className="space-y-3 font-sans">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {bybitTrades.length} Bybit {bybitTrades.length === 1 ? 'Trade' : 'Trades'} Available for Attribution
              </div>

              {bybitTrades.map((bTrade) => {
                const isLong = bTrade.side?.toUpperCase() === 'BUY' || bTrade.side?.toUpperCase() === 'LONG';
                const isProfitable = Number(bTrade.netPnL) > 0;
                const isLinked = existingTrades.some(
                  (t) =>
                    t.notes?.includes(bTrade.id) ||
                    (t.symbol === bTrade.symbol &&
                      Math.abs(Number(t.entry) - Number(bTrade.entryPrice)) < 0.001 &&
                      Math.abs(Number(t.exit) - Number(bTrade.exitPrice)) < 0.001)
                );

                const currentStrategyId = selectedStrategies[bTrade.id];
                const matchedPattern = patterns.find((p) => p.id === currentStrategyId);
                const isRuleCompliant = rulesCompliance[bTrade.id] !== false;

                return (
                  <div
                    key={bTrade.id}
                    className={`p-4 rounded-lg border transition-all space-y-3 font-sans ${
                      isLinked
                        ? 'bg-surface-low border-profit/25'
                        : 'bg-card border-border hover:border-muted-foreground'
                    }`}
                  >
                    {/* Top Row: Symbol, Side, Execution Time, P&L */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-base text-foreground tracking-tight">
                          {bTrade.symbol}
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wider uppercase ${
                            isLong ? 'bg-profit/10 text-profit-text border border-profit/25' : 'bg-destructive/10 text-destructive border border-destructive/30'
                          }`}
                        >
                          {isLong ? 'LONG / BUY' : 'SHORT / SELL'}
                        </span>

                        <span className="text-muted-foreground text-xs flex items-center gap-1 font-mono">
                          <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                          {formatDate(bTrade.dateClosed, 'hh:mm:ss a')}
                        </span>

                        <span className="text-xs text-muted-foreground font-mono">
                          ID: {bTrade.id}
                        </span>
                      </div>

                      {/* Realized P&L Badge */}
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <span
                            className={`text-base font-mono tabular-nums font-bold ${
                              isProfitable ? 'text-profit-text' : 'text-destructive'
                            }`}
                          >
                            {formatCurrency(bTrade.netPnL)}
                          </span>
                        </div>

                        {isLinked ? (
                          <span className="text-xs px-2.5 py-0.5 rounded-md font-sans font-semibold bg-profit/10 text-profit-text border border-profit/25 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Linked
                          </span>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded-md font-sans bg-secondary text-muted-foreground border border-border">
                            Unattributed
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Trade Detail Stats */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs py-2.5 border-y border-border text-muted-foreground">
                      <div>
                        <span className="text-xs text-muted-foreground block">Entry Price</span>
                        <span className="text-foreground font-mono tabular-nums font-medium">${bTrade.entryPrice}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Exit Price</span>
                        <span className="text-foreground font-mono tabular-nums font-medium">${bTrade.exitPrice}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Size (Contracts)</span>
                        <span className="text-foreground font-mono tabular-nums font-medium">{bTrade.qty}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Fees Incurred</span>
                        <span className="text-muted-foreground font-mono tabular-nums">-${bTrade.fee} USDT</span>
                      </div>
                    </div>

                    {/* Strategy Attribution & Rule Compliance Controls */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
                      {isLinked ? (
                        <div className="flex items-center gap-2 text-xs text-profit-text">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Linked to Strategy:{' '}
                            <strong className="text-foreground font-semibold">{matchedPattern?.name || 'Assigned'}</strong>
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 flex-wrap">
                          <div className="w-60">
                            <Dropdown
                              label="Assign Pattern"
                              value={currentStrategyId}
                              onChange={(val) =>
                                setSelectedStrategies((prev) => ({ ...prev, [bTrade.id]: val }))
                              }
                              options={strategyOptions}
                              placeholder="Select Strategy..."
                              className="text-xs font-sans"
                            />
                          </div>

                          {/* Rule Compliance Toggle */}
                          <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-muted border border-border text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setRulesCompliance((prev) => ({ ...prev, [bTrade.id]: true }))
                              }
                              className={`px-2 py-1 rounded-sm font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                isRuleCompliant
                                  ? 'bg-background text-foreground shadow-sm'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-profit-text" />
                              Followed Rules
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRulesCompliance((prev) => ({ ...prev, [bTrade.id]: false }))
                              }
                              className={`px-2 py-1 rounded-sm font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                !isRuleCompliant
                                  ? 'bg-destructive text-destructive-foreground shadow-sm'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Rule Violation
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Action Button */}
                      {!isLinked && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleImportTrade(bTrade)}
                          isLoading={importingTradeId === bTrade.id}
                          icon={Plus}
                        >
                          Confirm Attribution
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
