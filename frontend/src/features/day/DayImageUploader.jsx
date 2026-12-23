import React, { useState, useEffect, useRef } from 'react';
import { ImagePlus, X, ExternalLink } from 'lucide-react';
import { driveService } from '@/services/driveService';
import { ImagePreviewModal } from '@/components/ui/ImagePreviewModal';

export function getDriveImageUrl(fileId) {
  return `/api/v1/drive/stream/${encodeURIComponent(fileId)}`;
}

export function revokePendingPreviews(images = []) {
  for (const img of images || []) {
    if (img?.isPending && img?.previewUrl) {
      URL.revokeObjectURL(img.previewUrl);
    }
  }
}

/**
 * Uploads any pending local images to Google Drive and computes removed Drive file IDs.
 * Call this only when the user actually saves the Note or Macro form.
 */
export async function commitDayImages({
  images = [],
  initialImages = [],
  dateString,
  sessionName,
  subFolder = '',
  prefix = 'IMG',
}) {
  const savedImages = [];
  const baseTime = Date.now();
  let uploadCounter = 0;

  for (const img of images || []) {
    if (img?.isPending && img?.file) {
      const timeframeKey = `${prefix}_${savedImages.length + 1}_${baseTime + uploadCounter}`;
      uploadCounter += 1;
      const res = await driveService.uploadChart(dateString, timeframeKey, img.file, {
        sessionName,
        subFolder: subFolder || undefined,
      });
      savedImages.push({
        fileId: res.fileId,
        fileName: res.fileName,
        folderPath: res.folderPath || '',
      });
    } else if (img?.fileId) {
      savedImages.push({
        fileId: img.fileId,
        fileName: img.fileName || 'image.png',
        folderPath: img.folderPath || '',
      });
    }
  }

  const keptIds = new Set(savedImages.map((img) => img.fileId));
  const removedFileIds = (initialImages || [])
    .map((img) => img?.fileId)
    .filter((id) => id && !keptIds.has(id));

  return { savedImages, removedFileIds };
}

export function cleanupRemovedDayImages(removedFileIds = []) {
  for (const fileId of removedFileIds || []) {
    driveService.deleteFile(fileId).catch((err) => {
      console.warn('[DayImageUploader] Failed to delete removed file from Drive:', err);
    });
  }
}

export function DayImageThumbnails({ images = [], onRemove = null, uploading = false }) {
  const [previewIndex, setPreviewIndex] = useState(null);
  if (!Array.isArray(images) || images.length === 0) return null;

  const previewItems = images.map((img) => ({
    ...img,
    url: img?.isPending && img?.previewUrl ? img.previewUrl : getDriveImageUrl(img.fileId),
  }));

  return (
    <>
      <div
        className={`grid gap-2.5 pt-1 ${
          onRemove
            ? 'grid-cols-2 sm:grid-cols-4'
            : images.length <= 2
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-3'
        }`}
      >
        {previewItems.map((img, idx) => {
          const { url } = img;
          return (
            <div
              key={`${img.fileId || img.id || idx}-${idx}`}
              className="group relative rounded-lg overflow-hidden border border-border bg-background aspect-video"
            >
              <button
                type="button"
                onClick={() => setPreviewIndex(idx)}
                className="block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={img.fileName || 'Preview image'}
              >
                <img
                  src={url}
                  alt={img.fileName || `Attachment ${idx + 1}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </button>
              {img.isPending ? (
                uploading ? (
                  <>
                    <div className="absolute inset-0 bg-black/40 pointer-events-none" />
                    <span className="absolute bottom-2 left-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-background/95 text-[10px] font-semibold text-foreground border border-border shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" aria-hidden="true" />
                      Uploading...
                    </span>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-background/50 overflow-hidden pointer-events-none">
                      <div className="h-full w-2/5 rounded-full bg-primary animate-upload-progress" />
                    </div>
                  </>
                ) : (
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-background/90 text-[10px] font-medium text-foreground border border-border">
                    Pending
                  </span>
                )
              ) : (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-1 left-1 p-1 rounded bg-background/85 text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Open full image in new tab"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(img, idx)}
                  className="absolute top-1 right-1 p-1 rounded-full bg-background/90 text-foreground hover:bg-loss-surface hover:text-loss-text border border-border cursor-pointer"
                  aria-label={`Remove ${img.fileName || 'image'}`}
                  title="Remove image"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <ImagePreviewModal
        isOpen={previewIndex !== null}
        onClose={() => setPreviewIndex(null)}
        images={previewItems}
        currentIndex={previewIndex ?? 0}
        onChangeIndex={setPreviewIndex}
        defaultTitle="Image Preview"
      />
    </>
  );
}

export function DayImageUploader({
  sessionName,
  subFolder = '',
  images = [],
  onChange,
  uploading = false,
}) {
  const [driveConnected, setDriveConnected] = useState(true);
  const inputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    driveService.getStatus().then((status) => {
      if (!cancelled) setDriveConnected(Boolean(status?.connected));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const baseTime = Date.now();
    const pending = files.map((file, idx) => ({
      id: `pending-${baseTime}-${idx}`,
      file,
      fileName: file.name,
      previewUrl: URL.createObjectURL(file),
      isPending: true,
    }));

    onChange([...images, ...pending]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (targetImg, targetIdx) => {
    if (targetImg?.isPending && targetImg?.previewUrl) {
      URL.revokeObjectURL(targetImg.previewUrl);
    }
    onChange(images.filter((_, idx) => idx !== targetIdx));
  };

  const driveFolderHint = subFolder ? `${sessionName} / ${subFolder}` : sessionName;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
            Images (Google Drive: {driveFolderHint})
          </label>
          <span className="text-[10px] text-muted-foreground">
            Selected images upload to Drive only when you click Save.
          </span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={!driveConnected || uploading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          Add Images
        </button>
      </div>

      {!driveConnected && (
        <p className="text-[11px] text-loss-text">
          Google Drive is not connected. Connect Google Drive in Settings to upload images.
        </p>
      )}

      <DayImageThumbnails images={images} onRemove={handleRemove} uploading={uploading} />
    </div>
  );
}
