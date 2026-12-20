import { format, parseISO } from 'date-fns';

/**
 * Currency formatter with explicit signs for positive/negative numbers
 * Ensures compliance with PL-09 (sign prefix + color)
 */
export function formatCurrency(amount, currency = 'USD') {
  if (amount === null || amount === undefined || isNaN(amount)) return '$0.00';
  
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  const absAmount = Math.abs(amount);
  
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(absAmount);

  return `${sign}${formatted}`;
}

/**
 * Formats a plain decimal value to 2 decimal places
 */
export function formatNumber(val, decimals = 2) {
  if (val === null || val === undefined || isNaN(val)) return '0.00';
  return Number(val).toFixed(decimals);
}

/**
 * Formats a wallet balance in USDT (e.g. 1,250.45 USDT)
 */
export function formatUsdt(amount) {
  if (amount === null || amount === undefined || isNaN(amount)) return '0.00 USDT';
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
  return `${formatted} USDT`;
}

/**
 * Formats percentages, e.g. 54.2%
 */
export function formatPercent(value, decimals = 1) {
  if (value === null || value === undefined || isNaN(value)) return '0.0%';
  return `${Number(value).toFixed(decimals)}%`;
}

/**
 * Formats R-multiple, e.g. +2.4R or -1.0R
 */
export function formatRMultiple(rValue) {
  if (rValue === null || rValue === undefined || isNaN(rValue)) return '-';
  const sign = rValue > 0 ? '+' : '';
  return `${sign}${Number(rValue).toFixed(2)}R`;
}

/**
 * Formats standard ISO date string
 */
export function formatDate(dateString, pattern = 'MMM dd, yyyy') {
  if (!dateString) return '';
  try {
    return format(typeof dateString === 'string' ? parseISO(dateString) : dateString, pattern);
  } catch {
    return String(dateString);
  }
}

