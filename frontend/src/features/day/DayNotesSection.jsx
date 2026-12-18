import React, { useState, useMemo } from 'react';
import { StickyNote, Plus, Pencil, Trash2, Check, X, Tag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { EmptyState } from '@/components/feedback/EmptyState';
import { LabelTagInput } from './LabelTagInput';
import { DayImageUploader, DayImageThumbnails } from './DayImageUploader';
import { dayContextService } from '@/services/dayContextService';

const EMPTY_FORM = {
  title: '',
  patternId: '',
  content: '',
  labels: [],
  images: [],
};

function buildNoteSubFolder(noteNumber, title) {
  const slug = String(title || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return slug ? `Note-${noteNumber}_${slug}` : `Note-${noteNumber}`;
}

export function DayNotesSection({
  dateString,
  notes = [],
  patterns = [],
  suggestedLabels = [],
  onRefresh,
}) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [activeLabelFilter, setActiveLabelFilter] = useState('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const patternMap = useMemo(() => {
    const map = new Map();
    for (const p of patterns) map.set(p.id, p.name);
    return map;
  }, [patterns]);

  const dayUsedLabels = useMemo(() => {
    const set = new Set();
    for (const n of notes) {
      for (const l of n.labels || []) set.add(l);
    }
    return Array.from(set).sort();
  }, [notes]);

  const filteredNotes = useMemo(() => {
    if (activeLabelFilter === 'ALL') return notes;
    return notes.filter((n) => (n.labels || []).includes(activeLabelFilter));
  }, [notes, activeLabelFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setIsFormOpen(true);
  };

  const openEdit = (note) => {
    setEditingId(note.id);
    setForm({
      title: note.title || '',
      patternId: note.patternId || '',
      content: note.content || '',
      labels: Array.isArray(note.labels) ? note.labels : [],
      images: Array.isArray(note.images) ? note.images : [],
    });
    setError('');
    setIsFormOpen(true);
  };

  const activeNoteNumber = useMemo(() => {
    if (!editingId) return notes.length + 1;
    const idx = notes.findIndex((n) => n.id === editingId);
    return idx >= 0 ? notes.length - idx : notes.length + 1;
  }, [editingId, notes]);

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      setError('Title and note content are required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        date: dateString,
        title: form.title.trim(),
        content: form.content.trim(),
        patternId: form.patternId || null,
        labels: form.labels,
        images: form.images,
      };

      if (editingId) {
        await dayContextService.updateNote(editingId, payload);
      } else {
        await dayContextService.createNote(payload);
      }

      closeForm();
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setSaving(true);
    setError('');
    try {
      await dayContextService.deleteNote(id);
      setConfirmDeleteId(null);
      if (editingId === id) closeForm();
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Failed to delete note.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl p-6 space-y-4 border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <StickyNote className="w-4 h-4 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              Notes ({notes.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Important day notes for strategies, patterns, and psychology labels (e.g. LEQ, FOMO)
            </p>
          </div>
        </div>

        {!isFormOpen && (
          <Button type="button" size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Add Note
          </Button>
        )}
      </div>

      {error && (
        <AlertBanner
          type="error"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      {isFormOpen && (
        <form onSubmit={handleSubmit} className="rounded-lg border border-border bg-background/60 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Title *
              </label>
              <Input
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Liquidity Sweep Entry Rule"
                className="text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Strategy / Pattern (Optional)
              </label>
              <Select
                value={form.patternId}
                onChange={(e) => setForm((prev) => ({ ...prev, patternId: e.target.value }))}
                className="h-9 text-xs"
                options={[
                  { value: '', label: 'General / No specific strategy' },
                  ...patterns.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Note *
            </label>
            <textarea
              rows={3}
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
              placeholder="Write key observations, mistakes, pattern rules, or execution reminders..."
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-y"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Labels
            </label>
            <LabelTagInput
              labels={form.labels}
              onChange={(labels) => setForm((prev) => ({ ...prev, labels }))}
              suggestions={suggestedLabels}
              placeholder="Type label (e.g. LEQ, FOMO) & press Enter"
            />
          </div>

          <DayImageUploader
            dateString={dateString}
            sessionName="DAY_NOTES"
            subFolder={buildNoteSubFolder(activeNoteNumber, form.title)}
            prefix="IMG"
            images={form.images}
            onChange={(images) => setForm((prev) => ({ ...prev, images }))}
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={closeForm} disabled={saving}>
              <X className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              <Check className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
              {saving ? 'Saving...' : editingId ? 'Update Note' : 'Save Note'}
            </Button>
          </div>
        </form>
      )}

      {dayUsedLabels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">Filter:</span>
          <button
            type="button"
            onClick={() => setActiveLabelFilter('ALL')}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
              activeLabelFilter === 'ALL'
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground'
            }`}
          >
            All ({notes.length})
          </button>
          {dayUsedLabels.map((lbl) => (
            <button
              key={lbl}
              type="button"
              onClick={() => setActiveLabelFilter(lbl)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                activeLabelFilter === lbl
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      )}

      {filteredNotes.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title={notes.length === 0 ? 'No notes added yet' : 'No matching notes'}
          description={
            notes.length === 0
              ? 'Capture strategy or psychology notes for this trading day.'
              : `No notes match label "${activeLabelFilter}".`
          }
          actionLabel={notes.length === 0 && !isFormOpen ? 'Add Note' : undefined}
          onAction={notes.length === 0 && !isFormOpen ? openCreate : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filteredNotes.map((note) => {
            const patternName = note.patternId ? patternMap.get(note.patternId) : null;
            return (
              <div
                key={note.id}
                className="rounded-lg border border-border bg-background/50 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">{note.title}</h3>
                      {patternName && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-foreground border border-border">
                          {patternName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {confirmDeleteId === note.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(note.id)}
                          disabled={saving}
                          className="px-2 py-1 rounded-md border border-loss/50 bg-loss-surface text-[11px] font-semibold text-loss-text hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          {saving ? '...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={saving}
                          className="px-2 py-1 rounded-md border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(note)}
                          className="p-1.5 rounded-md border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          aria-label={`Edit note ${note.title}`}
                          title="Edit note"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(note.id)}
                          disabled={saving}
                          className="p-1.5 rounded-md border border-border hover:bg-loss-surface text-muted-foreground hover:text-loss-text transition-colors cursor-pointer"
                          aria-label={`Delete note ${note.title}`}
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>

                {Array.isArray(note.labels) && note.labels.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {note.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/12 text-primary border border-primary/25"
                      >
                        <Tag className="w-2.5 h-2.5" aria-hidden="true" />
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}

                <DayImageThumbnails images={note.images || []} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
