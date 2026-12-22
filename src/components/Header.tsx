import React, { useState, useRef, useEffect } from 'react';
import { UserProfile, HouseholdData } from '../types';
import {
  Copy,
  Check,
  LogOut,
  Settings,
  ShieldCheck,
  Share2,
  ChevronDown,
  Globe,
} from 'lucide-react';
import { AppLogo } from './AppLogo';
import {
  copyToClipboard,
  openWhatsAppOrShare,
} from '../utils/shareAndClipboard';
import { useI18n } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS } from '../i18n/config';

interface HeaderProps {
  household: HouseholdData | null;
  currentUser: UserProfile;
  isConnected: boolean;
  onLogout: () => void;
  onOpenSettings: () => void;
  onOpenAdmin?: () => void;
  activeTab?: string;
}

export const Header: React.FC<HeaderProps> = ({
  household,
  currentUser,
  isConnected,
  onLogout,
  onOpenSettings,
  onOpenAdmin,
}) => {
  const { lang, setLang, dir, isRTL, t, roleLabel } = useI18n();
  const [copied, setCopied] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCopyCode = async () => {
    if (!household) return;
    await copyToClipboard(household.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsAppShare = async () => {
    if (!household) return;
    await openWhatsAppOrShare(household.inviteCode, household.title);
  };

  const getRoleEmoji = (role: string) => {
    switch (role) {
      case 'husband': return '👨';
      case 'wife': return '👩';
      case 'son': return '👦';
      case 'daughter': return '👧';
      default: return '👤';
    }
  };

  return (
    <header
      className="sticky top-0 z-40 bg-[#F6F2EB]/90 backdrop-blur-2xl border-b border-[#E5DDD0]/80 shadow-[0_6px_22px_-12px_rgba(45,52,42,0.12)] text-[#232824]"
      dir={dir}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-3">
          {/* Logo & Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <AppLogo size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-[#232824] truncate">
                  {household?.title || "Family Orders"}
                </h1>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isConnected
                      ? 'bg-[#5D7A68] shadow-[0_0_8px_rgba(93,122,104,0.55)]'
                      : 'bg-[#D1835A] animate-pulse'
                  }`}
                  title={isConnected ? t('common.connectedTitle') : t('common.connectingTitle')}
                />
              </div>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {household && (
              <button
                id="header-whatsapp-share-btn"
                type="button"
                onClick={handleWhatsAppShare}
                className="btn-rim-circle flex items-center justify-center w-9 h-9 rounded-full text-[#5D7A68] hover:text-[#3E5447] cursor-pointer"
                title={t('header.shareWhatsApp')}
                aria-label={t('header.shareWhatsApp')}
              >
                <Share2 className="w-4 h-4" />
              </button>
            )}

            {/* Profile & Settings Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                id="header-user-menu-btn"
                type="button"
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="flex items-center gap-1.5 sm:gap-2 bg-white/95 hover:bg-white px-2.5 sm:px-3 py-1.5 rounded-full border border-[#E5DDD0] shadow-[0_4px_14px_-4px_rgba(45,52,42,0.10)] text-xs transition text-[#232824] cursor-pointer min-h-[36px]"
                title={t('header.accountSettings')}
                aria-expanded={isMenuOpen}
              >
                <span className="text-sm sm:text-base">{getRoleEmoji(currentUser.role)}</span>
                <span className="font-bold text-xs text-[#232824] max-w-[90px] sm:max-w-[130px] truncate">
                  {currentUser.name}
                </span>
                <span className="text-[10px] text-[#767E76] font-medium hidden xs:inline">
                  {roleLabel(currentUser.role)}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#5D7A68] transition-transform duration-200 ${isMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMenuOpen && (
                <div
                  className={`absolute mt-2 w-64 rounded-3xl bg-white/98 backdrop-blur-2xl border border-[#E5DDD0] shadow-[0_20px_48px_-12px_rgba(35,40,36,0.18)] p-2 z-50 animate-fadeIn ${
                    isRTL ? 'left-0 text-right' : 'right-0 text-left'
                  }`}
                >
                  {household && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCopyCode();
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-[#F6F2EB] hover:bg-[#E7EFE9] border border-[#E5DDD0] transition text-xs mb-1.5 cursor-pointer"
                      title={t('common.copy')}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#767E76] text-[11px]">{t('header.inviteCode')}</span>
                        <span className="font-mono font-black text-[#465E4F] tracking-wide">{household.inviteCode}</span>
                      </div>
                      {copied ? (
                        <span className="text-[10px] text-[#4B7A58] font-bold flex items-center gap-0.5">
                          <Check className="w-3 h-3" /> {t('header.done')}
                        </span>
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#767E76]" />
                      )}
                    </button>
                  )}

                  {/* Quick Language Selector inside Header Menu */}
                  <div className="p-1.5 mb-1 rounded-2xl bg-[#F6F2EB] border border-[#E5DDD0] flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#5D7A68] mx-1 shrink-0" />
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLang(opt.code)}
                        className={`flex-1 py-1 rounded-xl text-[10px] font-black transition cursor-pointer ${
                          lang === opt.code
                            ? 'bg-[#5D7A68] text-white shadow-xs'
                            : 'text-[#565E57] hover:text-[#232824]'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-[#F6F2EB] text-[#232824] transition text-xs font-bold cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#5D7A68]" />
                    <span>{t('header.accountSettings')}</span>
                  </button>

                  {onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-[#F6F2EB] text-[#565E57] transition text-xs font-bold cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#D1835A]" />
                      <span>{t('header.adminPanel')}</span>
                    </button>
                  )}

                  <div className="h-px bg-[#EFE9DF] my-1.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-[#FBECE9] text-[#C2564A] transition text-xs font-bold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-[#C2564A]" />
                    <span>{t('header.logout')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
