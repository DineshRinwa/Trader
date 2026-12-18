import React, { useState, useEffect, useRef } from 'react';
import { ImagePlus, X, ExternalLink, Loader2 } from 'lucide-react';
import { driveService } from '@/services/driveService';
import { Modal } from '@/components/ui/Modal';

export function getDriveImageUrl(fileId) {
  return `/api/v1/drive/stream/${encodeURIComponent(fileId)}`;
}

export function DayImageThumbnails({ images = [], onRemove = null }) {
  const [previewImg, setPreviewImg] = useState(null);
  if (!Array.isArray(images) || images.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        {images.map((img, idx) => {
          const url = getDriveImageUrl(img.fileId);
          return (
            <div
              key={`${img.fileId}-${idx}`}
              className="group relative rounded-lg overflow-hidden border border-border bg-background aspect-video"
            >
              <button
                type="button"
                onClick={() => setPreviewImg({ ...img, url })}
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
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-1 left-1 p-1 rounded bg-background/85 text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                title="Open full image in new tab"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(img.fileId)}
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

      <Modal
        isOpen={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title={previewImg?.fileName || 'Image Preview'}
        maxWidth="max-w-4xl"
      >
        {previewImg && (
          <div className="space-y-3">
            <img
              src={previewImg.url}
              alt={previewImg.fileName || 'Preview'}
              className="w-full max-h-[70vh] object-contain rounded-lg bg-background"
            />
            <div className="flex justify-end">
              <a
                href={previewImg.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in new tab
              </a>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

export function DayImageUploader({
  dateString,
  sessionName,
  subFolder = '',
  prefix = 'IMG',
  images = [],
  onChange,
}) {
  const [driveConnected, setDriveConnected] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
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

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    setUploadError('');
    try {
      const uploaded = [];
      const baseTime = Date.now();
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const timeframeKey = `${prefix}_${images.length + i + 1}_${baseTime + i}`;
        const res = await driveService.uploadChart(dateString, timeframeKey, file, {
          sessionName,
          subFolder: subFolder || undefined,
        });
        uploaded.push({
          fileId: res.fileId,
          fileName: res.fileName,
          folderPath: res.folderPath || '',
        });
      }
      onChange([...images, ...uploaded]);
    } catch (err) {
      setUploadError(err.message || 'Failed to upload image(s) to Google Drive.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = (fileId) => {
    onChange(images.filter((img) => img.fileId !== fileId));
    // Best-effort cleanup of removed file on Google Drive
    driveService.deleteFile(fileId).catch((err) => {
      console.warn('[DayImageUploader] Failed to delete file from Drive:', err);
    });
  };

  const driveFolderHint = subFolder ? `${sessionName} / ${subFolder}` : sessionName;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Images (Google Drive: {driveFolderHint})
        </label>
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
          disabled={uploading || !driveConnected}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {uploading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              Uploading...
            </>
          ) : (
            <>
              <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
              Upload Images
            </>
          )}
        </button>
      </div>

      {!driveConnected && (
        <p className="text-[11px] text-loss-text">
          Google Drive is not connected. Connect Google Drive in Settings to upload images.
        </p>
      )}

      {uploadError && (
        <p className="text-[11px] text-loss-text">{uploadError}</p>
      )}

      <DayImageThumbnails images={images} onRemove={handleRemove} />
    </div>
  );
}
