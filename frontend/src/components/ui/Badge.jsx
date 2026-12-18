import React from 'react';
import { cn } from '@/utils/cn';

const VARIANTS = {
  default:
    'bg-muted text-foreground border-border',
  secondary:
    'bg-secondary text-secondary-foreground border-border',
  outline:
    'bg-card text-muted-foreground border-border',
  destructive:
    'bg-loss-surface text-on-loss-surface border-loss/20',
  profit:
    'bg-profit-surface text-on-profit-surface border-profit/20',
  loss:
    'bg-loss-surface text-on-loss-surface border-loss/20',
  neutral:
    'bg-muted text-muted-foreground border-border',
  primary:
    'bg-primary text-primary-foreground border-primary',
  warning:
    'bg-warning/15 text-warning border-warning/25',
  cyan:
    'bg-muted text-foreground border-border',
};

export function Badge({ children, variant = 'default', className, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors select-none',
        VARIANTS[variant] || VARIANTS.default,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
