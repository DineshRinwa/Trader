import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

function formatCardPrice(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num === 0) return '—';
  if (Math.abs(num) >= 1000) return num.toFixed(2);
  if (Math.abs(num) >= 10) return num.toFixed(3).replace(/0$/, '');
  return num.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}

function resolveTradeCardData(trade, cardMode) {
  const isLive = Boolean(trade.isLive || trade.unrealisedPnl !== undefined);
  const netPnL = isLive ? Number(trade.unrealisedPnl || 0) : Number(trade.netPnL || 0);
  const isWin = netPnL >= 0;
  const isLong = String(trade.direction || trade.side || 'LONG').toUpperCase() === 'LONG';
  const leverage = Number(trade.leverageNum || trade.leverage || 1) || 1;
  const sideLabel = `${isLong ? 'Long' : 'Short'} ${leverage}x`;
  const symbol = String(trade.symbol || '').toUpperCase();

  const rawRoi = Number(trade.roi);
  const margin = Number(trade.margin || trade.positionIM || 0);
  const computedRoi =
    Number.isFinite(rawRoi) && rawRoi !== 0
      ? rawRoi
      : margin > 0
      ? (netPnL / margin) * 100
      : 0;

  const heroLabel =
    cardMode === 'ROI' ? 'ROI' : isLive ? 'Unrealized P&L(USDT)' : 'Realized P&L(USDT)';
  const heroValue =
    cardMode === 'ROI'
      ? `${computedRoi >= 0 ? '+' : ''}${computedRoi.toFixed(2)} %`
      : `${netPnL >= 0 ? '+' : ''}${netPnL.toFixed(2)}`;

  const templateSrc = isWin
    ? cardMode === 'ROI'
      ? '/bybit-pnl/win-roi.png'
      : '/bybit-pnl/win-pnl.png'
    : cardMode === 'ROI'
    ? '/bybit-pnl/loss-roi.png'
    : '/bybit-pnl/loss-pnl.png';

  const entryText = formatCardPrice(trade.entry ?? trade.entryPrice);
  const secondPriceLabel = isLive ? 'Mark Price' : 'Filled Price';
  const filledText = formatCardPrice(isLive ? trade.markPrice : trade.exit);
  const heroColor = isWin ? '#24ae64' : '#e04040';
  const badgeColor = isLong ? '#06c167' : '#f63649';

  return {
    isLive,
    isWin,
    sideLabel,
    symbol,
    heroLabel,
    heroValue,
    templateSrc,
    entryText,
    secondPriceLabel,
    filledText,
    heroColor,
    badgeColor,
  };
}

