'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type Theme = 'light' | 'dark';

type ThemeValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

const THEME_KEY = 'mu-theme';

function apply(theme: Theme) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Match SSR default ('light') on initial hydration; read the theme applied
  // by themeInitScript on mount without overwriting it back to 'light'.
  const [theme, setThemeState] = useState<Theme>('light');

  useEffect(() => {
    let initial: Theme = 'light';
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        initial = saved;
      } else {
        const attr = document.documentElement.dataset.theme;
        if (attr === 'dark' || attr === 'light') {
          initial = attr;
        } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
          initial = 'dark';
        }
      }
    } catch {
      const attr = document.documentElement.dataset.theme;
      if (attr === 'dark') initial = 'dark';
    }
    apply(initial);
    queueMicrotask(() => setThemeState(initial));
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    apply(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // storage unavailable
    }
  }, []);

  const toggle = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'light' ? 'dark' : 'light';
      apply(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // storage unavailable
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggle,
    }),
    [theme, setTheme, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
