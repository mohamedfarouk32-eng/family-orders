export type AppLanguage = 'ar' | 'en' | 'fr' | 'tr';

export interface LanguageOption {
  code: AppLanguage;
  nativeLabel: string;
  shortLabel: string;
  flag: string;
  dir: 'rtl' | 'ltr';
  intlLocale: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'ar', nativeLabel: 'العربية', shortLabel: 'AR', flag: '🇸🇦', dir: 'rtl', intlLocale: 'ar-SA' },
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN', flag: '🇺🇸', dir: 'ltr', intlLocale: 'en-US' },
  { code: 'fr', nativeLabel: 'Français', shortLabel: 'FR', flag: '🇫🇷', dir: 'ltr', intlLocale: 'fr-FR' },
  { code: 'tr', nativeLabel: 'Türkçe', shortLabel: 'TR', flag: '🇹🇷', dir: 'ltr', intlLocale: 'tr-TR' },
];

export interface CurrencyOption {
  code: string;
  iso: string;
  flag: string;
  labels: Record<AppLanguage, string>;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  {
    code: 'ر.س',
    iso: 'SAR',
    flag: '🇸🇦',
    labels: {
      ar: 'ريال سعودي (ر.س)',
      en: 'Saudi Riyal (SAR)',
      fr: 'Riyal saoudien (SAR)',
      tr: 'Suudi Riyali (SAR)',
    },
  },
  {
    code: 'د.إ',
    iso: 'AED',
    flag: '🇦🇪',
    labels: {
      ar: 'درهم إماراتي (د.إ)',
      en: 'UAE Dirham (AED)',
      fr: 'Dirham des EAU (AED)',
      tr: 'BAE Dirhemi (AED)',
    },
  },
  {
    code: 'ج.م',
    iso: 'EGP',
    flag: '🇪🇬',
    labels: {
      ar: 'جنيه مصري (ج.م)',
      en: 'Egyptian Pound (EGP)',
      fr: 'Livre égyptienne (EGP)',
      tr: 'Mısır Lirası (EGP)',
    },
  },
  {
    code: 'د.ك',
    iso: 'KWD',
    flag: '🇰🇼',
    labels: {
      ar: 'دينار كويتي (د.ك)',
      en: 'Kuwaiti Dinar (KWD)',
      fr: 'Dinar koweïtien (KWD)',
      tr: 'Kuveyt Dinarı (KWD)',
    },
  },
  {
    code: 'ر.ق',
    iso: 'QAR',
    flag: '🇶🇦',
    labels: {
      ar: 'ريال قطري (ر.ق)',
      en: 'Qatari Riyal (QAR)',
      fr: 'Riyal qatari (QAR)',
      tr: 'Katar Riyali (QAR)',
    },
  },
  {
    code: 'ر.ع',
    iso: 'OMR',
    flag: '🇴🇲',
    labels: {
      ar: 'ريال عماني (ر.ع)',
      en: 'Omani Rial (OMR)',
      fr: 'Rial omanais (OMR)',
      tr: 'Umman Riyali (OMR)',
    },
  },
  {
    code: 'د.ب',
    iso: 'BHD',
    flag: '🇧🇭',
    labels: {
      ar: 'دينار بحريني (د.ب)',
      en: 'Bahraini Dinar (BHD)',
      fr: 'Dinar bahreïni (BHD)',
      tr: 'Bahreyn Dinarı (BHD)',
    },
  },
  {
    code: 'د.أ',
    iso: 'JOD',
    flag: '🇯🇴',
    labels: {
      ar: 'دينار أردني (د.أ)',
      en: 'Jordanian Dinar (JOD)',
      fr: 'Dinar jordanien (JOD)',
      tr: 'Ürdün Dinarı (JOD)',
    },
  },
  {
    code: 'د.م',
    iso: 'MAD',
    flag: '🇲🇦',
    labels: {
      ar: 'درهم مغربي (د.م)',
      en: 'Moroccan Dirham (MAD)',
      fr: 'Dirham marocain (MAD)',
      tr: 'Fas Dirhemi (MAD)',
    },
  },
  {
    code: '₺',
    iso: 'TRY',
    flag: '🇹🇷',
    labels: {
      ar: 'ليرة تركية (₺)',
      en: 'Turkish Lira (TRY)',
      fr: 'Livre turque (TRY)',
      tr: 'Türk Lirası (₺)',
    },
  },
  {
    code: '$',
    iso: 'USD',
    flag: '🇺🇸',
    labels: {
      ar: 'دولار أمريكي ($)',
      en: 'US Dollar ($)',
      fr: 'Dollar américain ($)',
      tr: 'ABD Doları ($)',
    },
  },
  {
    code: '€',
    iso: 'EUR',
    flag: '🇪🇺',
    labels: {
      ar: 'يورو (€)',
      en: 'Euro (€)',
      fr: 'Euro (€)',
      tr: 'Euro (€)',
    },
  },
  {
    code: '£',
    iso: 'GBP',
    flag: '🇬🇧',
    labels: {
      ar: 'جنيه إسترليني (£)',
      en: 'British Pound (£)',
      fr: 'Livre sterling (£)',
      tr: 'İngiliz Sterlini (£)',
    },
  },
];

