import React, { useState, useEffect, useMemo } from 'react';
import { Globe, Check, Tag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { LabelTagInput } from './LabelTagInput';
import { DayImageUploader } from './DayImageUploader';
import { dayContextService } from '@/services/dayContextService';

const VOLATILITY_OPTIONS = [
  '',
  'Normal',
  'High Volatility',
  'Liquidation Sweep',
  'Range / Chop',
  'Strong Trend',
];

const SESSION_OPTIONS = ['', 'Asia', 'London', 'New York', 'All Day'];

export function DayMacroSection({
  dateString,
  macro = null,
  suggestedLabels = [],
  onRefresh,
}) {
  const [form, setForm] = useState({
    event: '',
    volatility: '',
    session: '',
    summary: '',
    labels: [],
    images: [],
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  const initialForm = useMemo(
    () => ({
      event: macro?.event || '',
      volatility: macro?.volatility || '',
      session: macro?.session || '',
      summary: macro?.summary || '',
      labels: Array.isArray(macro?.labels) ? macro.labels : [],
      images: Array.isArray(macro?.images) ? macro.images : [],
    }),
    [macro]
  );

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(initialForm),
    [form, initialForm]
  );

  useEffect(() => {
    setForm(initialForm);
    setSavedNotice(false);
    setError('');
  }, [initialForm, dateString]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await dayContextService.upsertMacro(dateString, form);
      setSavedNotice(true);
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Failed to save macro context.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl p-6 space-y-4 border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              Macro Context
            </h2>
            <p className="text-xs text-muted-foreground">
              Big day events, volatility, liquidation conditions, and custom macro labels
            </p>
          </div>
        </div>
        {isDirty ? (
          <span className="text-xs font-medium text-warning">Unsaved changes</span>
        ) : savedNotice ? (
          <span className="text-xs font-medium text-profit-text">Saved</span>
        ) : null}
      </div>

      {error && (
        <AlertBanner
          type="error"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Big Event / Catalyst
            </label>
            <Input
              value={form.event}
              onChange={(e) => setForm((prev) => ({ ...prev, event: e.target.value }))}
              placeholder="e.g. CPI, FOMC, Expiry"
              className="text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Volatility / Condition
            </label>
            <Select
              value={form.volatility}
              onChange={(e) => setForm((prev) => ({ ...prev, volatility: e.target.value }))}
              className="h-9 text-xs"
              options={[
                { value: '', label: 'Select condition' },
                ...VOLATILITY_OPTIONS.filter(Boolean).map((opt) => ({ value: opt, label: opt })),
              ]}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Key Session
            </label>
            <Select
              value={form.session}
              onChange={(e) => setForm((prev) => ({ ...prev, session: e.target.value }))}
              className="h-9 text-xs"
              options={[
                { value: '', label: 'Select session' },
                ...SESSION_OPTIONS.filter(Boolean).map((opt) => ({ value: opt, label: opt })),
              ]}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Macro Summary
          </label>
          <textarea
            rows={3}
            value={form.summary}
            onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
            placeholder="Describe market behavior, liquidation sweeps, news impact, or overall bias..."
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-y"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Macro Labels
          </label>
          <LabelTagInput
            labels={form.labels}
            onChange={(labels) => setForm((prev) => ({ ...prev, labels }))}
            suggestions={suggestedLabels}
            placeholder="Type macro label (e.g. HIGH VOLATILITY, LIQUIDATION) & press Enter"
          />
        </div>

        <DayImageUploader
          dateString={dateString}
          sessionName="MACRO_CONTEXT"
          prefix="MACRO"
          images={form.images}
          onChange={(images) => setForm((prev) => ({ ...prev, images }))}
        />

        {Array.isArray(macro?.labels) && macro.labels.length > 0 && form.labels.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {macro.labels.map((lbl) => (
              <span
                key={lbl}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-muted-foreground"
              >
                <Tag className="w-2.5 h-2.5" aria-hidden="true" />
                {lbl}
              </span>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button type="submit" size="sm" disabled={saving || !isDirty}>
            <Check className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Macro Context'}
          </Button>
        </div>
      </form>
    </div>
  );
}
