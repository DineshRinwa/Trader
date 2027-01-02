import React from 'react';
import { Percent } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/formatters';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';

const WIN_GAUGE_TICKS = 25;
const CARD_TRANSITION = { duration: 0.4, ease: [0.22, 1, 0.36, 1] };

/**
 * Shared elevated card shell matching stitch `card-elevated` KPI tokens.
 */
export function KpiCardShell({ className = '', children }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={CARD_TRANSITION}
      className={cn(
        'h-full rounded-[20px] bg-white dark:bg-[#18181B] border border-[#D6D6D0] dark:border-[#27272A] p-3.5 sm:p-6 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0',
        className
      )}
    >
      {children}
    </motion.article>
  );
}

/**
 * Circular icon badge used in the top-right corner of light KPI cards.
 */
export function KpiIconBadge({ icon: Icon }) {
  return (
    <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F2F2EE] dark:bg-[#222226] text-[#5C5C58] dark:text-[#A1A1AA] shrink-0">
      <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
    </span>
  );
}

/**
 * Consistent footer row for light KPI cards (left label hidden on mobile).
 */
export function KpiCardFooter({ label, badge }) {
  return (
    <footer className="flex items-center justify-between gap-1 pt-2.5 sm:pt-3 border-t border-[#D6D6D0] dark:border-[#27272A]">
      <span className="text-[13px] leading-[19px] text-[#5C5C58] dark:text-[#A1A1AA] hidden sm:inline truncate">
        {label}
      </span>
      <span className="font-mono text-[11px] leading-[15px] font-medium px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#F2F2EE] dark:bg-[#222226] text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums whitespace-nowrap">
        {badge}
      </span>
    </footer>
  );
}

/**
 * Two-segment proportional bar with rounded pill ends and caption.
 */
export function SplitBarSection({
  leftLabel,
  rightLabel,
  leftClassName = 'text-[#047857] dark:text-[#10B981]',
  rightClassName = 'text-[#B91C1C] dark:text-[#EF4444]',
  leftPct = 50,
  leftBarClass = 'bg-profit',
  rightBarClass = 'bg-loss/75',
  caption,
}) {
  const clampedLeft = Math.min(100, Math.max(0, leftPct));
  const clampedRight = 100 - clampedLeft;
  return (
    <div className="flex flex-col gap-1.5 my-auto">
      <div className="flex items-center justify-between gap-1 font-mono text-[11px] leading-[15px] font-medium tabular-nums">
        <span className={leftClassName}>{leftLabel}</span>
        <span className={rightClassName}>{rightLabel}</span>
      </div>
      <div className="flex items-center gap-1 h-2.5 w-full" aria-hidden="true">
        <span className={cn('h-full rounded-full transition-all duration-300', leftBarClass)} style={{ width: `${clampedLeft}%` }} />
        <span className={cn('h-full rounded-full transition-all duration-300', rightBarClass)} style={{ width: `${clampedRight}%` }} />
      </div>
      <span className="text-[11px] leading-[14px] tracking-[0.03em] font-semibold text-[#5C5C58] dark:text-[#A1A1AA] truncate">
        {caption}
      </span>
    </div>
  );
}

/**
 * Focal obsidian Net P&L card shared by Dashboard and Analytics KPI strips.
 */
export function FocalNetPnlCard({
  title,
  netPnL = 0,
  wins = 0,
  losses = 0,
  totalTrades = 0,
  winRate = 0,
  recentBars = [],
  icon: Icon,
}) {
  const isProfitable = netPnL > 0;
  const isLosing = netPnL < 0;
  const sparkValues = recentBars.length > 0 ? recentBars : [0];
  const maxSparkAbs = Math.max(1, ...sparkValues.map((v) => Math.abs(v)));

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={CARD_TRANSITION}
      className="col-span-2 lg:col-span-1 h-full rounded-[20px] bg-[#18181B] dark:bg-[#2C2C31] border border-[#18181B] dark:border-[#27272A] p-4 sm:p-6 flex flex-col justify-between gap-3 min-w-0"
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[12px] leading-[16px] font-medium text-[#A1A1AA]">{title}</h2>
            {totalTrades > 0 && (
              <span
                className={cn(
                  'font-mono text-[11px] leading-[15px] font-medium px-2 py-0.5 rounded-full tabular-nums',
                  isProfitable
                    ? 'bg-[#064E3B] text-[#A7F3D0]'
                    : isLosing
                    ? 'bg-[#450A0A] text-[#FECACA]'
                    : 'bg-[#222226] text-[#A1A1AA]'
                )}
              >
                {`${Math.round(winRate)}% WR`}
              </span>
            )}
          </div>
          <p
            className={cn(
              'text-[28px] sm:text-[32px] leading-[34px] sm:leading-[38px] font-semibold tracking-[-0.02em] tabular-nums mt-1 truncate',
              isProfitable ? 'text-profit' : isLosing ? 'text-loss' : 'text-white'
            )}
          >
            <AnimatedNumber value={netPnL} formatter={formatCurrency} duration={550} />
          </p>
        </div>
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#222226] text-white shrink-0">
          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
        </span>
      </header>

      <div className="flex items-end gap-1 h-10 px-0.5" aria-hidden="true">
        {sparkValues.map((val, idx) => {
          const pct = Math.max(20, Math.round((Math.abs(val) / maxSparkAbs) * 100));
          const barColor =
            val > 0 ? 'bg-profit/80' : val < 0 ? 'bg-[#450A0A]' : 'bg-[#222226]';
          return (
            <span
              key={idx}
              className={cn('flex-1 rounded-[6px] transition-all duration-300', barColor)}
              style={{ height: `${pct}%` }}
              title={formatCurrency(val)}
            />
          );
        })}
      </div>

      <footer className="flex items-center justify-between pt-2.5 sm:pt-3 border-t border-[#27272A]">
        <span className="text-[13px] leading-[19px] text-[#A1A1AA]">
          {isProfitable ? 'Profitable' : isLosing ? 'Net Loss' : 'Breakeven'}
        </span>
        <span className="font-mono text-[11px] leading-[15px] font-medium px-2.5 py-1 rounded-full bg-[#222226] text-white tabular-nums whitespace-nowrap">
          {`${wins}W · ${losses}L`}
        </span>
      </footer>
    </motion.article>
  );
}

