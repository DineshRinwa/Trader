import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { MARKET_VIEW_TIMEFRAMES } from '@/constants/timeframes';
import { updateDayPage, deleteDayPage } from './dayPagesStorage';
import { formatDate } from '@/utils/formatters';
import {
  FileText,
  Edit3,
  Trash2,
  Eye,
  PlusCircle,
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Minus,
  Save,
  X,
  AlertTriangle,
  Upload,
  ImageIcon,
} from 'lucide-react';

export function DayPageCrud({
  dateString,
  pages = [],
  patterns = [],
  onRefreshPages,
  onViewPage,
  onGoToAdd,
}) {
  const [editingPage, setEditingPage] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSession, setEditSession] = useState('');
  const [editStrategy, setEditStrategy] = useState('GENERAL');
  const [editBias, setEditBias] = useState('BULLISH');
  const [editNotes, setEditNotes] = useState('');
  const [editImages, setEditImages] = useState({});
  const [editTfIndex, setEditTfIndex] = useState(0);
  const [isUpdating, setIsUpdating] = useState(false);

  const editFileInputRef = useRef(null);

  const strategyOptions = [
    { value: 'GENERAL', label: 'General Market Context', icon: Layers, badge: 'Macro' },
    ...patterns.filter((p) => !p.isArchived).map((p) => ({
      value: p.id,
      label: p.name,
      icon: Sparkles,
      badge: p.category || p.timeframe,
    })),
  ];

  const handleStartEdit = (page) => {
    setEditingPage(page);
    setEditTitle(page.title || '');
    setEditSession(page.sessionName || '');
    setEditStrategy(page.strategyId || 'GENERAL');
    setEditBias(page.bias || 'BULLISH');
    setEditNotes(page.notes || '');
    setEditImages(page.images ? { ...page.images } : {});
    setEditTfIndex(0);
  };

  const handleCancelEdit = () => {
    setEditingPage(null);
  };

  const handleEditImageUpload = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const currentTf = MARKET_VIEW_TIMEFRAMES[editTfIndex];
    const reader = new FileReader();
    reader.onload = (e) => {
      setEditImages((prev) => ({ ...prev, [currentTf.key]: e.target.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = async () => {
    if (!editingPage) return;
    setIsUpdating(true);
    try {
      await updateDayPage(editingPage.id, {
        title: editTitle.trim(),
        sessionName: editSession.trim(),
        strategyId: editStrategy,
        bias: editBias,
        notes: editNotes.trim(),
        images: editImages,
      });
      await onRefreshPages();
      setEditingPage(null);
    } catch (err) {
      alert('Error updating page: ' + err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = async (pageId) => {
    try {
      await deleteDayPage(pageId);
      setDeleteConfirmId(null);
      await onRefreshPages();
    } catch (err) {
      alert('Error deleting page: ' + err.message);
    }
  };

  const currentEditTf = MARKET_VIEW_TIMEFRAMES[editTfIndex];

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Header Bar */}
      <div className="rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-border bg-card shadow-sm">
        <div>
          <span className="text-xs uppercase text-muted-foreground font-semibold tracking-wider flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-foreground" />
            Manage &amp; Edit Pages
          </span>
          <h2 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight mt-1">
            Recorded Analysis Pages ({pages.length})
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Edit text paragraphs, update multi-timeframe screenshots, or remove pages for {formatDate(dateString, 'MMMM dd, yyyy')}.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={onGoToAdd}
          icon={PlusCircle}
        >
          Add New Page
        </Button>
      </div>

      {/* Pages List */}
      {pages.length === 0 ? (
        <div className="rounded-xl p-10 text-center space-y-3 border border-border bg-card shadow-sm">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
          <h3 className="text-xl font-semibold text-foreground">No Existing Pages Found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            You haven&apos;t created any multi-timeframe market pages for this date yet.
          </p>
          <Button variant="primary" size="sm" onClick={onGoToAdd} icon={PlusCircle}>
            Create Page 1
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {pages.map((p, idx) => {
            const pattern = patterns.find((pat) => pat.id === p.strategyId);
            const strategyTitle = pattern ? pattern.name : 'General Context';
            const imageCount = Object.keys(p.images || {}).length;
            const isDeleting = deleteConfirmId === p.id;

            return (
              <div
                key={p.id}
                className="rounded-xl p-5 sm:p-6 space-y-3 border border-border bg-card shadow-sm transition-colors"
              >
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-secondary text-foreground border border-border">
                      {p.sessionName || `Session-${idx + 1}`}
                    </span>
                    <h3 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
                      {p.title || `Page ${idx + 1}`}
                    </h3>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onViewPage && onViewPage(idx)}
                      icon={Eye}
                    >
                      View
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleStartEdit(p)}
                      icon={Edit3}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteConfirmId(p.id)}
                      icon={Trash2}
                      className="text-destructive hover:bg-destructive/10 border-destructive/30"
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {/* Badges / Metadata */}
                <div className="flex items-center gap-3 text-xs flex-wrap">
                  {/* Market Bias */}
                  <span
                    className={`px-2 py-0.5 rounded-md flex items-center gap-1 text-[11px] font-semibold border ${
                      p.bias === 'BULLISH'
                        ? 'bg-profit/10 text-profit-text border-profit/25'
                        : p.bias === 'BEARISH'
                        ? 'bg-destructive/10 text-destructive border-destructive/30'
                        : 'bg-secondary text-muted-foreground border-border'
                    }`}
                  >
                    {p.bias === 'BULLISH' ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : p.bias === 'BEARISH' ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {p.bias}
                  </span>

                  {/* Strategy */}
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <Sparkles className="w-3 h-3 text-foreground" />
                    <span>{strategyTitle}</span>
                  </span>

                  {/* Images Count */}
                  <span className="text-muted-foreground flex items-center gap-1 text-xs">
                    <ImageIcon className="w-3 h-3 text-muted-foreground" />
                    <span>{imageCount} {imageCount === 1 ? 'chart' : 'charts'}</span>
                  </span>

                  {/* Created At */}
                  <span className="text-muted-foreground text-xs font-mono">
                    {formatDate(p.createdAt, 'hh:mm a')}
                  </span>
                </div>

                {/* Notes preview */}
                {p.notes ? (
                  <div className="p-3 rounded-lg bg-surface-low border border-border text-xs text-foreground font-sans line-clamp-3 leading-relaxed whitespace-pre-line">
                    {p.notes}
                  </div>
                ) : (
                  <p className="text-xs italic text-muted-foreground">No notes written for this page.</p>
                )}

                {/* Inline Delete Confirmation Alert */}
                {isDeleting && (
                  <div className="p-3.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in font-sans">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Are you sure you want to permanently delete this page? This action cannot be undone.</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        className="px-2.5 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        className="px-2.5 py-1 rounded-md bg-destructive text-destructive-foreground font-medium text-xs cursor-pointer shadow-sm"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Full Edit Modal */}
      <Modal
        isOpen={Boolean(editingPage)}
        onClose={handleCancelEdit}
        title="Edit Analysis Page"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 overflow-y-auto pr-1">
            {/* Title & Session Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Page Title
                </label>
                <Input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Session Identifier
                </label>
                <Input
                  type="text"
                  value={editSession}
                  onChange={(e) => setEditSession(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Strategy & Bias */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Strategy
                </label>
                <Dropdown
                  value={editStrategy}
                  onChange={setEditStrategy}
                  options={strategyOptions}
                  className="w-full text-xs font-sans"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Market Bias
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-md border border-border bg-muted">
                  {['BULLISH', 'BEARISH', 'NEUTRAL'].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setEditBias(b)}
                      className={`py-1 rounded-sm text-xs transition-all ${
                        editBias === b
                          ? 'bg-background text-foreground shadow-sm font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Images Edit Section */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">
                  Update Chart Screenshots
                </label>
                <span className="text-xs text-muted-foreground">Active: {currentEditTf.label}</span>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1 p-1 rounded-md border border-border bg-muted">
                {MARKET_VIEW_TIMEFRAMES.map((tf, idx) => {
                  const hasImg = Boolean(editImages[tf.key]);
                  const isActive = idx === editTfIndex;
                  return (
                    <button
                      key={tf.key}
                      type="button"
                      onClick={() => setEditTfIndex(idx)}
                      className={`px-2.5 py-1 text-xs rounded-sm transition-all flex items-center gap-1 ${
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

              <div
                onClick={() => editFileInputRef.current?.click()}
                className="relative h-40 bg-surface-low rounded-lg border-2 border-dashed border-border hover:border-primary/50 flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors overflow-hidden"
              >
                {editImages[currentEditTf.key] ? (
                  <img
                    src={editImages[currentEditTf.key]}
                    alt={currentEditTf.label}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-muted-foreground text-xs flex flex-col items-center gap-1.5">
                    <Upload className="w-5 h-5 text-foreground" />
                    <span>Click or drop image for {currentEditTf.label}</span>
                  </div>
                )}
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleEditImageUpload(f);
                  }}
                  className="hidden"
                />
              </div>
            </div>

            {/* Notes Textarea */}
            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                Narrative &amp; Analysis Paragraphs
              </label>
              <textarea
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                rows={6}
                className="w-full p-3 rounded-lg bg-surface-low border border-input text-foreground text-xs sm:text-sm font-sans focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            {/* Save / Cancel buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button variant="outline" size="sm" onClick={handleCancelEdit}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveEdit}
                isLoading={isUpdating}
                icon={Save}
              >
                Save Changes
              </Button>
            </div>
        </div>
      </Modal>
    </div>
  );
}
