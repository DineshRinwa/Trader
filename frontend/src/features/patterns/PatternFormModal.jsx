import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Dropdown } from '@/components/ui/Dropdown';
import { Button } from '@/components/ui/Button';
import { PATTERN_CATEGORIES, DIRECTION_BIAS, TIMEFRAMES } from '@/constants/patterns';
import { YouTubeVideoInput } from '@/components/ui/YouTubeVideo';
import { isValidYouTubeUrl } from '@/utils/youtube';
import { Save, Plus } from 'lucide-react';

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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <Dropdown
            fieldLabel="Timeframe"
            align="right"
            options={TIMEFRAMES.map((t) => ({ value: t, label: t }))}
            value={formData.timeframe}
            onChange={(val) => setFormData({ ...formData, timeframe: val })}
            listClassName="max-h-52"
          />
        </div>

        <Input
          label="Default Risk Amount ($)"
          type="number"
          placeholder="100"
          value={formData.defaultRisk}
          onChange={(e) => setFormData({ ...formData, defaultRisk: Number(e.target.value) })}
        />

        <Textarea
          label="Entry Rules"
          rows={2}
          placeholder="Specific trigger conditions required before opening position"
          value={formData.entryRules}
          onChange={(e) => setFormData({ ...formData, entryRules: e.target.value })}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Textarea
            label="Stop Loss Rule"
            rows={2}
            placeholder="Technical invalidation price level"
            value={formData.stopLossRule}
            onChange={(e) => setFormData({ ...formData, stopLossRule: e.target.value })}
          />
          <Textarea
            label="Target Rule (Exit)"
            rows={2}
            placeholder="Target R-multiple or structural take-profit"
            value={formData.targetRule}
            onChange={(e) => setFormData({ ...formData, targetRule: e.target.value })}
          />
        </div>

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
