import React, { useRef, useState } from 'react';
import { driveService } from '@/services/driveService';
import { ImagePreviewModal } from '@/components/ui/ImagePreviewModal';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ImagePlus, Trash2, Maximize2, Link2 } from 'lucide-react';

const STAGE_FOLDER_MAP = {
  PRE: 'PRE_TRADE',
  SL: 'POST_TRADE_SL',
  TP: 'POST_TRADE_TP',
};

export function revokeStagePendingPreviews(formData) {
  if (!formData) return;
  for (const field of ['preImages', 'slImages', 'tpImages']) {
    for (const img of formData[field] || []) {
      if (img?.isPending && img?.url) {
        URL.revokeObjectURL(img.url);
      }
    }
  }
}

/**
 * Uploads any pending local stage images to Google Drive and computes removed Drive file IDs.
 * Call this only when the user clicks Save Trade Journal.
 */
export async function commitStageImages({
  images = [],
  initialImages = [],
  stageKey,
  orderKey,
}) {
  const savedImages = [];
  const today = new Date().toISOString().split('T')[0];
  const stageSubFolder = STAGE_FOLDER_MAP[stageKey] || stageKey;
  const baseTime = Date.now();
  let uploadCounter = 0;

  for (const img of images || []) {
    if (img?.isPending && img?.file) {
      const res = await driveService.uploadChart(today, `${stageKey}_${baseTime}_${uploadCounter}`, img.file, {
        sessionName: orderKey || 'TradeJournal',
        subFolder: stageSubFolder,
      });
      uploadCounter += 1;
      const uploadedFile = res?.data || res;
      const driveFileId = uploadedFile?.fileId || uploadedFile?.id;
      if (!driveFileId && !uploadedFile?.streamUrl) {
        throw new Error(`Google Drive upload failed for ${img.name || img.file.name}`);
      }
      savedImages.push({
        id: `${baseTime}-${uploadCounter}-${Math.random().toString(36).slice(2, 6)}`,
        fileId: driveFileId || null,
        url: uploadedFile.streamUrl || `/api/v1/drive/stream/${driveFileId}`,
        name: img.name || img.file.name,
        uploadedAt: new Date().toISOString(),
      });
    } else if (img) {
      savedImages.push(img);
    }
  }

  const keptIds = new Set(savedImages.map((img) => img?.fileId).filter(Boolean));
  const removedFileIds = (initialImages || [])
    .map((img) => img?.fileId)
    .filter((id) => id && !keptIds.has(id));

  return { savedImages, removedFileIds };
}

export function cleanupRemovedStageImages(removedFileIds = []) {
  for (const fileId of removedFileIds || []) {
    driveService.deleteFile(fileId).catch((err) => {
      console.warn('[StageImageUploader] Failed to delete removed file from Drive:', err);
    });
  }
}

export function StageImageUploader({
  stageKey,
  title,
  images = [],
  onChange,
  driveConnected = false,
  readOnly = false,
  uploading = false,
}) {
  const inputRef = useRef(null);
  const [uploadError, setUploadError] = useState(null);
  const [authExpired, setAuthExpired] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(null);
  const isDriveReady = driveConnected && !authExpired;

  const handleConnectDrive = async () => {
    try {
      const authUrl = await driveService.getAuthUrl();
      if (authUrl) window.location.href = authUrl;
    } catch (err) {
      setUploadError(err.message || 'Unable to start Google Drive sign-in.');
    }
  };

  const handleFiles = (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    if (!isDriveReady) {
      setUploadError('Google Drive must be connected to upload trade journal images.');
      return;
    }

    setUploadError(null);
    const baseTime = Date.now();
    const pending = files.map((file, i) => ({
      id: `pending-${baseTime}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      isPending: true,
      uploadedAt: new Date().toISOString(),
    }));

    onChange([...(images || []), ...pending]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (id) => {
    const target = (images || []).find((img) => img.id === id);
    if (target?.isPending && target?.url) {
      URL.revokeObjectURL(target.url);
    }
    onChange((images || []).filter((img) => img.id !== id));
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[12px] leading-[16px] font-medium text-foreground block">
            {title} ({images.length})
          </span>
          <span className="text-[11px] text-muted-foreground">
            {isDriveReady
              ? `Uploads to Google Drive (${STAGE_FOLDER_MAP[stageKey] || stageKey}) when you click Save`
              : 'Google Drive not connected — connect Drive to upload charts'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!readOnly && (
            <>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />
              {!isDriveReady ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleConnectDrive}
                  icon={Link2}
                >
                  {authExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => inputRef.current?.click()}
                  icon={ImagePlus}
                >
                  Add Charts
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {uploadError && (
        <AlertBanner
          type="error"
          message={uploadError}
          onDismiss={() => setUploadError(null)}
        />
      )}

      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative rounded-md overflow-hidden border border-border bg-surface-low dark:bg-muted aspect-video"
            >
              <img
                src={img.url}
                alt={img.name || 'Chart screenshot'}
                loading="lazy"
                className="w-full h-full object-cover cursor-pointer"
                onClick={() => setPreviewIndex(images.indexOf(img))}
              />
              {img.isPending && (
                uploading ? (
                  <>
                    <div className="absolute inset-0 bg-black/40 pointer-events-none" />
                    <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-background/95 text-[10px] font-semibold text-foreground border border-border shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" aria-hidden="true" />
                      Uploading...
                    </span>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-background/50 overflow-hidden pointer-events-none">
                      <div className="h-full w-2/5 rounded-full bg-primary animate-upload-progress" />
                    </div>
                  </>
                ) : (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-background/90 text-[10px] font-medium text-foreground border border-border">
                    Pending
                  </span>
                )
              )}
              <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewIndex(images.indexOf(img))}
                  aria-label="Preview chart"
                  className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleRemove(img.id)}
                    aria-label="Remove chart"
                    className="w-7 h-7 rounded-full bg-loss-surface text-on-loss-surface flex items-center justify-center hover:opacity-90 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => (isDriveReady ? inputRef.current?.click() : handleConnectDrive())}
          className="w-full rounded-md border border-dashed border-border bg-surface-low dark:bg-muted/50 py-5 px-4 text-center hover:border-ring/50 transition-colors cursor-pointer"
        >
          <span className="text-xs text-muted-foreground">
            {isDriveReady
              ? 'Click to upload one or multiple chart screenshots to Google Drive'
              : 'Connect Google Drive to upload chart screenshots for this stage'}
          </span>
        </button>
      )}

      <ImagePreviewModal
        isOpen={previewIndex !== null}
        onClose={() => setPreviewIndex(null)}
        images={images}
        currentIndex={previewIndex ?? 0}
        onChangeIndex={setPreviewIndex}
        defaultTitle="Chart Preview"
      />
    </div>
  );
}
