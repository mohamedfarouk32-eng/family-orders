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
      className="sticky top-0 z-40 bg-[#F4F7FC]/82 backdrop-blur-2xl border-b border-white/80 shadow-[0_6px_24px_-12px_rgba(30,58,108,0.16)] text-[#0F172A]"
      dir={dir}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-3">
          {/* Logo & Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <AppLogo size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A] truncate">
                  {household?.title || "Family Order's"}
                </h1>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isConnected
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                      : 'bg-amber-400 animate-pulse'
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
                className="btn-rim-circle flex items-center justify-center w-9 h-9 rounded-full text-[#16A34A] hover:text-[#15803D] cursor-pointer"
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
                className="flex items-center gap-1.5 sm:gap-2 bg-white/88 hover:bg-white px-2.5 sm:px-3 py-1.5 rounded-full border border-white shadow-[0_4px_14px_-4px_rgba(30,58,108,0.14)] text-xs transition text-[#0F172A] cursor-pointer min-h-[36px]"
                title={t('header.accountSettings')}
                aria-expanded={isMenuOpen}
              >
                <span className="text-sm sm:text-base">{getRoleEmoji(currentUser.role)}</span>
                <span className="font-bold text-xs text-[#0F172A] max-w-[90px] sm:max-w-[130px] truncate">
                  {currentUser.name}
                </span>
                <span className="text-[10px] text-[#64748B] font-medium hidden xs:inline">
                  {roleLabel(currentUser.role)}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#4B89F5] transition-transform duration-200 ${isMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMenuOpen && (
                <div
                  className={`absolute mt-2 w-64 rounded-3xl bg-white/96 backdrop-blur-2xl border border-white shadow-[0_20px_50px_-12px_rgba(24,46,88,0.24)] p-2 z-50 animate-fadeIn ${
                    isRTL ? 'left-0 text-right' : 'right-0 text-left'
                  }`}
                >
                  {household && (
                    <button
                      type="button"
                      onClick={() => {
                        handleCopyCode();
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl bg-[#F4F7FC] hover:bg-[#EAF2FF] border border-slate-200/60 transition text-xs mb-1.5 cursor-pointer"
                      title={t('common.copy')}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#64748B] text-[11px]">{t('header.inviteCode')}</span>
                        <span className="font-mono font-black text-[#2D6BE0] tracking-wide">{household.inviteCode}</span>
                      </div>
                      {copied ? (
                        <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                          <Check className="w-3 h-3" /> {t('header.done')}
                        </span>
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#64748B]" />
                      )}
                    </button>
                  )}

                  {/* Quick Language Selector inside Header Menu */}
                  <div className="p-1.5 mb-1 rounded-2xl bg-[#F4F7FC] border border-slate-200/50 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#4B89F5] mx-1 shrink-0" />
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLang(opt.code)}
                        className={`flex-1 py-1 rounded-xl text-[10px] font-black transition cursor-pointer ${
                          lang === opt.code
                            ? 'bg-gradient-to-r from-[#6EA4FC] to-[#3B78F0] text-white shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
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
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-[#F4F7FC] text-[#0F172A] transition text-xs font-bold cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#4B89F5]" />
                    <span>{t('header.accountSettings')}</span>
                  </button>

                  {onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-[#F4F7FC] text-[#334155] transition text-xs font-bold cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#2D6BE0]" />
                      <span>{t('header.adminPanel')}</span>
                    </button>
                  )}

                  <div className="h-px bg-slate-100 my-1.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl hover:bg-rose-50 text-rose-600 transition text-xs font-bold cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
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