export const VALID_LANGUAGES: AppLanguage[] = ['ar', 'en', 'fr', 'tr'];

export function isValidLanguage(val: unknown): val is AppLanguage {
  return typeof val === 'string' && VALID_LANGUAGES.includes(val as AppLanguage);
}

export function getLanguageMeta(lang: AppLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((l) => l.code === lang) || LANGUAGE_OPTIONS[0];
}

export function getCurrencyLabel(code: string, lang: AppLanguage): string {
  const found = CURRENCY_OPTIONS.find((c) => c.code === code || c.iso === code);
  return found ? found.labels[lang] : code;
}

export function getCurrencySymbolForLang(code: string, lang: AppLanguage): string {
  if (lang === 'ar') return code;
  const found = CURRENCY_OPTIONS.find((c) => c.code === code || c.iso === code);
  if (!found) return code;
  if (found.code === '$' || found.code === '€' || found.code === '£' || found.code === '₺') {
    return found.code;
  }
  return found.iso;
}

export function getRoleLabel(role: string | undefined, lang: AppLanguage): string {
  const dict: Record<AppLanguage, Record<string, string>> = {
    ar: { husband: 'الزوج', wife: 'الزوجة', son: 'الابن', daughter: 'الابنة', default: 'فرد من العائلة' },
    en: { husband: 'Husband', wife: 'Wife', son: 'Son', daughter: 'Daughter', default: 'Family member' },
    fr: { husband: 'Mari', wife: 'Femme', son: 'Fils', daughter: 'Fille', default: 'Membre' },
    tr: { husband: 'Eş (Erkek)', wife: 'Eş (Kadın)', son: 'Oğul', daughter: 'Kız', default: 'Aile üyesi' },
  };
  const set = dict[lang] || dict.ar;
  return (role && set[role]) || set.default;
}

const CATEGORY_TRANSLATIONS: Record<string, Record<AppLanguage, string>> = {
  'بقالة ومواد غذائية': {
    ar: 'بقالة ومواد غذائية',
    en: 'Groceries & Pantry',
    fr: 'Épicerie',
    tr: 'Market & Gıda',
  },
  'خضار وفواكه': {
    ar: 'خضار وفواكه',
    en: 'Fruits & Veggies',
    fr: 'Fruits & Légumes',
    tr: 'Meyve & Sebze',
  },
  'لحوم ودواجن': {
    ar: 'لحوم ودواجن',
    en: 'Meat & Poultry',
    fr: 'Viande & Volaille',
    tr: 'Et & Tavuk',
  },
  'منظفات ومستلزمات': {
    ar: 'منظفات ومستلزمات',
    en: 'Cleaning & Home',
    fr: 'Nettoyage & Maison',
    tr: 'Temizlik & Ev',
  },
  'مخبوزات وحلويات': {
    ar: 'مخبوزات وحلويات',
    en: 'Bakery & Sweets',
    fr: 'Boulangerie',
    tr: 'Fırın & Tatlı',
  },
  'صيدلية وعناية': {
    ar: 'صيدلية وعناية',
    en: 'Pharmacy & Care',
    fr: 'Pharmacie & Soins',
    tr: 'Eczane & Bakım',
  },
  'ادخار': {
    ar: 'ادخار',
    en: 'Savings',
    fr: 'Épargne',
    tr: 'Birikim',
  },
  'استثمار': {
    ar: 'استثمار',
    en: 'Investment',
    fr: 'Investissement',
    tr: 'Yatırım',
  },
  'مصروفات ثابتة': {
    ar: 'مصروفات ثابتة',
    en: 'Fixed Expenses',
    fr: 'Dépenses fixes',
    tr: 'Sabit Giderler',
  },
  'أخرى': {
    ar: 'أخرى',
    en: 'Other',
    fr: 'Autre',
    tr: 'Diğer',
  },
};

export function translateCategory(cat: string, lang: AppLanguage): string {
  const found = CATEGORY_TRANSLATIONS[cat];
  return found ? found[lang] : cat;
}
