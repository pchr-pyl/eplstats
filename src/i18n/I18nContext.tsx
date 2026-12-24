'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import thDict from './th.json';
import enDict from './en.json';

export type Lang = 'th' | 'en';

type I18nValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

const LANG_KEY = 'mu-lang';

function getValue(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // Always start with 'en' so SSR and initial client hydration match exactly.
  const [lang, setLangState] = useState<Lang>('en');
  const hydratedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'th' || saved === 'en') {
        document.documentElement.lang = saved;
        queueMicrotask(() => setLangState(saved));
      } else {
        document.documentElement.lang = 'en';
      }
    } catch {
      document.documentElement.lang = 'en';
    }
    hydratedRef.current = true;
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    if (hydratedRef.current && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // storage unavailable
      }
    }
  }, []);

  const t = useCallback(
    (key: string) => {
      const active = lang === 'th' ? thDict : enDict;
      const fallback = lang === 'th' ? enDict : thDict;
      let value = getValue(active, key);
      if (typeof value !== 'string') {
        value = getValue(fallback, key);
      }
      return typeof value === 'string' ? value : key;
    },
    [lang],
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
    }),
    [lang, setLang, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
