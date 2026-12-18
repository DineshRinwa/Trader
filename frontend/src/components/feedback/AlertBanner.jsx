import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Info, X } from 'lucide-react';
import { cn } from '@/utils/cn';

const ICONS = {
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
  success: CheckCircle,
};

const STYLES = {
  info: 'bg-[var(--color-surface-raised)] border-[var(--color-border)] text-[var(--color-info)]',
  warning: 'bg-warning/10 border-warning/30 text-[var(--color-warning)]',
  error: 'bg-loss/10 border-loss/30 text-[var(--color-negative)]',
  success: 'bg-profit/10 border-profit/30 text-[var(--color-positive)]',
};

export function AlertBanner({ type = 'info', title, message, onDismiss, className }) {
  const Icon = ICONS[type] || Info;
  const role = type === 'error' || type === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={cn(
        'relative w-full rounded-[12px] border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-2px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 text-sm font-sans',
        onDismiss && 'pr-10',
        STYLES[type] || STYLES.info,
        className
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        {title && <h5 className="font-semibold leading-none tracking-tight mb-1 text-[var(--color-text-primary)]">{title}</h5>}
        {message && <div className="text-sm text-[var(--color-text-primary)]/90 leading-relaxed">{message}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="absolute right-3 top-3 rounded-[8px] p-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
