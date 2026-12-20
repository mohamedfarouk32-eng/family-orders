import React, { useState, useEffect } from 'react';
import { HouseholdData, UserProfile } from '../types';
import {
  X,
  Copy,
  Check,
  Share2,
  Bell,
  LogOut,
  Coins,
  Users,
  Mail,
  AlertCircle,
  Sparkles,
  CheckCircle,
  User,
  Edit2,
  Home,
  CheckCheck,
  DollarSign,
  Lock,
  Globe,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import { AppLanguage, LANGUAGE_OPTIONS, CURRENCY_OPTIONS } from '../i18n/config';
import {
  copyToClipboard,
  getWhatsAppShareUrl,
  openWhatsAppOrShare,
} from '../utils/shareAndClipboard';
import {
  getNotificationPermissionStatus,
  requestBrowserNotificationPermission,
} from '../utils/soundAndNotification';
import { usePushNotifications } from '../hooks/usePushNotifications';

interface HouseholdSettingsModalProps {
  isOpen: boolean;
  household: HouseholdData | null;
  currentUser: UserProfile;
  onUpdateSettings: (settings: {
    currency?: string;
    language?: AppLanguage;
    title?: string;
    memberId?: string;
    memberName?: string;
    monthlySalary?: number;
    salaryCycleStartDay?: number;
    shareSalaryWithHousehold?: boolean;
  }) => Promise<boolean>;
  onUpdateUser?: (updatedUser: UserProfile) => void;
  onLeaveHousehold: () => void;
  onClose: () => void;
}

export const HouseholdSettingsModal: React.FC<HouseholdSettingsModalProps> = ({
  isOpen,
  household,
  currentUser,
  onUpdateSettings,
  onUpdateUser,
  onLeaveHousehold,
  onClose,
}) => {
  const { lang, setLang, dir, isRTL, t, roleLabel } = useI18n();
  const isHusband = currentUser?.role === 'husband';
  const canAccessSalary = isHusband || Boolean(household?.shareSalaryWithHousehold);

  // Tabs: 'salary' (الراتب والدورة) or 'account' (حسابي والإعدادات)
  const [activeTab, setActiveTab] = useState<'salary' | 'account'>(
    canAccessSalary ? 'salary' : 'account'
  );

  // Household fields
  const [copied, setCopied] = useState(false);
  const [currency, setCurrency] = useState(household?.currency || 'ر.س');
  const [title, setTitle] = useState(household?.title || 'بيت الأسرة');
  const [salary, setSalary] = useState<number>(household?.monthlySalary || 12000);
  const [cycleStartDay, setCycleStartDay] = useState<number>(household?.salaryCycleStartDay || 25);
  const [shareSalaryWithHousehold, setShareSalaryWithHousehold] = useState<boolean>(
    household?.shareSalaryWithHousehold ?? false
  );
  const [savingHousehold, setSavingHousehold] = useState(false);
  const [householdSavedMsg, setHouseholdSavedMsg] = useState(false);

  // User Profile fields
  const [userName, setUserName] = useState(currentUser?.name || '');
  const [isEditingName, setIsEditingName] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [userSavedMsg, setUserSavedMsg] = useState<string | null>(null);

  // Browser Permission status
  const [browserPerm, setBrowserPerm] = useState<string>('default');
  const [requestingPerm, setRequestingPerm] = useState<boolean>(false);

  // Push Notifications hook
  const {
    isSupported: isPushSupported,
    isSubscribed,
    subscribing,
    testing: testingPush,
    testPush,
    isIOS,
    isStandalone,
    subscribe,
    unsubscribe,
  } = usePushNotifications(household?.inviteCode || null, currentUser);

  const [testPushResult, setTestPushResult] = useState<string | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  // Keep state synced when props change or modal opens
  useEffect(() => {
    if (household) {
      setCurrency(household.currency || 'ر.س');
      setTitle(household.title || 'بيت الأسرة');
      if (household.monthlySalary !== undefined) {
        setSalary(household.monthlySalary);
      }
      if (household.salaryCycleStartDay !== undefined) {
        setCycleStartDay(household.salaryCycleStartDay);
      }
      if (household.shareSalaryWithHousehold !== undefined) {
        setShareSalaryWithHousehold(household.shareSalaryWithHousehold);
      }
    }
    if (currentUser) {
      setUserName(currentUser.name || '');
      const canAccess = currentUser.role === 'husband' || Boolean(household?.shareSalaryWithHousehold);
      if (!canAccess && activeTab === 'salary') {
        setActiveTab('account');
      }
    }
    setBrowserPerm(getNotificationPermissionStatus());
  }, [household, currentUser, isOpen]);

  // If modal is closed, return null AFTER all hooks are called
  if (!isOpen) return null;

  const handleCopyCode = async () => {
    if (!household) return;
    const ok = await copyToClipboard(household.inviteCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      setNotificationMsg({
        type: 'success',
        text: `تم نسخ رمز البيت (${household.inviteCode}) بنجاح 📋`,
      });
    } else {
      setNotificationMsg({
        type: 'error',
        text: 'تعذر النسخ التلقائي للرمز.',
      });
    }
  };

  const handleWhatsAppShare = async () => {
    if (!household) return;
    await openWhatsAppOrShare(household.inviteCode, household.title, (msg) => {
      setNotificationMsg(msg);
    });
  };

  const handleToggleNotifications = async () => {
    setNotificationMsg(null);
    if (isSubscribed) {
      await unsubscribe();
      setNotificationMsg({ type: 'info', text: 'تم إيقاف الإشعارات على هذا الجهاز.' });
      return;
    }

    if (browserPerm !== 'granted') {
      try {
        setRequestingPerm(true);
        const res = await requestBrowserNotificationPermission();
        setBrowserPerm(res);
        if (res === 'denied') {
          setNotificationMsg({
            type: 'error',
            text: 'الإشعارات محظورة من المتصفح. اضغط على رمز القفل بالأعلى للسماح بها.',
          });
          return;
        }
      } catch {
        setNotificationMsg({ type: 'error', text: 'تعذر طلب إذن الإشعارات' });
        return;
      } finally {
        setRequestingPerm(false);
      }
    }

    if (isPushSupported) {
      if (isIOS && !isStandalone) {
        setShowIOSGuide(true);
        return;
      }
      const res = await subscribe();
      if (res.success) {
        setNotificationMsg({ type: 'success', text: 'تم تفعيل الإشعارات بنجاح!' });
      } else {
        setNotificationMsg({ type: 'error', text: res.message });
      }
    } else {
      setNotificationMsg({ type: 'success', text: 'تم تفعيل إشعارات المتصفح بنجاح!' });
    }
  };

  const handleSaveUserName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    setSavingUser(true);
    setUserSavedMsg(null);

    const updatedUser: UserProfile = {
      ...currentUser,
      name: userName.trim(),
    };

    if (onUpdateUser) {
      onUpdateUser(updatedUser);
    }

    if (household) {
      await onUpdateSettings({
        memberId: currentUser.id,
        memberName: userName.trim(),
      });
    }

    setSavingUser(false);
    setIsEditingName(false);
    setUserSavedMsg('تم تحديث اسم الحساب بنجاح!');
    setTimeout(() => setUserSavedMsg(null), 3000);
  };

  const handleSaveHouseholdSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHousehold(true);
    setHouseholdSavedMsg(false);
    const success = await onUpdateSettings({
      currency,
      language: lang,
      title,
      monthlySalary: salary,
      salaryCycleStartDay: cycleStartDay,
      shareSalaryWithHousehold,
    });
    setSavingHousehold(false);
    if (success) {
      setHouseholdSavedMsg(true);
      setTimeout(() => setHouseholdSavedMsg(false), 3000);
    }
  };

  const getRoleEmoji = (role: string) => {
    switch (role) {
      case 'husband': return '👨';
      case 'wife': return '👩';
      case 'son': return '👦';
      case 'daughter': return '👧';
      default: return '👤';
    }
  };

  const getRoleTitle = (role: string) => roleLabel(role);

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'husband': return 'text-[#2D6BE0]';
      case 'wife': return 'text-[#DB2777]';
      case 'son': return 'text-[#16A34A]';
      case 'daughter': return 'text-[#7C3AED]';
      default: return 'text-[#475569]';
    }
  };

  const otherMembers = household?.members.filter((m) => m.id !== currentUser.id) || [];
  const isNotificationsActive = isSubscribed || browserPerm === 'granted';

  return (
    <div
      id="household-settings-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#0F172A]/35 backdrop-blur-md overflow-y-auto animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="household-settings-modal"
        className={`w-full max-w-lg bg-white/95 backdrop-blur-2xl rounded-[28px] shadow-[0_24px_64px_rgba(30,58,108,0.22),inset_0_1px_0_rgba(255,255,255,1)] border border-white overflow-hidden my-auto max-h-[92dvh] flex flex-col text-[#0F172A] ${
          isRTL ? 'text-right' : 'text-left'
        }`}
        dir={dir}
      >
        {/* Modal Top Header */}
        <div className="bg-gradient-to-b from-[#EEF4FF] via-[#F7FAFF] to-white border-b border-[#E2E8F0] p-4 sm:p-5 relative shrink-0">
          <button
            id="close-settings-modal-btn"
            onClick={onClose}
            className={`btn-rim-circle absolute top-4 w-9 h-9 flex items-center justify-center text-[#475569] hover:text-[#0F172A] cursor-pointer ${
              isRTL ? 'left-4' : 'right-4'
            }`}
            aria-label={t('common.close')}
          >
            <X className="w-4.5 h-4.5" />
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2D6BE0]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('settings.controlPanel')}</span>
          </span>
          <h2 className="text-lg sm:text-xl font-black mt-0.5 text-[#0F172A] tracking-tight">
            {t('settings.title')}
          </h2>
          <p className="text-xs text-[#64748B] font-medium mt-0.5">
            {t('settings.subtitle')}
          </p>
        </div>

        {/* Modal Navigation Tabs */}
        {canAccessSalary && (
          <div className="px-4 pt-3 pb-1 shrink-0 bg-white">
            <div className="segmented-obsidian flex p-1 gap-1 rounded-full">
              <button
                id="tab-settings-salary"
                type="button"
                onClick={() => setActiveTab('salary')}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[38px] ${
                  activeTab === 'salary'
                    ? 'bg-gradient-to-r from-[#2D6BE0] to-[#5B95F7] text-white shadow-[0_6px_16px_rgba(45,107,224,0.32)]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <DollarSign className="w-4 h-4" />
                <span>{t('settings.tabSalary')}</span>
              </button>

              <button
                id="tab-settings-account"
                type="button"
                onClick={() => setActiveTab('account')}
                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer min-h-[38px] ${
                  activeTab === 'account'
                    ? 'bg-gradient-to-r from-[#2D6BE0] to-[#5B95F7] text-white shadow-[0_6px_16px_rgba(45,107,224,0.32)]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{t('settings.tabAccount')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3.5 bg-white">
          {/* Global Notification Feedback Banner */}
          {notificationMsg && (
            <div
              className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2.5 animate-fadeIn ${
                notificationMsg.type === 'success'
                  ? 'bg-[#ECFDF5] border border-[#BBF7D0] text-[#166534]'
                  : notificationMsg.type === 'error'
                  ? 'bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C]'
                  : 'bg-[#EEF4FF] border border-[#CFE0FB] text-[#1E3A6C]'
              }`}
            >
              {notificationMsg.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0" />
              ) : notificationMsg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#2D6BE0] shrink-0" />
              )}
              <span className="leading-snug">{notificationMsg.text}</span>
            </div>
          )}

          {/* TAB 0: SALARY & CYCLE SETTINGS */}
          {activeTab === 'salary' && canAccessSalary && (
            isHusband ? (
              <form onSubmit={handleSaveHouseholdSettings} className="space-y-3">
                {/* بداية ونهاية الفترة */}
                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="cycle-start-day-select" className="block text-xs font-bold text-[#334155] mb-1">
                        بداية الفترة:
                      </label>
                      <select
                        id="cycle-start-day-select"
                        value={cycleStartDay}
                        onChange={(e) => setCycleStartDay(Number(e.target.value) || 25)}
                        className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#2D6BE0] text-xs sm:text-sm font-black cursor-pointer"
                      >
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            يوم {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#334155] mb-1">
                        نهاية الفترة:
                      </label>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#DCE5F2] bg-white text-[#16A34A] text-xs sm:text-sm font-black flex items-center h-[42px] truncate">
                        {cycleStartDay === 1 ? 'نهاية الشهر' : `يوم ${cycleStartDay - 1}`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* الراتب الشهري */}
                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5">
                  <label htmlFor="salary-tab-input" className="block text-xs font-bold text-[#334155] mb-1.5 flex items-center justify-between">
                    <span>الراتب الشهري:</span>
                    <span className="text-xs text-[#16A34A] font-black">{currency}</span>
                  </label>
                  <div className="relative">
                    <input
                      id="salary-tab-input"
                      type="number"
                      min="0"
                      step="any"
                      value={salary}
                      onChange={(e) => setSalary(Math.max(0, Number(e.target.value) || 0))}
                      className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm sm:text-base tabular-nums font-black pl-14"
                      placeholder="12000"
                    />
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-[#16A34A]">
                      {currency}
                    </span>
                  </div>
                </div>

                {/* خيار مشاركة الراتب والدورة مع أفراد البيت */}
                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                        {shareSalaryWithHousehold ? (
                          <Users className="w-4 h-4 text-[#16A34A] shrink-0" />
                        ) : (
                          <Lock className="w-4 h-4 text-[#2D6BE0] shrink-0" />
                        )}
                        <span>مشاركة الراتب والمتبقي مع أفراد البيت</span>
                      </span>
                      <span className="text-[11px] text-[#64748B] block mt-0.5 leading-snug">
                        {shareSalaryWithHousehold
                          ? 'مفعّل: يظهر الراتب والمتبقي والدورة لجميع أفراد البيت'
                          : 'خاص بالزوج فقط: مخفي عن الزوجة والأبناء'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShareSalaryWithHousehold(!shareSalaryWithHousehold)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                        shareSalaryWithHousehold ? 'bg-[#16A34A]' : 'bg-[#CBD5E1]'
                      }`}
                      role="switch"
                      aria-checked={shareSalaryWithHousehold}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition duration-200 shadow-sm ${
                          shareSalaryWithHousehold ? '-translate-x-6' : '-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {householdSavedMsg && (
                  <div className="p-2.5 rounded-2xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#166534] text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>تم حفظ التعديلات بنجاح</span>
                  </div>
                )}

                <button
                  id="save-salary-tab-btn"
                  type="submit"
                  disabled={savingHousehold}
                  className="btn-primary-blue w-full py-3 rounded-full text-xs sm:text-sm font-black transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {savingHousehold ? (
                    <span>جارٍ الحفظ...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>حفظ</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="bg-[#ECFDF5] border border-[#BBF7D0] rounded-2xl p-3 text-xs text-[#166534] font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>معلومات الراتب والدورة مشاركة معك من قِبل الزوج (رب الأسرة)</span>
                </div>

                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="block text-xs font-bold text-[#64748B] mb-1">بداية الفترة:</span>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#DCE5F2] bg-white text-[#2D6BE0] text-xs sm:text-sm font-black">
                        يوم {cycleStartDay}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-bold text-[#64748B] mb-1">نهاية الفترة:</span>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#DCE5F2] bg-white text-[#16A34A] text-xs sm:text-sm font-black">
                        {cycleStartDay === 1 ? 'نهاية الشهر' : `يوم ${cycleStartDay - 1}`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5">
                  <span className="block text-xs font-bold text-[#64748B] mb-1">الراتب الشهري:</span>
                  <div className="w-full px-3.5 py-2.5 rounded-2xl border border-[#DCE5F2] bg-white text-[#0F172A] text-base tabular-nums font-black">
                    {salary.toLocaleString('ar-SA')} {currency}
                  </div>
                </div>
              </div>
            )
          )}

          {/* TAB 1: ACCOUNT & SETTINGS & NOTIFICATIONS */}
          {activeTab === 'account' && (
            <div className="space-y-3.5">
              {/* 1. كارت الحساب الشخصي */}
              <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#2D6BE0] to-[#6EA4FC] text-white flex items-center justify-center text-xl shadow-[0_6px_16px_rgba(45,107,224,0.28)] shrink-0">
                      {getRoleEmoji(currentUser.role)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-[#0F172A] text-sm sm:text-base truncate">
                          {currentUser.name}
                        </h3>
                        <span className={`text-[11px] font-bold ${getRoleColor(currentUser.role)}`}>
                          · {getRoleTitle(currentUser.role)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#64748B] font-mono mt-0.5 truncate" dir="ltr">
                        <Mail className="w-3 h-3 text-[#4B89F5] shrink-0" />
                        <span className="truncate">{currentUser.email}</span>
                      </div>
                    </div>
                  </div>

                  {!isEditingName && (
                    <button
                      type="button"
                      id="edit-user-name-btn"
                      onClick={() => setIsEditingName(true)}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#DCE5F2] text-[#2D6BE0] hover:bg-[#EEF4FF] transition text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      title="تعديل اسمك"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span className="text-[11px]">تعديل</span>
                    </button>
                  )}
                </div>

                {/* Inline Name Edit Form */}
                {isEditingName && (
                  <form onSubmit={handleSaveUserName} className="p-3 rounded-2xl bg-white border border-[#DCE5F2] space-y-2.5">
                    <div>
                      <label htmlFor="edit-name-input" className="block text-xs font-bold text-[#334155] mb-1">
                        اسم العرض:
                      </label>
                      <input
                        id="edit-name-input"
                        type="text"
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        placeholder="مثال: أحمد أو سارة"
                        className="ui-input w-full px-3 py-2 rounded-xl text-xs font-bold"
                        required
                      />
                    </div>
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setUserName(currentUser.name);
                          setIsEditingName(false);
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-[#F1F5F9] text-[#475569] text-xs font-bold hover:bg-[#E2E8F0] cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="submit"
                        disabled={savingUser}
                        className="btn-primary-blue px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                      >
                        {savingUser ? 'جارٍ الحفظ...' : 'حفظ'}
                      </button>
                    </div>
                  </form>
                )}

                {userSavedMsg && (
                  <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#166534] text-xs font-bold flex items-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>{userSavedMsg}</span>
                  </div>
                )}
              </div>

              {/* 2. رمز الدعوة */}
              {household && (
                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#475569]">رمز دعوة البيت:</span>
                    <div className="flex items-center gap-1.5 font-mono text-base font-black text-[#2D6BE0]">
                      <span>{household.inviteCode}</span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="p-1.5 rounded-full bg-white border border-[#DCE5F2] text-[#2D6BE0] hover:bg-[#EEF4FF] transition cursor-pointer"
                        title="نسخ الرمز"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <a
                    id="whatsapp-share-btn"
                    href={getWhatsAppShareUrl(household.inviteCode, household.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (typeof navigator !== 'undefined' && 'share' in navigator) {
                        e.preventDefault();
                      }
                      handleWhatsAppShare();
                    }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#22C55E] hover:bg-[#16A34A] active:scale-[0.98] text-white font-bold text-xs shadow-[0_6px_16px_rgba(34,197,94,0.28)] transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-white" />
                    <span>مشاركة رمز البيت عبر واتساب</span>
                  </a>
                </div>
              )}

              {/* 3. تفعيل وإدارة إشعارات الطلبات والمشتريات */}
              <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-[#EEF4FF] border border-[#CFE0FB] flex items-center justify-center shrink-0 text-[#2D6BE0]">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[#0F172A] block">إشعارات الطلبات والمشتريات</span>
                      <span className="text-[11px] text-[#64748B]">
                        {isNotificationsActive ? 'مفعّلة على هذا الجهاز ✅' : 'تنبيهات فورية بالطلبات والمشتريات'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    id="toggle-notifications-btn"
                    onClick={handleToggleNotifications}
                    disabled={subscribing || requestingPerm}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                      isNotificationsActive ? 'bg-[#16A34A]' : 'bg-[#CBD5E1]'
                    }`}
                    role="switch"
                    aria-checked={isNotificationsActive}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition duration-200 shadow-sm ${
                        isNotificationsActive ? '-translate-x-6' : '-translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* شرح وصول الإشعارات لكلا الطرفين */}
                <div className="p-3 rounded-xl bg-white border border-[#E2E8F0] text-[11px] text-[#475569] space-y-1">
                  <p className="font-bold text-[#0F172A]">نظام الإشعارات المشترك للزوجين:</p>
                  <ul className="space-y-0.5 text-[10.5px] text-[#64748B] list-disc list-inside">
                    <li>عند قيام أحد الزوجين بإضافة طلب جديد ➔ يصل إشعار فوري للشريك على جواله.</li>
                    <li>عند قيام أحدهما بإتمام شراء الطلب ➔ يصل إشعار للطرف الآخر باكتمال الشراء مع السعر.</li>
                    <li>الأجهزة المشتركة حالياً في البيت: <strong className="text-[#16A34A] font-bold">{household?.pushSubscriptions?.length || (isNotificationsActive ? 1 : 0)} جهاز</strong>.</li>
                  </ul>
                </div>

                {/* زر تجربة إرسال إشعار فوري */}
                {isNotificationsActive && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        setTestPushResult(null);
                        const res = await testPush();
                        setTestPushResult(res.message);
                      }}
                      disabled={testingPush}
                      className="w-full py-2.5 px-3 rounded-full bg-[#EEF4FF] border border-[#CFE0FB] hover:bg-[#DCE9FE] text-[#2D6BE0] text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{testingPush ? 'جارٍ إرسال الإشعار...' : 'تجربة إرسال إشعار فوري على هذا الجوال 🔔'}</span>
                    </button>

                    {testPushResult && (
                      <p className="mt-2 text-[11px] text-[#166534] bg-[#ECFDF5] p-2.5 rounded-xl border border-[#BBF7D0] text-center font-bold">
                        {testPushResult}
                      </p>
                    )}
                  </div>
                )}

                {browserPerm === 'denied' && (
                  <p className="text-[11px] text-[#B45309] bg-[#FFFBEB] p-2.5 rounded-xl border border-[#FDE68A]">
                    الإشعارات محظورة بالمتصفح. يرجى الضغط على القفل 🔒 بالأعلى للسماح بها.
                  </p>
                )}

                {showIOSGuide && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#DCE5F2] text-[11px] text-[#475569] space-y-1">
                    <div className="flex items-center justify-between text-[#0F172A] font-bold">
                      <span>خطوة لهواتف آيفون:</span>
                      <button onClick={() => setShowIOSGuide(false)} className="text-[#2D6BE0] hover:underline cursor-pointer">إغلاق</button>
                    </div>
                    <p>اضغط زر المشاركة في سفاري ثم &quot;إضافة إلى الشاشة الرئيسية&quot; لتمكين إشعارات الخلفية.</p>
                  </div>
                )}
              </div>

              {/* 4. إعدادات البيت: الاسم واللغة والعملة */}
              <form onSubmit={handleSaveHouseholdSettings} className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 pb-2 border-b border-[#E2E8F0] text-xs font-black text-[#0F172A]">
                  <Home className="w-4 h-4 text-[#2D6BE0]" />
                  <span>{t('settings.householdSettings')}</span>
                </div>

                <div>
                  <label htmlFor="settings-title-input" className="block text-xs font-bold text-[#475569] mb-1">
                    {t('settings.householdName')}
                  </label>
                  <input
                    id="settings-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="settings-language-select" className="block text-xs font-bold text-[#475569] mb-1 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-[#2D6BE0]" />
                      <span>{t('settings.languageLabel')}</span>
                    </label>
                    <select
                      id="settings-language-select"
                      value={lang}
                      onChange={(e) => setLang(e.target.value as AppLanguage)}
                      className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#2D6BE0] text-xs font-bold cursor-pointer"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.flag} {opt.nativeLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="settings-currency-select" className="block text-xs font-bold text-[#475569] mb-1 flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-[#2D6BE0]" />
                      <span>{t('settings.currencyLabel')}</span>
                    </label>
                    <select
                      id="settings-currency-select"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#2D6BE0] text-xs font-bold cursor-pointer"
                    >
                      {CURRENCY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.labels[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {householdSavedMsg && (
                  <div className="p-2.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#166534] text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>{t('settings.savedOk')}</span>
                  </div>
                )}

                <button
                  id="save-settings-btn"
                  type="submit"
                  disabled={savingHousehold}
                  className="btn-primary-blue w-full py-2.5 rounded-full text-xs font-black transition cursor-pointer flex items-center justify-center gap-1"
                >
                  {savingHousehold ? t('common.saving') : t('settings.saveSettings')}
                </button>
              </form>

              {/* 5. أفراد الأسرة المتصلين */}
              {household && (
                <div className="bg-[#F4F7FC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-[#0F172A] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#2D6BE0]" />
                      <span>أفراد البيت:</span>
                    </span>
                    <span className="text-[11px] text-[#2D6BE0] font-bold">
                      {household.members.length} متصلين
                    </span>
                  </div>

                  {otherMembers.length > 0 ? (
                    <div className="space-y-1.5">
                      {otherMembers.map((member) => (
                        <div
                          key={member.id}
                          className="p-2.5 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-lg">{getRoleEmoji(member.role)}</span>
                            <div>
                              <span className="font-bold text-[#0F172A]">{member.name}</span>
                              <span className="text-[10.5px] text-[#64748B] block">{getRoleTitle(member.role)}</span>
                            </div>
                          </div>
                          <span className="text-[11px] text-[#16A34A] font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                            متصل
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      لم ينضم أفراد آخرون بعد. شارك رمز البيت عبر واتساب لدعوتهم فوراً.
                    </p>
                  )}
                </div>
              )}

              {/* 6. تسجيل الخروج */}
              <button
                type="button"
                id="leave-household-btn"
                onClick={() => {
                  if (confirm(t('settings.leaveConfirm'))) {
                    onLeaveHousehold();
                    onClose();
                  }
                }}
                className="w-full py-2.5 rounded-full border border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] hover:bg-[#FFE4E6] active:scale-[0.98] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('settings.leaveBtn')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
