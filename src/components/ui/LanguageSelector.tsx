'use client';

import { useState } from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { Language } from '@/types';
import { useLanguageContext } from '@/components/Providers';
import { t } from '@/lib/translations';

const languages: { code: Language; label: string; native: string }[] = [
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
];

export function LanguageSelector({ className = '', variant = 'default' }: { className?: string; variant?: 'default' | 'compact' }) {
  const { language, setLanguage } = useLanguageContext();
  const [isOpen, setIsOpen] = useState(false);

  const currentLang = languages.find(l => l.code === language) || languages[0];

  if (variant === 'compact') {
    return (
      <select
        value={language}
        onChange={e => setLanguage(e.target.value as Language)}
        className={`input-field appearance-none pr-10 bg-transparent ${className}`}
        aria-label={t('nav.language', language)}
      >
        {languages.map(l => (
          <option key={l.code} value={l.code}>{l.native}</option>
        ))}
      </select>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all duration-200 bg-white dark:bg-surface-elevated"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={t('nav.language', language)}
      >
        <Globe size={18} className="text-text-secondary" />
        <span className="font-medium text-sm">{currentLang.native}</span>
        <ChevronDown size={16} className={`text-text-secondary transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full mt-2 z-50 w-48 bg-white dark:bg-surface-elevated rounded-xl border shadow-xl overflow-hidden animate-scale-in">
            {languages.map(lang => (
              <button
                key={lang.code}
                onClick={() => { setLanguage(lang.code); setIsOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${language === lang.code ? 'bg-primary/5' : 'hover:bg-surface-muted'}`}
              >
                <span className="font-medium text-sm">{lang.native}</span>
                <span className="text-xs text-text-muted ml-auto">{lang.label}</span>
                {language === lang.code && <Check size={16} className="text-primary ml-auto" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}