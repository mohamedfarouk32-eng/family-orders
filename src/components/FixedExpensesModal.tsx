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
      return <Home className="w-4 h-4 text-[#2D6BE0]" />;
    }
    if (t.includes('كهرباء') || t.includes('طاقة')) {
      return <Zap className="w-4 h-4 text-[#D97706]" />;
    }
    if (t.includes('ماء') || t.includes('مياه')) {
      return <Droplets className="w-4 h-4 text-[#0284C7]" />;
    }
    if (t.includes('تابع') || t.includes('إقامة') || t.includes('اقامة') || t.includes('رسوم')) {
      return <Users className="w-4 h-4 text-[#4F46E5]" />;
    }
    if (t.includes('سيار') || t.includes('قسط') || t.includes('مركبة')) {
      return <Car className="w-4 h-4 text-[#E11D48]" />;
    }
    return <Receipt className="w-4 h-4 text-[#16A34A]" />;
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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F172A]/35 backdrop-blur-md overflow-y-auto animate-fadeIn"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="fixed-expenses-modal-card"
        className="w-full max-w-2xl bg-white/95 rounded-[28px] border border-white shadow-[0_24px_64px_rgba(30,58,108,0.22),inset_0_1px_0_rgba(255,255,255,1)] p-4 sm:p-6 backdrop-blur-2xl relative overflow-hidden text-right space-y-4 my-auto text-[#0F172A]"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#2D6BE0] to-[#6EA4FC] flex items-center justify-center text-white shadow-[0_8px_20px_rgba(59,130,246,0.32)]">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#0F172A]">المصروفات الشهرية الثابتة</h2>
              <p className="text-xs text-[#64748B]">
                الإيجار، الكهرباء، المياه، رسوم التابعين، أقساط السيارة والالتزامات الثابتة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-rim-circle w-9 h-9 flex items-center justify-center text-[#475569] hover:text-[#0F172A] cursor-pointer shrink-0"
            aria-label="إغلاق النافذة"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Quick KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-[#F4F7FC] border border-[#E2E8F0]/90">
          <div className="text-center">
            <span className="text-[11px] text-[#64748B] font-bold block">إجمالي الالتزامات</span>
            <span className="text-sm sm:text-base font-black text-[#0F172A] tabular-nums">
              {totalFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
          <div className="text-center border-x border-[#DCE5F2]">
            <span className="text-[11px] text-[#16A34A] font-bold block">مسدد (يُخصم من الراتب)</span>
            <span className="text-sm sm:text-base font-black text-[#16A34A] tabular-nums">
              {paidFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
          <div className="text-center">
            <span className="text-[11px] text-[#D97706] font-bold block">غير مسدد (لا يُخصم)</span>
            <span className="text-sm sm:text-base font-black text-[#D97706] tabular-nums">
              {remainingFixed.toLocaleString('ar-SA')} {currency}
            </span>
          </div>
        </div>

        {/* Role Notice */}
        {!isHusband ? (
          <div className="p-3 rounded-2xl bg-[#EEF4FF] border border-[#CFE0FB] flex items-center gap-2.5 text-xs text-[#1E3A6C]">
            <Lock className="w-4 h-4 text-[#2D6BE0] shrink-0" />
            <span className="leading-relaxed">
              <strong>عرض فقط لأفراد البيت:</strong> إضافة وتعديل وحذف المصروفات الثابتة مقتصر على حساب الزوج (رب الأسرة) فقط، وتعود تلقائياً «غير مسددة» بداية كل شهر.
            </span>
          </div>
        ) : (
          <div className="p-2.5 rounded-2xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center gap-2 text-xs text-[#166534]">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span className="leading-relaxed">
              <strong>صلاحية الزوج:</strong> لن يتم الخصم من الراتب إلا بعد وضع علامة شيك (✓). تعود جميع البنود تلقائياً إلى <strong>غير مسددة</strong> بداية كل شهر (يوم {salaryCycleStartDay}).
            </span>
          </div>
        )}

        {/* Action: Add new item toggle */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-[#334155]">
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
            <span className="text-[11px] font-bold text-[#64748B] flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#4B89F5]" />
              <span>الإضافة والتعديل للزوج فقط</span>
            </span>
          )}
        </div>

        {/* Add New Item Form Drawer */}
        {isHusband && isAddingNew && (
          <form onSubmit={handleAddNew} className="p-4 rounded-2xl bg-[#F4F7FC] border border-[#CFE0FB] space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-[#0F172A]">إضافة التزام أو مصروف شهري جديد:</span>
              {/* Presets quick tags */}
              <div className="flex items-center gap-1.5 overflow-x-auto text-[10px]">
                <span className="text-[#64748B] hidden sm:inline">أمثلة سريعة:</span>
                {presets.slice(0, 3).map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => {
                      setNewTitle(p.title);
                      setNewCategory(p.category);
                      setNewDueDate(p.dueDate);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#EEF4FF] border border-[#DCE5F2] text-[#2D6BE0] font-semibold transition cursor-pointer"
                  >
                    + {p.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#334155] mb-1">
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
                <label className="block text-[11px] font-bold text-[#334155] mb-1">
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
                <label className="block text-[11px] font-bold text-[#334155] mb-1">موعد الاستحقاق:</label>
                <input
                  type="text"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  placeholder="مثال: 1 من كل شهر"
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#334155] mb-1">التصنيف:</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="ui-input w-full px-3 py-2.5 rounded-2xl text-xs font-semibold text-[#2D6BE0] cursor-pointer"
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
                <label className="block text-[11px] font-bold text-[#334155] mb-1">ملاحظات (اختياري):</label>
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
                className="px-4 py-2 rounded-full text-xs font-bold text-[#475569] hover:bg-[#E2E8F0]/70 transition cursor-pointer"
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
            <div className="p-8 text-center rounded-2xl bg-[#F4F7FC] border border-[#E2E8F0] space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center mx-auto shadow-xs">
                <Receipt className="w-6 h-6 text-[#64748B]" />
              </div>
              <p className="text-xs text-[#475569] font-medium">
                {isHusband ? 'لم تقم بإضافة مصروفات ثابتة بعد.' : 'لم يقم الزوج بإضافة أي مصروفات ثابتة بعد.'}
              </p>
              {isHusband && (
                <button
                  type="button"
                  onClick={() => setIsAddingNew(true)}
                  className="px-4 py-2 rounded-full bg-[#EEF4FF] border border-[#CFE0FB] text-[#2D6BE0] text-xs font-bold hover:bg-[#DCE9FE] transition cursor-pointer"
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
                    className="p-3.5 rounded-2xl bg-[#F4F7FC] border border-[#CFE0FB] space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold text-[#475569] block mb-0.5">اسم البند:</label>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#475569] block mb-0.5">المبلغ:</label>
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
                        <label className="text-[10px] font-bold text-[#475569] block mb-0.5">موعد الاستحقاق:</label>
                        <input
                          type="text"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-[#475569] block mb-0.5">ملاحظات:</label>
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-3.5 py-1.5 text-xs font-bold text-[#475569] hover:bg-[#E2E8F0]/70 rounded-full cursor-pointer"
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
                      ? 'bg-[#F0FDF4]/85 border-[#BBF7D0]'
                      : 'bg-white border-[#E2E8F0] shadow-[0_2px_10px_rgba(30,58,108,0.05)]'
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
                          ? 'bg-[#16A34A] text-white shadow-[0_4px_12px_rgba(22,163,74,0.32)]'
                          : 'bg-[#F4F7FC] text-[#94A3B8] border border-[#CBD5E1]'
                      } ${
                        isHusband
                          ? 'cursor-pointer hover:border-[#16A34A] hover:text-[#16A34A]'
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
                        <div className="w-7 h-7 rounded-xl bg-[#F4F7FC] border border-[#E2E8F0]/80 flex items-center justify-center shrink-0">
                          {getExpenseIcon(item.title, item.category)}
                        </div>
                        <span className="text-xs sm:text-sm font-black truncate text-[#0F172A]">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#64748B] flex-wrap">
                        <span className={item.isPaid ? 'text-[#16A34A] font-bold' : 'text-[#D97706] font-bold'}>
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
                      <span className="text-sm sm:text-base font-black tabular-nums text-[#0F172A] block leading-tight">
                        {Number(item.amount || 0).toLocaleString('ar-SA')}
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B] block">{currency}</span>
                    </div>

                    {isHusband ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="w-8 h-8 rounded-full bg-[#F4F7FC] hover:bg-[#EEF4FF] border border-[#E2E8F0] text-[#475569] hover:text-[#2D6BE0] flex items-center justify-center transition cursor-pointer"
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
                              className="px-2.5 py-1 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white text-[10px] font-bold transition cursor-pointer"
                              title="تأكيد الحذف النهائي"
                            >
                              تأكيد؟
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569] text-[10px] font-semibold transition cursor-pointer"
                              title="إلغاء الحذف"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="w-8 h-8 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#E11D48] flex items-center justify-center transition cursor-pointer"
                            title="حذف هذا البند"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#F4F7FC] border border-[#E2E8F0] text-[#64748B] flex items-center justify-center" title="عرض فقط - التعديل والإضافة للزوج فقط">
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
        <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>
            تعود المصروفات الثابتة تلقائياً كـ «غير مسددة» بداية كل دورة شهرية (يوم {salaryCycleStartDay}).
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
