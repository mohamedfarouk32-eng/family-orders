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
    return 'bg-gradient-to-br from-[#22C55E] to-[#16A34A] text-white shadow-[0_6px_16px_rgba(22,163,74,0.28)]';
  }
  if (type === 'investment') {
    return 'bg-gradient-to-br from-[#38BDF8] to-[#0284C7] text-white shadow-[0_6px_16px_rgba(2,132,199,0.26)]';
  }
  return 'bg-gradient-to-br from-[#6EA4FC] to-[#2D6BE0] text-white shadow-[0_6px_16px_rgba(45,107,224,0.26)]';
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
            className="shadow-[0_8px_20px_-6px_rgba(30,58,108,0.25)] ring-1 ring-white/90"
          />
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
              {t('savings.title')}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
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
                  ? 'bg-[#ECFDF5] border-[#BBF7D0] text-[#166534] shadow-[0_4px_12px_-4px_rgba(22,163,74,0.25)]'
                  : 'bg-white/90 border-white text-[#334155] hover:text-[#2D6BE0] shadow-[0_4px_12px_-4px_rgba(30,58,108,0.14)]'
              }`}
              title={shareSavingsWithWife ? t('savings.sharedWithWife') : t('savings.shareWithWife')}
            >
              {shareSavingsWithWife ? (
                <>
                  <Users className="w-4 h-4 text-[#16A34A]" />
                  <span>{t('savings.sharedWithWife')}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-[#2D6BE0]" />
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
        <div className="p-3 rounded-2xl bg-[#EEF4FF] border border-[#CFE0FB] flex items-center gap-2.5 text-xs text-[#1E3A6C]">
          <Lock className="w-4 h-4 text-[#2D6BE0] shrink-0" />
          <span>{t('savings.wifeNotice')}</span>
        </div>
      )}

      {/* Hero Pearl Frost Summary Card */}
      <div className="card-obsidian-featured relative overflow-hidden p-4 sm:p-6 rounded-[28px] sm:rounded-3xl space-y-4">
        <div
          aria-hidden="true"
          className="absolute -top-14 -left-14 w-48 h-48 rounded-full bg-[#4B89F5]/14 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-[#64748B] flex items-center gap-1.5">
              <SavingsIcon size="xs" alt={t('savings.totalSaved')} className="shadow-sm" />
              <span>{t('savings.totalSaved')}</span>
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl sm:text-4xl font-black text-[#0F172A] tabular-nums tracking-tight">
                {summary.totalSaved.toLocaleString(locale)}
              </span>
              <span className="text-sm font-bold text-[#64748B]">{currency}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="text-[#16A34A] tabular-nums">
              {summary.overallPct}% {t('savings.ofGoals')}
            </span>
            {summary.completedCount > 0 && (
              <span className="text-[#475569]">· {summary.completedCount} {t('savings.completedPlans')}</span>
            )}
          </div>
        </div>

        {/* Overall Progress Bar */}
        <div className="relative z-10 space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-[#E2E8F0]/90 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#2D6BE0] via-[#4B89F5] to-[#38BDF8] transition-all duration-500"
              style={{ width: `${summary.overallPct}%` }}
            />
          </div>
        </div>

        {/* 3 Clean KPI Sub-tiles */}
        <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-3 pt-1">
          <div className="p-2.5 sm:p-3 rounded-2xl bg-[#F4F7FC]/90 border border-[#E2E8F0]/80">
            <span className="text-[10.5px] sm:text-xs font-bold text-[#64748B] block">{t('savings.totalTargets')}</span>
            <span className="text-sm sm:text-base font-black text-[#0F172A] tabular-nums block mt-0.5">
              {summary.totalTarget.toLocaleString(locale)}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-[#F4F7FC]/90 border border-[#E2E8F0]/80">
            <span className="text-[10.5px] sm:text-xs font-bold text-[#64748B] block">{t('savings.remaining')}</span>
            <span className="text-sm sm:text-base font-black text-[#2D6BE0] tabular-nums block mt-0.5">
              {summary.totalRemaining.toLocaleString(locale)}
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-2xl bg-[#F4F7FC]/90 border border-[#E2E8F0]/80">
            <span className="text-[10.5px] sm:text-xs font-bold text-[#64748B] block">{t('savings.monthlyDeduction')}</span>
            <span className="text-sm sm:text-base font-black text-[#16A34A] tabular-nums block mt-0.5">
              {summary.monthlyPlanned.toLocaleString(locale)}
            </span>
            {summary.salaryRatio !== null && summary.monthlyPlanned > 0 && (
              <span className="text-[10px] font-bold text-[#64748B] tabular-nums block">
                {summary.salaryRatio}% {t('savings.ofSalary')}
              </span>
            )}
          </div>
        </div>

        {/* Mini Split if both savings and investment exist */}
        {(summary.savingsSaved > 0 || summary.investmentSaved > 0) && (
          <div className="relative z-10 flex flex-wrap items-center gap-4 pt-2 border-t border-[#E2E8F0]/80 text-xs text-[#475569]">
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4B89F5]" />
              <span>{t('savings.savingsLabel')}</span>
              <strong className="text-[#0F172A] tabular-nums">
                {summary.savingsSaved.toLocaleString(locale)} {currency}
              </strong>
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
              <span>{t('savings.investmentLabel')}</span>
              <strong className="text-[#0F172A] tabular-nums">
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
                  ? 'bg-[#2D6BE0] text-white shadow-[0_6px_16px_-4px_rgba(45,107,224,0.45)]'
                  : 'bg-white/85 text-[#475569] border border-white hover:bg-white hover:text-[#0F172A]'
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
              className="shadow-[0_12px_28px_-8px_rgba(45,107,224,0.3)] ring-1 ring-white"
            />
          </div>
          <h3 className="text-base font-black text-[#0F172A]">
            {goals.length === 0 ? t('savings.emptyTitle') : t('savings.emptySubFiltered')}
          </h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto leading-relaxed">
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
                  isCompleted ? 'border-[#BBF7D0] bg-[#F8FFF9]/95' : ''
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
                      <h3 className="text-sm sm:text-base font-black text-[#0F172A] leading-snug">
                        {goal.title}
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                        <span>{goal.type === 'investment' ? t('savings.filterInvestment') : t('savings.filterSavings')}</span>
                        <span> · {categoryLabel(goal.category)}</span>
                        <span> · {goal.deductionMode === 'fixed' ? t('savings.fixedDeduction') : t('savings.flexibleDeduction')}</span>
                        {isCompleted && <span className="text-[#16A34A] font-bold"> · {t('savings.completedPlans')} 🎉</span>}
                      </p>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <span className="text-base sm:text-lg font-black text-[#0F172A] tabular-nums block leading-tight">
                      {saved.toLocaleString(locale)}
                    </span>
                    <span className="text-[10.5px] text-[#64748B] tabular-nums block">
                      / {goal.targetAmount.toLocaleString(locale)} {currency}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isCompleted
                          ? 'bg-gradient-to-l from-[#16A34A] to-[#4ADE80]'
                          : goal.type === 'investment'
                          ? 'bg-gradient-to-l from-[#0284C7] to-[#38BDF8]'
                          : 'bg-gradient-to-l from-[#2D6BE0] to-[#6EA4FC]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
                    <span className={`font-black tabular-nums ${isCompleted ? 'text-[#16A34A]' : 'text-[#2D6BE0]'}`}>
                      {pct}% {t('savings.completedPlans')}
                    </span>
                    {!isCompleted ? (
                      <span className="tabular-nums">
                        {t('savings.remaining')}: <strong className="text-[#0F172A]">{remaining.toLocaleString(locale)} {currency}</strong>
                      </span>
                    ) : (
                      <span className="text-[#16A34A] font-bold">{t('savings.goalCompleted')}</span>
                    )}
                  </div>
                </div>

                {/* Inline Key Plan Details */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[#EEF2F7] text-[11px] text-[#475569]">
                  <span className="flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#4B89F5]" />
                    <span>الهدف: {targetDateDisplay}</span>
                    {!isCompleted && (
                      <span className="text-[#64748B]">
                        ({monthsRemaining > 0 ? `متبقٍ ${monthsRemaining} شهر` : 'موعد الاستحقاق'})
                      </span>
                    )}
                  </span>

                  {!isCompleted && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#16A34A]" />
                      <span>
                        {goal.deductionMode === 'fixed' ? 'القسط الثابت:' : 'المتوسط المقترح:'}{' '}
                        <strong className="text-[#0F172A]">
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
                    <span className="text-[#0284C7] font-bold tabular-nums">
                      عائد تقديري: +{projectedGain.toLocaleString('ar-SA')} {currency} ({goal.expectedAnnualReturn}%)
                    </span>
                  )}
                </div>

                {goal.notes && (
                  <p className="text-[11px] text-[#64748B] bg-[#F8FAFD] px-3 py-2 rounded-xl border border-[#EEF2F7]">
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
                      className="px-3.5 py-2 rounded-full bg-[#F4F7FC] hover:bg-[#E8EFFA] text-[#334155] text-xs font-bold flex items-center gap-1 transition cursor-pointer"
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
                        className="w-8 h-8 rounded-full bg-[#F4F7FC] hover:bg-[#EEF4FF] border border-[#E2E8F0] text-[#475569] hover:text-[#2D6BE0] flex items-center justify-center transition cursor-pointer"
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
                            className="px-2.5 py-1 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white text-[10.5px] font-bold cursor-pointer"
                          >
                            تأكيد؟
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGoalId(null)}
                            className="px-2 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-[10.5px] font-semibold cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGoalId(goal.id)}
                          className="w-8 h-8 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#E11D48] flex items-center justify-center transition cursor-pointer"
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
                    className="p-3.5 rounded-2xl bg-[#F4F8FF] border border-[#CFE0FB] space-y-2.5 animate-fadeIn"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black text-[#1E3A6C]">
                        {goal.deductionMode === 'fixed'
                          ? 'تأكيد استقطاع شهري ثابت'
                          : 'إضافة مبلغ متغير لهذا الشهر'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveDepositGoalId(null)}
                        className="text-[#64748B] hover:text-[#0F172A] font-bold cursor-pointer"
                      >
                        إغلاق
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10.5px] font-bold text-[#475569] mb-1">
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
                        <label className="block text-[10.5px] font-bold text-[#475569] mb-1">الشهر:</label>
                        <input
                          type="text"
                          value={depositMonthLabel}
                          onChange={(e) => setDepositMonthLabel(e.target.value)}
                          className="ui-input w-full px-3 py-2 rounded-xl text-xs font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-bold text-[#475569] mb-1">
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
                      <span className="text-[10.5px] font-semibold text-[#475569]">
                        {t('savings.autoDeductNote')}{' '}
                        <strong className="text-[#2D6BE0]">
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
                  <div className="p-3 rounded-2xl bg-[#F7F9FD] border border-[#E2E8F0] space-y-2 animate-fadeIn">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#475569]">
                      <span>سجل الاستقطاعات الشهرية</span>
                      {goal.initialAmount > 0 && (
                        <span className="text-[#64748B] tabular-nums">
                          رصيد مبدئي: {goal.initialAmount.toLocaleString('ar-SA')} {currency}
                        </span>
                      )}
                    </div>

                    {!goal.contributions || goal.contributions.length === 0 ? (
                      <p className="text-[11px] text-[#64748B] py-2 text-center">
                        لم يتم تسجيل أي استقطاعات شهرية بعد.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {goal.contributions.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E2E8F0]/80 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#0F172A] block truncate">
                                {c.monthLabel}
                              </span>
                              <span className="text-[10.5px] text-[#64748B]">
                                {c.date}
                                {c.note ? ` · ${c.note}` : ''}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-black text-[#16A34A] tabular-nums">
                                +{Number(c.amount).toLocaleString('ar-SA')} {currency}
                              </span>
                              {isHusband && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteContribution(goal.id, c.id)}
                                  className="p-1 rounded-full text-[#94A3B8] hover:text-[#E11D48] hover:bg-[#FFF1F2] transition cursor-pointer"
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
