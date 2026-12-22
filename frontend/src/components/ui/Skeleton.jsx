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
      ? 'grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4'
      : count === 3
      ? 'grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4'
      : 'grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4';

  return (
    <div
      aria-label="Loading KPI metrics"
      className={cn('grid font-sans', colsClass, className)}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const isLeadCard = (count === 5 && idx === 0) || (count === 4 && (idx === 0 || idx === 3));
        return (
          <div
            key={idx}
            className={cn(
              'rounded-xl border border-border bg-card shadow-card space-y-3 sm:space-y-4 min-w-0',
              isLeadCard ? 'col-span-2 lg:col-span-1 p-5 sm:p-6' : 'p-4 sm:p-6'
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2 min-w-0">
                <Skeleton className="h-3.5 w-16 sm:w-20" />
                <Skeleton className="h-7 sm:h-8 w-24 sm:w-28 max-w-full" />
              </div>
              <Skeleton className="h-8 w-8 sm:h-9 sm:w-9 rounded-full shrink-0" />
            </div>
            <div className="pt-2.5 sm:pt-3 border-t border-border flex items-center justify-between gap-2">
              <Skeleton className="h-3.5 w-14 sm:w-16" />
              <Skeleton className="h-5 sm:h-6 w-14 sm:w-16 rounded-full" />
            </div>
          </div>
        );
      })}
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

export function ChartCardSkeleton({ showStats = true, className }) {
  return (
    <div
      aria-label="Loading chart"
      className={cn(
        'h-full rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6 border border-border bg-card shadow-card font-sans',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Skeleton className="w-9 h-9 rounded-full shrink-0" />
          <div className="space-y-2 min-w-0">
            <Skeleton className="h-4 sm:h-5 w-32 sm:w-44 max-w-full" />
            <Skeleton className="h-3 w-24 sm:w-36 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-6 sm:h-7 w-20 sm:w-28 rounded-full shrink-0 ml-auto" />
      </div>
      {showStats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          <Skeleton className="h-14 sm:h-16 w-full rounded-md" />
          <Skeleton className="h-14 sm:h-16 w-full rounded-md" />
          <Skeleton className="col-span-2 sm:col-span-1 h-14 sm:h-16 w-full rounded-md" />
        </div>
      )}
      <Skeleton className="h-52 sm:h-64 w-full rounded-lg" />
    </div>
  );
}

export function TableCardSkeleton({ rows = 4, className }) {
  return (
    <div
      aria-label="Loading table"
      className={cn(
        'rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5 border border-border bg-card shadow-card font-sans',
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-border">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <Skeleton className="w-9 h-9 rounded-full shrink-0" />
          <div className="space-y-2 min-w-0">
            <Skeleton className="h-4 sm:h-5 w-36 sm:w-48 max-w-full" />
            <Skeleton className="h-3 w-44 sm:w-64 max-w-full" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 w-full sm:w-auto sm:ml-auto shrink-0">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      </div>
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-4 px-4 py-3 bg-surface-low border-b border-border">
          <Skeleton className="h-3.5 w-14" />
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-3.5 w-14 ml-auto" />
          <Skeleton className="hidden sm:block h-3.5 w-14" />
          <Skeleton className="hidden sm:block h-3.5 w-16" />
          <Skeleton className="hidden sm:block h-3.5 w-16 ml-auto" />
        </div>
        <TableRowsSkeleton rows={rows} rowHeight="h-11" className="p-3" />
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
          className={cn('rounded-xl p-4 sm:p-6 border border-border bg-card shadow-card space-y-4', cardHeight)}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <div className="flex items-center gap-2.5 min-w-0">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <div className="space-y-1.5 min-w-0">
                <Skeleton className="h-4 sm:h-5 w-32 sm:w-40 max-w-full" />
                <Skeleton className="h-3 w-24 sm:w-36 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-6 w-16 sm:w-20 rounded-full shrink-0" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-20 w-full rounded-lg" />
            <Skeleton className="h-20 w-full rounded-lg" />
          </div>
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
        'rounded-xl px-3 py-4 sm:p-6 flex flex-col justify-between h-full border border-border bg-card shadow-card font-sans',
        className
      )}
    >
      {!isFull && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-4 pb-4 border-b border-border">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2.5">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <Skeleton className="h-5 w-28 sm:w-32" />
            </div>
            <Skeleton className="h-3.5 w-36 sm:w-44" />
          </div>
          <Skeleton className="h-9 sm:h-10 w-32 sm:w-36 rounded-full self-start sm:self-auto" />
        </div>
      )}

      <div>
        <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-1.5 sm:mb-2">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className={cn('flex justify-center', isFull ? 'py-1.5 sm:py-2' : 'py-1')}>
              <Skeleton className="h-3 w-5 sm:w-7 rounded" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: 42 }).map((_, idx) => (
            <Skeleton
              key={idx}
              className={cn(isFull ? 'h-[68px] sm:h-[108px]' : 'h-[54px] sm:h-[68px]', 'w-full rounded-md')}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
