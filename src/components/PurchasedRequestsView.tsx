import React, { useState, useMemo } from 'react';
import { GroceryRequest, UserProfile, FixedExpenseItem, SavingsGoal } from '../types';
import { FixedExpensesModal } from './FixedExpensesModal';
import {
  getSalaryCycle,
  isDateInSalaryCycle,
  getSalaryCycleFromKey,
  getRecentSalaryCycles,
  getSavingsCycleBreakdown,
  SalaryCycleInfo,
} from '../utils/salaryCycle';
import { copyToClipboard } from '../utils/shareAndClipboard';
import { useI18n } from '../i18n/LanguageContext';
import {
  Wallet,
  TrendingUp,
  RotateCcw,
  Trash2,
  Calendar,
  Search,
  Share2,
  DollarSign,
  Receipt,
  Edit3,
  CheckCircle2,
  Circle,
  AlertTriangle,
  ArrowDownRight,
  Sparkles,
  ChevronDown,
  Lock,
  Users,
  FileText,
} from 'lucide-react';

interface PurchasedRequestsViewProps {
  requests: GroceryRequest[];
  currentUser: UserProfile;
  currency: string;
  monthlySalary?: number;
  salaryCycleStartDay?: number;
  shareSalaryWithHousehold?: boolean;
  onToggleShareSalary?: (share: boolean) => Promise<boolean>;
  fixedExpenses?: FixedExpenseItem[];
  savingsGoals?: SavingsGoal[];
  shareSavingsWithWife?: boolean;
  onUpdateSalary?: (salary: number) => Promise<boolean>;
  onAddFixedExpense?: (item: {
    title: string;
    amount: number;
    category?: string;
    dueDate?: string;
    notes?: string;
  }) => Promise<boolean>;
  onUpdateFixedExpenses?: (expenses: FixedExpenseItem[]) => Promise<boolean>;
  onToggleFixedExpensePaid?: (id: string) => Promise<boolean>;
  onDeleteFixedExpense?: (id: string) => Promise<boolean>;
  onReRequest: (title: string, category: string, quantity?: string) => Promise<unknown>;
  onUnpurchase: (requestId: string) => Promise<boolean>;
  onDeleteRequest: (requestId: string) => Promise<boolean>;
}

const CATEGORY_COLORS: Record<string, string> = {
  'بقالة ومواد غذائية': '#5D7A68',
  'خضار وفواكه': '#4B7A58',
  'لحوم ودواجن': '#C2564A',
  'منظفات ومستلزمات': '#8CA595',
  'مخبوزات وحلويات': '#D1835A',
  'صيدلية وعناية': '#B58A63',
  'سكن': '#465E4F',
  'الإيجار': '#465E4F',
  'فواتير': '#C8925A',
  'الكهرباء والمياه': '#C8925A',
  'رسوم والتزامات': '#788078',
  'رسوم التابعين': '#788078',
  'أقساط': '#A86246',
  'قسط سيارة': '#A86246',
  'مصروفات ثابتة': '#5D7A68',
  'أخرى': '#949C94',
};

const PIE_PALETTE = [
  '#5D7A68',
  '#D1835A',
  '#8CA595',
  '#C89F7A',
  '#465E4F',
  '#B56E52',
  '#7A9684',
  '#E0A482',
  '#788078',
  '#A58769',
];

