import React, { useState } from 'react';
import { Plus, X, Tag } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function LabelTagInput({
  labels = [],
  onChange,
  suggestions = [],
  placeholder = 'Type label (e.g. LEQ, FOMO) & press Enter',
}) {
  const [inputValue, setInputValue] = useState('');

  const addLabel = (raw) => {
    const clean = String(raw ?? '').trim().toUpperCase();
    if (!clean) return;
    if (!labels.includes(clean)) {
      onChange([...labels, clean]);
    }
    setInputValue('');
  };

  const removeLabel = (target) => {
    onChange(labels.filter((l) => l !== target));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addLabel(inputValue);
    }
  };

  const availableSuggestions = suggestions.filter((s) => !labels.includes(s));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="text-xs"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => addLabel(inputValue)}
          disabled={!inputValue.trim()}
          className="shrink-0"
        >
          <Plus className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
          Add Label
        </Button>
      </div>

      {labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {labels.map((label) => (
            <span
              key={label}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/15 text-primary border border-primary/30"
            >
              <Tag className="w-2.5 h-2.5" aria-hidden="true" />
              {label}
              <button
                type="button"
                onClick={() => removeLabel(label)}
                className="hover:text-foreground cursor-pointer ml-0.5"
                aria-label={`Remove label ${label}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {availableSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-muted-foreground">Saved labels:</span>
          {availableSuggestions.slice(0, 12).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addLabel(s)}
              className="px-2 py-0.5 rounded-full text-[11px] font-medium border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
