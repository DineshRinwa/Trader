import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { MARKET_VIEW_TIMEFRAMES } from '@/constants/timeframes';
import { formatDate } from '@/utils/formatters';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Calendar,
  Layers,
  TrendingUp,
  TrendingDown,
  Minus,
  Edit3,
  PlusCircle,
  Folder,
  FileText,
  Clock,
} from 'lucide-react';

export function DayPageView({
  dateString,
  pages = [],
  activePageIndex = 0,
  onSelectPageIndex,
  onGoToAdd,
  onGoToEdit,
  patterns = [],
}) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [zoomImage, setZoomImage] = useState(null);

  // If no pages exist yet for this date, show empty state container
  if (!pages || pages.length === 0) {
    return (
      <div className="rounded-xl p-8 sm:p-12 text-center space-y-5 max-w-xl mx-auto my-8 border border-border bg-card shadow-sm animate-fade-in font-sans">
        <div className="w-12 h-12 rounded-lg border border-border bg-secondary text-foreground mx-auto flex items-center justify-center">
          <FileText className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            No Analysis Page for This Date
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            You haven't recorded chart slides and narrative paragraphs for{' '}
            <span className="text-foreground font-medium">{formatDate(dateString, 'MMMM dd, yyyy')}</span>.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={onGoToAdd}
          icon={PlusCircle}
        >
          Create Page for This Date
        </Button>
      </div>
    );
  }

  const currentPage = pages[activePageIndex] || pages[0];
  const pageImages = currentPage.images || {};

  // Extract available slides (timeframes with images)
  const slides = MARKET_VIEW_TIMEFRAMES.filter((tf) => Boolean(pageImages[tf.key])).map((tf) => ({
    key: tf.key,
    label: tf.label,
    url: pageImages[tf.key],
  }));

  // Fallback if no specific timeframe matches but images exist
  if (slides.length === 0 && Object.keys(pageImages).length > 0) {
    Object.entries(pageImages).forEach(([key, url]) => {
      if (url) slides.push({ key, label: key.toUpperCase(), url });
    });
  }

  const currentSlide = slides[activeSlideIndex] || slides[0] || null;

  const handlePrevSlide = () => {
    setActiveSlideIndex((prev) => (prev > 0 ? prev - 1 : slides.length - 1));
  };

  const handleNextSlide = () => {
    setActiveSlideIndex((prev) => (prev < slides.length - 1 ? prev + 1 : 0));
  };

  // Find strategy name
  const strategyPattern = patterns.find((p) => p.id === currentPage.strategyId);
  const strategyName = strategyPattern ? strategyPattern.name : 'General Context';

  // Format paragraphs (split by line breaks)
  const paragraphs = (currentPage.notes || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* If multiple pages exist on this date, show Page Switcher Tabs */}
      {pages.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-xs text-muted-foreground font-medium shrink-0">Pages:</span>
          {pages.map((p, idx) => {
            const isActive = idx === activePageIndex;
            return (
              <button
                key={p.id}
                onClick={() => {
                  onSelectPageIndex(idx);
                  setActiveSlideIndex(0);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                  isActive
                    ? 'bg-secondary text-secondary-foreground border-border shadow-sm'
                    : 'bg-transparent text-muted-foreground border-transparent hover:text-foreground hover:bg-accent/40'
                }`}
              >
                {p.title || `Session ${idx + 1}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Single Page Container */}
      <div className="rounded-xl p-6 sm:p-8 space-y-6 border border-border bg-card shadow-sm">
        {/* Top Header inside Container */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-secondary text-foreground border border-border">
                {currentPage.sessionName || 'Session'}
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                {currentPage.title || 'Market Analysis Page'}
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                {formatDate(dateString, 'EEEE, MMM dd, yyyy')}
              </span>
              {currentPage.createdAt && (
                <span className="flex items-center gap-1 font-mono">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  {formatDate(currentPage.createdAt, 'hh:mm a')}
                </span>
              )}
            </div>
          </div>

          {/* Badges & Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Market Bias Badge */}
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-sans flex items-center gap-1.5 border ${
                currentPage.bias === 'BULLISH'
                  ? 'bg-profit/10 border-profit/25 text-profit-text'
                  : currentPage.bias === 'BEARISH'
                  ? 'bg-destructive/10 border-destructive/30 text-destructive'
                  : 'bg-secondary border-border text-muted-foreground'
              }`}
            >
              {currentPage.bias === 'BULLISH' ? (
                <TrendingUp className="w-3.5 h-3.5 text-profit-text" />
              ) : currentPage.bias === 'BEARISH' ? (
                <TrendingDown className="w-3.5 h-3.5 text-destructive" />
              ) : (
                <Minus className="w-3.5 h-3.5 text-muted-foreground" />
              )}
              {currentPage.bias}
            </span>

            {/* Strategy Badge */}
            <span className="px-2.5 py-1 rounded-md text-xs font-sans border border-border bg-secondary text-secondary-foreground flex items-center gap-1.5">
              <span>{strategyName}</span>
            </span>

            {/* Edit Action */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onGoToEdit(currentPage)}
              icon={Edit3}
            >
              Edit
            </Button>
          </div>
        </div>

        {/* 1. TOP OF CONTAINER: IMAGES SLIDER */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-foreground" />
              Chart Slides ({slides.length > 0 ? `${activeSlideIndex + 1} of ${slides.length}` : '0'})
            </span>

            {/* Slide Timeframe Badges */}
            {slides.length > 1 && (
              <div className="flex items-center gap-1">
                {slides.map((s, idx) => (
                  <button
                    key={s.key}
                    onClick={() => setActiveSlideIndex(idx)}
                    className={`px-2.5 py-0.5 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                      idx === activeSlideIndex
                        ? 'bg-secondary text-secondary-foreground border-border shadow-sm'
                        : 'border-border/60 text-muted-foreground hover:text-foreground hover:bg-accent/40'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Slider Stage Container */}
          <div className="relative min-h-[360px] max-h-[500px] w-full bg-surface-low rounded-xl border border-border flex items-center justify-center overflow-hidden group">
            {currentSlide ? (
              <>
                <img
                  src={currentSlide.url}
                  alt={`${currentPage.title} - ${currentSlide.label}`}
                  className="w-full h-full max-h-[500px] object-contain cursor-pointer"
                  onClick={() => setZoomImage(currentSlide.url)}
                />

                {/* Left / Prev Arrow */}
                {slides.length > 1 && (
                  <button
                    onClick={handlePrevSlide}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-md border border-border bg-popover/90 text-popover-foreground hover:bg-popover transition-colors cursor-pointer shadow-md"
                    title="Previous Slide"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}

                {/* Right / Next Arrow */}
                {slides.length > 1 && (
                  <button
                    onClick={handleNextSlide}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-md border border-border bg-popover/90 text-popover-foreground hover:bg-popover transition-colors cursor-pointer shadow-md"
                    title="Next Slide"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}

                {/* Top Overlay Badge & Zoom Button */}
                <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-popover/90 border border-border text-foreground shadow-sm">
                  {currentSlide.label}
                </div>

                <button
                  onClick={() => setZoomImage(currentSlide.url)}
                  className="absolute top-3 right-3 p-1.5 rounded-md bg-popover/90 border border-border text-popover-foreground hover:bg-popover transition-opacity cursor-pointer shadow-sm"
                  title="Enlarge Chart"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>

                {/* Bottom Slide Indicators */}
                {slides.length > 1 && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1 rounded-full border border-border bg-popover/90 shadow-sm">
                    {slides.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveSlideIndex(idx)}
                        className={`transition-all rounded-full ${
                          idx === activeSlideIndex
                            ? 'w-4 h-1.5 bg-primary'
                            : 'w-1.5 h-1.5 bg-muted-foreground/40 hover:bg-muted-foreground'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center p-8 text-muted-foreground space-y-2 font-sans">
                <FileText className="w-8 h-8 mx-auto opacity-40 text-muted-foreground" />
                <p className="text-xs">No chart images uploaded for this page yet.</p>
              </div>
            )}
          </div>
        </div>

        {/* 2. DOWNSIDE OF IMAGE: PARAGRAPH ABOUT THIS */}
        <div className="space-y-3 pt-4 border-t border-border">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-foreground" />
              Analysis &amp; Context
            </h4>
            <span className="text-xs text-muted-foreground">
              {paragraphs.length} {paragraphs.length === 1 ? 'paragraph' : 'paragraphs'}
            </span>
          </div>

          <div className="space-y-3 text-foreground leading-relaxed font-sans text-xs sm:text-sm">
            {paragraphs.length > 0 ? (
              paragraphs.map((para, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-surface-low border border-border"
                >
                  <p className="whitespace-pre-line leading-relaxed">{para}</p>
                </div>
              ))
            ) : (
              <p className="italic text-muted-foreground text-xs">
                No description or paragraphs written for this page yet.
              </p>
            )}
          </div>
        </div>

        {/* Footer Actions inside Container */}
        <div className="flex items-center justify-between pt-4 border-t border-border text-xs">
          <div className="text-muted-foreground">
            {currentPage.driveFolder && (
              <span className="flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-foreground" />
                <span className="truncate max-w-xs">{currentPage.driveFolder}</span>
              </span>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onGoToAdd}
            icon={PlusCircle}
          >
            Add New Page for Today
          </Button>
        </div>
      </div>

      {/* Full Screen Zoom Modal */}
      <Modal
        isOpen={Boolean(zoomImage)}
        onClose={() => setZoomImage(null)}
        title="Image Preview"
        maxWidth="max-w-6xl"
      >
        {zoomImage && (
          <img
            src={zoomImage}
            alt="Enlarged View"
            className="w-full max-h-[75vh] object-contain rounded-lg border border-border"
          />
        )}
      </Modal>
    </div>
  );
}
