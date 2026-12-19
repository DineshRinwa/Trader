import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const ToastContext = createContext(null);

const MAX_VISIBLE = 4;

const DEFAULT_DURATIONS = {
  success: 4000,
  info: 4500,
  warning: 7000,
  error: 7000,
  loading: 0,
};

const VARIANT_CONFIG = {
  success: {
    label: 'Success',
    icon: CheckCircle2,
    role: 'status',
    iconClass: 'text-profit-text',
    badgeClass: 'bg-profit-surface',
  },
  error: {
    label: 'Error',
    icon: AlertCircle,
    role: 'alert',
    iconClass: 'text-loss-text',
    badgeClass: 'bg-loss-surface',
  },
  warning: {
    label: 'Warning',
    icon: AlertTriangle,
    role: 'alert',
    iconClass: 'text-warning',
    badgeClass: 'bg-warning/15',
  },
  info: {
    label: 'Info',
    icon: Info,
    role: 'status',
    iconClass: 'text-foreground',
    badgeClass: 'bg-muted',
  },
  loading: {
    label: 'Loading',
    icon: Loader2,
    role: 'status',
    iconClass: 'text-foreground animate-spin',
    badgeClass: 'bg-muted',
  },
};

let externalToastApi = null;

function normalizeInput(type, input, options = {}) {
  if (typeof input === 'string') {
    return { type, message: input, ...options };
  }
  return { type, ...input, ...options };
}

function resolveDuration(config) {
  if (config.duration !== undefined) return config.duration;
  const base = DEFAULT_DURATIONS[config.type || 'info'] ?? 4500;
  if (base > 0 && config.action?.label) return Math.max(base, 8000);
  return base;
}

function isSameToast(a, b) {
  return a.type === b.type && a.title === b.title && a.message === b.message;
}