/**
 * 25-tick semi-circular Win Rate gauge card shared by Dashboard and Analytics.
 */
export function WinRateGaugeCard({ winRate = 0, wins = 0, losses = 0, totalTrades = 0 }) {
  const clampedRate = Math.min(100, Math.max(0, Number(winRate) || 0));
  const filledTicks = totalTrades > 0 ? Math.round((clampedRate / 100) * WIN_GAUGE_TICKS) : 0;

  return (
    <KpiCardShell>
      <header className="flex items-center justify-between gap-1.5">
        <h2 className="text-[12px] leading-[16px] font-medium text-[#5C5C58] dark:text-[#A1A1AA]">
          Win Rate
        </h2>
        <KpiIconBadge icon={Percent} />
      </header>

      <div className="relative w-full max-w-[164px] sm:max-w-[184px] mx-auto my-auto">
        <svg viewBox="0 0 220 112" className="w-full h-auto block" role="img" aria-label={`Win Rate ${clampedRate.toFixed(1)} percent`}>
          <g>
            {Array.from({ length: WIN_GAUGE_TICKS }).map((_, i) => {
              const angleDeg = -90 + i * 7.5;
              const isFilled = i < filledTicks;
              return (
                <rect
                  key={i}
                  x="107.75"
                  y="10"
                  width="4.5"
                  height="14"
                  rx="2.25"
                  transform={`rotate(${angleDeg} 110 104)`}
                  fill="currentColor"
                  className={cn(
                    'transition-colors duration-300',
                    isFilled
                      ? clampedRate >= 45
                        ? 'text-profit'
                        : 'text-loss'
                      : 'text-[#E8E8E4] dark:text-[#2C2C31]'
                  )}
                />
              );
            })}
          </g>
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-end pointer-events-none">
          <p className="text-[22px] sm:text-[32px] leading-none font-semibold tracking-[-0.02em] text-[#0A0A0A] dark:text-[#F4F4F5] tabular-nums">
            <AnimatedNumber value={clampedRate} formatter={(v) => Number(v).toFixed(1)} duration={550} />
            <span className="text-[12px] font-medium text-[#5C5C58] dark:text-[#A1A1AA] ml-0.5">%</span>
          </p>
          <span className="font-mono text-[11px] leading-[15px] font-medium text-[#5C5C58] dark:text-[#A1A1AA] tabular-nums mt-1">
            {`${wins}W · ${losses}L`}
          </span>
        </div>
      </div>

      <KpiCardFooter label="Profit rate" badge={`${totalTrades} Trades`} />
    </KpiCardShell>
  );
}

/**
 * Shared Analytics bento card shell matching stitch `performance_analytics/code.html`.
 */
export function AnalyticsCard({ className = '', children, ...rest }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={CARD_TRANSITION}
      className={cn(
        'rounded-[20px] bg-white dark:bg-[#18181B] border border-[#D6D6D0] dark:border-[#27272A] p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-4 min-w-0',
        className
      )}
      {...rest}
    >
      {children}
    </motion.article>
  );
}

/**
 * Consistent Analytics card header with 40x40 circular icon badge and optional right badge/controls.
 */
export function AnalyticsCardHeader({
  icon: Icon,
  iconClassName = 'bg-[#F2F2EE] dark:bg-[#222226] text-[#0A0A0A] dark:text-[#F4F4F5]',
  title,
  subtitle,
  right = null,
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-2.5">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', iconClassName)}>
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[16px] sm:text-[18px] leading-[22px] sm:leading-[24px] font-semibold tracking-[-0.01em] text-[#0A0A0A] dark:text-[#F4F4F5] truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[13px] leading-[19px] text-[#5C5C58] dark:text-[#A1A1AA] truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  );
}

