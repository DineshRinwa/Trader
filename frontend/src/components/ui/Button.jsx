import React from 'react';
import { cn } from '@/utils/cn';

const VARIANTS = {
  primary:
    'bg-primary text-primary-foreground hover:opacity-90',
  secondary:
    'bg-card text-foreground border border-border hover:bg-muted',
  outline:
    'bg-card text-foreground border border-border hover:bg-muted',
  danger:
    'bg-destructive text-destructive-foreground hover:opacity-90',
  destructive:
    'bg-destructive text-destructive-foreground hover:opacity-90',
  ghost:
    'bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted',
  link:
    'text-foreground underline-offset-4 hover:underline',
};

const SIZES = {
  sm: 'h-9 px-4 text-xs rounded-full',
  md: 'h-10 px-5 text-sm rounded-full',
  lg: 'h-11 px-6 text-sm rounded-full',
  icon: 'h-10 w-10 rounded-full',
};

export const Button = React.forwardRef(function Button(
  {
    children,
    className,
    variant = 'primary',
    size = 'md',
    disabled,
    isLoading,
    type = 'button',
    icon: Icon,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer',
        VARIANTS[variant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        className
      )}
      {...props}
    >
      {isLoading ? (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
});
