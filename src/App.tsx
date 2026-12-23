import { useState, useEffect } from 'react';
import { UserProfile, GroceryRequest } from './types';
import { useHouseholdRealtime } from './hooks/useHouseholdRealtime';
import { usePushNotifications } from './hooks/usePushNotifications';
import { unlockAudioContext, syncAppBadgeWithPending } from './utils/soundAndNotification';
import { useI18n } from './i18n/LanguageContext';
import { Header } from './components/Header';
import { PendingRequestsView } from './components/PendingRequestsView';
import { PurchasedRequestsView } from './components/PurchasedRequestsView';
import { ReportsView } from './components/ReportsView';
import { SavingsView } from './components/SavingsView';
import { AddRequestModal } from './components/AddRequestModal';
import { PurchasePriceModal } from './components/PurchasePriceModal';
import { HouseholdSettingsModal } from './components/HouseholdSettingsModal';
import { AuthModal } from './components/AuthModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ToastNotification } from './components/ToastNotification';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SavingsIcon } from './components/SavingsIcon';
import AmbientBackground from './components/AmbientBackground';
import { AnimatePresence, motion } from 'motion/react';
import {
  Home,
  ShoppingBag,
  Plus,
  BarChart3,
  Bell,
  User,
} from 'lucide-react';

const STORAGE_KEY_CODE = 'couple_household_code';
const STORAGE_KEY_USER = 'couple_household_user';

