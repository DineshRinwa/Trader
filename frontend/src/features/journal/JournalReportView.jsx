import React, { useState } from 'react';
import { formatCurrency } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ImagePreviewModal } from '@/components/ui/ImagePreviewModal';
import { Check, Copy, FileText, Printer } from 'lucide-react';

function buildMarkdownReport(journal, strategyName, completedTradeDetails) {
  const lines = [
    `# ${journal.symbol} (${journal.side} · ${journal.orderType})`,
    `- **Strategy:** ${strategyName}`,
    `- **Status:** ${journal.status || '—'}`,
  ];
  if (completedTradeDetails) {
    lines.push(`- **Net P&L:** ${formatCurrency(completedTradeDetails.netPnL)}`);
    if (completedTradeDetails.entryPrice) lines.push(`- **Entry:** ${completedTradeDetails.entryPrice}`);
    if (completedTradeDetails.exitPrice) lines.push(`- **Exit:** ${completedTradeDetails.exitPrice}`);
  }
  lines.push(
    '',
    '## Pre-Trade Plan',
    `- **Entry Reason:** ${journal.entryReason || '—'}`,
    `- **Market Condition:** ${journal.marketCondition || '—'}`,
    `- **Coin Condition:** ${journal.coinCondition || '—'}`,
    `- **Session:** ${journal.session || '—'}`,
    `- **Planned Exit:** ${journal.plannedExit || '—'}`,
    `- **Psychology:** ${journal.prePsychology || '—'}`,
    '',
    '## Post-Trade & Reflection',
    `- **Volume Condition:** ${journal.volumeCondition || '—'}`,
    `- **SL Analysis:** ${journal.slReason || '—'}`,
    `- **Mistakes:** ${journal.mistakes || '—'}`,
    `- **Best Execution:** ${journal.bestExecution || '—'}`,
    `- **Next Time Improvement:** ${journal.nextTimeImprovement || '—'}`
  );
  return lines.join('\n');
}

function formatPrice(val) {
  if (val === '' || val === null || val === undefined) return '—';
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  return `$${n.toFixed(Math.abs(n) >= 1 ? 2 : 4)}`;
}

function ReportField({ label, value, mono = false }) {
  return (
    <div className="rounded-xl bg-surface-low dark:bg-muted/60 border border-border p-3 sm:p-3.5 space-y-1 min-w-0">
      <span className="block text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
        {label}
      </span>
      <p
        className={`text-xs sm:text-[13px] leading-[18px] sm:leading-[19px] text-foreground whitespace-pre-wrap break-words ${
          mono ? 'font-mono tabular-nums' : ''
        }`}
      >
        {value || '—'}
      </p>
    </div>
  );
}