function ToastItem({ item, onDismiss }) {
  const [exiting, setExiting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef(Date.now());
  const timerRef = useRef(null);

  const cfg = VARIANT_CONFIG[item.type] || VARIANT_CONFIG.info;
  const Icon = cfg.icon;
  const heading = item.title || cfg.label;
  const isPaused = hovered || focused;
  const hasAutoDismiss = Number.isFinite(item.duration) && item.duration > 0;

  useEffect(() => {
    remainingRef.current = item.duration;
  }, [item.duration, item.updatedAt]);

  const triggerDismiss = useCallback(() => {
    setExiting(true);
    setTimeout(() => onDismiss(item.id), 160);
  }, [item.id, onDismiss]);

  useEffect(() => {
    if (!hasAutoDismiss || isPaused) return;
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(triggerDismiss, remainingRef.current);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAtRef.current)
      );
    };
  }, [hasAutoDismiss, isPaused, triggerDismiss, item.updatedAt]);

  return (
    <div
      role={cfg.role}
      aria-live={cfg.role === 'alert' ? 'assertive' : 'polite'}
      tabIndex={0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setFocused(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && item.dismissible !== false) {
          e.stopPropagation();
          triggerDismiss();
        }
      }}
      className={cn(
        'pointer-events-auto relative w-full rounded-xl border border-border bg-card/95 backdrop-blur-md text-card-foreground shadow-popover transition-all duration-150 font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        exiting ? 'opacity-0 translate-x-3 scale-[0.98]' : 'animate-scale-in opacity-100 translate-x-0'
      )}
    >
      <div className="flex items-center gap-3 p-3.5">
        <span
          className={cn(
            'w-7 h-7 rounded-full flex items-center justify-center shrink-0',
            cfg.badgeClass
          )}
        >
          <Icon className={cn('w-4 h-4', cfg.iconClass)} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1 space-y-0.5">
          {heading && (
            <p className="text-[13px] font-semibold leading-snug text-foreground">
              {heading}
            </p>
          )}
          {item.message && (
            <p className="text-xs leading-snug text-muted-foreground break-words line-clamp-2">
              {item.message}
            </p>
          )}
        </div>

        {item.action?.label && (
          <button
            type="button"
            onClick={() => {
              item.action.onClick?.();
              if (item.action.dismissOnClick !== false) triggerDismiss();
            }}
            className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-md border border-border bg-surface-low hover:bg-muted text-[11px] font-semibold text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.action.label}
          </button>
        )}

        {item.dismissible !== false && (
          <button
            type="button"
            onClick={triggerDismiss}
            aria-label="Dismiss notification"
            className="shrink-0 p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [state, setState] = useState({ visible: [], queue: [] });

  const dismiss = useCallback((id) => {
    setState((prev) => {
      const nextVisible = prev.visible.filter((t) => t.id !== id);
      if (nextVisible.length < MAX_VISIBLE && prev.queue.length > 0) {
        const [nextQueued, ...restQueue] = prev.queue;
        return {
          visible: [...nextVisible, nextQueued],
          queue: restQueue,
        };
      }
      return { visible: nextVisible, queue: prev.queue };
    });
  }, []);

  const clear = useCallback(() => {
    setState({ visible: [], queue: [] });
  }, []);

  const show = useCallback((config) => {
    const id = config.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const type = config.type || 'info';
    const nextItem = {
      id,
      type,
      title: config.title ? String(config.title) : '',
      message: config.message ? String(config.message) : '',
      action: config.action || null,
      dismissible: config.dismissible !== false,
      duration: resolveDuration({ ...config, type }),
      updatedAt: Date.now(),
    };

    setState((prev) => {
      // Prevent duplicate identical messages across both visible and queued toasts
      const dupInVisible = prev.visible.find((t) => t.id === id || isSameToast(t, nextItem));
      if (dupInVisible) {
        return {
          ...prev,
          visible: prev.visible.map((t) =>
            t.id === dupInVisible.id ? { ...nextItem, id: dupInVisible.id } : t
          ),
        };
      }
      if (prev.queue.some((t) => isSameToast(t, nextItem))) {
        return prev;
      }
      if (prev.visible.length < MAX_VISIBLE) {
        return {
          ...prev,
          visible: [nextItem, ...prev.visible],
        };
      }
      return {
        ...prev,
        queue: [...prev.queue, nextItem],
      };
    });

    return id;
  }, []);

  const update = useCallback((id, patch) => {
    setState((prev) => {
      const applyPatch = (t) => {
        if (t.id !== id) return t;
        const merged = { ...t, ...patch, updatedAt: Date.now() };
        if (patch.duration === undefined && patch.type) {
          merged.duration = resolveDuration(merged);
        }
        return merged;
      };
      return {
        visible: prev.visible.map(applyPatch),
        queue: prev.queue.map(applyPatch),
      };
    });
  }, []);

  const api = useRef(null);
  api.current = {
    show,
    update,
    dismiss,
    clear,
    success: (input, opts) => show(normalizeInput('success', input, opts)),
    error: (input, opts) => show(normalizeInput('error', input, opts)),
    warning: (input, opts) => show(normalizeInput('warning', input, opts)),
    info: (input, opts) => show(normalizeInput('info', input, opts)),
    loading: (input, opts) => show(normalizeInput('loading', input, opts)),
    promise: async (promiseOrFn, msgs = {}) => {
      const id = show({
        type: 'loading',
        title: msgs.loadingTitle || '',
        message: msgs.loading || 'Working...',
        duration: 0,
      });
      try {
        const result = await (typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn);
        const successMsg =
          typeof msgs.success === 'function' ? msgs.success(result) : msgs.success || 'Done';
        update(id, { type: 'success', message: successMsg, duration: DEFAULT_DURATIONS.success });
        return result;
      } catch (err) {
        const errMsg =
          typeof msgs.error === 'function'
            ? msgs.error(err)
            : msgs.error || err?.message || 'Something went wrong';
        update(id, { type: 'error', message: errMsg, duration: DEFAULT_DURATIONS.error });
        throw err;
      }
    },
  };

  useEffect(() => {
    externalToastApi = api.current;
    return () => {
      externalToastApi = null;
    };
  }, []);

  return (
    <ToastContext.Provider value={api.current}>
      {children}
      {/* Responsive Top-Right Toast Viewport */}
      <div
        aria-label="Notifications"
        className="fixed top-3 right-3 sm:top-4 sm:right-4 z-[100] flex flex-col items-end gap-2.5 w-full max-w-[min(24rem,calc(100vw-1.5rem))] pointer-events-none"
      >
        {state.visible.map((item) => (
          <ToastItem key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export const toast = {
  show: (config) => externalToastApi?.show(config),
  success: (input, opts) => externalToastApi?.success(input, opts),
  error: (input, opts) => externalToastApi?.error(input, opts),
  warning: (input, opts) => externalToastApi?.warning(input, opts),
  info: (input, opts) => externalToastApi?.info(input, opts),
  loading: (input, opts) => externalToastApi?.loading(input, opts),
  update: (id, patch) => externalToastApi?.update(id, patch),
  dismiss: (id) => externalToastApi?.dismiss(id),
  clear: () => externalToastApi?.clear(),
  promise: (p, msgs) => externalToastApi?.promise(p, msgs),
};