export default function App() {
  const { dir, t, currencyDisplay } = useI18n();
  const [inviteCode, setInviteCode] = useState<string | null>(() => {
    return localStorage.getItem(STORAGE_KEY_CODE) || null;
  });

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_USER);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id && parsed.role) {
          return {
            id: parsed.id,
            name: parsed.name || (parsed.role === 'husband' ? 'الزوج' : 'الزوجة'),
            email: parsed.email || (parsed.role === 'husband' ? 'ahmed.husband@bayt.app' : 'sara.wife@bayt.app'),
            role: parsed.role,
            avatar: typeof parsed.avatar === 'string' ? parsed.avatar : undefined,
          };
        }
      } catch {
        // fallback
      }
    }
    return null;
  });

  const [activeTab, setActiveTab] = useState<'pending' | 'purchased' | 'reports' | 'savings'>('pending');
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [purchasingRequest, setPurchasingRequest] = useState<GroceryRequest | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [isAdminView, setIsAdminView] = useState<boolean>(() => {
    return window.location.hash === '#admin';
  });

    const [showSplash, setShowSplash] = useState<boolean>(true);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2000);
    return () => clearTimeout(timer);
  }, []);

  // Listen for hash change to allow direct #admin navigation
  useEffect(() => {
    const handleHashChange = () => {
      setIsAdminView(window.location.hash === '#admin');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Realtime hook
  const {
    household,
    loading,
    error,
    isConnected,
    toasts,
    dismissToast,
    addRequest,
    markPurchased,
    unmarkPurchased,
    deleteRequest,
    updateHouseholdSettings,
    updateMonthlySalary,
    addFixedExpense,
    updateFixedExpenses,
    toggleFixedExpensePaid,
    deleteFixedExpense,
    toggleShareSavingsWithWife,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    addSavingsContribution,
    deleteSavingsContribution,
  } = useHouseholdRealtime(inviteCode, currentUser);

  // Permanently initialize & sync background push notifications at app root
  const push = usePushNotifications(inviteCode, currentUser);

  // Unlock AudioContext on first user gesture so instant chimes work on mobile devices
  useEffect(() => {
    const unlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Clear stale browser session if stored household no longer exists (e.g. after reset)
  useEffect(() => {
    if (error && error.includes('لم يتم العثور على بيت')) {
      setInviteCode(null);
      setCurrentUser(null);
      localStorage.removeItem(STORAGE_KEY_CODE);
      localStorage.removeItem(STORAGE_KEY_USER);
    }
  }, [error]);

  // If sharing is disabled by husband while wife is viewing savings, redirect smoothly
  const canSeeSavings =
    currentUser?.role === 'husband' ||
    (currentUser?.role === 'wife' && Boolean(household?.shareSavingsWithWife));

  useEffect(() => {
    if (activeTab === 'savings' && !canSeeSavings && household) {
      setActiveTab('pending');
    }
  }, [activeTab, canSeeSavings, household]);

  // Keep OS app badge & lingering request notifications synced with actual pending items
  useEffect(() => {
    if (!household) return;
    const pendingIds = household.requests
      .filter((r) => r.status === 'pending')
      .map((r) => r.id);
    void syncAppBadgeWithPending(pendingIds, pendingIds.length);
  }, [household?.requests]);

  // Save auth to localStorage
  useEffect(() => {
    if (inviteCode) {
      localStorage.setItem(STORAGE_KEY_CODE, inviteCode);
    } else {
      localStorage.removeItem(STORAGE_KEY_CODE);
    }
  }, [inviteCode]);

  // Keep currentUser's avatar and display name synced with the household member record
  useEffect(() => {
    if (!household || !currentUser) return;
    const me = household.members.find((m) => m.id === currentUser.id);
    if (!me) return;
    const nextAvatar = me.avatar || undefined;
    const nextName = me.name || currentUser.name;
    if (nextAvatar !== currentUser.avatar || nextName !== currentUser.name) {
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              name: nextName,
              avatar: nextAvatar,
            }
          : prev
      );
    }
  }, [household, currentUser?.id, currentUser?.avatar, currentUser?.name]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [currentUser]);

  // Handler for authentication / joining
  const handleAuthenticate = (code: string, user: UserProfile) => {
    setInviteCode(code.toUpperCase());
    setCurrentUser(user);
    setIsAuthOpen(false);
  };

  const handleLeaveHousehold = () => {
    void syncAppBadgeWithPending([], 0);
    setInviteCode(null);
    setCurrentUser(null);
    localStorage.removeItem(STORAGE_KEY_CODE);
    localStorage.removeItem(STORAGE_KEY_USER);
    setIsAuthOpen(true);
  };

  // Re-request an already purchased item
  const handleReRequest = async (title: string, category: string, quantity?: string) => {
    const res = await addRequest({
      title,
      category,
      quantity,
      urgency: 'normal',
    });
    if (res) {
      setActiveTab('pending');
    }
  };

  // 1. If user switched to Admin View, render Admin Dashboard
  if (isAdminView) {
    return (
      <AdminDashboard
        onBackToApp={() => {
          setIsAdminView(false);
          if (window.location.hash === '#admin') {
            window.location.hash = '';
          }
        }}
      />
    );
  }
  if (showSplash) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-[#F6F2EB] text-[#232824] animate-fadeIn" dir="rtl">
        <p className="text-3xl sm:text-4xl font-black tracking-tight text-[#3E5447]">بيت واحد يجمعنا</p>
        <div className="h-1.5 w-16 rounded-full bg-gradient-to-r from-[#5D7A68] to-[#D1835A]" />
      </div>
    );
  }

  // 2. If not logged into a household, show AuthModal with Admin entrance
  if (!inviteCode || !currentUser || isAuthOpen) {
    return (
      <AuthModal
        onAuthenticate={handleAuthenticate}
        onOpenAdmin={() => setIsAdminView(true)}
      />
    );
  }

  const pendingCount = household?.requests.filter((r) => r.status === 'pending').length || 0;
  const purchasedCount = household?.requests.filter((r) => r.status === 'purchased').length || 0;
  const rawCurrency = household?.currency || 'ر.س';
  const currency = currencyDisplay(rawCurrency);

  return (
    <div className="min-h-screen text-[#232824] flex flex-col relative selection:bg-[#5D7A68]/20 selection:text-[#3E5447]" dir={dir}>
      <AmbientBackground />

      {/* Real-time floating toast notifications */}
      <ToastNotification toasts={toasts} onDismiss={dismissToast} />

      {/* Top Application Header */}
      <Header
        household={household}
        currentUser={currentUser}
        isConnected={isConnected}
        onLogout={handleLeaveHousehold}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenAdmin={() => setIsAdminView(true)}
        activeTab={activeTab}
      />

      {/* Main Container */}
      <main className="relative z-10 flex-1 max-w-2xl sm:max-w-7xl w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-6 space-y-3.5 sm:space-y-6 pb-28 sm:pb-32">
        {/* One-tap permanent instant notifications activation banner (only shown while permission is 'default') */}
        {push.isSupported && push.permission === 'default' && (
          <div className="glass-ui-card rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 border-[#D8CEBE] bg-white/95 animate-fadeIn">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#F7ECE4] border border-[#ECD5C5] text-[#D1835A] flex items-center justify-center shrink-0">
                <Bell className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-black text-[#232824] leading-tight">
                  {t('notif.bannerTitle')}
                </p>
                <p className="text-[11px] text-[#767E76] truncate">
                  {t('notif.bannerSub')}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={push.subscribing}
              onClick={() => {
                unlockAudioContext();
                push.subscribe();
              }}
              className="btn-primary-blue px-4 py-2 rounded-full text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
            >
              {push.subscribing ? t('notif.enabling') : t('notif.enableNow')}
            </button>
          </div>
        )}

        {/* PWA Mobile App Installation Prompt Banner */}
        <PWAInstallButton variant="banner" className="sm:hidden" />

        {/* View Content */}
        {loading && !household ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-[#5D7A68] border-t-transparent rounded-full animate-spin mx-auto shadow-[0_6px_18px_rgba(93,122,104,0.24)]" />
            <p className="text-sm font-black text-[#3E5447]">{t('common.syncing')}</p>
          </div>
        ) : error ? (
          <div className="glass-ui-card rounded-3xl p-6 text-center space-y-3 max-w-md mx-auto">
            <p className="text-rose-600 text-sm font-bold">{error}</p>
            <button
              onClick={() => setIsAuthOpen(true)}
              className="btn-primary-blue px-4 py-2 text-xs rounded-full cursor-pointer"
            >
              {t('header.changeCode')}
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 18, scale: 0.99, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -12, scale: 0.995, filter: 'blur(4px)' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'pending' ? (
          <PendingRequestsView
            requests={household?.requests || []}
            currentUser={currentUser}
            currency={currency}
            monthlySalary={household?.monthlySalary}
            salaryCycleStartDay={household?.salaryCycleStartDay || 25}
            shareSalaryWithHousehold={household?.shareSalaryWithHousehold}
            fixedExpenses={household?.fixedExpenses}
            savingsGoals={household?.savingsGoals}
            shareSavingsWithWife={Boolean(household?.shareSavingsWithWife)}
            onOpenAddModal={() => setIsAddModalOpen(true)}
            onMarkPurchasedClick={(req) => setPurchasingRequest(req)}
            onDeleteRequest={deleteRequest}
            onSwitchToPurchased={() => setActiveTab('purchased')}
          />
        ) : activeTab === 'purchased' ? (
          <PurchasedRequestsView
            requests={household?.requests || []}
            currentUser={currentUser}
            currency={currency}
            monthlySalary={household?.monthlySalary}
            salaryCycleStartDay={household?.salaryCycleStartDay || 25}
            shareSalaryWithHousehold={household?.shareSalaryWithHousehold}
            onToggleShareSalary={(share) => updateHouseholdSettings({ shareSalaryWithHousehold: share })}
            fixedExpenses={household?.fixedExpenses}
            savingsGoals={household?.savingsGoals}
            shareSavingsWithWife={Boolean(household?.shareSavingsWithWife)}
            onUpdateSalary={updateMonthlySalary}
            onAddFixedExpense={addFixedExpense}
            onUpdateFixedExpenses={updateFixedExpenses}
            onToggleFixedExpensePaid={toggleFixedExpensePaid}
            onDeleteFixedExpense={deleteFixedExpense}
            onReRequest={handleReRequest}
            onUnpurchase={unmarkPurchased}
            onDeleteRequest={deleteRequest}
          />
        ) : activeTab === 'reports' ? (
          <ReportsView
            requests={household?.requests || []}
            currentUser={currentUser}
            currency={currency}
            monthlySalary={household?.monthlySalary}
            salaryCycleStartDay={household?.salaryCycleStartDay || 25}
            shareSalaryWithHousehold={household?.shareSalaryWithHousehold}
            fixedExpenses={household?.fixedExpenses}
            savingsGoals={household?.savingsGoals}
            shareSavingsWithWife={Boolean(household?.shareSavingsWithWife)}
          />
        ) : (
          <SavingsView
            goals={household?.savingsGoals || []}
            shareSavingsWithWife={Boolean(household?.shareSavingsWithWife)}
            currentUser={currentUser}
            currency={currency}
            monthlySalary={household?.monthlySalary}
            onToggleShare={toggleShareSavingsWithWife}
            onAddGoal={addSavingsGoal}
            onUpdateGoal={updateSavingsGoal}
            onDeleteGoal={deleteSavingsGoal}
            onAddContribution={addSavingsContribution}
            onDeleteContribution={deleteSavingsContribution}
          />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Warm White Floating Pill Dock with Center Add Button */}
      <nav
        id="bottom-navigation-bar"
        className="fixed bottom-3 sm:bottom-5 left-0 right-0 z-40 px-2 sm:px-6 pb-[env(safe-area-inset-bottom,0px)] pointer-events-none"
      >
        <div className="max-w-lg sm:max-w-2xl mx-auto flex items-center justify-center pointer-events-auto">
          <div className="floating-nav-dock w-full flex items-center justify-between gap-0.5 sm:gap-1 rounded-full p-1 sm:p-1.5 shadow-[0_12px_32px_rgba(45,52,42,0.16)] bg-white/95 backdrop-blur-xl border border-[#E5DDD0]">
            {/* 1. الرئيسية */}
            <button
              id="bottom-nav-home"
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`relative isolate flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-full transition-all duration-200 cursor-pointer min-h-[44px] min-w-0 ${
                !isSettingsOpen && activeTab === 'pending'
                  ? 'text-[#465E4F]'
                  : 'text-[#767E76] hover:text-[#232824] hover:bg-[#F6F2EB]/90'
              }`}
              title={t('nav.home')}
              aria-label={t('nav.home')}
            >
              {!isSettingsOpen && activeTab === 'pending' && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#E7EFE9] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <div className="relative flex items-center justify-center">
                <Home className={`w-4.5 h-4.5 sm:w-5 sm:h-5 ${!isSettingsOpen && activeTab === 'pending' ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}`} />
                {pendingCount > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-black bg-[#D1835A] text-white flex items-center justify-center tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </div>
              <span className={`text-[9px] sm:text-[10.5px] whitespace-nowrap leading-none ${!isSettingsOpen && activeTab === 'pending' ? 'font-black' : 'font-bold'}`}>
                {t('nav.home')}
              </span>
            </button>

            {/* 2. المصروفات */}
            <button
              id="bottom-nav-purchased"
              type="button"
              onClick={() => setActiveTab('purchased')}
              className={`relative isolate flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-full transition-all duration-200 cursor-pointer min-h-[44px] min-w-0 ${
                !isSettingsOpen && activeTab === 'purchased'
                  ? 'text-[#465E4F]'
                  : 'text-[#767E76] hover:text-[#232824] hover:bg-[#F6F2EB]/90'
              }`}
              title={t('nav.expenses')}
              aria-label={t('nav.expenses')}
            >
              {!isSettingsOpen && activeTab === 'purchased' && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#E7EFE9] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <div className="relative flex items-center justify-center">
                <ShoppingBag className={`w-4.5 h-4.5 sm:w-5 sm:h-5 ${!isSettingsOpen && activeTab === 'purchased' ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}`} />
                {purchasedCount > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-black bg-[#5D7A68] text-white flex items-center justify-center tabular-nums">
                    {purchasedCount}
                  </span>
                )}
              </div>
              <span className={`text-[9px] sm:text-[10.5px] whitespace-nowrap leading-none ${!isSettingsOpen && activeTab === 'purchased' ? 'font-black' : 'font-bold'}`}>
                {t('nav.expenses')}
              </span>
            </button>

            {/* 3. زر الإضافة (+) في منتصف القائمة السفلية */}
            <div className="flex-1 flex items-center justify-center">
              <button
                id="bottom-nav-add-btn"
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-gradient-to-tr from-[#D1835A] to-[#B96D46] text-white flex items-center justify-center shadow-[0_6px_20px_rgba(209,131,90,0.40)] hover:scale-105 active:scale-95 transition-transform cursor-pointer border-2 border-white"
                title={t('nav.addRequest')}
                aria-label={t('nav.addRequest')}
              >
                <Plus className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.8px]" />
              </button>
            </div>

            {/* 4. التقارير */}
            <button
              id="bottom-nav-reports"
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`relative isolate flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-full transition-all duration-200 cursor-pointer min-h-[44px] min-w-0 ${
                !isSettingsOpen && activeTab === 'reports'
                  ? 'text-[#465E4F]'
                  : 'text-[#767E76] hover:text-[#232824] hover:bg-[#F6F2EB]/90'
              }`}
              title={t('nav.reports')}
              aria-label={t('nav.reports')}
            >
              {!isSettingsOpen && activeTab === 'reports' && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#E7EFE9] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <BarChart3 className={`w-4.5 h-4.5 sm:w-5 sm:h-5 ${!isSettingsOpen && activeTab === 'reports' ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}`} />
              <span className={`text-[9px] sm:text-[10.5px] whitespace-nowrap leading-none ${!isSettingsOpen && activeTab === 'reports' ? 'font-black' : 'font-bold'}`}>
                {t('nav.reports')}
              </span>
            </button>

            {/* 5. الادخار (إن وجد) */}
            {canSeeSavings && (
              <button
                id="bottom-nav-savings"
                type="button"
                onClick={() => setActiveTab('savings')}
                className={`relative isolate flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-full transition-all duration-200 cursor-pointer min-h-[44px] min-w-0 ${
                  !isSettingsOpen && activeTab === 'savings'
                    ? 'text-[#465E4F]'
                    : 'text-[#767E76] hover:text-[#232824] hover:bg-[#F6F2EB]/90'
                }`}
                title={t('nav.savingsFull')}
                aria-label={t('nav.savingsFull')}
              >
              {!isSettingsOpen && activeTab === 'savings' && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#E7EFE9] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
                <SavingsIcon
                  size="sm"
                  variant="lucide"
                  alt={t('nav.savingsFull')}
                  className={!isSettingsOpen && activeTab === 'savings' ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}
                />
                <span className={`text-[9px] sm:text-[10.5px] whitespace-nowrap leading-none ${!isSettingsOpen && activeTab === 'savings' ? 'font-black' : 'font-bold'}`}>
                  {t('nav.savings')}
                </span>
              </button>
            )}

            {/* 6. حسابي */}
            <button
              id="bottom-nav-account"
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className={`relative isolate flex-1 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 py-1.5 sm:py-2 px-0.5 sm:px-2 rounded-full transition-all duration-200 cursor-pointer min-h-[44px] min-w-0 ${
                isSettingsOpen
                  ? 'text-[#465E4F]'
                  : 'text-[#767E76] hover:text-[#232824] hover:bg-[#F6F2EB]/90'
              }`}
              title={t('header.accountSettings')}
              aria-label={t('nav.account')}
            >
              {isSettingsOpen && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#E7EFE9] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <User className={`w-4.5 h-4.5 sm:w-5 sm:h-5 ${isSettingsOpen ? 'stroke-[2.4px]' : 'stroke-[1.9px]'}`} />
              <span className={`text-[9px] sm:text-[10.5px] whitespace-nowrap leading-none ${isSettingsOpen ? 'font-black' : 'font-bold'}`}>
                {t('nav.account')}
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* Detailed Add Request Modal */}
      <AddRequestModal
        isOpen={isAddModalOpen}
        currentUser={currentUser}
        onAdd={addRequest}
        onClose={() => setIsAddModalOpen(false)}
      />

      {/* Purchase Price Modal */}
      <PurchasePriceModal
        request={purchasingRequest}
        currentUser={currentUser}
        currency={currency}
        onConfirm={markPurchased}
        onClose={() => setPurchasingRequest(null)}
      />

      {/* Household Settings Modal */}
      <HouseholdSettingsModal
        isOpen={isSettingsOpen}
        household={household}
        currentUser={currentUser}
        onUpdateSettings={updateHouseholdSettings}
        onUpdateUser={(updated: UserProfile) => {
          setCurrentUser(updated);
          try {
            localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
          } catch {
            // Ignore storage quota errors
          }
        }}
        onLeaveHousehold={handleLeaveHousehold}
        onOpenAdmin={() => setIsAdminView(true)}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
