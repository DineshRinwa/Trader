import React, { useEffect, useRef, useState } from 'react';

/**
 * Refined KPI number counter per design.md §9:
 * 600ms ease-out transition when real data arrives/changes,
 * tabular numerals, and immediate render when prefers-reduced-motion is set.
 */
export function AnimatedNumber({ value, formatter = (v) => String(v), duration = 600 }) {
  const numericValue = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const [displayValue, setDisplayValue] = useState(numericValue ?? 0);
  const prevValueRef = useRef(numericValue);

  useEffect(() => {
    if (numericValue === null) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || duration <= 0) {
      setDisplayValue(numericValue);
      prevValueRef.current = numericValue;
      return;
    }

    const from = prevValueRef.current ?? 0;
    const to = numericValue;
    if (from === to) {
      setDisplayValue(to);
      return;
    }

    let rafId = null;
    const start = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplayValue(from + (to - from) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayValue(to);
        prevValueRef.current = to;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      prevValueRef.current = to;
    };
  }, [numericValue, duration]);

  if (numericValue === null) {
    return <span>{formatter(value)}</span>;
  }

  return <span className="tabular-nums">{formatter(displayValue)}</span>;
}
