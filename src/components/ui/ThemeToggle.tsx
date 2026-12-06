'use client';

import { useState } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '@/components/Providers';
import { Language } from '@/types';
import { t } from '@/lib/translations';
import { useLanguageContext } from '@/components/Providers';

type ThemeMode = 'light' | 'dark' | 'system';

const themeOptions: { value: ThemeMode; label: Record<Language, string>; icon: React.ReactNode }[] = [
  { value: 'system', label: { en: 'System', kn: 'ವ್ಯವಸ್ಥೆ', hi: 'सिस्टम', te: 'వ్యవస్థ' }, icon: <Monitor size={18} /> },
  { value: 'light', label: { en: 'Light', kn: 'ಬೆಳಕು', hi: 'लाइट', te: 'లైట్' }, icon: <Sun size={18} /> },
  { value: 'dark', label: { en: 'Dark', kn: 'ಅಂಧಕಾರ', hi: 'डार्क', te: 'డార్క్' }, icon: <Moon size={18} /> },
];

export function ThemeToggle({ className = '', variant = 'default' }: { className?: string; variant?: 'default' | 'compact' }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { language } = useLanguageContext();
  const [isOpen, setIsOpen] = useState(false);

  const currentOption = themeOptions.find(o => o.value === theme) || themeOptions[0];

  if (variant === 'compact') {
    return (
      <button
        onClick={() => setTheme(theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark')}
        className={`p-2.5 rounded-xl border transition-all duration-200 bg-white dark:bg-surface-elevated ${className}`}
        aria-label={`Theme: ${theme}, click to change`}
      >
        {resolvedTheme === 'dark' ? <Moon size={20} className="text-text-primary" /> : <Sun size={20} className="text-text-primary" />}
      </button>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all duration-200 bg-white dark:bg-surface-elevated"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={`Current theme: ${currentOption.label[language] || currentOption.label.en}`}
      >
        {currentOption.icon}
        <span className="font-medium text-sm">{currentOption.label[language] || currentOption.label.en}</span>
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-2 z-50 w-40 bg-white dark:bg-surface-elevated rounded-xl border shadow-xl overflow-hidden animate-scale-in">
            {themeOptions.map(option => (
              <button
                key={option.value}
                onClick={() => { setTheme(option.value); setIsOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${theme === option.value ? 'bg-primary/5' : 'hover:bg-surface-muted'}`}
              >
                <span className="text-text-secondary">{option.icon}</span>
                <span className="font-medium text-sm">{option.label[language] || option.label.en}</span>
                {theme === option.value && (
                  <svg className="w-5 h-5 text-primary ml-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}