import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/utils/cn';

const VIEWPORT_PAD = 12;

export function Dropdown({
  label,
  fieldLabel,
  value,
  onChange,
  options = [],
  placeholder = 'Select option...',
  icon: Icon,
  className,
  menuClassName,
  listClassName,
  align = 'left',
  error,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const isField = Boolean(fieldLabel);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxAllowedWidth = Math.max(140, vw - VIEWPORT_PAD * 2);
    const pillMaxWidth = Math.min(260, maxAllowedWidth);
    const menuWidthLimit = isField ? Math.min(rect.width, maxAllowedWidth) : pillMaxWidth;
    const minMenuWidth = Math.min(rect.width, menuWidthLimit);
    const actualMenuWidth = menuRef.current?.offsetWidth || minMenuWidth;

    let left = align === 'right' ? rect.right - actualMenuWidth : rect.left;
    left = Math.max(VIEWPORT_PAD, Math.min(left, vw - actualMenuWidth - VIEWPORT_PAD));

    const spaceBelow = vh - rect.bottom - VIEWPORT_PAD;
    const spaceAbove = rect.top - VIEWPORT_PAD;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    const style = {
      position: 'fixed',
      left: `${Math.round(left)}px`,
      width: isField ? `${Math.round(menuWidthLimit)}px` : 'max-content',
      minWidth: !isField ? `${Math.round(minMenuWidth)}px` : undefined,
      maxWidth: `${Math.round(menuWidthLimit)}px`,
      zIndex: 70,
    };

    if (openUpward) {
      style.bottom = `${Math.round(vh - rect.top + 6)}px`;
    } else {
      style.top = `${Math.round(rect.bottom + 6)}px`;
    }

    setMenuStyle(style);
  }, [align, isField]);

  useEffect(() => {
    if (!isOpen) return undefined;
    updateMenuPosition();
    const rafId = requestAnimationFrame(updateMenuPosition);

    const handleReposition = () => updateMenuPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    function handleClickOutside(event) {
      const inTrigger = dropdownRef.current?.contains(event.target);
      const inMenu = menuRef.current?.contains(event.target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') setIsOpen(false);
    }
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.value === value);

  const menuContent =
    isOpen && menuStyle && typeof document !== 'undefined'
      ? createPortal(
        <div
          ref={menuRef}
          role="listbox"
          style={menuStyle}
          className={cn(
            'rounded-lg border border-border bg-popover text-popover-foreground shadow-popover p-1.5 animate-scale-in outline-none font-sans',
            menuClassName
          )}
        >
          <div className={cn('max-h-80 overflow-y-auto space-y-0.5', listClassName)}>
            {options.map((option) => {
              const isSelected = option.value === value;
              const ItemIcon = option.icon;

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-md text-sm transition-colors text-left select-none cursor-pointer',
                    isSelected
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'text-foreground hover:bg-muted'
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {ItemIcon && (
                      <ItemIcon
                        className={cn(
                          'w-4 h-4 shrink-0',
                          isSelected ? 'text-primary-foreground' : 'text-muted-foreground'
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{option.label}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {option.badge && (
                      <span
                        className={cn(
                          'text-[11px] px-2 py-0.5 rounded-full font-mono font-medium',
                          isSelected
                            ? 'bg-primary-foreground/15 text-primary-foreground'
                            : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {option.badge}
                      </span>
                    )}
                    {isSelected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )
      : null;

  return (
    <div
      className={cn(
        isField
          ? 'w-full min-w-0 space-y-1.5 font-sans'
          : 'relative inline-block min-w-0 max-w-full text-left font-sans',
        !isField && className
      )}
      ref={dropdownRef}
    >
      {fieldLabel && (
        <label className="block px-0.5 text-[12px] leading-[16px] font-medium text-foreground">
          {fieldLabel}
        </label>
      )}
      <div className="relative min-w-0 w-full">
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            isField
              ? 'flex h-[42px] w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-surface-low dark:bg-muted px-3.5 py-2 text-[13px] leading-[19px] text-foreground transition-colors hover:border-ring/50 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring select-none cursor-pointer'
              : 'inline-flex h-10 w-full min-w-0 items-center justify-between gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full border border-border bg-card text-xs sm:text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring select-none cursor-pointer',
            isOpen && 'border-ring ring-1 ring-inset ring-ring/30',
            error && 'border-loss',
            isField && className
          )}
        >
          <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {Icon && (
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            )}

            {label && (
              <span className="text-muted-foreground font-medium shrink-0 hidden sm:inline">
                {label}:
              </span>
            )}

            <span
              className={cn(
                'truncate text-foreground',
                !selectedOption && isField && 'text-muted-foreground',
                !isField && 'sm:max-w-[160px]'
              )}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
          </span>

          <ChevronDown
            className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150', isOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </button>

        {menuContent}
      </div>
      {error && (
        <p role="alert" className="text-xs text-loss-text font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
