import React, { useState, useEffect, useMemo } from 'react';
import { SavingsGoal, SavingsGoalType, SavingsDeductionMode } from '../types';
import { SavingsIcon } from './SavingsIcon';
import {
  X,
  Target,
  TrendingUp,
  PiggyBank,
  Calendar,
  Calculator,
  Sparkles,
} from 'lucide-react';

interface SavingsGoalModalProps {
  isOpen: boolean;
  editingGoal: SavingsGoal | null;
  currency: string;
  onSave: (payload: {
    title: string;
    type: SavingsGoalType;
    category: string;
    targetAmount: number;
    initialAmount: number;
    deductionMode: SavingsDeductionMode;
    monthlyAmount?: number;
    durationMonths: number;
    startDate: string;
    expectedAnnualReturn?: number;
    notes?: string;
  }) => Promise<boolean>;
  onClose: () => void;
}

const GOAL_PRESETS: Array<{ title: string; type: SavingsGoalType; category: string; target: number; months: number }> = [
  { title: 'شراء أصل عقاري أو استثماري', type: 'investment', category: 'شراء أصل', target: 100000, months: 24 },
  { title: 'عطلة الصيف للعائلة', type: 'savings', category: 'عطلة الصيف', target: 18000, months: 12 },
  { title: 'صندوق الطوارئ العائلي', type: 'savings', category: 'صندوق طوارئ', target: 30000, months: 18 },
  { title: 'شراء أو تجديد سيارة', type: 'savings', category: 'سيارة', target: 60000, months: 24 },
  { title: 'محفظة استثمارية طويلة الأجل', type: 'investment', category: 'استثمار ونمو', target: 50000, months: 36 },
  { title: 'تعليم الأبناء والأنشطة', type: 'savings', category: 'تعليم', target: 20000, months: 12 },
];

const CATEGORIES = [
  'شراء أصل',
  'عطلة الصيف',
  'منزل وتأثيث',
  'سيارة',
  'صندوق طوارئ',
  'تعليم',
  'استثمار ونمو',
  'مناسبة خاصة',
  'أخرى',
];

const DURATION_PRESETS = [3, 6, 12, 18, 24, 36];

