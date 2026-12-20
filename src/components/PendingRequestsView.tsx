import React, { useState, useEffect } from 'react';
import { GroceryRequest, UserProfile, FixedExpenseItem, SavingsGoal } from '../types';
import { CATEGORIES } from './AddRequestModal';
import { getSalaryCycle, isDateInSalaryCycle, getSavingsCycleBreakdown } from '../utils/salaryCycle';
import { useI18n } from '../i18n/LanguageContext';
import {
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  Wallet,
  Receipt,
  ArrowUpLeft,
} from 'lucide-react';

interface PendingRequestsViewProps {
  requests: GroceryRequest[];
  currentUser: UserProfile;
  currency: string;
  monthlySalary?: number;
  salaryCycleStartDay?: number;
  shareSalaryWithHousehold?: boolean;
  fixedExpenses?: FixedExpenseItem[];
  savingsGoals?: SavingsGoal[];
  shareSavingsWithWife?: boolean;
  onOpenAddModal: () => void;
  onMarkPurchasedClick: (request: GroceryRequest) => void;
  onDeleteRequest: (requestId: string) => Promise<boolean>;
  onSwitchToPurchased?: () => void;
}

export const PendingRequestsView: React.FC<PendingRequestsViewProps> = ({
  requests,
  currentUser,
  currency,
  monthlySalary = 12000,
  salaryCycleStartDay = 25,
  shareSalaryWithHousehold = false,
  fixedExpenses = [],
  savingsGoals = [],
  shareSavingsWithWife = false,
  onOpenAddModal,
  onMarkPurchasedClick,
  onDeleteRequest,
  onSwitchToPurchased,
}) => {
  const { dir, locale, t, categoryLabel } = useI18n();
  const isHusband = currentUser?.role === 'husband';
  const canSeeSalary = isHusband || Boolean(shareSalaryWithHousehold);
  const canSeeSavings = isHusband || (currentUser?.role === 'wife' && Boolean(shareSavingsWithWife));

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const purchasedRequests = requests.filter((r) => r.status === 'purchased');

  const currentSalaryCycle = getSalaryCycle(new Date(), salaryCycleStartDay);
  const currentMonthPurchased = purchasedRequests.filter((r) => {
    const d = r.purchasedAt ? new Date(r.purchasedAt) : new Date(r.createdAt);
    if (isNaN(d.getTime())) return false;
    return isDateInSalaryCycle(d, currentSalaryCycle.key, salaryCycleStartDay);
  });

  const totalPurchasedAmount = currentMonthPurchased.reduce((sum, r) => sum + (r.price || 0), 0);
  const activeFixed = Array.isArray(fixedExpenses) ? fixedExpenses : [];
  const paidFixedItems = activeFixed.filter((f) => Boolean(f.isPaid));
  const totalPaidFixedAmount = paidFixedItems.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
  const savingsDeduction = canSeeSavings
    ? getSavingsCycleBreakdown(savingsGoals, currentSalaryCycle.key, salaryCycleStartDay).total
    : 0;
  const totalDeductions = totalPurchasedAmount + totalPaidFixedAmount + savingsDeduction;
  const salary = monthlySalary || 12000;
  const remainingSalary = salary - totalDeductions;
  const isDeficit = remainingSalary < 0;

  const filteredRequests = pendingRequests.filter((req) => {
    const matchesCategory = selectedCategory === 'all' || req.category === selectedCategory;
    const matchesSearch =
      !searchQuery.trim() ||
      req.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (req.notes && req.notes.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  // If the last pending order in the active category was just purchased, show remaining orders from other categories
  useEffect(() => {
    if (selectedCategory !== 'all' && pendingRequests.length > 0) {
      const hasInCategory = pendingRequests.some((r) => r.category === selectedCategory);
      if (!hasInCategory) {
        setSelectedCategory('all');
      }
    }
  }, [selectedCategory, pendingRequests]);

  return (
    <div className="space-y-4 sm:space-y-5" dir={dir}>
      {/* 1. Hero Summary Card (Crisp Frost Pearl Card inspired by Reference) */}
      <div className="card-obsidian-featured relative overflow-hidden rounded-[28px] sm:rounded-3xl p-4 sm:p-6">
        <div
          aria-hidden="true"
          className="absolute -top-16 -left-16 w-48 h-48 rounded-full bg-[#4B89F5]/14 blur-3xl pointer-events-none"
        />
        <div className="relative z-10 flex items-center justify-between gap-3">
          {/* Side 1: Remaining Requests */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-[#74AAFF] via-[#4B89F5] to-[#2D6BE0] flex items-center justify-center text-white shadow-[0_8px_20px_-4px_rgba(45,107,224,0.48),inset_0_1px_0_rgba(255,255,255,0.5)] shrink-0 font-mono font-black text-lg tabular-nums">
              {pendingRequests.length}
            </div>
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-black text-[#0F172A] block truncate">
                {t('pending.remainingRequests')}
              </span>
              <span className="text-[11px] sm:text-xs text-[#64748B] font-medium truncate block">
                {pendingRequests.length === 0 ? t('pending.noPending') : `${pendingRequests.length} ${t('pending.awaitingCount')}`}
              </span>
            </div>
          </div>

          <div className="h-10 w-px bg-slate-200/80 shrink-0" />

          {/* Side 2: Remaining Salary / Expenses */}
          <button
            type="button"
            onClick={onSwitchToPurchased}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group text-left shrink-0"
            title="انقر للانتقال إلى سجل المصروفات والميزانية"
          >
            {canSeeSalary ? (
              <>
                <div className="text-left">
                  <span className="text-[11px] sm:text-xs font-bold text-[#64748B] flex items-center justify-end gap-1">
                    <span>{t('pending.remainingSalary')}</span>
                    <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                  </span>
                  <div className="flex items-baseline justify-end gap-1">
                    <span
                      className={`text-lg sm:text-2xl font-black font-mono tracking-tight tabular-nums ${
                        isDeficit ? 'text-rose-600' : 'text-[#0F172A]'
                      }`}
                    >
                      {isDeficit ? '-' : ''}
                      {Math.abs(remainingSalary).toLocaleString(locale, { maximumFractionDigits: 0 })}
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold text-[#64748B]">{currency}</span>
                  </div>
                </div>
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#6EA4FC] to-[#3674E3] flex items-center justify-center text-white shadow-[0_8px_18px_-4px_rgba(54,116,227,0.45)] shrink-0 group-hover:scale-105 transition">
                  <ArrowUpLeft className="w-5 h-5" />
                </div>
              </>
            ) : (
              <>
                <div className="text-left">
                  <span className="text-[11px] sm:text-xs font-bold text-[#64748B] flex items-center justify-end gap-1">
                    <span>{t('pending.monthExpenses')}</span>
                    <Receipt className="w-3.5 h-3.5 text-[#4B89F5]" />
                  </span>
                  <div className="flex items-baseline justify-end gap-1">
                    <span className="text-lg sm:text-2xl font-black font-mono tracking-tight text-[#0F172A] tabular-nums">
                      {totalDeductions.toLocaleString(locale, { maximumFractionDigits: 0 })}
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold text-[#64748B]">{currency}</span>
                  </div>
                </div>
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#EAF2FF] flex items-center justify-center text-[#2D6BE0] shrink-0 group-hover:scale-105 transition">
                  <ArrowUpLeft className="w-5 h-5" />
                </div>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Search Bar (Crisp White Pill) & Category Filter Chips */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Local Search Input */}
        <div className="relative flex-1 sm:max-w-xs order-first sm:order-last">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('pending.searchPlaceholder')}
            className="w-full pl-4 pr-10 py-2.5 rounded-full text-xs sm:text-sm bg-white/95 text-[#0F172A] placeholder-[#94A3B8] border border-white shadow-[0_8px_22px_-8px_rgba(30,58,108,0.14)] focus:outline-none focus:ring-2 focus:ring-[#4B89F5]/30"
          />
          <Search className="w-4 h-4 text-[#475569] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-full text-xs font-black transition shrink-0 cursor-pointer whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-gradient-to-r from-[#6EA4FC] to-[#3B78F0] text-white shadow-[0_6px_16px_-4px_rgba(59,120,240,0.45)]'
                : 'bg-white/82 text-[#475569] hover:text-[#0F172A] hover:bg-white shadow-xs border border-white/90'
            }`}
          >
            {t('common.all')} · {pendingRequests.length}
          </button>
          {CATEGORIES.map((cat) => {
            const count = pendingRequests.filter((r) => r.category === cat.id).length;
            if (count === 0 && selectedCategory !== cat.id) return null;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition shrink-0 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat.id
                    ? 'bg-gradient-to-r from-[#6EA4FC] to-[#3B78F0] text-white shadow-[0_6px_16px_-4px_rgba(59,120,240,0.45)]'
                    : 'bg-white/82 text-[#475569] hover:text-[#0F172A] hover:bg-white shadow-xs border border-white/90'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{categoryLabel(cat.id)}</span>
                <span className="opacity-75 text-[10px] tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Main Requests List (Crisp Frosted White Surface) */}
      <div className="glass-ui-card rounded-[28px] sm:rounded-3xl p-4 sm:p-6">
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-black text-[#0F172A]">
            {t('pending.listTitle')}
          </h3>
          <span className="text-xs font-bold text-[#64748B] tabular-nums">
            {filteredRequests.length} {t('pending.awaitingCount')}
          </span>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="py-10 sm:py-12 text-center">
            <div className="w-16 h-16 bg-[#EAF2FF] text-[#4B89F5] rounded-full flex items-center justify-center mx-auto mb-3 shadow-[0_8px_24px_-6px_rgba(75,137,245,0.28)]">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-base sm:text-lg font-black text-[#0F172A]">
              {t('pending.emptyTitle')}
            </h4>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1 max-w-sm mx-auto">
              {searchQuery ? t('pending.emptySearch') : t('pending.emptyAllDone')}
            </p>
            <button
              onClick={onOpenAddModal}
              className="btn-primary-blue mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>{t('nav.addRequest')}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredRequests.map((req) => {
              const categoryIcon = CATEGORIES.find((c) => c.id === req.category)?.icon || '🛒';

              return (
                <div
                  key={req.id}
                  id={`request-card-${req.id}`}
                  className="py-3 sm:py-3.5 flex items-center justify-between gap-3 group transition hover:bg-[#F4F7FC]/85 -mx-2 sm:-mx-3 px-2 sm:px-3 rounded-2xl"
                >
                  {/* Right side: Circular Icon + Title & Clean Metadata */}
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#EEF3FB] flex items-center justify-center text-lg shrink-0 shadow-xs">
                      <span>{categoryIcon}</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm sm:text-base font-bold text-[#0F172A] leading-snug truncate">
                          {req.title}
                        </h4>
                        {req.urgency === 'urgent' && (
                          <span className="text-[11px] font-black text-rose-600 shrink-0">
                            · {t('pending.urgent')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] font-medium mt-0.5 flex-wrap">
                        <span>{categoryLabel(req.category)}</span>
                        {req.quantity && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#2D6BE0] font-bold">{req.quantity}</span>
                          </>
                        )}
                        {req.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[200px] sm:max-w-md">{req.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Left side: Purchase CTA & Delete */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      id={`mark-purchased-btn-${req.id}`}
                      type="button"
                      onClick={() => onMarkPurchasedClick(req)}
                      className="btn-primary-blue px-3.5 sm:px-4 py-2 rounded-full text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4 text-white" />
                      <span>{t('pending.buy')}</span>
                    </button>

                    <button
                      id={`delete-request-btn-${req.id}`}
                      type="button"
                      onClick={() => {
                        if (confirm(`هل أنت متأكد من حذف طلب "${req.title}"؟`)) {
                          onDeleteRequest(req.id);
                        }
                      }}
                      className="p-2 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="حذف الطلب"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
