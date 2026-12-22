import React, { useState, useMemo } from 'react';
import { SavingsGoal, SavingsGoalType, SavingsDeductionMode, UserProfile } from '../types';
import { SavingsGoalModal } from './SavingsGoalModal';
import { SavingsIcon } from './SavingsIcon';
import { useI18n } from '../i18n/LanguageContext';
import {
  Plus,
  Share2,
  Lock,
  Users,
  Calendar,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ArrowUpRight,
  Plane,
  Home,
  Car,
  ShieldCheck,
  GraduationCap,
  Landmark,
} from 'lucide-react';

interface SavingsViewProps {
  goals: SavingsGoal[];
  shareSavingsWithWife: boolean;
  currentUser: UserProfile;
  currency: string;
  monthlySalary?: number;
  onToggleShare: (share: boolean) => Promise<boolean>;
  onAddGoal: (payload: {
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
  onUpdateGoal: (
    id: string,
    payload: Partial<Omit<SavingsGoal, 'id' | 'contributions' | 'createdAt' | 'updatedAt'>>
  ) => Promise<boolean>;
  onDeleteGoal: (id: string) => Promise<boolean>;
  onAddContribution: (
    goalId: string,
    payload: { amount: number; monthLabel?: string; note?: string; date?: string }
  ) => Promise<boolean>;
  onDeleteContribution: (goalId: string, contribId: string) => Promise<boolean>;
}

function getGoalIcon(category: string, type: SavingsGoalType) {
  if (category.includes('عطلة') || category.includes('سفر')) {
    return <Plane className="w-5 h-5" />;
  }
  if (category.includes('منزل') || category.includes('أصل')) {
    return type === 'investment' ? <Landmark className="w-5 h-5" /> : <Home className="w-5 h-5" />;
  }
  if (category.includes('سيارة')) {
    return <Car className="w-5 h-5" />;
  }
  if (category.includes('طوارئ')) {
    return <ShieldCheck className="w-5 h-5" />;
  }
  if (category.includes('تعليم')) {
    return <GraduationCap className="w-5 h-5" />;
  }
  return <SavingsIcon size="lg" className="!w-11 !h-11 rounded-2xl" />;
}

function getGoalGradient(type: SavingsGoalType, isCompleted: boolean) {
  if (isCompleted) {
    return 'bg-[#E7EFE9] text-[#4B7A58] border border-[#CFE0D2]';
  }
  if (type === 'investment') {
    return 'bg-[#F7ECE4] text-[#D1835A] border border-[#ECD5C5]';
  }
  return 'bg-[#E7EFE9] text-[#5D7A68] border border-[#D4E2D7]';
}

function getMonthsRemaining(targetDateStr: string): number {
  const now = new Date();
  const target = new Date(targetDateStr);
  if (isNaN(target.getTime())) return 0;
  const diffMonths = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  return Math.max(0, diffMonths);
}

function getCurrentMonthLabel(locale: string): string {
  return new Date().toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  goals,
  shareSavingsWithWife,
  currentUser,
  currency,
  monthlySalary,
  onToggleShare,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onAddContribution,
  onDeleteContribution,
}) => {
  const { dir, locale, t, categoryLabel } = useI18n();
  const isHusband = currentUser.role === 'husband';

  const [filter, setFilter] = useState<'all' | 'savings' | 'investment' | 'completed'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [togglingShare, setTogglingShare] = useState(false);

  // Per-goal UI states
  const [activeDepositGoalId, setActiveDepositGoalId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState<string>('');
  const [depositMonthLabel, setDepositMonthLabel] = useState<string>(() => getCurrentMonthLabel(locale));
  const [depositNote, setDepositNote] = useState<string>('');
  const [submittingDeposit, setSubmittingDeposit] = useState(false);

  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);

  // Aggregate KPI calculations
  const summary = useMemo(() => {
    let totalTarget = 0;
    let totalSaved = 0;
    let monthlyPlanned = 0;
    let savingsSaved = 0;
    let investmentSaved = 0;
    let completedCount = 0;

    for (const g of goals) {
      const contribs = (g.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const saved = (Number(g.initialAmount) || 0) + contribs;
      const target = Math.max(0, Number(g.targetAmount) || 0);
      const rem = Math.max(0, target - saved);

      totalTarget += target;
      totalSaved += saved;

      if (g.type === 'investment') investmentSaved += saved;
      else savingsSaved += saved;

      if (target > 0 && saved >= target) {
        completedCount += 1;
      } else {
        const monthsLeft = Math.max(1, getMonthsRemaining(g.targetDate) || g.durationMonths || 1);
        const monthlyNeeded =
          g.deductionMode === 'fixed' && g.monthlyAmount
            ? Number(g.monthlyAmount)
            : Math.ceil(rem / monthsLeft);
        monthlyPlanned += monthlyNeeded;
      }
    }

    const totalRemaining = Math.max(0, totalTarget - totalSaved);
    const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
    const salaryRatio =
      monthlySalary && monthlySalary > 0 ? Math.round((monthlyPlanned / monthlySalary) * 100) : null;

    return {
      totalTarget,
      totalSaved,
      totalRemaining,
      overallPct,
      monthlyPlanned,
      savingsSaved,
      investmentSaved,
      completedCount,
      salaryRatio,
    };
  }, [goals, monthlySalary]);

  const filteredGoals = useMemo(() => {
    return goals.filter((g) => {
      const contribs = (g.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const saved = (Number(g.initialAmount) || 0) + contribs;
      const isCompleted = saved >= g.targetAmount;
      if (filter === 'completed') return isCompleted;
      if (filter === 'savings') return g.type === 'savings';
      if (filter === 'investment') return g.type === 'investment';
      return true;
    });
  }, [goals, filter]);

  const handleOpenDeposit = (goal: SavingsGoal, suggestedMonthly: number) => {
    if (activeDepositGoalId === goal.id) {
      setActiveDepositGoalId(null);
      return;
    }
    setActiveDepositGoalId(goal.id);
    const defaultAmt =
      goal.deductionMode === 'fixed' && goal.monthlyAmount
        ? String(goal.monthlyAmount)
        : suggestedMonthly > 0
        ? String(suggestedMonthly)
        : '';
    setDepositAmount(defaultAmt);
    setDepositMonthLabel(getCurrentMonthLabel(locale));
    setDepositNote('');
  };

  const handleConfirmDeposit = async (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const parsed = Number(depositAmount);
    if (isNaN(parsed) || parsed <= 0) return;
    setSubmittingDeposit(true);
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const ok = await onAddContribution(goalId, {
      amount: parsed,
      date: localDate,
      monthLabel: depositMonthLabel.trim() || getCurrentMonthLabel(locale),
      note: depositNote.trim() || undefined,
    });
    setSubmittingDeposit(false);
    if (ok) {
      setActiveDepositGoalId(null);
      setDepositAmount('');
      setDepositNote('');
      setExpandedGoalId(goalId);
    }
  };

  const handleShareToggle = async () => {
    if (!isHusband || togglingShare) return;
    setTogglingShare(true);
    await onToggleShare(!shareSavingsWithWife);
    setTogglingShare(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-fadeIn" dir={dir}>
      {/* Screen Header + Share with Wife Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <SavingsIcon
            size="lg"
            alt={t('savings.title')}
            className="shadow-[0_8px_20px_-6px_rgba(45,52,42,0.18)] ring-1 ring-white/90"
          />
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#232824] tracking-tight">
              {t('savings.title')}
            </h2>
            <p className="text-xs text-[#767E76] mt-0.5">
              {isHusband ? t('savings.subtitleHusband') : t('savings.subtitleWife')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isHusband && (
            <button
              id="toggle-share-savings-btn"
              type="button"
              disabled={togglingShare}
              onClick={handleShareToggle}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer disabled:opacity-60 ${
                shareSavingsWithWife
                  ? 'bg-[#E7EFE9] border-[#C9DBC9] text-[#465E4F] shadow-[0_4px_12px_-4px_rgba(70,94,79,0.18)]'
                  : 'bg-white border-[#E5DDD0] text-[#565E57] hover:text-[#465E4F] shadow-[0_4px_12px_-4px_rgba(45,52,42,0.08)]'
              }`}
              title={shareSavingsWithWife ? t('savings.sharedWithWife') : t('savings.shareWithWife')}
            >
              {shareSavingsWithWife ? (
                <>
                  <Users className="w-4 h-4 text-[#4B7A58]" />
                  <span>{t('savings.sharedWithWife')}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-[#5D7A68]" />
                  <span>{t('savings.shareWithWife')}</span>
                </>
              )}
            </button>
          )}

          {isHusband && (
            <button
              id="add-savings-goal-btn"
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setIsModalOpen(true);
              }}
              className="btn-primary-blue flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('savings.newPlan')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Wife Read-Only Notice when Shared */}
      {!isHusband && (
        <div className="p-3 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] flex items-center gap-2.5 text-xs text-[#3E5447]">
          <Lock className="w-4 h-4 text-[#5D7A68] shrink-0" />
          <span>{t('savings.wifeNotice')}</span>
        </div>
      )}

      {/* Hero Calm Olive Summary Card */}
      <div className="card-obsidian-featured relative overflow-hidden p-4 sm:p-6 rounded-[28px] sm:rounded-3xl space-y-4 text-white">
        <div
          aria-hidden="true"
          className="absolute -top-14 -left-14 w-48 h-48 rounded-full bg-white/10 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-16 -right-12 w-48 h-48 rounded-full bg-[#D1835A]/22 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-white/80 flex items-center gap-1.5">
              <SavingsIcon size="xs" alt={t('savings.totalSaved')} className="shadow-sm ring-1 ring-white/30" />
              <span>{t('savings.totalSaved')}</span>
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl sm:text-4xl font-black text-white tabular-nums tracking-tight">
                {summary.totalSaved.toLocaleString(locale)}
              </span>
              <span className="text-sm font-bold text-white/80">{currency}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-white/18 border border-white/20 text-white tabular-nums">
              {summary.overallPct}% {t('savings.ofGoals')}
            </span>
            {summary.completedCount > 0 && (
              <span className="text-white/85">· {summary.completedCount} {t('savings.completedPlans')}</span>
            )}
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="relative z-10 space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#E8B184] via-[#D1835A] to-[#FFFFFF] transition-all duration-500"
              style={{ width: `${summary.overallPct}%` }}
            />
          </div>
        </div>

        {/* 3 Clean KPI Sub-tiles */}
        <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-3 pt-1">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-white/12 border border-white/18 backdrop-blur-sm">
            <span className="text-[10.5px] sm:text-xs font-bold text-white/75 block">{t('savings.totalTargets')}</span>
            <span className="text-sm sm:text-base font-black text-white tabular-nums block mt-0.5">
              {summary.totalTarget.toLocaleString(locale)}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-white/12 border border-white/18 backdrop-blur-sm">
            <span className="text-[10.5px] sm:text-xs font-bold text-white/75 block">{t('savings.remaining')}</span>
            <span className="text-sm sm:text-base font-black text-[#F7D7C2] tabular-nums block mt-0.5">
              {summary.totalRemaining.toLocaleString(locale)}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-white/12 border border-white/18 backdrop-blur-sm">
            <span className="text-[10.5px] sm:text-xs font-bold text-white/75 block">{t('savings.monthlyDeduction')}</span>
            <span className="text-sm sm:text-base font-black text-[#E3F1E6] tabular-nums block mt-0.5">
              {summary.monthlyPlanned.toLocaleString(locale)}
            </span>
            {summary.salaryRatio !== null && summary.monthlyPlanned > 0 && (
              <span className="text-[10px] font-bold text-white/75 tabular-nums block">
                {summary.salaryRatio}% {t('savings.ofSalary')}
              </span>
            )}
          </div>
        </div>

        {/* Mini Split if both savings and investment exist */}
        {(summary.savingsSaved > 0 || summary.investmentSaved > 0) && (
          <div className="relative z-10 flex flex-wrap items-center gap-4 pt-2 border-t border-white/18 text-xs text-white/85">
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DCECE0]" />
              <span>{t('savings.savingsLabel')}</span>
              <strong className="text-white tabular-nums">
                {summary.savingsSaved.toLocaleString(locale)} {currency}
              </strong>
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E6A987]" />
              <span>{t('savings.investmentLabel')}</span>
              <strong className="text-white tabular-nums">
                {summary.investmentSaved.toLocaleString(locale)} {currency}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Filter Pills */}
      {goals.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'all', label: `${t('savings.filterAll')} (${goals.length})` },
            { id: 'savings', label: t('savings.filterSavings') },
            { id: 'investment', label: t('savings.filterInvestment') },
            { id: 'completed', label: t('savings.filterCompleted') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#5D7A68] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.40)]'
                  : 'bg-white/92 text-[#565E57] border border-[#E5DDD0]/80 hover:bg-white hover:text-[#232824]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Goals List or Empty State */}
      {filteredGoals.length === 0 ? (
        <div className="glass-ui-card rounded-[28px] p-8 sm:p-10 text-center space-y-3">
          <div className="mx-auto flex items-center justify-center">
            <SavingsIcon
              size="xl"
              alt={t('savings.title')}
              className="shadow-[0_12px_28px_-8px_rgba(45,52,42,0.18)] ring-1 ring-white"
            />
          </div>
          <h3 className="text-base font-black text-[#232824]">
            {goals.length === 0 ? t('savings.emptyTitle') : t('savings.emptySubFiltered')}
          </h3>
          <p className="text-xs text-[#767E76] max-w-sm mx-auto leading-relaxed">
            {goals.length === 0
              ? isHusband
                ? t('savings.emptySubHusband')
                : t('savings.emptySubWife')
              : t('savings.emptySubFiltered')}
          </p>
          {isHusband && goals.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setIsModalOpen(true);
              }}
              className="btn-primary-blue inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer mt-1"
            >
              <Plus className="w-4 h-4" />
              <span>{t('savings.createFirst')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGoals.map((goal) => {
            const contribTotal = (goal.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
            const saved = (Number(goal.initialAmount) || 0) + contribTotal;
            const remaining = Math.max(0, goal.targetAmount - saved);
            const pct = goal.targetAmount > 0 ? Math.min(100, Math.round((saved / goal.targetAmount) * 100)) : 0;
            const isCompleted = saved >= goal.targetAmount;
            const monthsRemaining = Math.max(0, getMonthsRemaining(goal.targetDate));
            const dynamicMonthlyNeeded =
              remaining > 0 ? Math.ceil(remaining / Math.max(1, monthsRemaining || 1)) : 0;

            const isDepositing = activeDepositGoalId === goal.id;
            const isExpanded = expandedGoalId === goal.id;

            // Optional investment gain estimate
            let projectedGain = 0;
            if (goal.type === 'investment' && goal.expectedAnnualReturn && goal.expectedAnnualReturn > 0 && remaining > 0) {
              const r = goal.expectedAnnualReturn / 100 / 12;
              const n = Math.max(1, monthsRemaining || goal.durationMonths);
              const pmt = goal.deductionMode === 'fixed' && goal.monthlyAmount ? goal.monthlyAmount : dynamicMonthlyNeeded;
              const fv = saved * Math.pow(1 + r, n) + pmt * ((Math.pow(1 + r, n) - 1) / r);
              projectedGain = Math.max(0, Math.round(fv - (saved + pmt * n)));
            }

            const targetDateDisplay = (() => {
              const d = new Date(goal.targetDate);
              if (isNaN(d.getTime())) return goal.targetDate;
              return d.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
            })();

            return (
              <div
                key={goal.id}
                className={`glass-ui-card rounded-[26px] p-4 sm:p-5 space-y-3.5 transition ${
                  isCompleted ? 'border-[#C9DBC9] bg-[#F5F9F5]' : ''
                }`}
              >
                {/* Top Row: Icon, Title, Amount */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl overflow-hidden flex items-center justify-center shrink-0 ${getGoalGradient(
                        goal.type,
                        isCompleted
                      )}`}
                    >
                      {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : getGoalIcon(goal.category, goal.type)}
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-[#232824] leading-snug">
                        {goal.title}
                      </h3>
                      <p className="text-[11px] text-[#767E76] mt-0.5 leading-relaxed">
                        <span>{goal.type === 'investment' ? t('savings.filterInvestment') : t('savings.filterSavings')}</span>
                        <span> · {categoryLabel(goal.category)}</span>
                        <span> · {goal.deductionMode === 'fixed' ? t('savings.fixedDeduction') : t('savings.flexibleDeduction')}</span>
                        {isCompleted && <span className="text-[#4B7A58] font-bold"> · {t('savings.completedPlans')} 🎉</span>}
                      </p>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <span className="text-base sm:text-lg font-black text-[#232824] tabular-nums block leading-tight">
                      {saved.toLocaleString(locale)}
                    </span>
                    <span className="text-[10.5px] text-[#767E76] tabular-nums block">
                      / {goal.targetAmount.toLocaleString(locale)} {currency}
                    </span>
                  </div>
                </div>

                {/* Progress Bar (Olive for Savings, Warm Copper for Investment) */}
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 rounded-full bg-[#EFE9DF] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isCompleted
                          ? 'bg-gradient-to-l from-[#465E4F] to-[#6B9175]'
                          : goal.type === 'investment'
                          ? 'bg-gradient-to-l from-[#B96D46] to-[#E29E7A]'
                          : 'bg-gradient-to-l from-[#465E4F] to-[#7C9A86]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#565E57]">
                    <span className={`font-black tabular-nums ${
                      isCompleted ? 'text-[#4B7A58]' : goal.type === 'investment' ? 'text-[#D1835A]' : 'text-[#5D7A68]'
                    }`}>
                      {pct}% {t('savings.completedPlans')}
                    </span>
                    {!isCompleted ? (
                      <span className="tabular-nums">
                        {t('savings.remaining')}: <strong className="text-[#232824]">{remaining.toLocaleString(locale)} {currency}</strong>
                      </span>
                    ) : (
                      <span className="text-[#4B7A58] font-bold">{t('savings.goalCompleted')}</span>
                    )}
                  </div>
                </div>

                {/* Inline Key Plan Details */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[#EFE9DF] text-[11px] text-[#565E57]">
                  <span className="flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#5D7A68]" />
                    <span>الهدف: {targetDateDisplay}</span>
                    {!isCompleted && (
                      <span className="text-[#767E76]">
                        ({monthsRemaining > 0 ? `متبقٍ ${monthsRemaining} شهر` : 'موعد الاستحقاق'})
                      </span>
                    )}
                  </span>

                  {!isCompleted && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#D1835A]" />
                      <span>
                        {goal.deductionMode === 'fixed' ? 'القسط الثابت:' : 'المتوسط المقترح:'}{' '}
                        <strong className="text-[#232824]">
                          {(goal.deductionMode === 'fixed' && goal.monthlyAmount
                            ? goal.monthlyAmount
                            : dynamicMonthlyNeeded
                          ).toLocaleString('ar-SA')}{' '}
                          {currency}/شهر
                        </strong>
                      </span>
                    </span>
                  )}

                  {projectedGain > 0 && (
                    <span className="text-[#B96D46] font-bold tabular-nums">
                      عائد تقديري: +{projectedGain.toLocaleString('ar-SA')} {currency} ({goal.expectedAnnualReturn}%)
                    </span>
                  )}
                </div>

                {goal.notes && (
                  <p className="text-[11px] text-[#565E57] bg-[#FAF7F2] px-3 py-2 rounded-xl border border-[#ECE4D6]">
                    {goal.notes}
                  </p>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {isHusband && !isCompleted && (
                      <button
                        type="button"
                        onClick={() => handleOpenDeposit(goal, dynamicMonthlyNeeded)}
                        className="btn-primary-blue px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{goal.deductionMode === 'fixed' ? t('savings.recordFixed') : t('savings.recordFlexible')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                      className="px-3.5 py-2 rounded-full bg-[#F6F2EB] hover:bg-[#EFE9DF] text-[#565E57] text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>{t('savings.history')} ({goal.contributions?.length || 0})</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {isHusband && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoal(goal);
                          setIsModalOpen(true);
                        }}
                        className="w-8 h-8 rounded-full bg-[#F6F2EB] hover:bg-[#E7EFE9] border border-[#E5DDD0] text-[#565E57] hover:text-[#465E4F] flex items-center justify-center transition cursor-pointer"
                        title="تعديل الخطة"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteGoalId === goal.id ? (
                        <div className="flex items-center gap-1 animate-fadeIn">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteGoal(goal.id);
                              setConfirmDeleteGoalId(null);
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#C2564A] hover:bg-[#A6453A] text-white text-[10.5px] font-bold cursor-pointer"
                          >
                            تأكيد؟
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGoalId(null)}
                            className="px-2 py-1 rounded-full bg-[#EFE9DF] text-[#565E57] text-[10.5px] font-semibold cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGoalId(goal.id)}
                          className="w-8 h-8 rounded-full bg-[#FBECE9] hover:bg-[#F5D8D3] border border-[#EFC9C2] text-[#C2564A] flex items-center justify-center transition cursor-pointer"
                          title="حذف الخطة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Monthly Deduction Drawer (Husband Only) */}
                {isHusband && isDepositing && (
                  <form
                    onSubmit={(e) => handleConfirmDeposit(e, goal.id)}
                    className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] space-y-2.5 animate-fadeIn"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black text-[#3E5447]">
                        {goal.deductionMode === 'fixed'
                          ? 'تأكيد استقطاع شهري ثابت'
                          : 'إضافة مبلغ متغير لهذا الشهر'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveDepositGoalId(null)}
                        className="text-[#767E76] hover:text-[#232824] font-bold cursor-pointer"
                      >
                        إغلاق
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-bold text-[#565E57] mb-1">
                          المبلغ ({currency}):
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          required
                          value={depositAmount}
                          onChange={(e) => setDepositAmount(e.target.value)}
                          placeholder={String(dynamicMonthlyNeeded || 500)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs font-black tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-bold text-[#565E57] mb-1">الشهر:</label>
                        <input
                          type="text"
                          value={depositMonthLabel}
                          onChange={(e) => setDepositMonthLabel(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-bold text-[#565E57] mb-1">
                          ملاحظة (اختياري):
                        </label>
                        <input
                          type="text"
                          value={depositNote}
                          onChange={(e) => setDepositNote(e.target.value)}
                          placeholder="مثال: تحويل من الراتب"
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10.5px] font-semibold text-[#565E57]">
                        {t('savings.autoDeductNote')}{' '}
                        <strong className={goal.type === 'investment' ? 'text-[#B96D46]' : 'text-[#465E4F]'}>
                          {goal.type === 'investment' ? t('savings.filterInvestment') : t('savings.filterSavings')}
                        </strong>
                      </span>
                      <button
                        type="submit"
                        disabled={submittingDeposit}
                        className="btn-primary-blue px-5 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {submittingDeposit ? t('savings.recording') : t('savings.confirmDeposit')}
                      </button>
                    </div>
                  </form>
                )}

                {/* Expandable Contributions Log */}
                {isExpanded && (
                  <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] space-y-2 animate-fadeIn">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#565E57]">
                      <span>سجل الاستقطاعات الشهرية</span>
                      {goal.initialAmount > 0 && (
                        <span className="text-[#767E76] tabular-nums">
                          رصيد مبدئي: {goal.initialAmount.toLocaleString('ar-SA')} {currency}
                        </span>
                      )}
                    </div>

                    {!goal.contributions || goal.contributions.length === 0 ? (
                      <p className="text-[11px] text-[#767E76] py-2 text-center">
                        لم يتم تسجيل أي استقطاعات شهرية بعد.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {goal.contributions.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#ECE4D6] text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#232824] block truncate">
                                {c.monthLabel}
                              </span>
                              <span className="text-[10.5px] text-[#767E76]">
                                {c.date}
                                {c.note ? ` · ${c.note}` : ''}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-black text-[#4B7A58] tabular-nums">
                                +{Number(c.amount).toLocaleString('ar-SA')} {currency}
                              </span>
                              {isHusband && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteContribution(goal.id, c.id)}
                                  className="p-1 rounded-full text-[#949C94] hover:text-[#C2564A] hover:bg-[#FBECE9] transition cursor-pointer"
                                  title="حذف هذه الدفعة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {isHusband && (
        <SavingsGoalModal
          isOpen={isModalOpen}
          editingGoal={editingGoal}
          currency={currency}
          onSave={async (payload) => {
            if (editingGoal) {
              return onUpdateGoal(editingGoal.id, payload);
            }
            return onAddGoal(payload);
          }}
          onClose={() => {
            setIsModalOpen(false);
            setEditingGoal(null);
          }}
        />
      )}
    </div>
  );
};
