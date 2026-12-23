import React, { useState, useMemo } from 'react';
import {
  PieChart as PieChartIcon,
  BarChart3,
  Share2,
  TrendingUp,
  Receipt,
  ShoppingBag,
  DollarSign,
  Users,
  ChevronDown,
  CheckCircle2,
  Calendar,
  PiggyBank,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { GroceryRequest, UserProfile, FixedExpenseItem, SavingsGoal } from '../types';
import {
  getSalaryCycle,
  getRecentSalaryCycles,
  getSalaryCycleFromKey,
  isDateInSalaryCycle,
  getSavingsCycleBreakdown,
  parseContributionDate,
  SalaryCycleInfo,
} from '../utils/salaryCycle';
import { copyToClipboard } from '../utils/shareAndClipboard';
import { useI18n } from '../i18n/LanguageContext';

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
  'مصروفات ثابتة': '#8CA595',
  'ادخار': '#5D7A68',
  'استثمار': '#D1835A',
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

interface ReportsViewProps {
  requests: GroceryRequest[];
  currentUser: UserProfile;
  currency: string;
  monthlySalary?: number;
  salaryCycleStartDay?: number;
  shareSalaryWithHousehold?: boolean;
  fixedExpenses?: FixedExpenseItem[];
  savingsGoals?: SavingsGoal[];
  shareSavingsWithWife?: boolean;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  requests,
  currentUser,
  currency,
  monthlySalary = 12000,
  salaryCycleStartDay = 25,
  shareSalaryWithHousehold = false,
  fixedExpenses = [],
  savingsGoals = [],
  shareSavingsWithWife = false,
}) => {
  const { dir, locale, t, roleLabel, categoryLabel } = useI18n();
  const fmtPct = (value: number, digits = 1) =>
    `${value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
  const isHusband = currentUser?.role === 'husband';
  const canSeeSalary = isHusband || Boolean(shareSalaryWithHousehold);
  const canSeeSavings = isHusband || (currentUser?.role === 'wife' && Boolean(shareSavingsWithWife));

  const [selectedMonth, setSelectedMonth] = useState<string>('current');
  const [chartView, setChartView] = useState<'pie' | 'bar'>('pie');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const activeFixedExpenses = Array.isArray(fixedExpenses) ? fixedExpenses : [];

  const purchasedRequests = useMemo(() => {
    return requests.filter((r) => r.status === 'purchased');
  }, [requests]);

  const currentSalaryCycle = useMemo(() => getSalaryCycle(new Date(), salaryCycleStartDay), [salaryCycleStartDay]);

  const availableMonths = useMemo(() => {
    const cycleMap = new Map<string, SalaryCycleInfo>();
    const current = getSalaryCycle(new Date(), salaryCycleStartDay);
    cycleMap.set(current.key, current);

    const recent = getRecentSalaryCycles(6, salaryCycleStartDay);
    recent.forEach((c) => cycleMap.set(c.key, c));

    purchasedRequests.forEach((req) => {
      const d = req.purchasedAt ? new Date(req.purchasedAt) : new Date(req.createdAt);
      if (!isNaN(d.getTime())) {
        const c = getSalaryCycle(d, salaryCycleStartDay);
        cycleMap.set(c.key, c);
      }
    });

    if (canSeeSavings && Array.isArray(savingsGoals)) {
      savingsGoals.forEach((goal) => {
        (goal.contributions || []).forEach((c) => {
          const d = parseContributionDate(c.date);
          if (d) {
            const cInfo = getSalaryCycle(d, salaryCycleStartDay);
            cycleMap.set(cInfo.key, cInfo);
          }
        });
      });
    }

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
  }, [purchasedRequests, salaryCycleStartDay, canSeeSavings, savingsGoals]);

  const activeCycle = useMemo(() => {
    if (selectedMonth === 'current' || selectedMonth === 'all') {
      return currentSalaryCycle;
    }
    return getSalaryCycleFromKey(selectedMonth, salaryCycleStartDay);
  }, [selectedMonth, currentSalaryCycle, salaryCycleStartDay]);

  const monthFilteredRequests = useMemo(() => {
    if (selectedMonth === 'all') return purchasedRequests;
    const targetKey = selectedMonth === 'current' ? currentSalaryCycle.key : selectedMonth;
    return purchasedRequests.filter((r) => {
      const d = r.purchasedAt ? new Date(r.purchasedAt) : new Date(r.createdAt);
      if (isNaN(d.getTime())) return false;
      return isDateInSalaryCycle(d, targetKey, salaryCycleStartDay);
    });
  }, [purchasedRequests, selectedMonth, currentSalaryCycle.key, salaryCycleStartDay]);

  const totalPurchasesMonth = useMemo(() => {
    return monthFilteredRequests.reduce((sum, r) => sum + (r.price || 0), 0);
  }, [monthFilteredRequests]);

  const paidFixedExpenses = useMemo(() => {
    return activeFixedExpenses.filter((item) => Boolean(item.isPaid));
  }, [activeFixedExpenses]);

  const totalPaidFixedExpensesMonth = useMemo(() => {
    return paidFixedExpenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }, [paidFixedExpenses]);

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

  const totalCashExpensesMonth = totalPurchasesMonth + totalPaidFixedExpensesMonth;
  const totalExpensesMonth = totalCashExpensesMonth + savingsBreakdown.total;
  const budgetSpentRatio = monthlySalary > 0 ? (totalExpensesMonth / monthlySalary) * 100 : 0;

  const husbandSpent = useMemo(() => {
    return monthFilteredRequests
      .filter((r) => r.purchasedBy?.role === 'husband')
      .reduce((sum, r) => sum + (r.price || 0), 0);
  }, [monthFilteredRequests]);

  const wifeSpent = useMemo(() => {
    return monthFilteredRequests
      .filter((r) => r.purchasedBy?.role === 'wife')
      .reduce((sum, r) => sum + (r.price || 0), 0);
  }, [monthFilteredRequests]);

  const childrenSpent = useMemo(() => {
    return monthFilteredRequests
      .filter((r) => r.purchasedBy?.role === 'son' || r.purchasedBy?.role === 'daughter')
      .reduce((sum, r) => sum + (r.price || 0), 0);
  }, [monthFilteredRequests]);

  const pieChartData = useMemo(() => {
    const catMap = new Map<string, number>();

    monthFilteredRequests.forEach((req) => {
      const cat = req.category || 'أخرى';
      catMap.set(cat, (catMap.get(cat) || 0) + (req.price || 0));
    });

    paidFixedExpenses.forEach((fix) => {
      const cat = fix.title || fix.category || 'مصروفات ثابتة';
      catMap.set(cat, (catMap.get(cat) || 0) + (Number(fix.amount) || 0));
    });

    if (canSeeSavings && savingsBreakdown.savingsTotal > 0) {
      catMap.set('ادخار', (catMap.get('ادخار') || 0) + savingsBreakdown.savingsTotal);
    }

    if (canSeeSavings && savingsBreakdown.investmentTotal > 0) {
      catMap.set('استثمار', (catMap.get('استثمار') || 0) + savingsBreakdown.investmentTotal);
    }

    return Array.from(catMap.entries())
      .filter(([_, val]) => val > 0)
      .map(([name, value], idx) => ({
        name,
        value: Number(value.toFixed(2)),
        color: CATEGORY_COLORS[name] || PIE_PALETTE[idx % PIE_PALETTE.length],
      }))
      .sort((a, b) => b.value - a.value);
  }, [monthFilteredRequests, paidFixedExpenses, canSeeSavings, savingsBreakdown.savingsTotal, savingsBreakdown.investmentTotal]);

  const monthlyBarData = useMemo(() => {
    const recentCycles = getRecentSalaryCycles(6, salaryCycleStartDay).reverse();
    const cycleDataMap = new Map<
      string,
      { month: string; purchases: number; fixed: number; savings: number; investment: number; total: number }
    >();

    recentCycles.forEach((c) => {
      cycleDataMap.set(c.key, {
        month: c.chartLabel,
        purchases: 0,
        fixed: totalPaidFixedExpensesMonth,
        savings: 0,
        investment: 0,
        total: totalPaidFixedExpensesMonth,
      });
    });

    purchasedRequests.forEach((req) => {
      const d = req.purchasedAt ? new Date(req.purchasedAt) : new Date(req.createdAt);
      if (!isNaN(d.getTime())) {
        const cycle = getSalaryCycle(d, salaryCycleStartDay);
        const entry = cycleDataMap.get(cycle.key);
        if (entry) {
          entry.purchases += req.price || 0;
          entry.total += req.price || 0;
        }
      }
    });

    if (canSeeSavings && Array.isArray(savingsGoals)) {
      savingsGoals.forEach((goal) => {
        (goal.contributions || []).forEach((c) => {
          const amount = Number(c.amount) || 0;
          if (amount <= 0) return;
          const d = parseContributionDate(c.date);
          if (!d) return;
          const cycle = getSalaryCycle(d, salaryCycleStartDay);
          const entry = cycleDataMap.get(cycle.key);
          if (entry) {
            if (goal.type === 'investment') {
              entry.investment += amount;
            } else {
              entry.savings += amount;
            }
            entry.total += amount;
          }
        });
      });
    }

    return Array.from(cycleDataMap.values()).map((m) => ({
      ...m,
      purchases: Number(m.purchases.toFixed(0)),
      fixed: Number(m.fixed.toFixed(0)),
      savings: Number(m.savings.toFixed(0)),
      investment: Number(m.investment.toFixed(0)),
      total: Number(m.total.toFixed(0)),
      salary: monthlySalary,
    }));
  }, [purchasedRequests, totalPaidFixedExpensesMonth, monthlySalary, salaryCycleStartDay, canSeeSavings, savingsGoals]);

  const copySummaryText = async () => {
    let text = `📊 تقرير مصروفات البيت وتحليل الميزانية:\n`;
    text += `🗓️ الفترة: ${selectedMonth === 'all' ? 'كل الفترات' : canSeeSalary ? activeCycle.label : `شهر ${activeCycle.monthName}`}\n`;
    if (canSeeSalary) {
      text += `- الراتب الشهري: ${monthlySalary.toLocaleString('ar-SA')} ${currency}\n`;
    }
    text += `- مشتريات البيت: ${totalPurchasesMonth.toFixed(2)} ${currency}\n`;
    text += `- المصروفات الثابتة المسددة: ${totalPaidFixedExpensesMonth.toLocaleString('ar-SA')} ${currency}\n`;
    if (canSeeSavings && savingsBreakdown.savingsTotal > 0) {
      text += `- ادخار: ${savingsBreakdown.savingsTotal.toFixed(2)} ${currency}\n`;
    }
    if (canSeeSavings && savingsBreakdown.investmentTotal > 0) {
      text += `- استثمار: ${savingsBreakdown.investmentTotal.toFixed(2)} ${currency}\n`;
    }
    text += `- إجمالي المستقطع من الراتب: ${totalExpensesMonth.toFixed(2)} ${currency}\n`;
    if (canSeeSalary) {
      text += `- المتبقي الصافي من الراتب: ${(monthlySalary - totalExpensesMonth).toFixed(2)} ${currency}\n`;
      text += `- نسبة الاستهلاك: ${fmtPct(budgetSpentRatio)}\n`;
    }
    text += `- إنفاق الزوج: ${husbandSpent.toFixed(2)} ${currency}\n`;
    text += `- إنفاق الزوجة: ${wifeSpent.toFixed(2)} ${currency}\n`;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    }
  };


  const CustomBarTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0]?.payload;
      return (
        <div className="bg-white border border-[#E5DDD0] p-3 rounded-2xl shadow-lg text-right text-xs space-y-1">
          <span className="font-black text-[#232824] block pb-1 border-b border-[#EFE9DF]">{label}</span>
          <div className="flex justify-between gap-3 text-[#465E4F]">
            <span>مشتريات البيت:</span>
            <span className="font-mono font-bold tabular-nums">{data.purchases} {currency}</span>
          </div>
          <div className="flex justify-between gap-3 text-[#8CA595]">
            <span>المصروفات الثابتة:</span>
            <span className="font-mono font-bold tabular-nums">{data.fixed} {currency}</span>
          </div>
          {canSeeSavings && data.savings > 0 && (
            <div className="flex justify-between gap-3 text-[#4B7A58]">
              <span>ادخار:</span>
              <span className="font-mono font-bold tabular-nums">{data.savings} {currency}</span>
            </div>
          )}
          {canSeeSavings && data.investment > 0 && (
            <div className="flex justify-between gap-3 text-[#D1835A]">
              <span>استثمار:</span>
              <span className="font-mono font-bold tabular-nums">{data.investment} {currency}</span>
            </div>
          )}
          <div className="flex justify-between gap-3 text-[#232824] font-bold pt-1 border-t border-[#EFE9DF]">
            <span>إجمالي المستقطع:</span>
            <span className="font-mono tabular-nums">{data.total} {currency}</span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-4 sm:space-y-5" dir={dir}>
      {/* 1. Analytics Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#232824] tracking-tight">
            {t('reports.title')}
          </h2>
          <p className="text-xs sm:text-sm text-[#767E76] mt-0.5">
            {t('reports.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 text-[#565E57] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setSelectedCategory(null);
              }}
              className="bg-white border border-[#E5DDD0] text-[#232824] text-xs font-bold rounded-full py-2 pr-9 pl-8 appearance-none cursor-pointer outline-none shadow-[0_6px_16px_-6px_rgba(45,52,42,0.10)] max-w-[230px]"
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

          <button
            type="button"
            onClick={copySummaryText}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FAF7F2] border border-[#E5DDD0] text-[#565E57] hover:text-[#232824] transition cursor-pointer text-xs font-bold shadow-[0_6px_16px_-6px_rgba(45,52,42,0.10)]"
            title={t('reports.copyReport')}
          >
            <Share2 className="w-3.5 h-3.5 text-[#5D7A68]" />
            <span className="hidden sm:inline">{copiedSummary ? t('common.copied') : t('reports.copyReport')}</span>
          </button>
        </div>
      </div>

      {/* 2. Top Metric Highlights */}
      <div className={`grid grid-cols-2 ${canSeeSavings ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4'} gap-2.5 sm:gap-4`}>
        <div className="glass-ui-card px-3.5 py-3 sm:p-4 rounded-3xl space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
            <Receipt className="w-3.5 h-3.5 text-[#C2564A]" />
            <span>{savingsBreakdown.total > 0 ? t('reports.totalDeducted') : t('reports.totalExpenses')}</span>
          </div>
          <p className="text-base sm:text-2xl font-black font-mono leading-tight text-[#232824] tabular-nums">
            {totalExpensesMonth.toLocaleString(locale, { maximumFractionDigits: 1 })}
            <span className="text-[10px] font-sans font-bold text-[#767E76] ms-1">{currency}</span>
          </p>
        </div>

        <div className="glass-ui-card px-3.5 py-3 sm:p-4 rounded-3xl space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
            <ShoppingBag className="w-3.5 h-3.5 text-[#5D7A68]" />
            <span>{t('reports.purchases')}</span>
          </div>
          <p className="text-base sm:text-2xl font-black font-mono leading-tight text-[#465E4F] tabular-nums">
            {totalPurchasesMonth.toLocaleString(locale, { maximumFractionDigits: 1 })}
            <span className="text-[10px] font-sans font-bold text-[#767E76] ms-1">{currency}</span>
          </p>
        </div>

        <div className="glass-ui-card px-3.5 py-3 sm:p-4 rounded-3xl space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
            <DollarSign className="w-3.5 h-3.5 text-[#D1835A]" />
            <span>{t('reports.fixed')}</span>
          </div>
          <p className="text-base sm:text-2xl font-black font-mono leading-tight text-[#B96D46] tabular-nums">
            {totalPaidFixedExpensesMonth.toLocaleString(locale)}
            <span className="text-[10px] font-sans font-bold text-[#767E76] ms-1">{currency}</span>
          </p>
        </div>

        <div className="glass-ui-card px-3.5 py-3 sm:p-4 rounded-3xl space-y-0.5">
          {canSeeSalary ? (
            <>
              <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
                <TrendingUp className="w-3.5 h-3.5 text-[#C88A3B]" />
                <span>{t('reports.ratio')}</span>
              </div>
              <p
                className={`text-base sm:text-2xl font-black font-mono leading-tight tabular-nums ${
                  budgetSpentRatio > 100
                    ? 'text-[#C2564A]'
                    : budgetSpentRatio > 80
                    ? 'text-[#C88A3B]'
                    : 'text-[#232824]'
                }`}
              >
                {budgetSpentRatio.toFixed(1)}%
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4B7A58]" />
                <span>{t('reports.completedOrders')}</span>
              </div>
              <p className="text-base sm:text-2xl font-black font-mono leading-tight text-[#4B7A58] tabular-nums">
                {monthFilteredRequests.length}
              </p>
            </>
          )}
        </div>

        {canSeeSavings && (
          <div className="glass-ui-card px-3.5 py-3 sm:p-4 rounded-3xl space-y-0.5 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs text-[#767E76] font-medium">
              <span>{t('reports.savingsAndInv')}</span>
            </div>
            <p className="text-base sm:text-2xl font-black font-mono leading-tight text-[#4B7A58] tabular-nums">
              {savingsBreakdown.total.toLocaleString(locale, { maximumFractionDigits: 1 })}
              <span className="text-[10px] font-sans font-bold text-[#767E76] ms-1">{currency}</span>
            </p>
            {(savingsBreakdown.savingsTotal > 0 || savingsBreakdown.investmentTotal > 0) && (
              <p className="text-[10px] text-[#767E76] font-semibold tabular-nums">
                {savingsBreakdown.savingsTotal > 0 && `${t('reports.savings')}: ${savingsBreakdown.savingsTotal.toLocaleString(locale)}`}
                {savingsBreakdown.savingsTotal > 0 && savingsBreakdown.investmentTotal > 0 && ' · '}
                {savingsBreakdown.investmentTotal > 0 && `${t('reports.investment')}: ${savingsBreakdown.investmentTotal.toLocaleString(locale)}`}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 3. Main Analytics Chart Card */}
      <div className="glass-ui-card p-4 sm:p-6 rounded-[28px] sm:rounded-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE9DF]">
          <div>
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-[#5D7A68]" />
              <h3 className="text-sm sm:text-base font-black text-[#232824]">
                {t('reports.chartTitle')}
              </h3>
            </div>
            <p className="text-xs text-[#767E76] mt-0.5">
              {t('reports.chartSubtitle')}
            </p>
          </div>

          <div className="segmented-obsidian flex items-center gap-1 p-1 rounded-full">
            <button
              type="button"
              onClick={() => setChartView('pie')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black transition cursor-pointer ${
                chartView === 'pie'
                  ? 'bg-[#5D7A68] text-white shadow-[0_4px_12px_rgba(70,94,79,0.28)]'
                  : 'text-[#565E57] hover:text-[#232824]'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
              <span>{t('reports.pieTab')}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartView('bar')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black transition cursor-pointer ${
                chartView === 'bar'
                  ? 'bg-[#5D7A68] text-white shadow-[0_4px_12px_rgba(70,94,79,0.28)]'
                  : 'text-[#565E57] hover:text-[#232824]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t('reports.barTab')}</span>
            </button>
          </div>
        </div>

        {chartView === 'pie' ? (
          pieChartData.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#767E76]">
              {t('reports.noData')}
            </div>
          ) : (
            (() => {
              const activeSlice = selectedCategory
                ? pieChartData.find((c) => c.name === selectedCategory) || null
                : null;
              const activePercent =
                activeSlice && totalExpensesMonth > 0
                  ? (activeSlice.value / totalExpensesMonth) * 100
                  : null;

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-7 h-56 sm:h-80 w-full relative select-none [&_svg]:outline-none [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none [&_path]:outline-none [&_g]:outline-none">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={68}
                          outerRadius={106}
                          paddingAngle={3}
                          stroke="#FFFFFF"
                          strokeWidth={3}
                          isAnimationActive={true}
                          onClick={(entry: any) => {
                            if (!entry?.name) return;
                            setSelectedCategory((prev) => (prev === entry.name ? null : entry.name));
                          }}
                          className="cursor-pointer outline-none"
                        >
                          {pieChartData.map((entry, index) => {
                            const isSelected = activeSlice?.name === entry.name;
                            const isDimmed = activeSlice !== null && !isSelected;
                            return (
                              <Cell
                                key={`cell-${index}`}
                                fill={entry.color}
                                fillOpacity={isDimmed ? 0.35 : 1}
                                stroke={isSelected ? '#232824' : '#FFFFFF'}
                                strokeWidth={isSelected ? 2.5 : 3}
                                style={{ outline: 'none', transition: 'fill-opacity 0.2s ease' }}
                              />
                            );
                          })}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>

                    {/* Clean center summary — switches seamlessly to selected category */}
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSlice) setSelectedCategory(null);
                      }}
                      className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[124px] text-center flex flex-col items-center justify-center rounded-full px-2 py-1 focus:outline-none ${
                        activeSlice ? 'cursor-pointer' : 'pointer-events-none'
                      }`}
                    >
                      {activeSlice ? (
                        <>
                          <span
                            className="w-2.5 h-2.5 rounded-full mb-1 shrink-0"
                            style={{ backgroundColor: activeSlice.color }}
                          />
                          <span className="text-[11px] text-[#565E57] font-bold leading-tight max-w-[114px] truncate">
                            {categoryLabel(activeSlice.name)}
                          </span>
                          <span className="text-base sm:text-lg font-black font-mono text-[#232824] leading-tight mt-0.5 tabular-nums">
                            {activeSlice.value.toLocaleString(locale, { maximumFractionDigits: 1 })}
                          </span>
                          <span className="text-[10px] text-[#5D7A68] font-bold leading-tight tabular-nums">
                            {currency} · {fmtPct(activePercent)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] text-[#767E76] font-bold block leading-tight">
                            {savingsBreakdown.total > 0 ? t('reports.totalDeducted') : t('reports.totalExpenses')}
                          </span>
                          <span className="text-base sm:text-lg font-black font-mono text-[#232824] block mt-0.5 tabular-nums">
                            {totalExpensesMonth.toLocaleString(locale, { maximumFractionDigits: 0 })}
                          </span>
                          <span className="text-[10px] text-[#5D7A68] font-bold block">{currency}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="lg:col-span-5 space-y-2 lg:max-h-72 lg:overflow-y-auto lg:pr-1">
                    {pieChartData.map((cat) => {
                      const percent = totalExpensesMonth > 0 ? (cat.value / totalExpensesMonth) * 100 : 0;
                      const isSelected = activeSlice?.name === cat.name;
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => setSelectedCategory((prev) => (prev === cat.name ? null : cat.name))}
                          className={`w-full px-3 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-y-2 text-xs transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#E7EFE9] border-[#5D7A68] shadow-[0_4px_12px_-4px_rgba(70,94,79,0.20)]'
                              : 'bg-[#FAF7F2] border-[#EFE9DF] hover:bg-[#F3EDE3]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                            <span className="font-bold text-[#232824] truncate">{categoryLabel(cat.name)}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="font-mono font-bold text-[#232824]">
                              {cat.value.toLocaleString(locale)} {currency}
                            </span>
                            <span className={`text-[11px] font-bold ${isSelected ? 'text-[#465E4F]' : 'text-[#767E76]'}`}>
                              · {fmtPct(percent)}
                            </span>
                          </div>
                          <span className="block w-full h-1.5 rounded-full bg-[#EFE9DF] overflow-hidden">
                            <span
                              className="block h-full rounded-full transition-all duration-500"
                              style={{ width: `${percent}%`, backgroundColor: cat.color }}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          )
        ) : (
          <div className="h-72 sm:h-80 w-full pt-2 [&_svg]:outline-none [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyBarData} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(93,122,104,0.16)" vertical={false} />
                <XAxis dataKey="month" stroke="#767E76" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#767E76" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val) => `${val}`} />
                <Tooltip content={<CustomBarTooltip />} wrapperStyle={{ zIndex: 40, outline: 'none' }} />
                <Bar dataKey="purchases" name={t('reports.purchases')} fill="#5D7A68" radius={[4, 4, 0, 0]} stackId="a" />
                <Bar dataKey="fixed" name={t('reports.fixed')} fill="#A3B9AA" radius={[4, 4, 0, 0]} stackId="a" />
                {canSeeSavings && (
                  <Bar dataKey="savings" name={t('reports.savings')} fill="#4B7A58" radius={[4, 4, 0, 0]} stackId="a" />
                )}
                {canSeeSavings && (
                  <Bar dataKey="investment" name={t('reports.investment')} fill="#D1835A" radius={[8, 8, 0, 0]} stackId="a" />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 4. Family Spending Distribution */}
      <div className="glass-ui-card p-4 sm:p-5 rounded-[28px] sm:rounded-3xl space-y-3">
        <div className="flex items-center gap-2 text-[#232824] font-black text-sm">
          <Users className="w-4 h-4 text-[#5D7A68]" />
          <span>{t('reports.familyDistribution')}</span>
        </div>

        {/* Segmented share bar */}
        <div className="flex h-3.5 rounded-full overflow-hidden bg-[#EFE9DF]" dir="ltr">
          {husbandSpent > 0 && (
            <div className="h-full bg-[#5D7A68] transition-all duration-500" style={{ flex: `${husbandSpent} 1 0%` }} />
          )}
          {wifeSpent > 0 && (
            <div className="h-full bg-[#D1835A] transition-all duration-500" style={{ flex: `${wifeSpent} 1 0%` }} />
          )}
          {childrenSpent > 0 && (
            <div className="h-full bg-[#C9A86A] transition-all duration-500" style={{ flex: `${childrenSpent} 1 0%` }} />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="space-y-0.5">
            <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#465E4F]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#5D7A68] shrink-0" />
              {roleLabel('husband')} 👨
            </span>
            <span className="block text-sm sm:text-base font-black font-mono text-[#232824] tabular-nums">
              {husbandSpent.toLocaleString(locale, { maximumFractionDigits: 1 })} <span className="text-[10px] font-bold text-[#565E57]">{currency}</span>
            </span>
            <span className="block text-[11px] text-[#767E76] tabular-nums">
              {fmtPct(totalPurchasesMonth > 0 ? (husbandSpent / totalPurchasesMonth) * 100 : 0, 0)} {t('reports.ofPurchases')}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#B96D46]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D1835A] shrink-0" />
              {roleLabel('wife')} 👩
            </span>
            <span className="block text-sm sm:text-base font-black font-mono text-[#232824] tabular-nums">
              {wifeSpent.toLocaleString(locale, { maximumFractionDigits: 1 })} <span className="text-[10px] font-bold text-[#565E57]">{currency}</span>
            </span>
            <span className="block text-[11px] text-[#767E76] tabular-nums">
              {fmtPct(totalPurchasesMonth > 0 ? (wifeSpent / totalPurchasesMonth) * 100 : 0, 0)} {t('reports.ofPurchases')}
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#6E5C46]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C9A86A] shrink-0" />
              {t('reports.children')} 👦👧
            </span>
            <span className="block text-sm sm:text-base font-black font-mono text-[#232824] tabular-nums">
              {childrenSpent.toLocaleString(locale, { maximumFractionDigits: 1 })} <span className="text-[10px] font-bold text-[#565E57]">{currency}</span>
            </span>
            <span className="block text-[11px] text-[#767E76] tabular-nums">
              {fmtPct(totalPurchasesMonth > 0 ? (childrenSpent / totalPurchasesMonth) * 100 : 0, 0)} {t('reports.ofPurchases')}
            </span>
          </div>
        </div>
      </div>

      {/* 5. Savings & Investment Deductions Breakdown in Selected Cycle */}
      {canSeeSavings && savingsBreakdown.entries.length > 0 && (
        <div className="glass-ui-card p-4 sm:p-5 rounded-[28px] sm:rounded-3xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#232824] font-black text-sm">
              <span>{t('reports.savingsDeductionsTitle')}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
              {savingsBreakdown.savingsTotal > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[#E7EFE9] text-[#465E4F]">
                  {t('reports.savings')}: {savingsBreakdown.savingsTotal.toLocaleString(locale)} {currency}
                </span>
              )}
              {savingsBreakdown.investmentTotal > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[#F7ECE4] text-[#B96D46]">
                  {t('reports.investment')}: {savingsBreakdown.investmentTotal.toLocaleString(locale)} {currency}
                </span>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#F2ECE2]">
            {savingsBreakdown.entries.map((entry) => {
              const isInv = entry.type === 'investment';
              return (
                <div
                  key={entry.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${
                        isInv ? 'bg-[#F7ECE4] text-[#D1835A]' : 'bg-[#E7EFE9] text-[#5D7A68]'
                      }`}
                    >
                      {isInv ? <TrendingUp className="w-4 h-4" /> : <PiggyBank className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[#232824] truncate">{entry.goalTitle}</span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                            isInv ? 'bg-[#F7ECE4] text-[#B96D46]' : 'bg-[#E7EFE9] text-[#465E4F]'
                          }`}
                        >
                          {isInv ? t('reports.investment') : t('reports.savings')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#767E76] truncate">
                        {entry.monthLabel || entry.date}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="font-mono font-black text-[#232824] shrink-0 tabular-nums" dir="ltr">
                    - {entry.amount.toLocaleString(locale, { maximumFractionDigits: 2 })}{' '}
                    <span className="text-[10px] font-sans font-bold text-[#767E76]">{currency}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
