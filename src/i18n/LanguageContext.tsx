import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  AppLanguage,
  isValidLanguage,
  getLanguageMeta,
  getRoleLabel,
  translateCategory,
  getCurrencySymbolForLang,
} from './config';
import { TRANSLATIONS } from './translations';

const STORAGE_KEY_LANG = 'family_orders_lang';

interface LanguageContextValue {
  lang: AppLanguage;
  dir: 'rtl' | 'ltr';
  isRTL: boolean;
  locale: string;
  setLang: (next: AppLanguage) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  roleLabel: (role?: string) => string;
  categoryLabel: (cat: string) => string;
  currencyDisplay: (code: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LANG);
      if (isValidLanguage(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'ar';
  });

  const meta = getLanguageMeta(lang);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LANG, lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir;
  }, [lang, meta.dir]);

  const setLang = useCallback((next: AppLanguage) => {
    if (isValidLanguage(next)) {
      setLangState(next);
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const raw = TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.ar[key] ?? key;
      if (!vars) return raw;
      return Object.entries(vars).reduce(
        (str, [k, v]) => str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
        raw
      );
    },
    [lang]
  );

  const roleLabel = useCallback((role?: string) => getRoleLabel(role, lang), [lang]);
  const categoryLabel = useCallback((cat: string) => translateCategory(cat, lang), [lang]);
  const currencyDisplay = useCallback(
    (code: string) => getCurrencySymbolForLang(code, lang),
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      dir: meta.dir,
      isRTL: meta.dir === 'rtl',
      locale: meta.intlLocale,
      setLang,
      t,
      roleLabel,
      categoryLabel,
      currencyDisplay,
    }),
    [lang, meta.dir, meta.intlLocale, setLang, t, roleLabel, categoryLabel, currencyDisplay]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useI18n must be used within LanguageProvider');
  }
  return ctx;
}