async function downloadCardPng(data, cardMode, traderName) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = data.templateSrc;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 1320;
  canvas.height = 1002;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, 1320, 1002);

  const fontSans = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  ctx.fillStyle = '#000000';
  ctx.font = `400 36px ${fontSans}`;
  ctx.fillText(traderName, 50, 203);

  ctx.font = `600 62px ${fontSans}`;
  ctx.fillText(data.symbol, 51, 290);
  const symWidth = ctx.measureText(data.symbol).width;

  ctx.font = `500 30px ${fontSans}`;
  const badgeTextWidth = ctx.measureText(data.sideLabel).width;
  const badgeX = 51 + symWidth + 26;
  const badgeY = 244;
  const badgeW = badgeTextWidth + 44;
  const badgeH = 48;
  ctx.fillStyle = '#EFF1F3';
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 9999);
  ctx.fill();
  ctx.fillStyle = data.badgeColor;
  ctx.fillText(data.sideLabel, badgeX + 22, badgeY + 34);

  ctx.fillStyle = '#7f838a';
  ctx.font = `400 36px ${fontSans}`;
  ctx.fillText(data.heroLabel, 51, 361);

  ctx.fillStyle = data.heroColor;
  ctx.font = `600 100px ${fontSans}`;
  ctx.fillText(data.heroValue, 52, 483);

  ctx.fillStyle = '#7f838a';
  ctx.font = `400 37px ${fontSans}`;
  ctx.fillText('Entry Price', 51, 595);
  ctx.fillText(data.secondPriceLabel, 309, 595);

  ctx.fillStyle = '#000000';
  ctx.font = `600 48px ${fontSans}`;
  ctx.fillText(data.entryText, 51, 669);
  ctx.fillText(data.filledText, 309, 669);

  const link = document.createElement('a');
  link.download = `bybit-${data.symbol.toLowerCase()}-${cardMode.toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * Pixel-matched 1320x1002 Bybit Share P&L Card canvas overlay.
 */
export function BybitPnlCard({ trade, cardMode = 'ROI', traderName = 'Trader7' }) {
  if (!trade) return null;
  const data = resolveTradeCardData(trade, cardMode);

  return (
    <div
      className="relative w-full mx-auto rounded-xl overflow-hidden border border-border/60 shadow-sm select-none"
      style={{ containerType: 'inline-size', aspectRatio: '1320 / 1002' }}
    >
      <img
        src={data.templateSrc}
        alt={`Bybit ${data.isWin ? 'Winning' : 'Losing'} ${cardMode} Share Card`}
        className="w-full h-full object-cover block"
        draggable={false}
      />

      {/* Trader Name */}
      <div
        className="absolute font-normal leading-none text-black"
        style={{ left: '3.79%', top: '17.27%', fontSize: '2.73cqw' }}
      >
        {traderName}
      </div>

      {/* Symbol + Side/Leverage Pill */}
      <div
        className="absolute flex items-center"
        style={{ left: '3.86%', top: '23.65%', gap: '1.97cqw' }}
      >
        <span
          className="font-semibold leading-none tracking-tight text-black"
          style={{ fontSize: '4.70cqw' }}
        >
          {data.symbol}
        </span>
        <span
          className="font-medium leading-none rounded-full"
          style={{
            fontSize: '2.27cqw',
            color: data.badgeColor,
            backgroundColor: '#EFF1F3',
            padding: '0.85cqw 1.65cqw',
          }}
        >
          {data.sideLabel}
        </span>
      </div>

      {/* ROI / Realized P&L(USDT) Label */}
      <div
        className="absolute font-normal leading-none"
        style={{ left: '3.86%', top: '33.03%', fontSize: '2.73cqw', color: '#7f838a' }}
      >
        {data.heroLabel}
      </div>

      {/* Hero Value */}
      <div
        className="absolute font-semibold leading-none tracking-tight tabular-nums"
        style={{ left: '3.94%', top: '39.72%', fontSize: '7.58cqw', color: data.heroColor }}
      >
        {data.heroValue}
      </div>

      {/* Entry Price Label & Value */}
      <div
        className="absolute font-normal leading-none"
        style={{ left: '3.86%', top: '56.29%', fontSize: '2.80cqw', color: '#7f838a' }}
      >
        Entry Price
      </div>
      <div
        className="absolute font-semibold leading-none tabular-nums text-black"
        style={{ left: '3.86%', top: '62.67%', fontSize: '3.64cqw' }}
      >
        {data.entryText}
      </div>

      {/* Filled / Mark Price Label & Value */}
      <div
        className="absolute font-normal leading-none"
        style={{ left: '23.41%', top: '56.29%', fontSize: '2.80cqw', color: '#7f838a' }}
      >
        {data.secondPriceLabel}
      </div>
      <div
        className="absolute font-semibold leading-none tabular-nums text-black"
        style={{ left: '23.41%', top: '62.67%', fontSize: '3.64cqw' }}
      >
        {data.filledText}
      </div>
    </div>
  );
}

const SLIDES = ['ROI', 'PNL'];

/**
 * Modal with left/right slider between ROI % and Realized/Unrealized P&L Bybit cards.
 */
export function BybitPnlModal({ trade, isOpen, onClose, traderName = 'Trader7' }) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);

  const goToSlide = useCallback((idx) => {
    setSlideIndex(idx);
  }, []);

  useEffect(() => {
    if (isOpen) setSlideIndex(0);
  }, [isOpen, trade?.id]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        setSlideIndex((prev) => (prev === 0 ? SLIDES.length - 1 : prev - 1));
      } else if (e.key === 'ArrowRight') {
        setSlideIndex((prev) => (prev + 1) % SLIDES.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!trade) return null;

  const activeMode = SLIDES[slideIndex];
  const activeData = resolveTradeCardData(trade, activeMode);

  const goPrev = () => setSlideIndex((prev) => (prev === 0 ? SLIDES.length - 1 : prev - 1));
  const goNext = () => setSlideIndex((prev) => (prev + 1) % SLIDES.length);

  const handleDragEnd = (_, info) => {
    if (info.offset.x < -40 || info.velocity.x < -250) {
      if (slideIndex < SLIDES.length - 1) goNext();
    } else if (info.offset.x > 40 || info.velocity.x > 250) {
      if (slideIndex > 0) goPrev();
    }
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadCardPng(activeData, activeMode, traderName);
    } catch {
      // ignore canvas export errors
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${activeData.symbol} · Bybit Share P&L`}
      maxWidth="max-w-lg sm:max-w-2xl"
    >
      <div className="space-y-3.5">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous P&L card"
            className="hidden sm:inline-flex shrink-0 w-9 h-9 rounded-full bg-surface-low border border-border shadow-sm items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="w-full min-w-0 overflow-hidden rounded-xl">
            <motion.div
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.16}
              dragDirectionLock
              onDragEnd={handleDragEnd}
              className="w-full touch-pan-y cursor-grab active:cursor-grabbing"
            >
              <motion.div
                className="flex will-change-transform"
                animate={{ x: `-${slideIndex * 100}%` }}
                transition={{ type: 'spring', stiffness: 300, damping: 32, mass: 0.9 }}
              >
                {SLIDES.map((mode) => (
                  <div key={mode} className="w-full shrink-0">
                    <BybitPnlCard trade={trade} cardMode={mode} traderName={traderName} />
                  </div>
                ))}
              </motion.div>
            </motion.div>
          </div>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next P&L card"
            className="hidden sm:inline-flex shrink-0 w-9 h-9 rounded-full bg-surface-low border border-border shadow-sm items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            {SLIDES.map((mode, idx) => (
              <button
                key={mode}
                type="button"
                onClick={() => goToSlide(idx)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  slideIndex === idx
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-surface-low text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {mode === 'ROI' ? 'ROI %' : activeData.isLive ? 'Unrealized P&L' : 'Realized P&L'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-low hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isDownloading ? 'Saving...' : 'Download PNG'}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
