import React, { useState, useRef } from 'react';
import { UserProfile, GroceryCategory } from '../types';
import { PlusCircle, X, AlertCircle } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

export const CATEGORIES: { id: GroceryCategory; label: string; icon: string }[] = [
  { id: 'بقالة ومواد غذائية', label: 'بقالة ومواد غذائية', icon: '🛒' },
  { id: 'خضار وفواكه', label: 'خضار وفواكه', icon: '🥬' },
  { id: 'لحوم ودواجن', label: 'لحوم ودواجن', icon: '🥩' },
  { id: 'منظفات ومستلزمات', label: 'منظفات ومستلزمات', icon: '🧼' },
  { id: 'مخبوزات وحلويات', label: 'مخبوزات وحلويات', icon: '🥐' },
  { id: 'صيدلية وعناية', label: 'صيدلية وعناية', icon: '💊' },
];

interface AddRequestModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  onAdd: (data: {
    title: string;
    category: string;
    quantity?: string;
    notes?: string;
    urgency: 'normal' | 'urgent';
  }) => Promise<unknown>;
  onClose: () => void;
}

export const AddRequestModal: React.FC<AddRequestModalProps> = ({
  isOpen,
  currentUser,
  onAdd,
  onClose,
}) => {
  const { dir, isRTL, t } = useI18n();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GroceryCategory>('بقالة ومواد غذائية');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'urgent'>('normal');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onAdd({
        title: title.trim(),
        category,
        quantity: quantity.trim() || undefined,
        notes: notes.trim() || undefined,
        urgency,
      });
      setTitle('');
      setQuantity('');
      setNotes('');
      setUrgency('normal');
      onClose();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const quickPantryItems = [
    'حليب المراعي',
    'بيض طازج',
    'خبز برجر / توست',
    'أرز بسمتي',
    'طماطم طازجة',
    'بصل أحمر',
    'جبنة بيضاء',
    'لبن زبادي',
    'مناديل رول',
    'مياه معدنية كرتون',
  ];

  return (
    <div
      id="add-request-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#232824]/38 backdrop-blur-md overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="add-request-modal"
        className={`w-full max-w-lg bg-white/97 backdrop-blur-2xl rounded-[30px] shadow-[0_24px_64px_-12px_rgba(45,52,42,0.24)] border border-[#E5DDD0] overflow-hidden my-auto max-h-[92dvh] flex flex-col text-[#232824] animate-fadeIn ${
          isRTL ? 'text-right' : 'text-left'
        }`}
        dir={dir}
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#FAF7F2] to-white border-b border-[#E5DDD0] p-4 sm:p-6 relative shrink-0">
          <button
            id="close-add-modal-btn"
            onClick={onClose}
            className={`btn-rim-circle absolute top-4 w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
              isRTL ? 'left-4' : 'right-4'
            }`}
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="p-2.5 sm:p-3 bg-gradient-to-br from-[#6A8975] to-[#465E4F] rounded-2xl shrink-0 shadow-[0_8px_18px_-4px_rgba(70,94,79,0.40)] text-white">
              <PlusCircle className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-xl font-black text-[#232824]">{t('addReq.title')}</h2>
              <p className="text-[11px] sm:text-xs text-[#767E76] mt-0.5 font-medium">
                {currentUser.role === 'husband' ? t('addReq.subtitleHusband') : t('addReq.subtitleOther')}
              </p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Quick pantry suggestions */}
          <div>
            <span className="text-xs text-[#565E57] font-bold block mb-1.5">{t('addReq.quickSuggestions')}</span>
            <div className="flex flex-wrap gap-1.5">
              {quickPantryItems.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTitle(item)}
                  className="px-3 py-1.5 rounded-full bg-[#F6F2EB] hover:bg-[#E7EFE9] text-[#565E57] hover:text-[#465E4F] border border-[#E5DDD0] hover:border-[#CFE0D2] transition text-[11px] font-bold cursor-pointer"
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label htmlFor="request-title-input" className="block text-xs sm:text-sm font-black text-[#232824] mb-1.5">
              اسم الطلب / المنتج <span className="text-[#C2564A]">*</span>
            </label>
            <input
              id="request-title-input"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: حليب المراعي 2 لتر، مسحوق غسيل..."
              className="ui-input w-full px-4 py-3 rounded-2xl text-sm sm:text-base font-medium"
            />
          </div>

          {/* Quantity */}
          <div>
            <label htmlFor="request-quantity-input" className="block text-xs sm:text-sm font-black text-[#232824] mb-1.5">
              الكمية أو الحجم (اختياري)
            </label>
            <input
              id="request-quantity-input"
              type="text"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="مثال: 2 كيس، 1 كجم، حبة واحدة"
              className="ui-input w-full px-4 py-2.5 rounded-2xl text-sm"
            />
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs sm:text-sm font-black text-[#232824] mb-2">التصنيف</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CATEGORIES.map((cat) => {
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-2xl border text-xs font-bold transition text-right cursor-pointer ${
                      isSelected
                        ? 'border-[#5D7A68] bg-gradient-to-r from-[#658370] to-[#465E4F] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.40)]'
                        : 'border-[#E5DDD0] bg-[#FAF7F2] hover:bg-[#E7EFE9] text-[#565E57]'
                    }`}
                  >
                    <span className="text-base">{cat.icon}</span>
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Urgency */}
          <div>
            <label className="block text-xs sm:text-sm font-black text-[#232824] mb-1.5">درجة الأهمية</label>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setUrgency('normal')}
                className={`flex-1 py-2.5 px-3 rounded-2xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                  urgency === 'normal'
                    ? 'border-[#5D7A68] bg-[#E7EFE9] text-[#465E4F] font-black'
                    : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#565E57]'
                }`}
              >
                <span>طلب عادي</span>
              </button>
              <button
                type="button"
                onClick={() => setUrgency('urgent')}
                className={`flex-1 py-2.5 px-3 rounded-2xl border text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer ${
                  urgency === 'urgent'
                    ? 'border-[#C2564A] bg-[#C2564A] text-white shadow-[0_6px_18px_-4px_rgba(194,86,74,0.40)]'
                    : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#565E57] hover:border-[#D9A79F]'
                }`}
              >
                <AlertCircle className={`w-4 h-4 ${urgency === 'urgent' ? 'text-white' : 'text-[#C2564A]'}`} />
                <span>عاجل اليوم</span>
              </button>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="request-notes-input" className="block text-xs sm:text-sm font-black text-[#232824] mb-1.5">
              ملاحظة إضافية (اختياري)
            </label>
            <input
              id="request-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: إذا لم تجد هذا النوع، اشترِ البديل..."
              className="ui-input w-full px-4 py-2.5 rounded-2xl text-sm"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-2">
            <button
              id="submit-new-request-btn"
              type="submit"
              disabled={submitting}
              className="btn-primary-blue flex-1 py-3.5 px-5 rounded-full text-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'جارٍ الإرسال...' : 'إرسال الطلب وإشعار الشريك'}
            </button>
            <button
              id="cancel-add-modal-btn"
              type="button"
              onClick={onClose}
              className="py-3.5 px-5 rounded-full border border-[#E5DDD0] bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#565E57] font-bold transition text-xs sm:text-sm cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
