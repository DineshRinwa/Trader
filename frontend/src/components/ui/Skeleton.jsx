import React from 'react';
import { cn } from '@/utils/cn';

/**
 * Shape-matched loading skeleton following design.md §8.5.
 * Uses left-to-right theme-aware CSS shimmer (.skeleton::after).
 */
export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton rounded-md', className)}
      {...props}
    />
  );
}

export function KpiStripSkeleton({ count = 4, className }) {
  const colsClass =
    count === 5
      ? 'lg:grid-cols-5'
      : count === 3
      ? 'lg:grid-cols-3'
      : 'lg:grid-cols-4';

  return (
    <div
      aria-label="Loading KPI metrics"
      className={cn('grid grid-cols-1 sm:grid-cols-2 gap-4 font-sans', colsClass, className)}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="p-6 rounded-xl border border-border bg-card shadow-card space-y-4"
        >
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-8 w-28" />
            </div>
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
          <div className="pt-3 border-t border-border flex items-center justify-between">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableRowsSkeleton({ rows = 3, rowHeight = 'h-11', className }) {
  return (
    <div aria-label="Loading rows" className={cn('space-y-2', className)}>
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className={cn(rowHeight, 'w-full rounded-md')} />
      ))}
    </div>
  );
}

export function ChartCardSkeleton({ className }) {
  return (
    <div
      aria-label="Loading chart"
      className={cn(
        'h-full rounded-xl p-6 flex flex-col justify-between gap-6 border border-border bg-card shadow-card font-sans',
        className
      )}
    >
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-28" />
        </div>
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <Skeleton className="h-52 w-full rounded-lg" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-12 w-full rounded-md" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({ cols = 2, count, cardHeight = 'h-56', className }) {
  const itemCount = count ?? cols;
  const colsClass =
    cols === 3 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1 xl:grid-cols-2';

  return (
    <div aria-label="Loading cards" className={cn('grid gap-6 items-start', colsClass, className)}>
      {Array.from({ length: itemCount }).map((_, idx) => (
        <div
          key={idx}
          className={cn('rounded-xl p-6 border border-border bg-card shadow-card space-y-4', cardHeight)}
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-16 w-full rounded-md" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function CalendarGridSkeleton({ variant = 'compact', className }) {
  const isFull = variant === 'full';
  return (
    <div
      aria-label="Loading calendar"
      className={cn(
        'rounded-xl p-6 flex flex-col justify-between h-full border border-border bg-card shadow-card font-sans',
        className
      )}
    >
      {!isFull && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-border">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <Skeleton className="h-5 w-32" />
            </div>
            <Skeleton className="h-3.5 w-44" />
          </div>
          <Skeleton className="h-10 w-36 rounded-full" />
        </div>
      )}

      <div>
        <div className="grid grid-cols-7 gap-2 mb-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className={cn('flex justify-center', isFull ? 'py-2' : 'py-1')}>
              <Skeleton className="h-3 w-7 rounded" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 42 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className={cn(isFull ? 'h-[108px]' : 'h-[68px]', 'w-full rounded-md')}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
