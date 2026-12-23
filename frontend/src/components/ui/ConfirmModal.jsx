import React from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

/**
 * Global confirmation dialog built on top of Modal.
 */
export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
  icon: Icon,
}) {
  const DisplayIcon = Icon || (variant === 'danger' ? Trash2 : AlertTriangle);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) onClose?.();
      }}
      title={title}
      maxWidth="max-w-md"
    >
      <div className="space-y-4 font-sans">
        <div className="flex items-start gap-3">
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              variant === 'danger'
                ? 'bg-loss-surface text-loss-text'
                : 'bg-warning/15 text-warning'
            }`}
          >
            <DisplayIcon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            {message && (
              <p className="text-sm font-medium text-foreground break-words">
                {message}
              </p>
            )}
            {description && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant === 'danger' ? 'danger' : 'primary'}
            size="sm"
            icon={variant === 'danger' ? Trash2 : undefined}
            onClick={onConfirm}
            isLoading={isLoading}
            className="w-full sm:w-auto"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
