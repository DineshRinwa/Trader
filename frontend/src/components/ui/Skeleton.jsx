import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Shape-matched loading skeleton following design.md §8.5.
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton', className)}
      {...props}
    />
  );
}
