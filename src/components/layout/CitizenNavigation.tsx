'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Home, FileText, MapPin, Shield, Globe, Check } from 'lucide-react';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { Button } from '@/components/ui/Buttons';
import { t } from '@/lib/translations';
import { useLanguageContext } from '@/components/Providers';
import { Language } from '@/types';

const navItems = [
  { href: '/', labelKey: 'nav.home', icon: Home },
  { href: '/feed', labelKey: 'nav.feed', icon: MapPin },
  { href: '/track', labelKey: 'nav.track', icon: FileText },
  { href: '/community', labelKey: 'nav.community', icon: Shield },
  { href: '/resources', labelKey: 'nav.resources', icon: Shield },
  { href: '/safety', labelKey: 'nav.safety', icon: Shield },
];

export function CitizenNavigation() {
  const pathname = usePathname();
  const { language, setLanguage } = useLanguageContext();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showLangModal, setShowLangModal] = useState(false);

  return (
    <header className="sticky top-0 z-50 glass border-b border-border">
      <div className="max-w-7xl mx-auto px-4 h-16">
        <div className="flex items-center justify-between h-full">
          <Link href="/" className="flex items-center gap-2" aria-label="Namma Samasye Home">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center font-bold text-white text-sm">NS</div>
            <span className="font-semibold text-lg text-text-primary hidden sm:block">Namma Samasye</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {navItems.map(item => (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                  pathname === item.href
                    ? 'bg-primary text-white shadow-md'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-muted'
                }`}
              >
                <item.icon size={18} />
                <span>{t(item.labelKey, language)}</span>
              </Link>
            ))}
          </nav>

          {/* Desktop Action Buttons */}
          <div className="hidden md:flex items-center gap-2">
            <Link
              href="/report"
              className="btn-primary px-5 py-2 text-sm"
            >
              <FileText className="w-4 h-4" />
              <span>{t('nav.report', language)}</span>
            </Link>
          </div>

          {/* Desktop Language & Theme */}
          <div className="hidden md:flex items-center gap-3">
            <LanguageSelector variant="compact" />
            <ThemeToggle variant="compact" />
          </div>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden p-2 rounded-xl text-text-secondary hover:text-text-primary hover:bg-surface-muted transition"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            aria-label="Open menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div id="mobile-menu" className="md:hidden animate-slide-in-right border-t border-border bg-surface">
          <div className="px-4 py-4 space-y-2">
            {navItems.map(item => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-base font-medium transition ${
                  pathname === item.href
                    ? 'bg-primary text-white'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-muted'
                }`}
              >
                <item.icon size={20} />
                <span>{t(item.labelKey, language)}</span>
              </Link>
            ))}
            <Link
              href="/report"
              onClick={() => setMobileMenuOpen(false)}
              className="btn-primary w-full justify-center"
            >
              <FileText className="w-4 h-4" />
              <span>{t('nav.report', language)}</span>
            </Link>
            <div className="pt-2 border-t border-border flex items-center gap-3">
              <LanguageSelector />
              <ThemeToggle />
            </div>
            <Button variant="primary" fullWidth className="mt-2" onClick={() => setShowLangModal(true)}>
              <Globe className="w-4 h-4" />
              {t('nav.language', language)}
            </Button>
          </div>
        </div>
      )}

      {/* Language Modal */}
      {showLangModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowLangModal(false)} role="dialog" aria-modal="true" aria-labelledby="lang-modal-title">
          <div className="bg-surface rounded-2xl p-6 w-full max-w-sm mx-4 shadow-xl animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 id="lang-modal-title" className="font-semibold text-lg">{t('nav.language', language)}</h2>
              <button onClick={() => setShowLangModal(false)} className="p-1 rounded-lg hover:bg-surface-muted transition" aria-label="Close">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-2">
              {[
                { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
                { code: 'en', label: 'English', native: 'English' },
                { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
                { code: 'te', label: 'Telugu', native: 'తెలుగు' },
              ].map(lang => (
                <button
                  key={lang.code}
                  onClick={() => { language === lang.code ? null : (setLanguage(lang.code as Language), setShowLangModal(false)); }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-colors ${
                    language === lang.code ? 'bg-primary/10 text-primary' : 'hover:bg-surface-muted'
                  }`}
                >
                  <span className="font-medium">{lang.native}</span>
                  <span className="text-sm text-text-muted ml-auto">{lang.label}</span>
                  {language === lang.code && <Check size={20} className="text-primary ml-auto" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}