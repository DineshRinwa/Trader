import React, { useId, useEffect, useRef } from 'react';
import { cn } from '@/utils/cn';

export const Input = React.forwardRef(function Input(
  { label, error, helperText, className, id, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className="w-full space-y-1.5 font-sans">
      {label && (
        <label
          htmlFor={inputId}
          className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground"
        >
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'flex h-[42px] w-full rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2.5 text-[13px] leading-[19px] text-foreground placeholder:text-muted-foreground transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          error && 'border-loss focus-visible:ring-loss',
          className
        )}
        {...props}
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs text-loss-text font-medium">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      )}
    </div>
  );
});

export const Textarea = React.forwardRef(function Textarea(
  { label, error, rows = 2, className, id, value, onChange, ...props },
  ref
) {
  const generatedId = useId();
  const textareaId = id || props.name || generatedId;
  const innerRef = useRef(null);

  const setRefs = (node) => {
    innerRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 64)}px`;
  }, [value, rows]);

  return (
    <div className="w-full space-y-1.5 font-sans">
      {label && (
        <label
          htmlFor={textareaId}
          className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground"
        >
          {label}
        </label>
      )}
      <textarea
        ref={setRefs}
        id={textareaId}
        rows={rows}
        value={value}
        onChange={onChange}
        className={cn(
          'w-full min-h-[64px] px-3.5 py-2.5 text-[13px] leading-[19px] rounded-md transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-sans bg-surface-low dark:bg-muted text-foreground placeholder:text-muted-foreground border border-border overflow-hidden resize-none',
          error && 'border-loss focus-visible:ring-loss',
          className
        )}
        {...props}
      />
      {error && (
        <p role="alert" className="text-xs text-loss-text font-medium">
          {error}
        </p>
      )}
    </div>
  );
});
