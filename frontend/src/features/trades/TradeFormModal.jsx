import React, { useState, useMemo } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { calculateTradeNetPnL, calculateRMultiple } from '@/utils/calculations';
import { formatCurrency, formatRMultiple } from '@/utils/formatters';

export function TradeFormModal({ isOpen, onClose, onSave, patterns = [] }) {
  const [formData, setFormData] = useState({
    symbol: '',
    patternId: patterns[0]?.id || '',
    direction: 'LONG',
    dateClosed: new Date().toISOString().split('T')[0],
    entry: '',
    exit: '',
    quantity: '',
    fees: '0',
    stopLoss: '',
    target: '',
    notes: '',
  });

  const [errors, setErrors] = useState({});

  // Real-time calculation preview
  const preview = useMemo(() => {
    const entryNum = parseFloat(formData.entry);
    const exitNum = parseFloat(formData.exit);
    const qtyNum = parseFloat(formData.quantity);
    const feesNum = parseFloat(formData.fees) || 0;
    const stopNum = parseFloat(formData.stopLoss);

    if (entryNum > 0 && exitNum > 0 && qtyNum > 0) {
      const netPnL = calculateTradeNetPnL({
        entry: entryNum,
        exit: exitNum,
        quantity: qtyNum,
        direction: formData.direction,
        fees: feesNum,
      });

      const rMultiple = calculateRMultiple({
        netPnL,
        entry: entryNum,
        stopLoss: stopNum,
        quantity: qtyNum,
      });

      return { netPnL, rMultiple, valid: true };
    }
    return { netPnL: 0, rMultiple: null, valid: false };
  }, [formData]);

  const validate = () => {
    const errs = {};
    if (!formData.symbol.trim()) errs.symbol = 'Symbol is required.';
    if (!formData.patternId) errs.patternId = 'Please select a pattern.';
    if (!formData.entry || Number(formData.entry) <= 0) errs.entry = 'Entry price must be positive.';
    if (!formData.exit || Number(formData.exit) <= 0) errs.exit = 'Exit price must be positive.';
    if (!formData.quantity || Number(formData.quantity) <= 0) errs.quantity = 'Quantity must be positive.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;
    onSave({
      ...formData,
      entry: Number(formData.entry),
      exit: Number(formData.exit),
      quantity: Number(formData.quantity),
      fees: Number(formData.fees || 0),
      stopLoss: formData.stopLoss ? Number(formData.stopLoss) : null,
      target: formData.target ? Number(formData.target) : null,
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Log Closed Trade" maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4 font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Symbol *"
            placeholder="e.g. AAPL, BTC/USD"
            value={formData.symbol}
            onChange={(e) => setFormData({ ...formData, symbol: e.target.value.toUpperCase() })}
            error={errors.symbol}
          />
          <Select
            label="Pattern *"
            options={patterns.map((p) => ({ value: p.id, label: p.name }))}
            value={formData.patternId}
            onChange={(e) => setFormData({ ...formData, patternId: e.target.value })}
            error={errors.patternId}
          />
          <Select
            label="Direction"
            options={[
              { value: 'LONG', label: 'Long (Buy)' },
              { value: 'SHORT', label: 'Short (Sell)' },
            ]}
            value={formData.direction}
            onChange={(e) => setFormData({ ...formData, direction: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Input
            label="Entry Price *"
            type="number"
            step="any"
            placeholder="100.00"
            value={formData.entry}
            onChange={(e) => setFormData({ ...formData, entry: e.target.value })}
            error={errors.entry}
          />
          <Input
            label="Exit Price *"
            type="number"
            step="any"
            placeholder="110.00"
            value={formData.exit}
            onChange={(e) => setFormData({ ...formData, exit: e.target.value })}
            error={errors.exit}
          />
          <Input
            label="Quantity *"
            type="number"
            step="any"
            placeholder="10"
            value={formData.quantity}
            onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
            error={errors.quantity}
          />
          <Input
            label="Fees ($)"
            type="number"
            step="any"
            placeholder="2.00"
            value={formData.fees}
            onChange={(e) => setFormData({ ...formData, fees: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Planned Stop Loss ($)"
            type="number"
            step="any"
            placeholder="95.00"
            value={formData.stopLoss}
            onChange={(e) => setFormData({ ...formData, stopLoss: e.target.value })}
            helperText="Required for R-multiple"
          />
          <Input
            label="Planned Target ($)"
            type="number"
            step="any"
            placeholder="120.00"
            value={formData.target}
            onChange={(e) => setFormData({ ...formData, target: e.target.value })}
          />
          <Input
            label="Date Closed *"
            type="date"
            value={formData.dateClosed}
            onChange={(e) => setFormData({ ...formData, dateClosed: e.target.value })}
          />
        </div>

        {/* Live Calculation Preview Banner */}
        {preview.valid && (
          <div className="p-3.5 bg-secondary/50 border border-border rounded-lg flex items-center justify-between text-xs font-sans">
            <div>
              <span className="text-muted-foreground">Calculated Net P&amp;L: </span>
              <span
                className={`font-mono tabular-nums font-semibold ml-1 ${
                  preview.netPnL >= 0 ? 'text-profit' : 'text-destructive'
                }`}
              >
                {formatCurrency(preview.netPnL)}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">R-Multiple: </span>
              <span className="font-mono tabular-nums font-semibold text-foreground ml-1">
                {formatRMultiple(preview.rMultiple)}
              </span>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save Trade
          </Button>
        </div>
      </form>
    </Modal>
  );
}
