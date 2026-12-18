import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  StickyNote,
  Globe,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Tag,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { EmptyState } from '@/components/feedback/EmptyState';
import { CalendarView } from '@/features/calendar/CalendarView';
import { LabelTagInput } from '@/features/day/LabelTagInput';
import { DayImageUploader, DayImageThumbnails } from '@/features/day/DayImageUploader';
import { dayContextService } from '@/services/dayContextService';
import { formatDate } from '@/utils/formatters';

const VOLATILITY_OPTIONS = [
  'Normal',
  'High Volatility',
  'Liquidation Sweep',
  'Range / Chop',
  'Strong Trend',
];

const SESSION_OPTIONS = ['Asia', 'London', 'New York', 'All Day'];

function todayIso() {
  return new Date().toISOString().split('T')[0];
}

function buildNoteSubFolder(title) {
  const slug = String(title || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return slug ? `Note_${slug}` : 'Note';
}

export function NotesMacroView({
  trades = [],
  patterns = [],
  initialDate = null,
  onClearInitialDate,
}) {
  const [selectedDate, setSelectedDate] = useState(initialDate || '');
  const [data, setData] = useState({
    notes: [],
    macros: [],
    suggestedLabels: { noteLabels: [], macroLabels: [] },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeNoteLabel, setActiveNoteLabel] = useState('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // 3 Modals: Calendar, Add/Edit Note, Add/Edit Macro
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [macroModalOpen, setMacroModalOpen] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteForm, setNoteForm] = useState({
    date: todayIso(),
    title: '',
    patternId: '',
    content: '',
    labels: [],
    images: [],
  });
  const [macroForm, setMacroForm] = useState({
    date: todayIso(),
    event: '',
    volatility: '',
    session: '',
    summary: '',
    labels: [],
    images: [],
  });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dayContextService.listAll({
        date: selectedDate || undefined,
      });
      setData(
        res || {
          notes: [],
          macros: [],
          suggestedLabels: { noteLabels: [], macroLabels: [] },
        }
      );
    } catch (err) {
      setError(err.message || 'Failed to load notes and macro context.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const patternMap = useMemo(() => {
    const map = new Map();
    for (const p of patterns) map.set(p.id, p.name);
    return map;
  }, [patterns]);

  const usedNoteLabels = useMemo(() => {
    const set = new Set();
    for (const n of data.notes || []) {
      for (const lbl of n.labels || []) set.add(lbl);
    }
    return Array.from(set).sort();
  }, [data.notes]);

  const filteredNotes = useMemo(() => {
    if (activeNoteLabel === 'ALL') return data.notes || [];
    return (data.notes || []).filter((n) => (n.labels || []).includes(activeNoteLabel));
  }, [data.notes, activeNoteLabel]);

  const openAddNote = () => {
    setEditingNoteId(null);
    setNoteForm({
      date: selectedDate || todayIso(),
      title: '',
      patternId: '',
      content: '',
      labels: [],
      images: [],
    });
    setModalError('');
    setNoteModalOpen(true);
  };

  const openEditNote = (note) => {
    setEditingNoteId(note.id);
    setNoteForm({
      date: note.date || todayIso(),
      title: note.title || '',
      patternId: note.patternId || '',
      content: note.content || '',
      labels: Array.isArray(note.labels) ? note.labels : [],
      images: Array.isArray(note.images) ? note.images : [],
    });
    setModalError('');
    setNoteModalOpen(true);
  };

  const openAddMacro = (existingMacro = null) => {
    setMacroForm({
      date: existingMacro?.date || selectedDate || todayIso(),
      event: existingMacro?.event || '',
      volatility: existingMacro?.volatility || '',
      session: existingMacro?.session || '',
      summary: existingMacro?.summary || '',
      labels: Array.isArray(existingMacro?.labels) ? existingMacro.labels : [],
      images: Array.isArray(existingMacro?.images) ? existingMacro.images : [],
    });
    setModalError('');
    setMacroModalOpen(true);
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!noteForm.date || !noteForm.title.trim() || !noteForm.content.trim()) {
      setModalError('Date, title, and note content are required.');
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      const payload = {
        date: noteForm.date,
        title: noteForm.title.trim(),
        content: noteForm.content.trim(),
        patternId: noteForm.patternId || null,
        labels: noteForm.labels,
        images: noteForm.images,
      };
      if (editingNoteId) {
        await dayContextService.updateNote(editingNoteId, payload);
      } else {
        await dayContextService.createNote(payload);
      }
      setNoteModalOpen(false);
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (id) => {
    setSaving(true);
    setError('');
    try {
      await dayContextService.deleteNote(id);
      setConfirmDeleteId(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete note.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMacro = async (e) => {
    e.preventDefault();
    if (!macroForm.date) {
      setModalError('Date is required.');
      return;
    }
    setSaving(true);
    setModalError('');
    try {
      await dayContextService.upsertMacro(macroForm.date, {
        event: macroForm.event,
        volatility: macroForm.volatility,
        session: macroForm.session,
        summary: macroForm.summary,
        labels: macroForm.labels,
        images: macroForm.images,
      });
      setMacroModalOpen(false);
      await loadData();
    } catch (err) {
      setModalError(err.message || 'Failed to save macro context.');
    } finally {
      setSaving(false);
    }
  };

  const handlePickCalendarDate = (dateKey) => {
    setSelectedDate(dateKey);
    setActiveNoteLabel('ALL');
    setCalendarOpen(false);
  };

  const handleClearDate = () => {
    setSelectedDate('');
    setActiveNoteLabel('ALL');
    onClearInitialDate?.();
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Header + 3 Top-Right Action Buttons */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] md:text-[36px] leading-[34px] md:leading-[42px] font-bold tracking-[-0.025em] text-foreground">
            Notes &amp; Macro
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-[13px] leading-[19px] text-muted-foreground">
              {selectedDate
                ? `Filtered by ${formatDate(selectedDate, 'EEEE, MMM dd, yyyy')}`
                : 'All strategy notes and daily macro context across your trading days.'}
            </p>
            {selectedDate && (
              <button
                type="button"
                onClick={handleClearDate}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/12 text-primary border border-primary/25 hover:bg-primary/20 transition-colors cursor-pointer"
              >
                All Dates
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={CalendarIcon}
            onClick={() => setCalendarOpen(true)}
          >
            Calendar
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={openAddNote}
          >
            Add Note
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={Globe}
            onClick={() => openAddMacro(selectedDate ? data.macros?.[0] || null : null)}
          >
            Add Macro
          </Button>
        </div>
      </section>

      {error && (
        <AlertBanner
          type="error"
          message={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <Button type="button" variant="outline" size="sm" onClick={loadData}>
                Retry
              </Button>
            </div>
          }
          onDismiss={() => setError('')}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <Card className="p-6 space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </Card>
          <Card className="p-6 space-y-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* LEFT: Notes Cards */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StickyNote className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold text-foreground tracking-tight">
                  Notes ({filteredNotes.length})
                </h2>
              </div>
              {usedNoteLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveNoteLabel('ALL')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      activeNoteLabel === 'ALL'
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    All
                  </button>
                  {usedNoteLabels.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setActiveNoteLabel(lbl)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        activeNoteLabel === lbl
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredNotes.length === 0 ? (
              <EmptyState
                icon={StickyNote}
                title="No notes found"
                description={
                  selectedDate
                    ? `No notes logged for ${formatDate(selectedDate, 'MMM dd, yyyy')}.`
                    : 'Click "Add Note" to capture strategy rules, setups, or psychology notes.'
                }
                actionLabel="Add Note"
                onAction={openAddNote}
              />
            ) : (
              <div className="space-y-3">
                {filteredNotes.map((note) => {
                  const patternName = note.patternId ? patternMap.get(note.patternId) : null;
                  return (
                    <Card key={note.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {formatDate(note.date, 'MMM dd, yyyy')}
                            </span>
                            {patternName && <Badge variant="neutral">{patternName}</Badge>}
                          </div>
                          <h3 className="text-sm font-semibold text-foreground">{note.title}</h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {confirmDeleteId === note.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteNote(note.id)}
                                disabled={saving}
                                className="px-2 py-1 rounded-md border border-loss/50 bg-loss-surface text-[11px] font-semibold text-loss-text hover:opacity-90 cursor-pointer"
                              >
                                {saving ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={saving}
                                className="px-2 py-1 rounded-md border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditNote(note)}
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
                        <div className="flex flex-wrap gap-1.5">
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
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT: Macro Cards */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" aria-hidden="true" />
              <h2 className="text-base font-semibold text-foreground tracking-tight">
                Macro Context ({data.macros?.length || 0})
              </h2>
            </div>

            {!data.macros || data.macros.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="No macro context found"
                description={
                  selectedDate
                    ? `No macro context saved for ${formatDate(selectedDate, 'MMM dd, yyyy')}.`
                    : 'Click "Add Macro" to record key events, volatility, and session conditions.'
                }
                actionLabel="Add Macro"
                onAction={() => openAddMacro(null)}
              />
            ) : (
              <div className="space-y-3">
                {data.macros.map((macro) => (
                  <Card key={macro.id || macro.date} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDate(macro.date, 'MMM dd, yyyy')}
                          </span>
                          {macro.volatility && <Badge variant="neutral">{macro.volatility}</Badge>}
                          {macro.session && <Badge variant="neutral">{macro.session}</Badge>}
                        </div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {macro.event || 'Daily Macro Context'}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => openAddMacro(macro)}
                        className="p-1.5 rounded-md border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                        aria-label={`Edit macro for ${macro.date}`}
                        title="Edit macro"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {macro.summary && (
                      <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">
                        {macro.summary}
                      </p>
                    )}

                    {Array.isArray(macro.labels) && macro.labels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {macro.labels.map((lbl) => (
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

                    <DayImageThumbnails images={macro.images || []} />
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 1. Calendar Picker Modal */}
      <Modal
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        title="Select Date"
        maxWidth="max-w-3xl"
      >
        <div className="overflow-y-auto px-1.5 pt-3 pb-1">
          <CalendarView trades={trades} onSelectDate={handlePickCalendarDate} />
        </div>
      </Modal>

      {/* 2. Add / Edit Note Modal */}
      <Modal
        isOpen={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title={editingNoteId ? 'Edit Note' : 'Add Note'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveNote} className="space-y-3.5 overflow-y-auto px-1.5 pt-3 pb-1">
          {modalError && (
            <AlertBanner type="error" message={modalError} onDismiss={() => setModalError('')} />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Date *"
              type="date"
              value={noteForm.date}
              onChange={(e) => setNoteForm((prev) => ({ ...prev, date: e.target.value }))}
              className="h-9 text-xs"
            />
            <Input
              label="Title *"
              value={noteForm.title}
              onChange={(e) => setNoteForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. Liquidity Sweep Rule"
              className="h-9 text-xs"
            />
            <Select
              label="Strategy (Optional)"
              value={noteForm.patternId}
              onChange={(e) => setNoteForm((prev) => ({ ...prev, patternId: e.target.value }))}
              className="h-9 text-xs"
              options={[
                { value: '', label: 'General / None' },
                ...patterns.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </div>

          <div className="space-y-1">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Note *
            </label>
            <textarea
              rows={4}
              value={noteForm.content}
              onChange={(e) => setNoteForm((prev) => ({ ...prev, content: e.target.value }))}
              placeholder="Write observations, rules, or execution psychology..."
              className="w-full rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-1">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Labels
            </label>
            <LabelTagInput
              labels={noteForm.labels}
              onChange={(labels) => setNoteForm((prev) => ({ ...prev, labels }))}
              suggestions={data.suggestedLabels?.noteLabels || []}
              placeholder="Type label (e.g. LEQ, FOMO) & press Enter"
            />
          </div>

          <DayImageUploader
            dateString={noteForm.date || todayIso()}
            sessionName="DAY_NOTES"
            subFolder={buildNoteSubFolder(noteForm.title)}
            prefix="IMG"
            images={noteForm.images}
            onChange={(images) => setNoteForm((prev) => ({ ...prev, images }))}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="outline" size="sm" onClick={() => setNoteModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" icon={Check} isLoading={saving}>
              {editingNoteId ? 'Update Note' : 'Save Note'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 3. Add / Edit Macro Modal */}
      <Modal
        isOpen={macroModalOpen}
        onClose={() => setMacroModalOpen(false)}
        title="Macro Context"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveMacro} className="space-y-3.5 overflow-y-auto px-1.5 pt-3 pb-1">
          {modalError && (
            <AlertBanner type="error" message={modalError} onDismiss={() => setModalError('')} />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Date *"
              type="date"
              value={macroForm.date}
              onChange={(e) => setMacroForm((prev) => ({ ...prev, date: e.target.value }))}
              className="h-9 text-xs"
            />
            <Input
              label="Big Event / Catalyst"
              value={macroForm.event}
              onChange={(e) => setMacroForm((prev) => ({ ...prev, event: e.target.value }))}
              placeholder="e.g. CPI, FOMC, Expiry"
              className="h-9 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Volatility / Condition"
              value={macroForm.volatility}
              onChange={(e) => setMacroForm((prev) => ({ ...prev, volatility: e.target.value }))}
              className="h-9 text-xs"
              options={[
                { value: '', label: 'Select condition' },
                ...VOLATILITY_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ]}
            />
            <Select
              label="Key Session"
              value={macroForm.session}
              onChange={(e) => setMacroForm((prev) => ({ ...prev, session: e.target.value }))}
              className="h-9 text-xs"
              options={[
                { value: '', label: 'Select session' },
                ...SESSION_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ]}
            />
          </div>

          <div className="space-y-1">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Macro Summary / Liquidity Conditions
            </label>
            <textarea
              rows={3}
              value={macroForm.summary}
              onChange={(e) => setMacroForm((prev) => ({ ...prev, summary: e.target.value }))}
              placeholder="Describe broader market regime, funding, DXY/BTC correlation, liquidation levels..."
              className="w-full rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-1">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Macro Labels
            </label>
            <LabelTagInput
              labels={macroForm.labels}
              onChange={(labels) => setMacroForm((prev) => ({ ...prev, labels }))}
              suggestions={data.suggestedLabels?.macroLabels || []}
              placeholder="Type macro label (e.g. HIGH VOLATILITY) & press Enter"
            />
          </div>

          <DayImageUploader
            dateString={macroForm.date || todayIso()}
            sessionName="MACRO_CONTEXT"
            prefix="MACRO"
            images={macroForm.images}
            onChange={(images) => setMacroForm((prev) => ({ ...prev, images }))}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="outline" size="sm" onClick={() => setMacroModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" icon={Check} isLoading={saving}>
              Save Macro Context
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
