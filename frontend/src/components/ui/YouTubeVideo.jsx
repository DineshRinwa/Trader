import React, { useState } from 'react';
import { Play, ExternalLink, Video } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  isValidYouTubeUrl,
} from '@/utils/youtube';

/**
 * Modal that lazily mounts a single privacy-enhanced YouTube iframe only while open.
 */
export function YouTubePlayerModal({ isOpen, onClose, url, title = 'Video Walkthrough' }) {
  const embedUrl = isOpen ? getYouTubeEmbedUrl(url) : null;

  if (!isOpen || !embedUrl) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="line-clamp-2 break-words" title={title}>
          {title}
        </span>
      }
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-black border border-border">
          <iframe
            src={embedUrl}
            title={title}
            className="absolute inset-0 w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>If playback is disabled by the video owner, open it directly on YouTube.</span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline shrink-0"
          >
            <span>Open on YouTube</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Click-to-load YouTube trigger: renders a lightweight thumbnail or button (0 iframes until clicked).
 */
export function YouTubeThumbnailTrigger({ url, title = 'Video Walkthrough', variant = 'thumbnail', fullWidth = false }) {
  const [open, setOpen] = useState(false);
  const videoId = extractYouTubeId(url);
  const thumbnailUrl = getYouTubeThumbnailUrl(url);

  if (!videoId || !thumbnailUrl) return null;

  return (
    <>
      {variant === 'button' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-border bg-surface-low text-foreground hover:bg-muted transition-colors cursor-pointer"
          title={`Watch ${title}`}
        >
          <Play className="w-2.5 h-2.5 fill-current text-primary" aria-hidden="true" />
          <span>Watch Video</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`group relative flex items-center gap-3 w-full ${
            fullWidth ? 'rounded-xl p-2' : 'max-w-xs rounded-lg p-1.5'
          } border border-border bg-surface-low/60 hover:bg-muted/70 text-left transition-colors cursor-pointer`}
          title={`Watch ${title}`}
        >
          <div className="relative w-24 h-14 rounded-md overflow-hidden bg-black shrink-0 border border-border/60">
            <img
              src={thumbnailUrl}
              alt={`${title} thumbnail`}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
              <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
              </span>
            </div>
          </div>
          <div className="min-w-0 flex-1 pr-1">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-foreground">
              <Video className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
              <span className="truncate">Watch Video</span>
            </div>
            <p className="text-[11px] text-muted-foreground line-clamp-2 break-words">
              {title && title !== 'Video Walkthrough' ? `Click to play · ${title}` : 'Click to play in modal'}
            </p>
          </div>
        </button>
      )}

      <YouTubePlayerModal
        isOpen={open}
        onClose={() => setOpen(false)}
        url={url}
        title={title}
      />
    </>
  );
}

/**
 * Form input for a YouTube URL with inline validation and compact thumbnail preview.
 */
export function YouTubeVideoInput({
  value,
  onChange,
  label = 'YouTube Video Link (Optional)',
  error,
  className = '',
}) {
  const trimmed = String(value || '').trim();
  const valid = isValidYouTubeUrl(trimmed);
  const thumbnailUrl = valid && trimmed ? getYouTubeThumbnailUrl(trimmed) : null;
  const displayError =
    error || (!valid ? 'Enter a valid YouTube link (youtube.com/watch?v=..., youtu.be/..., or /shorts/...).' : '');

  return (
    <div className="space-y-2">
      <Input
        label={label}
        type="url"
        placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={displayError}
        className={className}
      />
      {thumbnailUrl && (
        <div className="flex items-center gap-2.5 p-2 rounded-lg border border-border bg-surface-low/50">
          <img
            src={thumbnailUrl}
            alt="YouTube video preview"
            className="w-20 h-12 rounded object-cover border border-border shrink-0"
          />
          <div className="min-w-0 text-xs">
            <p className="font-medium text-foreground">YouTube video linked</p>
            <p className="text-[11px] text-muted-foreground truncate">
              Thumbnail ready — player loads only when clicked.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
