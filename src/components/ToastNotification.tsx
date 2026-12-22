import React from 'react';
import { ToastMessage } from '../hooks/useHouseholdRealtime';
import { CheckCircle, Bell, Info, X } from 'lucide-react';

interface ToastNotificationProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastNotification: React.FC<ToastNotificationProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 left-4 right-4 sm:right-auto sm:left-6 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full">
      {toasts.map((t) => {
        const isPurchase = t.type === 'purchased';
        const isAdded = t.type === 'added';

        return (
          <div
            key={t.id}
            id={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border backdrop-blur-2xl transition-all duration-300 text-right bg-white/96 text-[#232824] shadow-[0_14px_34px_-8px_rgba(45,52,42,0.18)] ${
              isPurchase
                ? 'border-[#CFE0D2]'
                : isAdded
                ? 'border-[#ECD5C5]'
                : 'border-[#E5DDD0]'
            }`}
            dir="rtl"
          >
            <div
              className={`p-2 rounded-xl shrink-0 ${
                isPurchase
                  ? 'bg-[#E7EFE9] text-[#4B7A58]'
                  : isAdded
                  ? 'bg-[#F7ECE4] text-[#D1835A]'
                  : 'bg-[#F6F2EB] text-[#565E57]'
              }`}
            >
              {isPurchase ? (
                <CheckCircle className="w-5 h-5" />
              ) : isAdded ? (
                <Bell className="w-5 h-5 animate-bounce" />
              ) : (
                <Info className="w-5 h-5" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p
                className={`text-sm font-black leading-tight ${
                  isPurchase
                    ? 'text-[#3E5447]'
                    : isAdded
                    ? 'text-[#B96D46]'
                    : 'text-[#232824]'
                }`}
              >
                {t.title}
              </p>
              <p className="text-xs text-[#565E57] mt-0.5 break-words font-medium">{t.description}</p>
            </div>

            <button
              id={`dismiss-${t.id}`}
              onClick={() => onDismiss(t.id)}
              className="p-1 rounded-lg hover:bg-[#EFE9DF] text-[#949C94] hover:text-[#232824] transition cursor-pointer"
              aria-label="إغلاق الإشعار"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
