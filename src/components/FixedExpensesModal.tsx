import React, { useState } from 'react';
import { FixedExpenseItem, UserProfile } from '../types';
import {
  X,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Home,
  Zap,
  Droplets,
  Users,
  Car,
  Receipt,
  Edit2,
  Save,
  Check,
  Lock,
} from 'lucide-react';

interface FixedExpensesModalProps {
  isOpen: boolean;
  fixedExpenses: FixedExpenseItem[];
  currency: string;
  salaryCycleStartDay?: number;
  currentUser?: UserProfile;
  onAddFixedExpense: (item: {
    title: string;
    amount: number;
    category?: string;
    dueDate?: string;
    notes?: string;
  }) => Promise<boolean>;
  onUpdateFixedExpenses: (expenses: FixedExpenseItem[]) => Promise<boolean>;
  onTogglePaid: (id: string) => Promise<boolean>;
  onDeleteFixedExpense: (id: string) => Promise<boolean>;
  onClose: () => void;
}

export const FixedExpensesModal: React.FC<FixedExpensesModalProps> = ({
  isOpen,
  fixedExpenses,
  currency,
  salaryCycleStartDay = 25,
  currentUser,
  onAddFixedExpense,
  onUpdateFixedExpenses,
  onTogglePaid,
  onDeleteFixedExpense,
  onClose,
}) => {
  const isHusband = currentUser?.role === 'husband';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editDueDate, setEditDueDate] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // New item form
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState<string>('');
  const [newDueDate, setNewDueDate] = useState('1 من كل شهر');
  const [newCategory, setNewCategory] = useState('التزامات عامة');
  const [newNotes, setNewNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const totalFixed = fixedExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const paidFixed = fixedExpenses
    .filter((i) => i.isPaid)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const remainingFixed = totalFixed - paidFixed;

  const startEdit = (item: FixedExpenseItem) => {
    if (!isHusband) return;
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditAmount(item.amount);
    setEditDueDate(item.dueDate || '');
    setEditCategory(item.category || '');
    setEditNotes(item.notes || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async (id: string) => {
    if (!isHusband) return;
    const updated = fixedExpenses.map((f) => {
      if (f.id === id) {
        return {
          ...f,
          title: editTitle.trim() || f.title,
          amount: Math.max(0, Number(editAmount) || 0),
          dueDate: editDueDate.trim() || f.dueDate,
          category: editCategory.trim() || f.category,
          notes: editNotes.trim(),
          updatedAt: new Date().toISOString(),
        };
      }
      return f;
    });

    await onUpdateFixedExpenses(updated);
    setEditingId(null);
  };

  const handleAddNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHusband || !newTitle.trim()) return;

    setIsSubmitting(true);
    const success = await onAddFixedExpense({
      title: newTitle.trim(),
      amount: Math.max(0, Number(newAmount) || 0),
      category: newCategory,
      dueDate: newDueDate,
      notes: newNotes,
    });

    setIsSubmitting(false);
    if (success) {
      setNewTitle('');
      setNewAmount('');
      setNewNotes('');
      setIsAddingNew(false);
    }
  };

  const getExpenseIcon = (title: string, category?: string) => {
    const t = (title + ' ' + (category || '')).toLowerCase();
    if (t.includes('إيجار') || t.includes('ايجار') || t.includes('سكن')) {
      return <Home className="w-4 h-4 text-[#5D7A68]" />;
    }
    if (t.includes('كهرباء') || t.includes('طاقة')) {
      return <Zap className="w-4 h-4 text-[#C88A3B]" />;
    }
    if (t.includes('ماء') || t.includes('مياه')) {
      return <Droplets className="w-4 h-4 text-[#6E8D79]" />;
    }
    if (t.includes('تابع') || t.includes('إقامة') || t.includes('اقامة') || t.includes('رسوم')) {
      return <Users className="w-4 h-4 text-[#8F654C]" />;
    }
    if (t.includes('سيار') || t.includes('قسط') || t.includes('مركبة')) {
      return <Car className="w-4 h-4 text-[#D1835A]" />;
    }
    return <Receipt className="w-4 h-4 text-[#4B7A58]" />;
  };

  const presets = [
    { title: 'الإيجار', category: 'سكن', dueDate: '1 من كل شهر' },
    { title: 'فاتورة الكهرباء', category: 'فواتير', dueDate: '28 من كل شهر' },
    { title: 'فاتورة المياه', category: 'فواتير', dueDate: '25 من كل شهر' },
    { title: 'رسوم التابعين', category: 'رسوم والتزامات', dueDate: '1 من كل شهر' },
    { title: 'قسط سيارة', category: 'أقساط', dueDate: '27 من كل شهر' },
    { title: 'اشتراك إنترنت وألياف', category: 'فواتير', dueDate: '15 من كل شهر' },
    { title: 'أقساط مدارس', category: 'تعليم', dueDate: '1 من كل شهر' },
  ];

  return (
    <div
      id="fixed-expenses-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#232824]/38 backdrop-blur-md overflow-y-auto animate-fadeIn"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="fixed-expenses-modal-card"
        className="w-full max-w-2xl bg-white/97 rounded-[28px] border border-[#E5DDD0] shadow-[0_24px_64px_rgba(45,52,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] p-4 sm:p-6 backdrop-blur-2xl relative overflow-hidden text-right space-y-4 my-auto text-[#232824]"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-[#E5DDD0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#465E4F] to-[#6E8D79] flex items-center justify-center text-white shadow-[0_8px_20px_rgba(70,94,79,0.28)]">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#232824]">المصروفات الشهرية الثابتة</h2>
              <p className="text-xs text-[#767E76]">
                الإيجار، الكهرباء، المياه، رسوم التابعين، أقساط السيارة والالتزامات الثابتة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-rim-circle w-9 h-9 flex items-center justify-center text-[#565E57] hover:text-[#232824] cursor-pointer shrink-0"
            aria-label="إغلاق النافذة"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0]">
          <div className="text-center">
            <span className="text-[11px] text-[#767E76] font-bold block">إجمالي الالتزامات</span>
            <span className="text-sm sm:text-base font-black text-[#232824] tabular-nums">
              {totalFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
          <div className="text-center border-x border-[#E5DDD0]">
            <span className="text-[11px] text-[#4B7A58] font-bold block">مسدد (يُخصم من الراتب)</span>
            <span className="text-sm sm:text-base font-black text-[#4B7A58] tabular-nums">
              {paidFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
          <div className="text-center">
            <span className="text-[11px] text-[#C88A3B] font-bold block">غير مسدد (لا يُخصم)</span>
            <span className="text-sm sm:text-base font-black text-[#C88A3B] tabular-nums">
              {remainingFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
        </div>

        {/* Role Notice */}
        {!isHusband ? (
          <div className="p-3 rounded-2xl bg-[#F7ECE4] border border-[#ECD5C5] flex items-center gap-2.5 text-xs text-[#6E4430]">
            <Lock className="w-4 h-4 text-[#D1835A] shrink-0" />
            <span className="leading-relaxed">
              <strong>عرض فقط لأفراد البيت:</strong> إضافة وتعديل وحذف المصروفات الثابتة مقتصر على حساب الزوج (رب الأسرة) فقط، وتعود تلقائياً «غير مسددة» بداية كل شهر.
            </span>
          </div>
        ) : (
          <div className="p-2.5 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] flex items-center gap-2 text-xs text-[#3E5447]">
            <CheckCircle2 className="w-4 h-4 text-[#4B7A58] shrink-0" />
            <span className="leading-relaxed">
              <strong>صلاحية الزوج:</strong> لن يتم الخصم من الراتب إلا بعد وضع علامة شيك (✓). تعود جميع البنود تلقائياً إلى <strong>غير مسددة</strong> بداية كل شهر (يوم {salaryCycleStartDay}).
            </span>
          </div>
        )}

        {/* Action: Add new item toggle */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-[#565E57]">
            بنود المصروفات ({fixedExpenses.length})
          </span>
          {isHusband ? (
            <button
              type="button"
              onClick={() => setIsAddingNew(!isAddingNew)}
              className="btn-primary-blue flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAddingNew ? 'إلغاء الإضافة' : 'إضافة بند ثابت جديد'}</span>
            </button>
          ) : (
            <span className="text-[11px] font-bold text-[#767E76] flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#D1835A]" />
              <span>الإضافة والتعديل للزوج فقط</span>
            </span>
          )}
        </div>

        {/* Add New Item Form Drawer */}
        {isHusband && isAddingNew && (
          <form onSubmit={handleAddNew} className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#D4E2D7] space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-[#232824]">إضافة التزام أو مصروف شهري جديد:</span>
              {/* Presets quick tags */}
              <div className="flex items-center gap-1.5 overflow-x-auto text-[10px]">
                <span className="text-[#767E76] hidden sm:inline">أمثلة سريعة:</span>
                {presets.slice(0, 3).map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => {
                      setNewTitle(p.title);
                      setNewCategory(p.category);
                      setNewDueDate(p.dueDate);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#E7EFE9] border border-[#E5DDD0] text-[#465E4F] font-semibold transition cursor-pointer"
                  >
                    + {p.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#565E57] mb-1">
                  اسم البند (مثال: الإيجار، الكهرباء، قسط سيارة):
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="اسم المصروف الثابت"
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#565E57] mb-1">
                  المبلغ الشهري ({currency}):
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder="0.00"
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#565E57] mb-1">موعد الاستحقاق:</label>
                <input
                  type="text"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  placeholder="مثال: 1 من كل شهر"
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#565E57] mb-1">التصنيف:</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="ui-input w-full px-3 py-2.5 rounded-2xl text-xs font-semibold text-[#465E4F] cursor-pointer"
                >
                  <option value="سكن">سكن وإيجار 🏠</option>
                  <option value="فواتير">فواتير وخدمات ⚡</option>
                  <option value="رسوم والتزامات">رسوم والتزامات 📋</option>
                  <option value="أقساط">أقساط وتمويل 🚗</option>
                  <option value="تعليم">تعليم ومدارس 🎓</option>
                  <option value="التزامات عامة">التزامات عامة 💼</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#565E57] mb-1">ملاحظات (اختياري):</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="رقم الحساب أو السداد"
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsAddingNew(false)}
                className="px-4 py-2 rounded-full text-xs font-bold text-[#565E57] hover:bg-[#E5DDD0]/70 transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary-blue px-5 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? 'جارٍ الإضافة...' : 'حفظ البند الجديد'}
              </button>
            </div>
          </form>
        )}

        {/* Expenses List */}
        <div className="space-y-2.5 max-h-[380px] overflow-y-auto pl-1">
          {fixedExpenses.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#E5DDD0] flex items-center justify-center mx-auto shadow-xs">
                <Receipt className="w-6 h-6 text-[#767E76]" />
              </div>
              <p className="text-xs text-[#565E57] font-medium">
                {isHusband ? 'لم تقم بإضافة مصروفات ثابتة بعد.' : 'لم يقم الزوج بإضافة أي مصروفات ثابتة بعد.'}
              </p>
              {isHusband && (
                <button
                  type="button"
                  onClick={() => setIsAddingNew(true)}
                  className="px-4 py-2 rounded-full bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-bold hover:bg-[#DAE7DD] transition cursor-pointer"
                >
                  + إضافة أول مصروف ثابت
                </button>
              )}
            </div>
          ) : (
            fixedExpenses.map((item) => {
              const isEditing = editingId === item.id;

              if (isEditing) {
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#D4E2D7] space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-[#565E57] block mb-0.5">اسم البند:</label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#565E57] block mb-0.5">المبلغ:</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editAmount}
                          onChange={(e) => setEditAmount(Number(e.target.value))}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-[#565E57] block mb-0.5">موعد الاستحقاق:</label>
                        <input
                          type="text"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#565E57] block mb-0.5">ملاحظات:</label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#E5DDD0]">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-3.5 py-1.5 text-xs font-bold text-[#565E57] hover:bg-[#E5DDD0]/70 rounded-full cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(item.id)}
                        className="btn-primary-blue flex items-center gap-1 px-4 py-1.5 text-xs font-bold rounded-full cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>حفظ التعديل</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className={`p-3 sm:p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                    item.isPaid
                      ? 'bg-[#E7EFE9]/70 border-[#CFE0D2]'
                      : 'bg-white border-[#E5DDD0] shadow-[0_2px_10px_rgba(45,52,42,0.05)]'
                  }`}
                >
                  {/* Right in RTL: Check & Info */}
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Toggle Paid Button */}
                    <button
                      type="button"
                      disabled={!isHusband}
                      onClick={() => {
                        if (!isHusband) return;
                        onTogglePaid(item.id);
                      }}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition shrink-0 ${
                        item.isPaid
                          ? 'bg-[#4B7A58] text-white shadow-[0_4px_12px_rgba(75,122,88,0.30)]'
                          : 'bg-[#FAF7F2] text-[#949C94] border border-[#D7CFC1]'
                      } ${
                        isHusband
                          ? 'cursor-pointer hover:border-[#4B7A58] hover:text-[#4B7A58]'
                          : 'cursor-not-allowed opacity-85'
                      }`}
                      title={
                        !isHusband
                          ? 'تعديل حالة السداد خاص بحساب الزوج فقط'
                          : item.isPaid
                          ? 'تم السداد ومخصوم من الراتب (انقر لإلغاء الشيك)'
                          : 'انقر لوضع علامة شيك (✓) لتأكيد السداد والخصم من الراتب'
                      }
                    >
                      {item.isPaid ? <Check className="w-5 h-5 stroke-[3]" /> : <Circle className="w-4 h-4" />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="w-7 h-7 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] flex items-center justify-center shrink-0">
                          {getExpenseIcon(item.title, item.category)}
                        </div>
                        <span className="text-xs sm:text-sm font-black truncate text-[#232824]">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#767E76] flex-wrap">
                        <span className={item.isPaid ? 'text-[#4B7A58] font-bold' : 'text-[#C88A3B] font-bold'}>
                          {item.isPaid ? 'مسدد (مخصوم)' : 'غير مسدد'}
                        </span>
                        {item.dueDate && <span>· موعد الاستحقاق: {item.dueDate}</span>}
                        {item.category && <span>· {item.category}</span>}
                        {item.notes && <span className="hidden sm:inline">· {item.notes}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Left in RTL: Amount & Actions */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-left">
                      <span className="text-sm sm:text-base font-black tabular-nums text-[#232824] block leading-tight">
                        {Number(item.amount || 0).toLocaleString('ar-SA')}
                      </span>
                      <span className="text-[10px] font-semibold text-[#767E76] block">{currency}</span>
                    </div>

                    {isHusband ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="w-8 h-8 rounded-full bg-[#FAF7F2] hover:bg-[#E7EFE9] border border-[#E5DDD0] text-[#565E57] hover:text-[#465E4F] flex items-center justify-center transition cursor-pointer"
                          title="تعديل هذا البند"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1 animate-fadeIn">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteFixedExpense(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 rounded-full bg-[#C2564A] hover:bg-[#A24035] text-white text-[10px] font-bold transition cursor-pointer"
                              title="تأكيد الحذف النهائي"
                            >
                              تأكيد؟
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-full bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#565E57] text-[10px] font-semibold transition cursor-pointer"
                              title="إلغاء الحذف"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="w-8 h-8 rounded-full bg-[#FBECE9] hover:bg-[#F6DED9] border border-[#EBC6BF] text-[#C2564A] flex items-center justify-center transition cursor-pointer"
                            title="حذف هذا البند"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#FAF7F2] border border-[#E5DDD0] text-[#767E76] flex items-center justify-center" title="عرض فقط - التعديل والإضافة للزوج فقط">
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info note */}
        <div className="pt-3 border-t border-[#E5DDD0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#767E76]">
          <span>
            تعود المصروفات الثابتة تلقائياً كـ «غير مسددة» بداية كل دورة شهرية (يوم {salaryCycleStartDay}).
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#232824] text-xs font-bold transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