function ReadOnlyGallery({ title, images = [], onPreview }) {
  if (!images || images.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface-low/50 dark:bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
        {title}: No charts attached.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title} ({images.length})
      </span>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        {images.map((img, idx) => (
          <button
            key={img.id || img.url || idx}
            type="button"
            onClick={() => onPreview(images, idx)}
            className="group relative rounded-xl overflow-hidden border border-border bg-surface-low dark:bg-muted aspect-video cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={img.url}
              alt={img.name || img.fileName || title}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-150"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function JournalReportView({
  journal,
  strategyName = '—',
  completedTradeDetails = null,
}) {
  const [previewState, setPreviewState] = useState({ images: [], index: 0, open: false });
  const [copied, setCopied] = useState(false);

  const openGalleryPreview = (images, index = 0) => {
    setPreviewState({ images, index, open: true });
  };

  const handleCopyMarkdown = async () => {
    if (!journal) return;
    try {
      await navigator.clipboard.writeText(
        buildMarkdownReport(journal, strategyName, completedTradeDetails)
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (!journal || !journal.symbol) {
    return (
      <div className="rounded-2xl bg-card border border-border shadow-card p-8 sm:p-12 text-center space-y-2">
        <FileText className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
        <p className="text-sm font-semibold text-foreground">No Saved Trade Journal Selected</p>
        <p className="text-xs text-muted-foreground">
          Select any saved journal from the list to view its report.
        </p>
      </div>
    );
  }

  const updatedText = journal.updatedAt
    ? new Date(journal.updatedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

  return (
    <article className="rounded-2xl bg-card border border-border shadow-card p-4 sm:p-8 lg:p-10 space-y-6 sm:space-y-8 font-sans">
      {/* Document Report Header */}
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 sm:pb-6 border-b border-border">
        <div className="space-y-2 min-w-0">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Nag Funds · Trade Journal Report
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl sm:text-3xl font-bold text-foreground tracking-tight">
              {journal.symbol}
            </h2>
            <Badge variant={journal.side === 'LONG' ? 'profit' : 'loss'}>{journal.side}</Badge>
            <span className="text-[11px] sm:text-xs font-mono px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-muted text-muted-foreground">
              {journal.orderType}
            </span>
            {completedTradeDetails?.tradeMode && (
              <span className="text-[11px] sm:text-xs font-medium px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-muted text-foreground">
                {completedTradeDetails.tradeMode}
              </span>
            )}
            {completedTradeDetails?.leverageNum && (
              <span className="text-[11px] sm:text-xs font-mono font-semibold px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-muted text-foreground">
                {completedTradeDetails.leverageNum}x
              </span>
            )}
            {completedTradeDetails?.isLiquidated && (
              <span className="text-[11px] sm:text-xs font-mono font-semibold uppercase px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-loss-surface text-on-loss-surface">
                LIQUIDATED
              </span>
            )}
            <span className="text-[11px] sm:text-xs font-semibold px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-surface-low dark:bg-muted border border-border text-foreground">
              {journal.status}
            </span>
            {typeof journal.followedPlan === 'boolean' && (
              <Badge variant={journal.followedPlan ? 'profit' : 'loss'}>
                {journal.followedPlan ? 'Followed Plan' : 'Broke Plan'}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Strategy: <span className="font-semibold text-foreground">{strategyName}</span>
            {' · '}
            Last Updated: <span className="font-mono">{updatedText}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto self-start shrink-0 print:hidden">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={copied ? Check : Copy}
            onClick={handleCopyMarkdown}
            className="w-full sm:w-auto"
          >
            {copied ? 'Copied' : 'Copy Markdown'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon={Printer}
            onClick={() => window.print()}
            className="w-full sm:w-auto"
          >
            Print Report
          </Button>
        </div>
      </header>

      {/* Execution & Telemetry Summary */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Exchange Execution Summary
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ReportField
            label="Entry Price"
            value={formatPrice(journal.entryPrice)}
            mono
          />
          <ReportField
            label="Stop Loss"
            value={formatPrice(journal.stopLoss)}
            mono
          />
          <ReportField
            label="Take Profit"
            value={formatPrice(journal.takeProfit)}
            mono
          />
          <ReportField
            label="Planned R:R"
            value={(() => {
              const e = Number(journal.entryPrice);
              const s = Number(journal.stopLoss);
              const t = Number(journal.takeProfit);
              const risk = Math.abs(e - s);
              const reward = Math.abs(t - e);
              return Number.isFinite(e) && Number.isFinite(s) && Number.isFinite(t) && risk > 0 && reward > 0
                ? `1 : ${(reward / risk).toFixed(2)}`
                : '—';
            })()}
            mono
          />
        </div>

        {completedTradeDetails && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {/* Outcome & Timing */}
            <div className="rounded-xl bg-surface-low dark:bg-muted/60 border border-border p-3 sm:p-3.5 space-y-1 min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Net Profit / Loss
              </span>
              <p
                className={`font-mono text-sm font-semibold tabular-nums ${
                  Number(completedTradeDetails.netPnL) >= 0 ? 'text-profit-text' : 'text-loss-text'
                }`}
              >
                {formatCurrency(completedTradeDetails.netPnL)}
                {completedTradeDetails.roi ? ` (${Number(completedTradeDetails.roi).toFixed(2)}%)` : ''}
              </p>
            </div>
            <ReportField label="Time Open" value={completedTradeDetails.durationText} mono />
            <ReportField
              label="Open / Close Time"
              value={`${completedTradeDetails.openDateTimeText}\n${completedTradeDetails.closeDateTimeText}`}
              mono
            />
            <ReportField
              label="Liquidation Price"
              value={formatPrice(completedTradeDetails.liqPrice)}
              mono
            />

            {/* Size & Cost */}
            <ReportField
              label="Position / OI Value"
              value={`$${completedTradeDetails.positionValue.toFixed(2)}`}
              mono
            />
            <ReportField label="Order Quantity" value={completedTradeDetails.quantity || '—'} mono />
            <ReportField
              label={`Margin (${completedTradeDetails.leverageNum}x · ${completedTradeDetails.tradeMode || 'Cross'})`}
              value={`$${completedTradeDetails.margin.toFixed(2)}`}
              mono
            />
            <ReportField
              label="Fees (Open + Close)"
              value={`$${Number(completedTradeDetails.fees || 0).toFixed(2)}\nO: $${Number(
                completedTradeDetails.openFee || 0
              ).toFixed(2)} · C: $${Number(completedTradeDetails.closeFee || 0).toFixed(2)}`}
              mono
            />
          </div>
        )}
      </section>

      {/* Section 1: Pre-Trade Thesis & Psychology */}
      <section className="space-y-3 pt-4 border-t border-border">
        <h3 className="text-sm font-semibold text-foreground">
          1. Pre-Trade Thesis &amp; Psychology
        </h3>
        <ReportField label="Why Take This Trade & Setup Reason" value={journal.entryReason} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ReportField label="Market Condition" value={journal.marketCondition} />
          <ReportField label="Coin Condition" value={journal.coinCondition} />
          <ReportField label="7D Liquidity (Liq)" value={journal.liq7d} />
          <ReportField label="30D Liquidity (Liq)" value={journal.liq30d} />
          <ReportField label="Planned Exit Criteria" value={journal.plannedExit} />
          <ReportField label="Pre-Trade Psychology" value={journal.prePsychology} />
        </div>
        <ReadOnlyGallery
          title="Pre-Trade Chart Screenshots"
          images={journal.preImages}
          onPreview={openGalleryPreview}
        />
      </section>

      {/* Section 2: Monitoring & Stop-Loss Review */}
      <section className="space-y-3 pt-4 border-t border-border">
        <h3 className="text-sm font-semibold text-foreground">
          2. Monitoring &amp; Stop-Loss Review
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ReportField
            label="Volume Condition"
            value={journal.volumeCondition === 'HIGH' ? 'High Volume' : 'Normal Volume'}
          />
          <div className="sm:col-span-2">
            <ReportField label="How SL Was Hit & Price Action Notes" value={journal.slReason} />
          </div>
        </div>
        <ReadOnlyGallery
          title="SL / Monitoring Chart Screenshots"
          images={journal.slImages}
          onPreview={openGalleryPreview}
        />
      </section>

      {/* Section 3: TP Hit & Post-Trade Reflection */}
      <section className="space-y-3 pt-4 border-t border-border">
        <h3 className="text-sm font-semibold text-foreground">
          3. TP Hit &amp; Post-Trade Reflection
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ReportField label="Exit Market Condition" value={journal.exitMarketCondition} />
          <ReportField label="Exit Session" value={journal.exitSession} />
          <ReportField label="Liquidity Swept / Hit" value={journal.liqHit} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ReportField label="Post-Trade Psychology" value={journal.postPsychology} />
          <ReportField label="Mistakes Made" value={journal.mistakes} />
          <ReportField label="What Was Best Executed" value={journal.bestExecution} />
          <ReportField label="Next Time Improvement" value={journal.nextTimeImprovement} />
        </div>
        {Array.isArray(journal.mistakeTags) && journal.mistakeTags.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Mistake Tags
            </span>
            <div className="flex flex-wrap gap-1.5">
              {journal.mistakeTags.map((tag) => (
                <Badge key={tag} variant="loss">{tag}</Badge>
              ))}
            </div>
          </div>
        )}
        <ReadOnlyGallery
          title="TP / Post-Trade Chart Screenshots"
          images={journal.tpImages}
          onPreview={openGalleryPreview}
        />
      </section>

      <ImagePreviewModal
        isOpen={previewState.open}
        onClose={() => setPreviewState((prev) => ({ ...prev, open: false }))}
        images={previewState.images}
        currentIndex={previewState.index}
        onChangeIndex={(nextIdx) => setPreviewState((prev) => ({ ...prev, index: nextIdx }))}
        defaultTitle="Chart Preview"
      />
    </article>
  );
}
