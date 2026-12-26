import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';

const ThemeContext = createContext();

const THEME_STORAGE_KEY = 'talmo-theme';

function getSystemTheme() {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {}
  return null;
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => getSavedTheme() ?? getSystemTheme());

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
  }, [theme]);

  // Follow device theme changes unless user has manually overridden it
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      if (!getSavedTheme()) {
        setThemeState(e.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const setTheme = useCallback((next) => {
    const resolved = next === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch {}
    setThemeState(resolved);
  }, []);

  const toggleTheme = useCallback((event) => {
    const applyNextTheme = (prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {}
      const root = document.documentElement;
      if (next === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
      } else {
        root.classList.remove('dark');
        root.classList.add('light');
      }
      return next;
    };

    if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') {
      setThemeState(applyNextTheme);
      return;
    }

    const rect = event?.currentTarget?.getBoundingClientRect?.();
    const viewportWidth = Math.max(window.innerWidth, document.documentElement.clientWidth || 0);
    const viewportHeight = Math.max(
      window.innerHeight,
      document.documentElement.clientHeight || 0,
      window.visualViewport?.height || 0
    );
    const x = rect ? rect.left + rect.width / 2 : viewportWidth - 40;
    const y = rect ? rect.top + rect.height / 2 : 32;
    const endRadius =
      Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y)) + 8;

    const transition = document.startViewTransition(() => {
      flushSync(() => {
        setThemeState(applyNextTheme);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 1600,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark: theme === 'dark' }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