export const PurchasedRequestsView: React.FC<PurchasedRequestsViewProps> = ({
  requests,
  currentUser,
  currency,
  monthlySalary = 12000,
  salaryCycleStartDay = 25,
  shareSalaryWithHousehold = false,
  onToggleShareSalary,
  fixedExpenses = [],
  savingsGoals = [],
  shareSavingsWithWife = false,
  onUpdateSalary,
  onAddFixedExpense,
  onUpdateFixedExpenses,
  onToggleFixedExpensePaid,
  onDeleteFixedExpense,
  onReRequest,
  onUnpurchase,
  onDeleteRequest,
}) => {
  const { dir, locale, t, categoryLabel } = useI18n();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('current');
  const [isFixedModalOpen, setIsFixedModalOpen] = useState(false);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);

  const activeFixedExpenses = Array.isArray(fixedExpenses) ? fixedExpenses : [];

  // Filter only purchased requests
  const purchasedRequests = useMemo(() => {
    return requests.filter((r) => r.status === 'purchased');
  }, [requests]);

  // Current active salary cycle based on today's date and customized cycle start day
  const currentSalaryCycle = useMemo(() => getSalaryCycle(new Date(), salaryCycleStartDay), [salaryCycleStartDay]);

  // Available salary cycles list
  const availableMonths = useMemo(() => {
    const cycleMap = new Map<string, SalaryCycleInfo>();

    // Always include current cycle
    const current = getSalaryCycle(new Date(), salaryCycleStartDay);
    cycleMap.set(current.key, current);

    // Add recent 6 cycles so user can easily switch
    const recent = getRecentSalaryCycles(6, salaryCycleStartDay);
    recent.forEach((c) => {
      cycleMap.set(c.key, c);
    });

    // Add any cycle present in purchased requests
    purchasedRequests.forEach((req) => {
      const d = req.purchasedAt ? new Date(req.purchasedAt) : new Date(req.createdAt);
      if (!isNaN(d.getTime())) {
        const c = getSalaryCycle(d, salaryCycleStartDay);
        cycleMap.set(c.key, c);
      }
    });

    return Array.from(cycleMap.values())
      .sort((a, b) => b.startDate.getTime() - a.startDate.getTime())
      .map((c) => ({
        key: c.key,
        label: c.label,
        shortLabel: c.shortLabel,
        dateRangeText: c.dateRangeText,
        monthName: c.monthName,
        nextMonthName: c.nextMonthName,
      }));
  }, [purchasedRequests, salaryCycleStartDay]);

  // Active cycle object for currently selected period
  const activeCycle = useMemo(() => {
    if (selectedMonth === 'current' || selectedMonth === 'all') {
      return currentSalaryCycle;
    }
    return getSalaryCycleFromKey(selectedMonth, salaryCycleStartDay);
  }, [selectedMonth, currentSalaryCycle, salaryCycleStartDay]);

  // Filter requests by salary cycle
  const monthFilteredRequests = useMemo(() => {
    if (selectedMonth === 'all') return purchasedRequests;
    const targetKey = selectedMonth === 'current' ? currentSalaryCycle.key : selectedMonth;
    return purchasedRequests.filter((r) => {
      const d = r.purchasedAt ? new Date(r.purchasedAt) : new Date(r.createdAt);
      if (isNaN(d.getTime())) return false;
      return isDateInSalaryCycle(d, targetKey, salaryCycleStartDay);
    });
  }, [purchasedRequests, selectedMonth, currentSalaryCycle.key, salaryCycleStartDay]);

  // Spending calculations for the selected period
  const totalPurchasesMonth = useMemo(() => {
    return monthFilteredRequests.reduce((sum, r) => sum + (r.price || 0), 0);
  }, [monthFilteredRequests]);

  // Categorize fixed expenses by payment check status
  const paidFixedExpenses = useMemo(() => {
    return activeFixedExpenses.filter((item) => Boolean(item.isPaid));
  }, [activeFixedExpenses]);

  const unpaidFixedExpenses = useMemo(() => {
    return activeFixedExpenses.filter((item) => !item.isPaid);
  }, [activeFixedExpenses]);

  // ONLY paid fixed expenses are deducted from the salary upon checkmark:
  // "عدم خصم المصروفات الثابته شهريا الا بعد وضع علامة شيك علي العنصر تفيد بان تم سداده فعليا"
  const totalPaidFixedExpensesMonth = useMemo(() => {
    return paidFixedExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [paidFixedExpenses]);

  const totalUnpaidFixedExpensesMonth = useMemo(() => {
    return unpaidFixedExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [unpaidFixedExpenses]);

  const totalAllFixedExpensesMonth = useMemo(() => {
    return activeFixedExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [activeFixedExpenses]);

  const isHusband = currentUser?.role === 'husband';
  const canSeeSalary = isHusband || Boolean(shareSalaryWithHousehold);
  const canSeeSavings = isHusband || (currentUser?.role === 'wife' && Boolean(shareSavingsWithWife));

  // Savings & investment deductions for the selected salary cycle
  const targetCycleKey = selectedMonth === 'all'
    ? 'all'
    : selectedMonth === 'current'
    ? currentSalaryCycle.key
    : selectedMonth;

  const savingsBreakdown = useMemo(() => {
    if (!canSeeSavings) {
      return { savingsTotal: 0, investmentTotal: 0, total: 0, entries: [] };
    }
    return getSavingsCycleBreakdown(savingsGoals, targetCycleKey, salaryCycleStartDay);
  }, [canSeeSavings, savingsGoals, targetCycleKey, salaryCycleStartDay]);

  // Backwards-compatible alias for paid fixed expenses (actually deducted)
  const totalFixedExpensesMonth = totalPaidFixedExpensesMonth;

  // Total monthly deducted expenses: purchases + ONLY PAID fixed expenses + savings/investment contributions
  const totalExpensesMonth = totalPurchasesMonth + totalPaidFixedExpensesMonth + savingsBreakdown.total;

  // Remaining salary balance
  const remainingSalary = monthlySalary - totalExpensesMonth;
  const isBudgetDeficit = remainingSalary < 0;
  const budgetSpentRatio = monthlySalary > 0 ? (totalExpensesMonth / monthlySalary) * 100 : 0;

  // Categories present in the current month's expenses
  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    monthFilteredRequests.forEach((r) => {
      if (r.category) cats.add(r.category);
    });
    return Array.from(cats);
  }, [monthFilteredRequests]);

  // Filtered purchases based on category and search query
  const filteredPurchases = useMemo(() => {
    return monthFilteredRequests.filter((req) => {
      const matchesCategory =
        selectedCategory === 'all' || req.category === selectedCategory;

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        req.title.toLowerCase().includes(q) ||
        req.category.toLowerCase().includes(q) ||
        (req.notes && req.notes.toLowerCase().includes(q)) ||
        (req.quantity && req.quantity.toLowerCase().includes(q));

      return matchesCategory && matchesSearch;
    });
  }, [monthFilteredRequests, selectedCategory, searchQuery]);

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('ar-EG', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const getRoleTitle = (role?: string) => {
    switch (role) {
      case 'husband': return 'الزوج 👨';
      case 'wife': return 'الزوجة 👩';
      case 'son': return 'الابن 👦';
      case 'daughter': return 'الابنة 👧';
      default: return 'فرد من العائلة';
    }
  };

  // Husband budget share action (علامة المشاركة لارساله اذا رغب)
  const shareHusbandBudget = async () => {
    let text = `💰 ملخص الراتب والمتبقي من الراتب:\n- الراتب الشهري: ${monthlySalary.toLocaleString('ar-SA')} ${currency}\n- المشتريات والثابتة: ${(totalPurchasesMonth + totalPaidFixedExpensesMonth).toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ${currency}\n`;
    if (savingsBreakdown.savingsTotal > 0) {
      text += `- الادخار: ${savingsBreakdown.savingsTotal.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ${currency}\n`;
    }
    if (savingsBreakdown.investmentTotal > 0) {
      text += `- الاستثمار: ${savingsBreakdown.investmentTotal.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ${currency}\n`;
    }
    text += `- إجمالي المستقطع: ${totalExpensesMonth.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ${currency}\n- المتبقي الصافي من الراتب: ${remainingSalary.toLocaleString('ar-SA', { maximumFractionDigits: 2 })} ${currency}\n- نسبة الاستهلاك: ${budgetSpentRatio.toFixed(1)}%`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'ملخص الراتب والمتبقي',
          text,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await copyToClipboard(text);
  };

  const copySummaryText = async () => {
    let text = `📊 ملخص ميزانية ومصروفات البيت:\n`;
    if (canSeeSalary) {
      text += `- الراتب الشهري: ${monthlySalary.toLocaleString('ar-SA')} ${currency}\n`;
      text += `- المتبقي الصافي من الراتب: ${remainingSalary.toFixed(2)} ${currency}\n`;
    }
    text += `- المصروفات الثابتة المسددة: ${totalPaidFixedExpensesMonth.toLocaleString('ar-SA')} ${currency} (${paidFixedExpenses.length} بنود)\n`;
    if (totalUnpaidFixedExpensesMonth > 0) {
      text += `- مصروفات ثابتة معلقة: ${totalUnpaidFixedExpensesMonth.toLocaleString('ar-SA')} ${currency} (${unpaidFixedExpenses.length} بنود)\n`;
    }
    text += `- مشتريات البيت: ${totalPurchasesMonth.toFixed(2)} ${currency}\n`;
    if (canSeeSavings && savingsBreakdown.savingsTotal > 0) {
      text += `- الادخار: ${savingsBreakdown.savingsTotal.toFixed(2)} ${currency}\n`;
    }
    if (canSeeSavings && savingsBreakdown.investmentTotal > 0) {
      text += `- الاستثمار: ${savingsBreakdown.investmentTotal.toFixed(2)} ${currency}\n`;
    }
    text += `- إجمالي المستقطع من الراتب: ${totalExpensesMonth.toFixed(2)} ${currency}\n`;
    if (canSeeSalary) {
      text += `- نسبة الاستهلاك: ${budgetSpentRatio.toFixed(1)}%\n`;
    }
    await copyToClipboard(text);
  };

  const getCategoryBadgeGradient = (category: string) => {
    switch (category) {
      case 'بقالة ومواد غذائية':
        return 'bg-gradient-to-br from-[#6E8D79] to-[#465E4F] text-white border border-white/50 shadow-[0_6px_16px_rgba(70,94,79,0.24)]';
      case 'خضار وفواكه':
        return 'bg-gradient-to-br from-[#7A9C72] to-[#4B7A58] text-white border border-white/50 shadow-[0_6px_16px_rgba(75,122,88,0.24)]';
      case 'لحوم ودواجن':
        return 'bg-gradient-to-br from-[#D6786B] to-[#C2564A] text-white border border-white/50 shadow-[0_6px_16px_rgba(194,86,74,0.22)]';
      case 'منظفات ومستلزمات':
        return 'bg-gradient-to-br from-[#8CA595] to-[#5D7A68] text-white border border-white/50 shadow-[0_6px_16px_rgba(93,122,104,0.22)]';
      case 'مخبوزات وحلويات':
        return 'bg-gradient-to-br from-[#E29E7A] to-[#D1835A] text-white border border-white/50 shadow-[0_6px_16px_rgba(209,131,90,0.24)]';
      case 'صيدلية وعناية':
        return 'bg-gradient-to-br from-[#B58C6F] to-[#8F654C] text-white border border-white/50 shadow-[0_6px_16px_rgba(143,101,76,0.22)]';
      default:
        return 'bg-gradient-to-br from-[#6E8D79] to-[#465E4F] text-white border border-white/50 shadow-[0_6px_16px_rgba(70,94,79,0.22)]';
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5" dir={dir}>
      {/* 1. Unified Budget Summary Hero Card (Signature Calm Olive Card) */}
      <div className="card-obsidian-featured relative overflow-hidden p-4 sm:p-6 rounded-[28px] sm:rounded-3xl space-y-4 text-white">
        <div
          aria-hidden="true"
          className="absolute -top-14 -left-14 w-44 h-44 rounded-full bg-white/10 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-16 -right-12 w-48 h-48 rounded-full bg-[#D1835A]/22 blur-3xl pointer-events-none"
        />
        {canSeeSalary ? (
          <>
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
              {/* Main Metric: Remaining Net */}
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                    isBudgetDeficit
                      ? 'bg-[#C2564A]/35 border-[#FFD1CA]/40 text-[#FFD1CA]'
                      : 'bg-white/18 border-white/25 text-white'
                  }`}
                >
                  <Wallet className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-white/80 block">
                    {t('purchased.remainingNet')}
                  </span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span
                      className={`text-2xl sm:text-3xl font-black font-mono tracking-tight tabular-nums ${
                        isBudgetDeficit ? 'text-[#FFD1CA]' : 'text-white'
                      }`}
                    >
                      {remainingSalary.toLocaleString(locale, { maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-xs font-bold text-white/80">{currency}</span>
                  </div>
                </div>
              </div>

              {/* Side numbers: Salary & Total Expenses + Actions */}
              <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/18">
                <div className="text-right">
                  <span className="text-[11px] text-white/75 block">{t('purchased.monthlySalary')}</span>
                  <span className="text-xs sm:text-sm font-black font-mono text-white tabular-nums">
                    {monthlySalary.toLocaleString(locale)} {currency}
                  </span>
                </div>
                <div className="h-7 w-px bg-white/20" />
                <div className="text-right">
                  <span className="text-[11px] text-white/75 block">
                    {savingsBreakdown.total > 0 ? t('purchased.totalDeducted') : t('purchased.totalExpenses')}
                  </span>
                  <span className="text-xs sm:text-sm font-black font-mono text-[#F7CBAE] tabular-nums">
                    {totalExpensesMonth.toLocaleString(locale, { maximumFractionDigits: 2 })} {currency}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 mr-1">
                  {isHusband && onToggleShareSalary && (
                    <button
                      type="button"
                      onClick={() => onToggleShareSalary(!shareSalaryWithHousehold)}
                      className={`p-2 rounded-full border transition cursor-pointer ${
                        shareSalaryWithHousehold
                          ? 'bg-white text-[#465E4F] border-white'
                          : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                      }`}
                      title={shareSalaryWithHousehold ? 'مشارك مع أفراد البيت' : 'خاص بالزوج فقط - انقر للمشاركة'}
                    >
                      {shareSalaryWithHousehold ? <Users className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={shareHusbandBudget}
                    className="p-2 rounded-full bg-[#D1835A] hover:bg-[#BE724A] border border-white/25 text-white transition cursor-pointer shadow-xs"
                    title="مشاركة ملخص الراتب والمتبقي"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div className="relative z-10 space-y-1.5">
              <div className="h-2.5 w-full bg-white/20 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    budgetSpentRatio > 100
                      ? 'bg-[#F09A8E]'
                      : budgetSpentRatio > 80
                      ? 'bg-[#E8B184]'
                      : 'bg-gradient-to-r from-[#E6B89A] to-[#FFFFFF]'
                  }`}
                  style={{ width: `${Math.min(100, budgetSpentRatio)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-white/80 tabular-nums">
                <span>{t('purchased.spentRatio', { ratio: budgetSpentRatio.toFixed(1) })}</span>
                <span>
                  {selectedMonth === 'all'
                    ? 'كل الفترات'
                    : `${t('purchased.currentCycle')}: ${activeCycle.shortLabel}`}
                </span>
              </div>
            </div>

            {/* Quick breakdown */}
            <div className="relative z-10 pt-2.5 border-t border-white/18 flex items-center justify-between text-xs text-white/85 flex-wrap gap-2">
              <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                <span className="text-xs font-medium tabular-nums">
                  {t('purchased.purchases')}: <strong className="text-white font-mono">{totalPurchasesMonth.toLocaleString(locale)} {currency}</strong>
                </span>
                {canSeeSavings && savingsBreakdown.savingsTotal > 0 && (
                  <span className="text-xs font-bold text-[#DCECE0] tabular-nums">
                    {t('purchased.savings')}: <strong className="font-mono text-white">{savingsBreakdown.savingsTotal.toLocaleString(locale)} {currency}</strong>
                  </span>
                )}
                {canSeeSavings && savingsBreakdown.investmentTotal > 0 && (
                  <span className="text-xs font-bold text-[#F7D7C2] tabular-nums">
                    {t('purchased.investment')}: <strong className="font-mono text-white">{savingsBreakdown.investmentTotal.toLocaleString(locale)} {currency}</strong>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsFixedModalOpen(true)}
                className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 transition cursor-pointer text-white text-xs font-bold flex items-center gap-1.5 tabular-nums"
              >
                <span>{t('purchased.fixedPaid')}: <strong className="font-mono">{totalPaidFixedExpensesMonth.toLocaleString(locale)} {currency}</strong></span>
                <span className="text-[11px] text-white/75">
                  · {paidFixedExpenses.length}/{activeFixedExpenses.length} {t('purchased.items')}
                </span>
              </button>
            </div>
          </>
        ) : (
          <div className="relative z-10 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/18 border border-white/25 flex items-center justify-center text-white shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-white/80 block">إجمالي مصروفات البيت</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl font-black font-mono text-white tabular-nums">
                    {totalExpensesMonth.toLocaleString('ar-SA', { maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-xs font-bold text-white/80">{currency}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFixedModalOpen(true)}
              className="px-4 py-2 rounded-full bg-white hover:bg-[#FAF7F2] text-xs text-[#465E4F] font-bold transition cursor-pointer shadow-xs"
            >
              عرض المصروفات الثابتة ({activeFixedExpenses.length})
            </button>
          </div>
        )}
      </div>

      {/* 2. Search & Category Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-2 rounded-full text-xs font-black transition cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#5D7A68] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.40)]'
                : 'bg-white/92 text-[#565E57] hover:text-[#232824] hover:bg-white border border-[#E5DDD0]/80'
            }`}
          >
            {t('common.all')} · {monthFilteredRequests.length}
          </button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#5D7A68] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.40)]'
                  : 'bg-white/92 text-[#565E57] hover:text-[#232824] hover:bg-white border border-[#E5DDD0]/80'
              }`}
            >
              {categoryLabel(cat)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap md:flex-nowrap">
          <div className="relative shrink-0">
            <Calendar className="w-3.5 h-3.5 text-[#565E57] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setSelectedCategory('all');
              }}
              aria-label="اختيار دورة المصروفات"
              className="bg-white border border-[#E5DDD0] text-[#232824] text-xs font-bold rounded-full py-2.5 pr-9 pl-8 appearance-none cursor-pointer outline-none shadow-[0_6px_16px_-6px_rgba(45,52,42,0.10)] max-w-[220px]"
            >
              <option value="current">
                {canSeeSalary
                  ? `${t('purchased.currentCycle')} (${currentSalaryCycle.shortLabel})`
                  : currentSalaryCycle.monthName}
              </option>
              {availableMonths
                .filter((m) => m.key !== currentSalaryCycle.key)
                .map((m) => (
                  <option key={m.key} value={m.key}>
                    {canSeeSalary ? m.label : m.monthName}
                  </option>
                ))}
              <option value="all">{t('reports.allPeriods')}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#565E57] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-md">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('purchased.searchPlaceholder')}
              className="w-full pl-4 pr-10 py-2.5 rounded-full bg-white border border-[#E5DDD0] text-[#232824] placeholder-[#949C94] text-xs sm:text-sm outline-none shadow-[0_6px_18px_-8px_rgba(45,52,42,0.10)] focus:ring-2 focus:ring-[#5D7A68]/25 focus:border-[#5D7A68] transition"
            />
            <Search className="w-4 h-4 text-[#767E76] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 3. Completed Purchases List */}
      {filteredPurchases.length === 0 ? (
        <div className="glass-ui-card p-10 rounded-[28px] text-center space-y-3">
          <p className="text-sm font-black text-[#232824]">
            {selectedMonth === 'current' && purchasedRequests.length > 0 && !searchQuery.trim() && selectedCategory === 'all'
              ? 'لا توجد مصروفات مسجلة في الدورة الحالية بعد'
              : t('purchased.emptyTitle')}
          </p>
          <p className="text-xs text-[#767E76]">
            {selectedMonth === 'current' && purchasedRequests.length > 0 && !searchQuery.trim() && selectedCategory === 'all'
              ? `بدأت دورة جديدة يوم ${salaryCycleStartDay} من الشهر، ومصروفاتك السابقة محفوظة بالكامل (${purchasedRequests.length}).`
              : t('purchased.emptySub')}
          </p>
          {selectedMonth !== 'all' && purchasedRequests.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth('all');
                setSelectedCategory('all');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#5D7A68] hover:bg-[#4B6655] text-white text-xs font-bold transition cursor-pointer shadow-xs"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>عرض جميع المشتريات ({purchasedRequests.length})</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredPurchases.map((req) => {
            const isExpanded = expandedExpenseId === req.id;
            const catColor = CATEGORY_COLORS[req.category] || '#5D7A68';
            const hasNotes = Boolean(req.notes && req.notes.trim());

            return (
              <div
                key={req.id}
                className={`rounded-3xl border transition-all duration-200 overflow-hidden backdrop-blur-xl ${
                  isExpanded
                    ? 'bg-white border-[#5D7A68]/35 shadow-[0_16px_34px_-12px_rgba(45,52,42,0.14)]'
                    : 'bg-white/95 border-[#E8E0D4] hover:bg-white shadow-[0_8px_22px_-10px_rgba(45,52,42,0.08)]'
                }`}
              >
                {/* Compact Row Header */}
                <div
                  onClick={() => setExpandedExpenseId(isExpanded ? null : req.id)}
                  className="flex items-center justify-between gap-2.5 p-3.5 sm:px-4 cursor-pointer select-none transition hover:bg-[#FAF7F2]"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedExpenseId(isExpanded ? null : req.id);
                    }
                  }}
                  aria-expanded={isExpanded}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-black shadow-xs"
                      style={{
                        background: `linear-gradient(135deg, ${catColor}, ${catColor}CC)`,
                      }}
                    >
                      {(req.category || 'م').slice(0, 1)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-[#232824] text-xs sm:text-sm truncate">
                          {req.title}
                        </span>
                        {hasNotes && (
                          <span className="text-[#5D7A68] shrink-0" title="يوجد وصف / ملاحظات">
                            <FileText className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#767E76] font-medium mt-0.5 flex-wrap">
                        {(req.purchasedAt || req.createdAt) && (
                          <span>{formatDate(req.purchasedAt || req.createdAt)}</span>
                        )}
                        {req.category && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{req.category}</span>
                          </>
                        )}
                        {req.quantity && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{req.quantity}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-left font-mono font-black text-xs sm:text-sm text-[#232824] tabular-nums" dir="ltr">
                      <span>- {(req.price || 0).toLocaleString('ar-SA', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</span>
                      <span className="text-[10px] font-sans font-bold text-[#767E76] ml-1">{currency}</span>
                    </div>

                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[#949C94] transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#465E4F] bg-[#E7EFE9]' : ''
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="p-4 bg-[#FAF7F2] border-t border-[#EFE9DF] space-y-3 animate-fadeIn">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-white p-2.5 rounded-2xl border border-[#ECE4D6]">
                        <span className="text-[10px] text-[#767E76] block">التصنيف</span>
                        <span className="font-bold text-[#232824] text-xs mt-0.5 block truncate">
                          {req.category || 'غير محدد'}
                        </span>
                      </div>

                      <div className="bg-white p-2.5 rounded-2xl border border-[#ECE4D6]">
                        <span className="text-[10px] text-[#767E76] block">الكمية</span>
                        <span className="font-bold text-[#D1835A] text-xs mt-0.5 block truncate">
                          {req.quantity || 'غير محددة'}
                        </span>
                      </div>

                      <div className="bg-white p-2.5 rounded-2xl border border-[#ECE4D6]">
                        <span className="text-[10px] text-[#767E76] block">تاريخ الشراء</span>
                        <span className="font-bold text-[#232824] text-xs mt-0.5 block truncate">
                          {formatDate(req.purchasedAt || req.createdAt)}
                        </span>
                      </div>

                      <div className="bg-white p-2.5 rounded-2xl border border-[#ECE4D6]">
                        <span className="text-[10px] text-[#767E76] block">حالة الطلب</span>
                        <span className="font-bold text-[#4B7A58] text-xs mt-0.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>تم الشراء</span>
                        </span>
                      </div>
                    </div>

                    {hasNotes ? (
                      <div className="bg-white rounded-2xl p-3 border border-[#ECE4D6] space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5D7A68]">
                          <FileText className="w-3.5 h-3.5" />
                          <span>الوصف والملاحظات:</span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#565E57] leading-relaxed whitespace-pre-wrap break-words font-medium pr-5">
                          {req.notes}
                        </p>
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#767E76] px-1">
                        لا توجد ملاحظات إضافية مسجلة لهذا المصروف.
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-[#E5DDD0] flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnpurchase(req.id);
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#565E57] text-xs font-bold transition cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>إرجاع للطلبات</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReRequest(req.title, req.category, req.quantity);
                          }}
                          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E7EFE9] hover:bg-[#DCE7DE] text-[#465E4F] text-xs font-bold transition cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>طلب مرة أخرى</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`هل أنت متأكد من حذف (${req.title}) نهائياً؟`)) {
                            onDeleteRequest(req.id);
                          }
                        }}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FBECE9] hover:bg-[#F5D8D3] text-[#C2564A] text-xs font-bold transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف نهائي</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fixed Expenses Management Modal */}
      {onAddFixedExpense && onUpdateFixedExpenses && onToggleFixedExpensePaid && onDeleteFixedExpense && (
        <FixedExpensesModal
          isOpen={isFixedModalOpen}
          fixedExpenses={activeFixedExpenses}
          currency={currency}
          salaryCycleStartDay={salaryCycleStartDay}
          currentUser={currentUser}
          onAddFixedExpense={onAddFixedExpense}
          onUpdateFixedExpenses={onUpdateFixedExpenses}
          onTogglePaid={onToggleFixedExpensePaid}
          onDeleteFixedExpense={onDeleteFixedExpense}
          onClose={() => setIsFixedModalOpen(false)}
        />
      )}
    </div>
  );
};
