import React, { useId } from 'react';
import { cn } from '@/utils/cn';

export const Select = React.forwardRef(function Select(
  { label, error, options = [], className, id, ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || props.name || generatedId;
  const errorId = `${selectId}-error`;

  return (
    <div className="w-full space-y-1.5 font-sans">
      {label && (
        <label
          htmlFor={selectId}
          className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground"
        >
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'flex h-[42px] w-full rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2.5 text-[13px] leading-[19px] text-foreground transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          error && 'border-loss focus-visible:ring-loss',
          className
        )}
        {...props}
      >
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            className="bg-popover text-popover-foreground py-1.5"
          >
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-loss-text font-medium">
          {error}
        </p>
      )}
    </div>
  );
});