export const SavingsGoalModal: React.FC<SavingsGoalModalProps> = ({
  isOpen,
  editingGoal,
  currency,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<SavingsGoalType>('savings');
  const [category, setCategory] = useState('شراء أصل');
  const [targetAmount, setTargetAmount] = useState<string>('');
  const [initialAmount, setInitialAmount] = useState<string>('0');
  const [deductionMode, setDeductionMode] = useState<SavingsDeductionMode>('fixed');
  const [monthlyAmount, setMonthlyAmount] = useState<string>('');
  const [customMonthlyTouched, setCustomMonthlyTouched] = useState(false);
  const [durationMonths, setDurationMonths] = useState<number>(12);
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [expectedAnnualReturn, setExpectedAnnualReturn] = useState<string>('6');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingGoal) {
      setTitle(editingGoal.title);
      setType(editingGoal.type);
      setCategory(editingGoal.category || 'شراء أصل');
      setTargetAmount(String(editingGoal.targetAmount));
      setInitialAmount(String(editingGoal.initialAmount || 0));
      setDeductionMode(editingGoal.deductionMode);
      setMonthlyAmount(editingGoal.monthlyAmount ? String(editingGoal.monthlyAmount) : '');
      setCustomMonthlyTouched(Boolean(editingGoal.monthlyAmount));
      setDurationMonths(editingGoal.durationMonths || 12);
      setStartDate(editingGoal.startDate || new Date().toISOString().slice(0, 10));
      setExpectedAnnualReturn(
        editingGoal.expectedAnnualReturn !== undefined ? String(editingGoal.expectedAnnualReturn) : '6'
      );
      setNotes(editingGoal.notes || '');
    } else {
      setTitle('');
      setType('savings');
      setCategory('شراء أصل');
      setTargetAmount('');
      setInitialAmount('0');
      setDeductionMode('fixed');
      setMonthlyAmount('');
      setCustomMonthlyTouched(false);
      setDurationMonths(12);
      setStartDate(new Date().toISOString().slice(0, 10));
      setExpectedAnnualReturn('6');
      setNotes('');
    }
  }, [isOpen, editingGoal]);

  const parsedTarget = Math.max(0, Number(targetAmount) || 0);
  const parsedInitial = Math.max(0, Number(initialAmount) || 0);
  const alreadyDeposited = useMemo(() => {
    if (!editingGoal) return 0;
    return (editingGoal.contributions || []).reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  }, [editingGoal]);
  const remainingNeeded = Math.max(0, parsedTarget - parsedInitial - alreadyDeposited);
  const suggestedMonthly = durationMonths > 0 ? Math.ceil(remainingNeeded / durationMonths) : 0;

  // Auto-keep monthly amount synced for fixed mode unless user manually edited it
  useEffect(() => {
    if (deductionMode === 'fixed' && !customMonthlyTouched) {
      setMonthlyAmount(suggestedMonthly > 0 ? String(suggestedMonthly) : '');
    }
  }, [deductionMode, suggestedMonthly, customMonthlyTouched]);

  const expectedCompletionDate = useMemo(() => {
    const d = new Date(startDate || Date.now());
    if (isNaN(d.getTime())) return '';
    d.setMonth(d.getMonth() + Math.max(1, durationMonths));
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'long' });
  }, [startDate, durationMonths]);

  // Projected future value for investment goals with monthly compounding
  const projectedInvestment = useMemo(() => {
    if (type !== 'investment') return null;
    const annualRate = Math.max(0, Math.min(100, Number(expectedAnnualReturn) || 0)) / 100;
    if (annualRate === 0 || parsedTarget === 0) return null;
    const r = annualRate / 12;
    const n = Math.max(1, durationMonths);
    const pmt =
      deductionMode === 'fixed'
        ? Math.max(0, Number(monthlyAmount) || suggestedMonthly)
        : suggestedMonthly;
    const fvInitial = (parsedInitial + alreadyDeposited) * Math.pow(1 + r, n);
    const fvContrib = pmt * ((Math.pow(1 + r, n) - 1) / r);
    const totalFV = fvInitial + fvContrib;
    const totalPrincipal = parsedInitial + alreadyDeposited + pmt * n;
    const estimatedGain = Math.max(0, Math.round(totalFV - totalPrincipal));
    return {
      totalFV: Math.round(totalFV),
      estimatedGain,
    };
  }, [type, expectedAnnualReturn, parsedTarget, durationMonths, deductionMode, monthlyAmount, suggestedMonthly, parsedInitial, alreadyDeposited]);

  // Calculate months needed if user entered a custom fixed monthly amount
  const customMonthsNeeded = useMemo(() => {
    if (deductionMode !== 'fixed') return null;
    const m = Number(monthlyAmount) || 0;
    if (m <= 0 || remainingNeeded <= 0) return null;
    return Math.ceil(remainingNeeded / m);
  }, [deductionMode, monthlyAmount, remainingNeeded]);

  if (!isOpen) return null;

  const handleApplyPreset = (preset: (typeof GOAL_PRESETS)[number]) => {
    setTitle(preset.title);
    setType(preset.type);
    setCategory(preset.category);
    setTargetAmount(String(preset.target));
    setDurationMonths(preset.months);
    setCustomMonthlyTouched(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('يرجى إدخال اسم الهدف');
      return;
    }
    if (parsedTarget <= 0) {
      setFormError('يرجى إدخال مبلغ مستهدف صحيح أكبر من الصفر');
      return;
    }

    const finalMonthly =
      deductionMode === 'fixed'
        ? Math.max(1, Number(monthlyAmount) || suggestedMonthly || 1)
        : Number(monthlyAmount) > 0
        ? Number(monthlyAmount)
        : undefined;

    setSubmitting(true);
    const ok = await onSave({
      title: title.trim(),
      type,
      category,
      targetAmount: parsedTarget,
      initialAmount: parsedInitial,
      deductionMode,
      monthlyAmount: finalMonthly,
      durationMonths: Math.max(1, durationMonths),
      startDate,
      expectedAnnualReturn: type === 'investment' ? Math.max(0, Number(expectedAnnualReturn) || 0) : undefined,
      notes: notes.trim(),
    });
    setSubmitting(false);

    if (ok) {
      onClose();
    }
  };

  return (
    <div
      id="savings-goal-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#232824]/38 backdrop-blur-md overflow-y-auto animate-fadeIn"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="savings-goal-modal-card"
        className="w-full max-w-lg bg-white/97 backdrop-blur-2xl rounded-[28px] shadow-[0_24px_64px_rgba(45,52,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] border border-[#E5DDD0] overflow-hidden my-auto max-h-[92dvh] flex flex-col text-[#232824]"
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#FAF7F2] via-[#F6F2EB] to-white border-b border-[#E5DDD0] p-4 sm:p-5 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-rim-circle absolute top-4 left-4 w-9 h-9 flex items-center justify-center text-[#565E57] hover:text-[#232824] cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4.5 h-4.5" />
          </button>
          <div className="flex items-center gap-2.5">
            <SavingsIcon
              size="md"
              className="!w-10 !h-10 rounded-2xl shadow-[0_6px_18px_rgba(93,122,104,0.24)] ring-1 ring-white"
            />
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#232824]">
                {editingGoal ? 'تعديل خطة الهدف' : 'إنشاء خطة ادخار أو استثمار'}
              </h2>
              <p className="text-xs text-[#767E76]">
                حدد هدفك والمدة وطريقة الاستقطاع الشهري بوضوح
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 bg-white">
          {/* Quick Presets (only when creating) */}
          {!editingGoal && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#767E76] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#D1835A]" />
                <span>نماذج سريعة للأهداف:</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="px-3 py-1.5 rounded-full bg-[#F6F2EB] hover:bg-[#E7EFE9] border border-[#E5DDD0] hover:border-[#CFE0D2] text-[#565E57] hover:text-[#465E4F] text-[11px] font-bold transition cursor-pointer"
                  >
                    {preset.category}
                  </button>
                ))}
              </div>
            </div>
          )}

          {formError && (
            <div className="p-2.5 rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] text-[#A24035] text-xs font-bold">
              {formError}
            </div>
          )}

          {/* Type Toggle: Savings vs Investment */}
          <div className="segmented-obsidian flex p-1 rounded-full gap-1">
            <button
              type="button"
              onClick={() => setType('savings')}
              className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                type === 'savings'
                  ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_rgba(70,94,79,0.28)]'
                  : 'text-[#565E57] hover:text-[#232824]'
              }`}
            >
              <PiggyBank className="w-4 h-4" />
              <span>خطة ادخار</span>
            </button>
            <button
              type="button"
              onClick={() => setType('investment')}
              className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                type === 'investment'
                  ? 'bg-gradient-to-r from-[#D1835A] to-[#B96D46] text-white shadow-[0_6px_16px_rgba(185,109,70,0.28)]'
                  : 'text-[#565E57] hover:text-[#232824]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>خطة استثمار</span>
            </button>
          </div>

          {/* Goal Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#565E57] mb-1">
                اسم الهدف <span className="text-[#C2564A]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: عطلة الصيف / شراء أصل"
                className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#565E57] mb-1">الغرض / التصنيف</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="ui-input w-full px-3 py-2.5 rounded-2xl text-xs sm:text-sm font-bold text-[#465E4F] cursor-pointer"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Target Amount & Initial Saved */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#565E57] mb-1">
                المبلغ المستهدف ({currency}) <span className="text-[#C2564A]">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={targetAmount}
                onChange={(e) => {
                  setTargetAmount(e.target.value);
                  setCustomMonthlyTouched(false);
                }}
                placeholder="20000"
                className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-black tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#565E57] mb-1">
                رصيد حالي مبدئي ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={initialAmount}
                onChange={(e) => {
                  setInitialAmount(e.target.value);
                  setCustomMonthlyTouched(false);
                }}
                placeholder="0"
                className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          {/* Duration Months & Start Date */}
          <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#565E57] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#5D7A68]" />
                <span>المدة الزمنية لتحقيق الهدف</span>
              </label>
              <span className="text-xs font-black text-[#465E4F] tabular-nums">
                {durationMonths} {durationMonths === 1 ? 'شهر' : durationMonths === 2 ? 'شهران' : durationMonths <= 10 ? 'أشهر' : 'شهراً'}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setDurationMonths(m);
                    setCustomMonthlyTouched(false);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer tabular-nums ${
                    durationMonths === m
                      ? 'bg-[#5D7A68] text-white shadow-xs'
                      : 'bg-white border border-[#E5DDD0] text-[#565E57] hover:text-[#465E4F] hover:border-[#CFE0D2]'
                  }`}
                >
                  {m} شهر
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-bold text-[#767E76] mb-1">عدد أشهر مخصص:</label>
                <input
                  type="number"
                  min="1"
                  max="360"
                  value={durationMonths}
                  onChange={(e) => {
                    setDurationMonths(Math.max(1, Math.min(360, Number(e.target.value) || 1)));
                    setCustomMonthlyTouched(false);
                  }}
                  className="ui-input w-full px-3 py-2 rounded-xl text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#767E76] mb-1">تاريخ البداية:</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="ui-input w-full px-3 py-2 rounded-xl text-xs font-bold"
                />
              </div>
            </div>

            {expectedCompletionDate && (
              <p className="text-[11px] text-[#565E57]">
                تاريخ تحقيق الهدف المتوقع: <strong className="text-[#232824]">{expectedCompletionDate}</strong>
              </p>
            )}
          </div>

          {/* Deduction Mode: Fixed vs Variable */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-[#565E57]">نظام الاستقطاع الشهري:</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDeductionMode('fixed');
                  setCustomMonthlyTouched(false);
                }}
                className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                  deductionMode === 'fixed'
                    ? 'bg-[#E7EFE9] border-[#5D7A68] shadow-[0_4px_14px_-4px_rgba(93,122,104,0.22)]'
                    : 'bg-[#FAF7F2] border-[#E5DDD0] hover:bg-[#F6F2EB]'
                }`}
              >
                <span className={`text-xs font-black block ${deductionMode === 'fixed' ? 'text-[#465E4F]' : 'text-[#232824]'}`}>
                  مبلغ ثابت شهرياً
                </span>
                <span className="text-[10.5px] text-[#767E76] block mt-0.5 leading-snug">
                  يُستقطع نفس المبلغ كل شهر بانتظام
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDeductionMode('variable')}
                className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                  deductionMode === 'variable'
                    ? 'bg-[#F7ECE4] border-[#D1835A] shadow-[0_4px_14px_-4px_rgba(209,131,90,0.20)]'
                    : 'bg-[#FAF7F2] border-[#E5DDD0] hover:bg-[#F6F2EB]'
                }`}
              >
                <span className={`text-xs font-black block ${deductionMode === 'variable' ? 'text-[#B96D46]' : 'text-[#232824]'}`}>
                  مبلغ متغير شهرياً
                </span>
                <span className="text-[10.5px] text-[#767E76] block mt-0.5 leading-snug">
                  مرونة لإيداع أي مبلغ حسب المتاح شهرياً
                </span>
              </button>
            </div>

            {/* Calculation Summary Box */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FAF7F2] to-white border border-[#D4E2D7] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#3E5447] flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#5D7A68]" />
                  <span>
                    {deductionMode === 'fixed' ? 'الاستقطاع الشهري الثابت:' : 'المتوسط الشهري المقترح للوصول في الموعد:'}
                  </span>
                </span>
                <span className="font-black text-[#465E4F] tabular-nums">
                  {suggestedMonthly.toLocaleString('ar-SA')} {currency}
                </span>
              </div>

              {deductionMode === 'fixed' && (
                <div>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={monthlyAmount}
                    onChange={(e) => {
                      setMonthlyAmount(e.target.value);
                      setCustomMonthlyTouched(true);
                    }}
                    placeholder={String(suggestedMonthly || 1000)}
                    className="ui-input w-full px-3.5 py-2 rounded-xl text-sm font-black tabular-nums"
                  />
                  {customMonthsNeeded !== null && customMonthsNeeded !== durationMonths && (
                    <p className="text-[11px] text-[#565E57] mt-1">
                      بهذا القسط الثابت ستصل للهدف خلال{' '}
                      <strong className="text-[#465E4F] tabular-nums">{customMonthsNeeded} شهر</strong>
                    </p>
                  )}
                </div>
              )}

              {deductionMode === 'variable' && (
                <p className="text-[11px] text-[#565E57] leading-relaxed">
                  يمكنك تسجيل أي مبلغ شهرياً (زيادة أو نقصان)، وسيقوم التطبيق بحساب المتوسط المطلوب تلقائياً للأشهر المتبقية.
                </p>
              )}
            </div>
          </div>

          {/* Expected Annual Return (only for Investment goals) */}
          {type === 'investment' && (
            <div className="p-3.5 rounded-2xl bg-[#F7ECE4] border border-[#ECD5C5] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#9C5735] flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#D1835A]" />
                  <span>العائد السنوي المتوقع (اختياري)</span>
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={expectedAnnualReturn}
                    onChange={(e) => setExpectedAnnualReturn(e.target.value)}
                    className="ui-input w-20 px-2.5 py-1.5 rounded-xl text-xs font-black text-center tabular-nums"
                  />
                  <span className="text-xs font-bold text-[#9C5735]">%</span>
                </div>
              </div>
              {projectedInvestment && (
                <p className="text-[11px] text-[#6E4430] leading-relaxed">
                  القيمة التقديرية بنهاية المدة:{' '}
                  <strong className="tabular-nums">{projectedInvestment.totalFV.toLocaleString('ar-SA')} {currency}</strong>{' '}
                  (ربح متوقع نحو{' '}
                  <strong className="text-[#4B7A58] tabular-nums">+{projectedInvestment.estimatedGain.toLocaleString('ar-SA')} {currency}</strong>)
                </p>
              )}
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-bold text-[#565E57] mb-1">
              ملاحظات أو مكان الحفظ (اختياري)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: حساب ادخار منفصل / صندوق استثماري / صكوك"
              className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-full bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#565E57] text-xs font-bold transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary-blue flex-1 py-3 rounded-full text-xs sm:text-sm font-black transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
            >
              <Target className="w-4 h-4" />
              <span>
                {submitting
                  ? 'جارٍ الحفظ...'
                  : editingGoal
                  ? 'حفظ تعديلات الخطة'
                  : 'اعتماد خطة الهدف'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
