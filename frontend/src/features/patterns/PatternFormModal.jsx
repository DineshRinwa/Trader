import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { PATTERN_CATEGORIES, DIRECTION_BIAS, TIMEFRAMES } from '@/constants/patterns';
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

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    onSave(formData, isEdit, patternToEdit?.id);
    onClose();
  };

  const textareaClass =
    'w-full px-3.5 py-2.5 text-[13px] leading-[19px] rounded-md transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-sans bg-surface-low dark:bg-muted text-foreground placeholder:text-muted-foreground border border-border resize-y';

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
          <Select
            label="Category"
            options={PATTERN_CATEGORIES}
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
          />
          <Select
            label="Direction Bias"
            options={DIRECTION_BIAS}
            value={formData.direction}
            onChange={(e) => setFormData({ ...formData, direction: e.target.value })}
          />
          <Select
            label="Timeframe"
            options={TIMEFRAMES.map((t) => ({ value: t, label: t }))}
            value={formData.timeframe}
            onChange={(e) => setFormData({ ...formData, timeframe: e.target.value })}
          />
        </div>

        <Input
          label="Default Risk Amount ($)"
          type="number"
          placeholder="100"
          value={formData.defaultRisk}
          onChange={(e) => setFormData({ ...formData, defaultRisk: Number(e.target.value) })}
        />

        <div className="space-y-1.5">
          <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
            Entry Rules
          </label>
          <textarea
            rows={2}
            className={textareaClass}
            placeholder="Specific trigger conditions required before opening position"
            value={formData.entryRules}
            onChange={(e) => setFormData({ ...formData, entryRules: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Stop Loss Rule
            </label>
            <textarea
              rows={2}
              className={textareaClass}
              placeholder="Technical invalidation price level"
              value={formData.stopLossRule}
              onChange={(e) => setFormData({ ...formData, stopLossRule: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
              Target Rule (Exit)
            </label>
            <textarea
              rows={2}
              className={textareaClass}
              placeholder="Target R-multiple or structural take-profit"
              value={formData.targetRule}
              onChange={(e) => setFormData({ ...formData, targetRule: e.target.value })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
            Ideal Market Conditions
          </label>
          <textarea
            rows={2}
            className={textareaClass}
            placeholder="e.g. Higher timeframe trend alignment, high volume sessions"
            value={formData.idealMarket}
            onChange={(e) => setFormData({ ...formData, idealMarket: e.target.value })}
          />
        </div>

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
