import React from 'react';
import { UserProfile, HouseholdData } from '../types';
import {
  Share2,
} from 'lucide-react';
import { AppLogo } from './AppLogo';
import {
  openWhatsAppOrShare,
} from '../utils/shareAndClipboard';
import { useI18n } from '../i18n/LanguageContext';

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
  onOpenSettings,
}) => {
  const { dir, t, roleLabel } = useI18n();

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

            {/* Profile Button (Opens Account Settings Modal) */}
            <button
              id="header-user-profile-btn"
              type="button"
              onClick={onOpenSettings}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden bg-white hover:bg-[#FAF7F2] border-2 border-[#E5DDD0] shadow-[0_4px_14px_-4px_rgba(45,52,42,0.12)] flex items-center justify-center transition cursor-pointer shrink-0"
              title={t('header.accountSettings')}
              aria-label={t('header.accountSettings')}
            >
              {currentUser.avatar ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-base sm:text-lg">{getRoleEmoji(currentUser.role)}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
