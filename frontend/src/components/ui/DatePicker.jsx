import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  format,
  startOfMonth,
  startOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  parseISO,
  isValid,
} from 'date-fns';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/utils/cn';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseDateSafe(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const d = parseISO(str);
  return isValid(d) ? d : null;
}

function daysAgoStr(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return format(d, 'yyyy-MM-dd');
}

export function DatePicker({
  mode = 'single', // 'single' | 'range'
  label,
  value = '',
  onChange,
  startDate = '',
  endDate = '',
  onRangeChange,
  placeholder,
  className,
  align = 'left',
  compact = false,
  onClear,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [hoverDate, setHoverDate] = useState(null);
  const containerRef = useRef(null);

  const initialAnchor = useMemo(() => {
    const d = parseDateSafe(mode === 'range' ? startDate || endDate : value);
    return d || new Date();
  }, [mode, value, startDate, endDate]);

  const [viewMonth, setViewMonth] = useState(initialAnchor);

  useEffect(() => {
    if (isOpen) {
      setViewMonth(initialAnchor);
    }
  }, [isOpen, initialAnchor]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth));
    return Array.from({ length: 42 }, (_, idx) => addDays(start, idx));
  }, [viewMonth]);

  const selectedSingle = parseDateSafe(value);
  const rangeStart = parseDateSafe(startDate);
  const rangeEnd = parseDateSafe(endDate);

  const handleDayClick = (day) => {
    const key = format(day, 'yyyy-MM-dd');
    if (mode === 'single') {
      onChange?.(key);
      setIsOpen(false);
      return;
    }

    // Range selection: 1st click sets start, 2nd click completes [start, end]
    if (!startDate || (startDate && endDate)) {
      onRangeChange?.({ startDate: key, endDate: '' });
      setHoverDate(null);
    } else {
      if (key < startDate) {
        onRangeChange?.({ startDate: key, endDate: startDate });
      } else {
        onRangeChange?.({ startDate, endDate: key });
      }
      setHoverDate(null);
      setIsOpen(false);
    }
  };

  const displayText = useMemo(() => {
    if (mode === 'single') {
      return selectedSingle ? format(selectedSingle, 'MMM dd, yyyy') : placeholder || 'Select date';
    }
    if (rangeStart && rangeEnd) {
      return `${format(rangeStart, 'MMM dd')} – ${format(rangeEnd, 'MMM dd')}`;
    }
    if (rangeStart) {
      return `${format(rangeStart, 'MMM dd')} – ...`;
    }
    return placeholder || 'Select dates';
  }, [mode, selectedSingle, rangeStart, rangeEnd, placeholder]);

  const hasValue = mode === 'single' ? Boolean(value) : Boolean(startDate || endDate);

  return (
    <div ref={containerRef} className={cn('relative font-sans', label ? 'w-full space-y-1.5' : 'inline-block')}>
      {label && (
        <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={cn(
            compact
              ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer'
              : 'flex h-[42px] w-full items-center justify-between gap-2 rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2 text-[13px] leading-[19px] text-foreground transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
            compact && (hasValue || isOpen
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-surface-low dark:bg-muted border-border text-muted-foreground hover:text-foreground'),
            className
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            <CalendarIcon className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
            <span className={cn('truncate', !hasValue && !compact && 'text-muted-foreground')}>
              {displayText}
            </span>
          </span>
          {!compact && hasValue && onClear && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onClear();
                }
              }}
              className="p-0.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
        </button>

        {isOpen && (
          <div
            role="dialog"
            aria-label="Choose date"
            className={cn(
              'absolute top-full mt-1.5 z-50 w-[min(18.5rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover text-popover-foreground shadow-popover p-3 animate-scale-in',
              align === 'right' ? 'right-0' : 'left-0'
            )}
          >
            {/* Month Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-border">
              <button
                type="button"
                onClick={() => setViewMonth((m) => subMonths(m, 1))}
                aria-label="Previous month"
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-muted text-foreground cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-foreground">
                {format(viewMonth, 'MMMM yyyy')}
              </span>
              <button
                type="button"
                onClick={() => setViewMonth((m) => addMonths(m, 1))}
                aria-label="Next month"
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-muted text-foreground cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-muted-foreground mb-1">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {days.map((day) => {
                const key = format(day, 'yyyy-MM-dd');
                const inMonth = isSameMonth(day, viewMonth);
                const isToday = isSameDay(day, new Date());

                let isSelected = false;
                let isInRange = false;

                if (mode === 'single') {
                  isSelected = Boolean(selectedSingle && isSameDay(day, selectedSingle));
                } else {
                  const previewEnd = rangeEnd || (rangeStart && hoverDate ? hoverDate : null);
                  const minKey = rangeStart && previewEnd
                    ? format(rangeStart, 'yyyy-MM-dd') <= format(previewEnd, 'yyyy-MM-dd')
                      ? format(rangeStart, 'yyyy-MM-dd')
                      : format(previewEnd, 'yyyy-MM-dd')
                    : startDate;
                  const maxKey = rangeStart && previewEnd
                    ? format(rangeStart, 'yyyy-MM-dd') >= format(previewEnd, 'yyyy-MM-dd')
                      ? format(rangeStart, 'yyyy-MM-dd')
                      : format(previewEnd, 'yyyy-MM-dd')
                    : endDate;

                  isSelected = key === startDate || key === endDate;
                  isInRange = Boolean(minKey && maxKey && key > minKey && key < maxKey);
                }

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleDayClick(day)}
                    onMouseEnter={() => {
                      if (mode === 'range' && startDate && !endDate) setHoverDate(day);
                    }}
                    className={cn(
                      'h-8 w-full rounded-md text-xs font-mono tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isSelected
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : isInRange
                        ? 'bg-primary/15 text-foreground'
                        : inMonth
                        ? 'text-foreground hover:bg-muted'
                        : 'text-muted-foreground/45 hover:bg-muted/60',
                      isToday && !isSelected && 'border border-primary/60 font-semibold'
                    )}
                  >
                    {format(day, 'd')}
                  </button>
                );
              })}
            </div>

            {/* Footer Shortcuts */}
            <div className="flex items-center justify-between gap-2 pt-2.5 mt-2 border-t border-border text-[11px]">
              {mode === 'range' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onRangeChange?.({ startDate: daysAgoStr(2), endDate: daysAgoStr(0) });
                      setIsOpen(false);
                    }}
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Last 3 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRangeChange?.({ startDate: '', endDate: '' });
                      onClear?.();
                      setIsOpen(false);
                    }}
                    className="font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onChange?.(daysAgoStr(0));
                      setIsOpen(false);
                    }}
                    className="font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Today
                  </button>
                  {onClear && (
                    <button
                      type="button"
                      onClick={() => {
                        onClear();
                        setIsOpen(false);
                      }}
                      className="font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
