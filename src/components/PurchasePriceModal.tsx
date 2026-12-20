import React, { useState } from 'react';
import { GroceryRequest, UserProfile } from '../types';
import { ShoppingBag, X, Check, DollarSign } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

interface PurchasePriceModalProps {
  request: GroceryRequest | null;
  currentUser: UserProfile;
  currency: string;
  onConfirm: (requestId: string, price?: number) => Promise<boolean>;
  onClose: () => void;
}

export const PurchasePriceModal: React.FC<PurchasePriceModalProps> = ({
  request,
  currentUser,
  currency,
  onConfirm,
  onClose,
}) => {
  const { dir, isRTL, t } = useI18n();
  const [price, setPrice] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    let numPrice: number | undefined = undefined;
    if (price.trim() !== '') {
      const parsed = parseFloat(price);
      if (isNaN(parsed) || parsed < 0) {
        setErrorMessage('يرجى إدخال سعر صحيح (0 أو أكثر) أو ترك الحقل فارغاً');
        return;
      }
      numPrice = parsed;
    }

    setSubmitting(true);
    const success = await onConfirm(request.id, numPrice);
    setSubmitting(false);
    if (success) {
      onClose();
    }
  };

  const addPreset = (amount: number) => {
    const current = parseFloat(price) || 0;
    setPrice((current + amount).toString());
  };

  return (
    <div
      id="purchase-price-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/38 backdrop-blur-md overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="purchase-price-modal"
        className={`w-full max-w-md bg-white/96 backdrop-blur-2xl rounded-[30px] shadow-[0_24px_64px_-12px_rgba(24,46,88,0.28)] border border-white overflow-hidden text-[#0F172A] my-auto max-h-[92dvh] flex flex-col animate-fadeIn ${
          isRTL ? 'text-right' : 'text-left'
        }`}
        dir={dir}
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#F4F8FF] to-white border-b border-slate-100 p-4 sm:p-6 relative shrink-0">
          <button
            id="close-price-modal-btn"
            onClick={onClose}
            className={`btn-rim-circle absolute top-4 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              isRTL ? 'left-4' : 'right-4'
            }`}
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-gradient-to-br from-[#74AAFF] to-[#2D6BE0] rounded-2xl shrink-0 shadow-[0_8px_18px_-4px_rgba(45,107,224,0.45)] text-white">
              <ShoppingBag className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#4B89F5] block">{t('priceModal.badge')}</span>
              <h2 className="text-base sm:text-xl font-black text-[#0F172A] truncate max-w-[230px] sm:max-w-xs">
                {request.title}
              </h2>
            </div>
          </div>
          {request.quantity && (
            <p className="text-xs text-[#475569] mt-2 font-medium">
              {t('priceModal.requestedQty')} <strong className="text-[#0F172A]">{request.quantity}</strong>
            </p>
          )}
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {errorMessage}
            </div>
          )}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="purchase-price-input" className="block text-xs sm:text-sm font-black text-[#0F172A]">
                {t('priceModal.priceLabel')} ({currency})
              </label>
              <span className="text-[11px] font-bold text-[#64748B]">{t('common.optional')}</span>
            </div>
            <div className="relative">
              <input
                id="purchase-price-input"
                type="number"
                step="0.25"
                min="0"
                autoFocus
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="ui-input w-full text-xl sm:text-2xl font-black px-4 py-3.5 pr-12 rounded-2xl font-mono tabular-nums"
              />
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[#4B89F5]">
                <DollarSign className="w-5 h-5" />
              </div>
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs sm:text-sm font-bold text-[#64748B]">
                {currency}
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5 font-medium">
              يمكنك الضغط على &quot;تأكيد الشراء&quot; مباشرة دون إدخال سعر إذا كنت لا ترغب بتسجيل التكلفة.
            </p>
          </div>

          {/* Quick presets */}
          <div>
            <span className="text-xs text-[#475569] font-bold block mb-1.5">إضافة سريعة:</span>
            <div className="flex flex-wrap gap-1.5">
              {[5, 10, 20, 50, 100].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  id={`preset-${amt}-btn`}
                  onClick={() => addPreset(amt)}
                  className="px-3.5 py-1.5 text-xs font-bold rounded-full border border-slate-200/70 bg-[#F4F7FC] hover:bg-[#EAF2FF] text-[#1E293B] hover:text-[#1D4ED8] transition cursor-pointer tabular-nums"
                >
                  +{amt} {currency}
                </button>
              ))}
              {price !== '' && (
                <button
                  type="button"
                  id="reset-price-btn"
                  onClick={() => setPrice('')}
                  className="px-3 py-1.5 text-xs font-bold rounded-full text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                >
                  مسح
                </button>
              )}
            </div>
          </div>

          {/* Buyer Information */}
          <div className="bg-[#F4F7FC] p-3 rounded-2xl border border-slate-200/60 flex items-center justify-between text-xs">
            <span className="text-[#64748B]">سيتم تسجيل المشتري باسم:</span>
            <span className="font-black text-[#1D4ED8]">
              {currentUser.name} · {currentUser.role === 'husband' ? 'الزوج' : 'الزوجة'}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              id="confirm-purchase-btn"
              type="submit"
              disabled={submitting}
              className="btn-primary-blue flex-1 flex items-center justify-center gap-2 py-3.5 px-5 rounded-full text-sm disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-5 h-5 text-white" />
              {submitting ? 'جارٍ الحفظ...' : 'تأكيد الشراء'}
            </button>
            <button
              id="cancel-purchase-btn"
              type="button"
              onClick={onClose}
              className="py-3.5 px-5 rounded-full border border-slate-200 bg-[#F4F7FC] hover:bg-slate-200/70 text-[#475569] font-bold transition text-xs sm:text-sm cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
