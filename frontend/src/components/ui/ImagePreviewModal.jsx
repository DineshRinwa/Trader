import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

/**
 * Global image preview modal with zoom toggle, keyboard/arrow navigation, and external link.
 */
export function ImagePreviewModal({
  isOpen,
  onClose,
  image = null,
  images = [],
  currentIndex = 0,
  onChangeIndex,
  defaultTitle = 'Image Preview',
}) {
  const [zoomed, setZoomed] = useState(false);

  const hasList = Array.isArray(images) && images.length > 0;
  const safeIndex = hasList ? Math.max(0, Math.min(currentIndex, images.length - 1)) : 0;
  const activeImage = image || (hasList ? images[safeIndex] : null);
  const canNavigate = hasList && images.length > 1 && typeof onChangeIndex === 'function';

  useEffect(() => {
    setZoomed(false);
  }, [isOpen, safeIndex, activeImage?.url]);

  const handlePrev = useCallback(() => {
    if (!canNavigate) return;
    onChangeIndex((safeIndex - 1 + images.length) % images.length);
  }, [canNavigate, safeIndex, images.length, onChangeIndex]);

  const handleNext = useCallback(() => {
    if (!canNavigate) return;
    onChangeIndex((safeIndex + 1) % images.length);
  }, [canNavigate, safeIndex, images.length, onChangeIndex]);

  useEffect(() => {
    if (!isOpen || !canNavigate) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, canNavigate, handlePrev, handleNext]);

  if (!isOpen || !activeImage?.url) return null;

  const titleText = activeImage.fileName || activeImage.name || defaultTitle;
  const displayTitle = canNavigate ? `${titleText} (${safeIndex + 1} / ${images.length})` : titleText;
  const modalTitle = (
    <span className="flex items-center gap-2 min-w-0" title={displayTitle}>
      <span className="truncate">{titleText}</span>
      {canNavigate && (
        <span className="shrink-0 text-sm font-normal text-muted-foreground tabular-nums">
          ({safeIndex + 1} / {images.length})
        </span>
      )}
    </span>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={modalTitle} maxWidth="max-w-4xl">
      <div className="space-y-3">
        <div className="relative rounded-lg bg-background border border-border overflow-auto max-h-[72vh] flex items-center justify-center">
          <img
            src={activeImage.url}
            alt={titleText}
            onClick={() => setZoomed((z) => !z)}
            className={`rounded-md transition-transform duration-200 cursor-zoom-in ${
              zoomed
                ? 'max-w-none w-[150%] object-contain cursor-zoom-out'
                : 'w-full max-h-[70vh] object-contain'
            }`}
          />

          {canNavigate && !zoomed && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous image"
                className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/85 hover:bg-background text-foreground border border-border shadow cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next image"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-background/85 hover:bg-background text-foreground border border-border shadow cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md border border-border bg-surface-low hover:bg-muted text-foreground transition-colors cursor-pointer"
          >
            {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
            <span>{zoomed ? 'Reset Zoom' : 'Zoom In'}</span>
          </button>

          <a
            href={activeImage.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open in new tab</span>
          </a>
        </div>
      </div>
    </Modal>
  );
}
