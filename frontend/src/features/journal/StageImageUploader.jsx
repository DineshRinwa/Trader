import React, { useRef, useState } from 'react';
import { driveService } from '@/services/driveService';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ImagePlus, Trash2, Maximize2, Loader2, Link2 } from 'lucide-react';

const STAGE_FOLDER_MAP = {
  PRE: 'PRE_TRADE',
  SL: 'POST_TRADE_SL',
  TP: 'POST_TRADE_TP',
};

export function StageImageUploader({
  stageKey,
  title,
  images = [],
  onChange,
  orderKey,
  driveConnected = false,
  readOnly = false,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [authExpired, setAuthExpired] = useState(false);
  const [previewImg, setPreviewImg] = useState(null);
  const isDriveReady = driveConnected && !authExpired;

  const handleConnectDrive = async () => {
    try {
      const authUrl = await driveService.getAuthUrl();
      if (authUrl) window.location.href = authUrl;
    } catch (err) {
      setUploadError(err.message || 'Unable to start Google Drive sign-in.');
    }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    if (!isDriveReady) {
      setUploadError('Google Drive must be connected to upload trade journal images.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const today = new Date().toISOString().split('T')[0];
      const uploaded = [];

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const stageSubFolder = STAGE_FOLDER_MAP[stageKey] || stageKey;
        const res = await driveService.uploadChart(today, `${stageKey}_${Date.now()}_${i}`, file, {
          sessionName: orderKey || 'TradeJournal',
          subFolder: stageSubFolder,
        });
        const uploadedFile = res?.data || res;
        const driveFileId = uploadedFile?.fileId || uploadedFile?.id;
        if (!driveFileId && !uploadedFile?.streamUrl) {
          throw new Error(`Google Drive upload failed for ${file.name}`);
        }
        uploaded.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          fileId: driveFileId || null,
          url: uploadedFile.streamUrl || `/api/v1/drive/stream/${driveFileId}`,
          name: file.name,
          uploadedAt: new Date().toISOString(),
        });
      }

      onChange([...(images || []), ...uploaded]);
    } catch (err) {
      const msg = String(err?.message || '');
      if (
        err?.code === 'DRIVE_NOT_CONNECTED' ||
        msg.toLowerCase().includes('invalid_grant') ||
        msg.toLowerCase().includes('expired') ||
        msg.toLowerCase().includes('permission')
      ) {
        setAuthExpired(true);
      }
      setUploadError(msg || 'Failed to upload image(s) to Google Drive.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = (id) => {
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
              ? `Stored on Google Drive (Year → Month → Week → Day → Trade → ${STAGE_FOLDER_MAP[stageKey] || stageKey})`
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
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  icon={uploading ? Loader2 : ImagePlus}
                >
                  {uploading ? 'Uploading to Drive...' : 'Add Charts'}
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
                className="w-full h-full object-cover cursor-pointer"
                onClick={() => setPreviewImg(img)}
              />
              <div className="absolute inset-x-0 bottom-0 p-1.5 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewImg(img)}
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

      <Modal
        isOpen={Boolean(previewImg)}
        onClose={() => setPreviewImg(null)}
        title={previewImg?.name || 'Chart Preview'}
        maxWidth="max-w-4xl"
      >
        {previewImg && (
          <img
            src={previewImg.url}
            alt={previewImg.name || 'Chart preview'}
            className="w-full max-h-[75vh] object-contain rounded-md bg-surface-low"
          />
        )}
      </Modal>
    </div>
  );
}
