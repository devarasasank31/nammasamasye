'use client';

import { useLayoutEffect, useState, useRef, createContext, useContext, ReactNode, useCallback } from 'react';
import { Language } from '@/types';
import { getStoredLanguage, setStoredLanguage } from '@/services/session';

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

const ThemeContext = createContext<ThemeContextType>({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
});

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
});

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  const saved = localStorage.getItem('ns_theme');
  return (saved === 'light' || saved === 'dark' || saved === 'system') ? (saved as ThemeMode) : 'system';
}

function getInitialResolvedTheme(theme: ThemeMode): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  return theme === 'system' ? (media.matches ? 'dark' : 'light') : (theme === 'dark' ? 'dark' : 'light');
}

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  return getStoredLanguage();
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const initialTheme = getInitialTheme();
  const initialResolved = getInitialResolvedTheme(initialTheme);
  const [themeState, setThemeState] = useState({ theme: initialTheme, resolvedTheme: initialResolved });

  useLayoutEffect(() => {
    const saved = localStorage.getItem('ns_theme');
    const pref = (saved === 'light' || saved === 'dark' || saved === 'system') ? saved : 'system';
    const isDark = document.documentElement.classList.contains('dark');

    setThemeState({ theme: pref, resolvedTheme: isDark ? 'dark' : 'light' });

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const current = localStorage.getItem('ns_theme');
      const pref = (current === 'light' || current === 'dark' || current === 'system') ? current : 'system';
      const isDark = pref === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : pref === 'dark';
      setThemeState({ theme: pref, resolvedTheme: isDark ? 'dark' : 'light' });
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();
    mediaQuery.addEventListener('change', apply);
    return () => mediaQuery.removeEventListener('change', apply);
  }, []);

  const setTheme = (newTheme: ThemeMode) => {
    localStorage.setItem('ns_theme', newTheme);
    const isDark = newTheme === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : newTheme === 'dark';
    setThemeState({ theme: newTheme, resolvedTheme: isDark ? 'dark' : 'light' });
    document.documentElement.classList.toggle('dark', isDark);
  };

  return (
    <ThemeContext.Provider value={{ theme: themeState.theme, resolvedTheme: themeState.resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState(() => {
    if (typeof window === 'undefined') return 'en';
    return getStoredLanguage();
  });

  useLayoutEffect(() => {
    const sync = () => setLanguageState(getStoredLanguage());
    window.addEventListener('language-change', sync);
    window.addEventListener('storage', (e: StorageEvent) => {
      if (e.key === 'ns_language') setLanguageState(getStoredLanguage());
    });
    return () => {
      window.removeEventListener('language-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setLanguage = (lang: Language) => {
    setStoredLanguage(lang);
    setLanguageState(lang);
    document.documentElement.classList.remove('lang-kn', 'lang-en', 'lang-hi', 'lang-te');
    document.documentElement.classList.add('lang-' + lang);
    window.dispatchEvent(new CustomEvent('language-change', { detail: lang }));
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTheme() { return useContext(ThemeContext); }
export function useLanguageContext() { return useContext(LanguageContext); }

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        {children}
      </LanguageProvider>
    </ThemeProvider>
  );
}