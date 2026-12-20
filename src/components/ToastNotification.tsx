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
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border backdrop-blur-2xl transition-all duration-300 text-right bg-white/95 text-[#0F172A] shadow-[0_14px_34px_-8px_rgba(24,46,88,0.20)] ${
              isPurchase
                ? 'border-emerald-200'
                : isAdded
                ? 'border-[#4B89F5]/40'
                : 'border-slate-200'
            }`}
            dir="rtl"
          >
            <div
              className={`p-2 rounded-xl shrink-0 ${
                isPurchase
                  ? 'bg-emerald-50 text-emerald-600'
                  : isAdded
                  ? 'bg-[#EAF2FF] text-[#2D6BE0]'
                  : 'bg-slate-100 text-slate-600'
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
                    ? 'text-emerald-700'
                    : isAdded
                    ? 'text-[#1D4ED8]'
                    : 'text-[#0F172A]'
                }`}
              >
                {t.title}
              </p>
              <p className="text-xs text-[#475569] mt-0.5 break-words font-medium">{t.description}</p>
            </div>

            <button
              id={`dismiss-${t.id}`}
              onClick={() => onDismiss(t.id)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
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
