import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Dropdown } from '@/components/ui/Dropdown';
import { Button } from '@/components/ui/Button';
import { PATTERN_CATEGORIES, DIRECTION_BIAS, TIMEFRAMES } from '@/constants/patterns';
import { YouTubeVideoInput } from '@/components/ui/YouTubeVideo';
import { isValidYouTubeUrl } from '@/utils/youtube';
import { Save, Plus, List, AlignLeft, X } from 'lucide-react';

function parseTimeframes(value) {
  if (!value) return ['5m'];
  const parts = String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : ['5m'];
}

function parseBulletLines(value) {
  if (!value || !String(value).trim()) return [''];
  const lines = String(value)
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : [''];
}

function isBulletFormatted(value) {
  if (!value) return false;
  const trimmed = String(value).trim();
  return trimmed.includes('\n') || /^\s*(?:[•\-*]|\d+[.)])\s+/.test(trimmed);
}

function serializeBullets(lines) {
  const cleaned = lines.map((l) => l.trim()).filter(Boolean);
  return cleaned.map((l) => `• ${l}`).join('\n');
}

function RuleFieldEditor({ label, placeholder, value, onChange }) {
  const [mode, setMode] = useState(() => (isBulletFormatted(value) ? 'bullets' : 'paragraph'));
  const [bullets, setBullets] = useState(() => parseBulletLines(value));

  useEffect(() => {
    const bulletMode = isBulletFormatted(value);
    setMode(bulletMode ? 'bullets' : 'paragraph');
    setBullets(parseBulletLines(value));
  }, [value]);

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'bullets') {
      const nextBullets = parseBulletLines(value);
      setBullets(nextBullets);
      setMode('bullets');
      const serialized = serializeBullets(nextBullets);
      if (serialized !== value) onChange(serialized);
    } else {
      const plain = parseBulletLines(value).join(' ');
      setMode('paragraph');
      onChange(plain);
    }
  };

  const updateBullets = (next) => {
    const safe = next.length > 0 ? next : [''];
    setBullets(safe);
    onChange(serializeBullets(safe));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-foreground">{label}</label>
        <div className="inline-flex rounded-lg border border-border bg-surface-low p-0.5">
          <button
            type="button"
            onClick={() => handleModeChange('paragraph')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              mode === 'paragraph'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <AlignLeft className="w-3 h-3" />
            <span>Paragraph</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('bullets')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              mode === 'bullets'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <List className="w-3 h-3" />
            <span>Bullets</span>
          </button>
        </div>
      </div>

      {mode === 'paragraph' ? (
        <Textarea
          rows={2}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <div className="space-y-1.5 rounded-lg border border-border bg-surface-low/50 dark:bg-muted/30 p-2.5">
          {bullets.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
              <input
                type="text"
                value={item}
                placeholder={`Point ${idx + 1}...`}
                onChange={(e) => {
                  const next = [...bullets];
                  next[idx] = e.target.value;
                  updateBullets(next);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const next = [...bullets];
                    next.splice(idx + 1, 0, '');
                    updateBullets(next);
                  }
                }}
                className="flex-1 min-w-0 bg-background border border-border rounded-md px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              {bullets.length > 1 && (
                <button
                  type="button"
                  onClick={() => updateBullets(bullets.filter((_, i) => i !== idx))}
                  aria-label="Remove point"
                  className="p-1 rounded-md text-muted-foreground hover:text-loss-text hover:bg-muted transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => updateBullets([...bullets, ''])}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline pt-0.5 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add bullet point</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function PatternFormModal({
  isOpen,
  onClose,
  onSave,
  patternToEdit = null,
  existingNames = [],
}) {
  const [formData, setFormData] = useState({
    name: '',
    category: 'CHART_PATTERN',
    direction: 'BULLISH',
    timeframe: '5m',
    defaultRisk: 100,
    entryRules: '',
    exitRules: '',
    stopLossRule: '',
    targetRule: '',
    idealMarket: '',
    playbookUrl: '',
    videoUrl: '',
    notes: '',
  });

  const [errors, setErrors] = useState({});

  const isEdit = Boolean(patternToEdit);

  useEffect(() => {
    if (patternToEdit) {
      setFormData({
        name: patternToEdit.name || '',
        category: patternToEdit.category || 'CHART_PATTERN',
        direction: patternToEdit.direction || 'BULLISH',
        timeframe: patternToEdit.timeframe || '5m',
        defaultRisk: Number(patternToEdit.defaultRisk) || 100,
        entryRules: patternToEdit.entryRules || '',
        exitRules: patternToEdit.exitRules || '',
        stopLossRule: patternToEdit.stopLossRule || '',
        targetRule: patternToEdit.targetRule || '',
        idealMarket: patternToEdit.idealMarket || '',
        playbookUrl: patternToEdit.playbookUrl || '',
        videoUrl: patternToEdit.videoUrl || '',
        notes: patternToEdit.notes || '',
      });
    } else {
      setFormData({
        name: '',
        category: 'CHART_PATTERN',
        direction: 'BULLISH',
        timeframe: '5m',
        defaultRisk: 100,
        entryRules: '',
        exitRules: '',
        stopLossRule: '',
        targetRule: '',
        idealMarket: '',
        playbookUrl: '',
        videoUrl: '',
        notes: '',
      });
    }
    setErrors({});
  }, [patternToEdit, isOpen]);

  const selectedTimeframes = parseTimeframes(formData.timeframe);

  const toggleTimeframe = (tf) => {
    const exists = selectedTimeframes.includes(tf);
    if (exists && selectedTimeframes.length === 1) return; // keep at least 1 selected
    const next = exists
      ? selectedTimeframes.filter((item) => item !== tf)
      : TIMEFRAMES.filter((item) => item === tf || selectedTimeframes.includes(item));
    setFormData((prev) => ({ ...prev, timeframe: next.join(', ') }));
  };

  const validate = () => {
    const errs = {};
    const trimmedName = formData.name.trim();

    if (!trimmedName) {
      errs.name = 'Pattern name is required.';
    } else {
      const isDuplicate = existingNames.some((n) => {
        if (isEdit && patternToEdit && n.toLowerCase() === patternToEdit.name.toLowerCase()) {
          return false;
        }
        return n.toLowerCase() === trimmedName.toLowerCase();
      });

      if (isDuplicate) {
        errs.name = 'A pattern with this name already exists.';
      }
    }

    if (!isValidYouTubeUrl(formData.videoUrl)) {
      errs.videoUrl = 'Enter a valid YouTube video URL.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    onSave(formData, isEdit, patternToEdit?.id);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Strategy: ${patternToEdit?.name}` : 'Define New Trading Strategy'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-sans">
        <Input
          label="Strategy Name *"
          placeholder="e.g. Bull Flag Breakout, Liquidity Sweep, VWAP Reversal"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          error={errors.name}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Dropdown
            fieldLabel="Category"
            options={PATTERN_CATEGORIES}
            value={formData.category}
            onChange={(val) => setFormData({ ...formData, category: val })}
            listClassName="max-h-52"
          />
          <Dropdown
            fieldLabel="Direction Bias"
            options={DIRECTION_BIAS}
            value={formData.direction}
            onChange={(val) => setFormData({ ...formData, direction: val })}
            listClassName="max-h-52"
          />
        </div>

        {/* Multi-select Timeframes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-foreground">Timeframes (Select multiple)</label>
            <span className="text-[11px] font-mono text-muted-foreground">
              {selectedTimeframes.join(' · ')}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TIMEFRAMES.map((tf) => {
              const active = selectedTimeframes.includes(tf);
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => toggleTimeframe(tf)}
                  className={`px-3 py-1 rounded-full text-xs font-mono font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-surface-low text-muted-foreground border-border hover:text-foreground hover:bg-muted'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label="Default Risk Amount ($)"
          type="number"
          placeholder="100"
          value={formData.defaultRisk}
          onChange={(e) => setFormData({ ...formData, defaultRisk: Number(e.target.value) })}
        />

        <RuleFieldEditor
          label="Entry Rules"
          placeholder="Specific trigger conditions required before opening position"
          value={formData.entryRules}
          onChange={(val) => setFormData((prev) => ({ ...prev, entryRules: val }))}
        />

        <RuleFieldEditor
          label="Stop Loss Rule"
          placeholder="Technical invalidation price level"
          value={formData.stopLossRule}
          onChange={(val) => setFormData((prev) => ({ ...prev, stopLossRule: val }))}
        />

        <RuleFieldEditor
          label="Target Rule (Exit)"
          placeholder="Target R-multiple or structural take-profit"
          value={formData.targetRule}
          onChange={(val) => setFormData((prev) => ({ ...prev, targetRule: val }))}
        />

        <Textarea
          label="Ideal Market Conditions"
          rows={2}
          placeholder="e.g. Higher timeframe trend alignment, high volume sessions"
          value={formData.idealMarket}
          onChange={(e) => setFormData({ ...formData, idealMarket: e.target.value })}
        />

        <Input
          label="Playbook Example Chart URL (Optional)"
          type="url"
          placeholder="https://www.tradingview.com/x/... or Google Drive image link"
          value={formData.playbookUrl}
          onChange={(e) => setFormData({ ...formData, playbookUrl: e.target.value })}
        />

        <YouTubeVideoInput
          value={formData.videoUrl}
          onChange={(val) => setFormData({ ...formData, videoUrl: val })}
          error={errors.videoUrl}
        />

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
          <Button variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            icon={isEdit ? Save : Plus}
          >
            {isEdit ? 'Save Changes' : 'Create Strategy'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
