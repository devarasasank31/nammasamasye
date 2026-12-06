'use client';

import { useLayoutEffect, useState, createContext, useContext, ReactNode } from 'react';
import { Language } from '@/types';
import { getStoredLanguage, setStoredLanguage, LANGUAGE_EVENT } from '@/services/session';

type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
}

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
}

const defaultThemeContext: ThemeContextType = {
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
};

const defaultLanguageContext: LanguageContextType = {
  language: 'en',
  setLanguage: () => {},
};

const ThemeContext = createContext<ThemeContextType>(defaultThemeContext);
const LanguageContext = createContext<LanguageContextType>(defaultLanguageContext);

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  const saved = localStorage.getItem('ns_theme') as ThemeMode | null;
  return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
}

function getInitialResolvedTheme(theme: ThemeMode): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  return theme === 'system' ? (media.matches ? 'dark' : 'light') : (theme === 'dark' ? 'dark' : 'light');
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => getInitialTheme());
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() => getInitialResolvedTheme(getInitialTheme()));
  const [mounted, setMounted] = useState(false);

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const current = localStorage.getItem('ns_theme') as ThemeMode | null;
      const pref: ThemeMode = current === 'light' || current === 'dark' || current === 'system' ? current : 'system';
      setThemeState(pref);
      const isDark = pref === 'system' ? media.matches : pref === 'dark';
      setResolvedTheme(isDark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, []);

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    localStorage.setItem('ns_theme', newTheme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const isDark = newTheme === 'system' ? media.matches : newTheme === 'dark';
    setResolvedTheme(isDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', isDark);
  };

  // During SSR and initial hydration, use default values to avoid hydration mismatch
  const serverSafeTheme = mounted ? theme : 'system';
  const serverSafeResolvedTheme = mounted ? resolvedTheme : 'light';

  return (
    <ThemeContext.Provider value={{ theme: serverSafeTheme, resolvedTheme: serverSafeResolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  return getStoredLanguage();
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => getInitialLanguage());
  const [mounted, setMounted] = useState(false);

  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    const sync = () => setLanguageState(getStoredLanguage());
    window.addEventListener(LANGUAGE_EVENT, sync);
    window.addEventListener('storage', (e: StorageEvent) => {
      if (e.key === 'ns_language') sync();
    });
    return () => {
      window.removeEventListener(LANGUAGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setLanguage = (lang: Language) => {
    setStoredLanguage(lang);
    setLanguageState(lang);
    document.documentElement.classList.remove('lang-kn', 'lang-en', 'lang-hi', 'lang-te');
    document.documentElement.classList.add('lang-' + lang);
    window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: lang }));
  };

  // During SSR and initial hydration, use default values to avoid hydration mismatch
  const serverSafeLanguage = mounted ? language : 'en';

  return (
    <LanguageContext.Provider value={{ language: serverSafeLanguage, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useLanguageContext() {
  return useContext(LanguageContext);
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}