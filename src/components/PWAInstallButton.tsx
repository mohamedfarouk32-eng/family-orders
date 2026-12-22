import React, { useState } from 'react';
import { AppLogo } from './AppLogo';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Download, Share, PlusSquare, Check, X, Sparkles } from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'banner' | 'pill';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact', className = '' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  if (isInstalled && !justInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const success = await install();
      if (success) {
        setJustInstalled(true);
        setTimeout(() => setJustInstalled(false), 3000);
      }
    } else {
      setShowIOSGuide(true);
    }
  };

  if (justInstalled) {
    return (
      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-black shadow-xs">
        <Check className="w-3.5 h-3.5 text-[#4B7A58]" />
        <span>تم تثبيت التطبيق بنجاح!</span>
      </div>
    );
  }

  const renderGuideModal = (id: string) => (
    <div
      id={id}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#232824]/40 backdrop-blur-md"
      dir="rtl"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white/97 border border-[#E5DDD0] p-5 shadow-[0_24px_60px_-12px_rgba(45,52,42,0.26)] text-right text-[#232824]">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-[#E5DDD0]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D1835A]" />
            <h3 className="text-sm font-black text-[#232824]">تثبيت التطبيق على جهازك</h3>
          </div>
          <button
            onClick={() => setShowIOSGuide(false)}
            className="p-1.5 rounded-full hover:bg-[#EFE9DF] text-[#767E76] hover:text-[#232824] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] my-2">
          <AppLogo size="lg" />
          <div>
            <span className="text-xs font-black text-[#465E4F] block">Family Orders</span>
            <span className="text-[11px] text-[#767E76]">أيقونة الشاشة الرئيسية لجهازك</span>
          </div>
        </div>

        {isIOS ? (
          <div className="space-y-2.5 text-xs text-[#565E57] py-1">
            <p className="text-[#465E4F] font-black text-[13px]">
              لتثبيت التطبيق على آيفون أو آيباد (Safari):
            </p>
            <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0]">
              <div className="p-1.5 rounded-xl bg-white text-[#5D7A68] shrink-0 mt-0.5 shadow-xs">
                <Share className="w-4 h-4" />
              </div>
              <div>
                <strong className="text-[#232824] block font-black">1. اضغط زر المشاركة (Share)</strong>
                <span className="text-[#767E76]">في شريط أدوات سفاري أسفل الشاشة.</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0]">
              <div className="p-1.5 rounded-xl bg-white text-[#D1835A] shrink-0 mt-0.5 shadow-xs">
                <PlusSquare className="w-4 h-4" />
              </div>
              <div>
                <strong className="text-[#232824] block font-black">2. اختر &quot;إضافة إلى الشاشة الرئيسية&quot;</strong>
                <span className="text-[#767E76]">(Add to Home Screen) من القائمة.</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2]">
              <div className="p-1.5 rounded-xl bg-white text-[#4B7A58] shrink-0 mt-0.5 shadow-xs">
                <Check className="w-4 h-4" />
              </div>
              <div>
                <strong className="text-[#3E5447] block font-black">3. اضغط &quot;إضافة&quot; (Add)</strong>
                <span className="text-[#565E57]">سيظهر التطبيق كأيقونة مستقلة على شاشتك الرئيسية!</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-xs text-[#565E57] py-1">
            <p className="text-[#465E4F] font-black">
              لتثبيت التطبيق في متصفحك أو جهاز الأندرويد:
            </p>
            <p>1. اضغط على قائمة المتصفح (⋮).</p>
            <p>
              2. اختر <strong className="text-[#232824]">&quot;تثبيت التطبيق&quot; (Install App)</strong> أو <strong>&quot;إضافة إلى الشاشة الرئيسية&quot;</strong>.
            </p>
          </div>
        )}

        <button
          onClick={() => setShowIOSGuide(false)}
          className="mt-4 w-full py-2.5 rounded-2xl btn-primary-blue text-white font-black text-xs transition cursor-pointer"
        >
          فهمت ذلك
        </button>
      </div>
    </div>
  );

  if (variant === 'banner') {
    return (
      <>
        <div
          id="pwa-mobile-install-banner"
          className={`glass-ui-card rounded-3xl p-3.5 flex items-center justify-between gap-3 text-right ${className}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <AppLogo size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-[#232824] truncate">تثبيت التطبيق على الجوال</span>
                <span className="text-[10px] text-[#D1835A] font-bold">· PWA</span>
              </div>
              <p className="text-[11px] text-[#767E76] mt-0.5 truncate">
                تصفح أسرع وتجربة تطبيق أصلي على شاشتك
              </p>
            </div>
          </div>

          <button
            id="pwa-banner-install-btn"
            onClick={handleInstallClick}
            className="shrink-0 px-3.5 py-2 rounded-full btn-primary-blue text-white font-black text-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-white" />
            <span>تثبيت</span>
          </button>
        </div>

        {showIOSGuide && renderGuideModal('pwa-install-guide-modal')}
      </>
    );
  }

  return (
    <>
      <button
        id="pwa-header-install-btn"
        onClick={handleInstallClick}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-[#232824] font-black text-xs shadow-xs active:scale-95 transition border border-[#E5DDD0] cursor-pointer ${className}`}
        title="تثبيت التطبيق على الجوال"
        aria-label="تثبيت التطبيق"
      >
        <Download className="w-3.5 h-3.5 text-[#5D7A68]" />
        <span className="hidden sm:inline">تثبيت التطبيق</span>
        <span className="sm:hidden">تثبيت</span>
      </button>

      {showIOSGuide && renderGuideModal('pwa-install-guide-modal-compact')}
    </>
  );
};
