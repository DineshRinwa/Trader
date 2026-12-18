import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/utils/cn';

export function Dropdown({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Select option...',
  icon: Icon,
  className,
  menuClassName,
  align = 'left',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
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

  return (
    <div className={cn('relative inline-block text-left font-sans', className)} ref={dropdownRef}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-10 items-center gap-2 px-4 py-2 rounded-full border border-border bg-card text-xs sm:text-sm font-medium text-foreground transition-colors duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-pointer',
          isOpen && 'ring-2 ring-ring/25',
          className
        )}
      >
        {Icon && <Icon className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />}

        {label && (
          <span className="text-muted-foreground font-medium">
            {label}:
          </span>
        )}

        <span className="truncate max-w-[160px] text-foreground">
          {selectedOption ? selectedOption.label : placeholder}
        </span>

        <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150', isOpen && 'rotate-180')} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={cn(
            'absolute top-full mt-2 z-50 min-w-[13rem] w-max max-w-[20rem] rounded-lg border border-border bg-popover text-popover-foreground shadow-popover p-1.5 animate-scale-in outline-none',
            align === 'right' ? 'right-0' : 'left-0',
            menuClassName
          )}
        >
          <div className="max-h-60 overflow-y-auto space-y-0.5">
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
                        className={cn('w-4 h-4 shrink-0', isSelected ? 'text-primary-foreground' : 'text-muted-foreground')}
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
                          isSelected ? 'bg-primary-foreground/15 text-primary-foreground' : 'bg-muted text-muted-foreground'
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
        </div>
      )}
    </div>
  );
}
