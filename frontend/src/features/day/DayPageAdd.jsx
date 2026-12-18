import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Input';
import { MARKET_VIEW_TIMEFRAMES } from '@/constants/timeframes';
import { createDayPage } from './dayPagesStorage';
import { driveService } from '@/services/driveService';
import { getStandardFileName } from '@/utils/imageStorage';
import { formatDate } from '@/utils/formatters';
import {
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Trash2,
  FileText,
} from 'lucide-react';

export function DayPageAdd({
  dateString,
  patterns = [],
  driveStatus = { connected: false },
  onPageCreated,
  onCancel,
  existingPagesCount = 0,
}) {
  const nextSessionNum = existingPagesCount + 1;
  const defaultSessionName = `Session-${String(nextSessionNum).padStart(2, '0')}`;

  const [title, setTitle] = useState(`${defaultSessionName} Analysis`);
  const [sessionName, setSessionName] = useState(defaultSessionName);
  const [selectedStrategyId, setSelectedStrategyId] = useState('GENERAL');
  const [marketBias, setMarketBias] = useState('BULLISH');
  const [notes, setNotes] = useState('');
  const [imagesMap, setImagesMap] = useState({});
  const [rawFilesMap, setRawFilesMap] = useState({});
  const [activeTfIndex, setActiveTfIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [syncStatus, setSyncStatus] = useState(null);

  const fileInputRef = useRef(null);
  const currentTf = MARKET_VIEW_TIMEFRAMES[activeTfIndex];

  // Strategy Dropdown Options
  const strategyOptions = [
    { value: 'GENERAL', label: 'General Market Context', icon: Layers, badge: 'Macro' },
    ...patterns.filter((p) => !p.isArchived).map((p) => ({
      value: p.id,
      label: p.name,
      icon: Sparkles,
      badge: p.category || p.timeframe,
    })),
  ];

  // Process uploaded or pasted image file
  const handleProcessImage = (file) => {
    if (!file || !file.type.startsWith('image/')) return;

    setRawFilesMap((prev) => ({ ...prev, [currentTf.key]: file }));

    const reader = new FileReader();
    reader.onload = (e) => {
      setImagesMap((prev) => ({ ...prev, [currentTf.key]: e.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) handleProcessImage(file);
  };

  const handleRemoveImage = (tfKey) => {
    setImagesMap((prev) => {
      const updated = { ...prev };
      delete updated[tfKey];
      return updated;
    });
    setRawFilesMap((prev) => {
      const updated = { ...prev };
      delete updated[tfKey];
      return updated;
    });
  };

  // Save Day Page
  const handleSavePage = async () => {
    if (!title.trim()) {
      alert('Please enter a page title.');
      return;
    }

    setIsSaving(true);
    setSyncStatus('Saving page locally...');

    try {
      let finalDriveFolderPath = null;
      let driveFolderId = null;

      if (driveStatus.connected) {
        setSyncStatus('Creating Option 2 hierarchy in Google Drive...');
        try {
          const hierarchy = await driveService.ensureOption2Hierarchy(dateString, sessionName);
          finalDriveFolderPath = hierarchy.pathString;
          driveFolderId = hierarchy.sessionFolderId;

          const uploadKeys = Object.keys(rawFilesMap);
          for (let i = 0; i < uploadKeys.length; i++) {
            const tfKey = uploadKeys[i];
            const file = rawFilesMap[tfKey];
            const tfObj = MARKET_VIEW_TIMEFRAMES.find((t) => t.key === tfKey) || { label: tfKey.toUpperCase() };
            const cleanFileName = getStandardFileName(tfObj.label, file.name);

            setSyncStatus(`Uploading ${i + 1}/${uploadKeys.length}: ${cleanFileName}...`);
            await driveService.uploadImage(file, driveFolderId, cleanFileName);
          }
        } catch (driveErr) {
          console.warn('[DayPageAdd] Google Drive upload failed, continuing locally:', driveErr);
        }
      }

      setSyncStatus('Persisting page record...');
      const newPage = await createDayPage({
        date: dateString,
        title: title.trim(),
        sessionName: sessionName.trim(),
        strategyId: selectedStrategyId,
        bias: marketBias,
        notes: notes.trim(),
        images: imagesMap,
        driveFolder: finalDriveFolderPath,
        driveFolderId,
      });

      if (onPageCreated) onPageCreated(newPage);
    } catch (err) {
      alert('Failed to save page: ' + err.message);
    } finally {
      setIsSaving(false);
      setSyncStatus(null);
    }
  };

  const uploadedCount = Object.keys(imagesMap).length;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      <div className="rounded-xl p-6 sm:p-8 space-y-6 border border-border bg-card shadow-sm">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-md border border-border bg-secondary flex items-center justify-center text-foreground">
                <Calendar className="w-4 h-4" />
              </span>
              <h3 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                Add New Analysis Page
              </h3>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Record chart images and analysis for {formatDate(dateString, 'MMMM dd, yyyy')}.
            </p>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {onCancel && (
              <Button variant="outline" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={handleSavePage}
              isLoading={isSaving}
              icon={CheckCircle2}
            >
              Save Page
            </Button>
          </div>
        </div>

        {/* Sync Progress Status */}
        {syncStatus && (
          <div className="p-3.5 rounded-lg bg-secondary border border-border text-xs text-foreground flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 animate-spin text-primary" />
            <span>{syncStatus}</span>
          </div>
        )}

        {/* Page Metadata Configuration Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Page Title */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              Page Title
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. NY Open Breakout"
              className="h-9 text-xs"
            />
          </div>

          {/* Session Name */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              Session Identifier
            </label>
            <Input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="e.g. Session-01"
              className="h-9 text-xs"
            />
          </div>

          {/* Strategy / Pattern Dropdown */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              Trading Strategy
            </label>
            <Dropdown
              value={selectedStrategyId}
              onChange={setSelectedStrategyId}
              options={strategyOptions}
              className="w-full text-xs font-sans"
            />
          </div>

          {/* Market Bias Selector */}
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
              Market Bias
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-md border border-border bg-muted">
              {[
                { key: 'BULLISH', label: 'Bull', icon: TrendingUp },
                { key: 'BEARISH', label: 'Bear', icon: TrendingDown },
                { key: 'NEUTRAL', label: 'Neut', icon: Minus },
              ].map((b) => {
                const isSelected = marketBias === b.key;
                const Icon = b.icon;
                return (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => setMarketBias(b.key)}
                    className={`py-1 text-xs rounded-sm transition-all flex items-center justify-center gap-1 cursor-pointer font-sans ${
                      isSelected
                        ? 'bg-background text-foreground shadow-sm font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2-Column Section: Chart Images (Left) & Paragraphs (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-border">
          {/* Left: Chart Images Dropzone & Timeframes */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-foreground" />
                Chart Screenshots ({uploadedCount}/5 uploaded)
              </span>
              <span className="text-xs text-muted-foreground">
                Active: <span className="text-foreground font-medium">{currentTf.label}</span>
              </span>
            </div>

            {/* Timeframe Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 p-1 rounded-md border border-border bg-muted">
              {MARKET_VIEW_TIMEFRAMES.map((tf, idx) => {
                const hasImg = Boolean(imagesMap[tf.key]);
                const isActive = idx === activeTfIndex;
                return (
                  <button
                    key={tf.key}
                    type="button"
                    onClick={() => setActiveTfIndex(idx)}
                    className={`px-2.5 py-1 text-xs rounded-sm transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer font-sans ${
                      isActive
                        ? 'bg-background text-foreground shadow-sm font-medium'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tf.label}
                    {hasImg && <span className="w-1.5 h-1.5 rounded-full bg-profit" />}
                  </button>
                );
              })}
            </div>

            {/* Drop Zone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleProcessImage(file);
              }}
              className="relative min-h-[300px] max-h-[360px] bg-surface-low rounded-xl border-2 border-dashed border-border hover:border-primary/50 flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-colors overflow-hidden group shadow-inner"
            >
              {imagesMap[currentTf.key] ? (
                <>
                  <img
                    src={imagesMap[currentTf.key]}
                    alt={currentTf.label}
                    className="w-full h-full max-h-[320px] object-contain rounded-lg"
                  />
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage(currentTf.key);
                      }}
                      className="p-1.5 rounded-md bg-black/60 text-white hover:bg-black transition-colors"
                      title="Remove image"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2 text-muted-foreground font-sans">
                  <div className="w-10 h-10 rounded-lg border border-border bg-secondary mx-auto flex items-center justify-center text-foreground">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      Upload or Paste ({currentTf.label} Chart)
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Drop image or press Ctrl+V to paste
                    </p>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          {/* Right: Paragraphs About This */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-foreground" />
                Narrative &amp; Analysis Paragraphs
              </span>
              <span className="text-xs text-muted-foreground">
                Press Enter twice for paragraph breaks
              </span>
            </div>

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Write detailed paragraphs about what happened on this date:\n\nParagraph 1: Market structure, key higher-timeframe levels, and opening context...\n\nParagraph 2: Pattern confirmation and entry trigger...\n\nParagraph 3: Trade management and post-session review...`}
              rows={13}
              className="w-full p-4 rounded-xl bg-surface-low border border-input text-foreground placeholder:text-muted-foreground text-xs sm:text-sm leading-relaxed font-sans focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-y"
            />
          </div>
        </div>

        {/* Footer Submit */}
        <div className="pt-4 border-t border-border flex items-center justify-between">
          <p className="text-xs text-muted-foreground font-sans">
            {driveStatus.connected
              ? '✓ Auto-synced with Google Drive hierarchy.'
              : '⚡ Saved locally in browser storage.'}
          </p>

          <Button
            variant="primary"
            size="md"
            onClick={handleSavePage}
            isLoading={isSaving}
            icon={CheckCircle2}
          >
            Save &amp; Create Page
          </Button>
        </div>
      </div>
    </div>
  );
}
