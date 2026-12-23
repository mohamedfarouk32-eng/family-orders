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
  ShieldCheck,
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
import { AvatarCropModal } from './AvatarCropModal';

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
    memberAvatar?: string;
    monthlySalary?: number;
    salaryCycleStartDay?: number;
    shareSalaryWithHousehold?: boolean;
  }) => Promise<boolean>;
  onUpdateUser?: (updatedUser: UserProfile) => void;
  onLeaveHousehold: () => void;
  onOpenAdmin?: () => void;
  onClose: () => void;
}

export const HouseholdSettingsModal: React.FC<HouseholdSettingsModalProps> = ({
  isOpen,
  household,
  currentUser,
  onUpdateSettings,
  onUpdateUser,
  onLeaveHousehold,
  onOpenAdmin,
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
  const [cropSource, setCropSource] = useState<string | null>(null);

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
      case 'husband': return 'text-[#465E4F]';
      case 'wife': return 'text-[#B96D46]';
      case 'son': return 'text-[#4B7A58]';
      case 'daughter': return 'text-[#8F654C]';
      default: return 'text-[#565E57]';
    }
  };

  const otherMembers = household?.members.filter((m) => m.id !== currentUser.id) || [];
  const isNotificationsActive = isSubscribed || browserPerm === 'granted';

  return (
    <div
      id="household-settings-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#232824]/38 backdrop-blur-md overflow-y-auto animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="household-settings-modal"
        className={`w-full max-w-lg bg-white/97 backdrop-blur-2xl rounded-[28px] shadow-[0_24px_64px_rgba(45,52,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] border border-[#E5DDD0] overflow-hidden my-auto max-h-[92dvh] flex flex-col text-[#232824] ${
          isRTL ? 'text-right' : 'text-left'
        }`}
        dir={dir}
      >
        {/* Modal Top Header */}
        <div className="bg-gradient-to-b from-[#FAF7F2] via-[#F6F2EB] to-white border-b border-[#E5DDD0] p-4 sm:p-5 relative shrink-0">
          <button
            id="close-settings-modal-btn"
            onClick={onClose}
            className={`btn-rim-circle absolute top-4 w-9 h-9 flex items-center justify-center text-[#565E57] hover:text-[#232824] cursor-pointer ${
              isRTL ? 'left-4' : 'right-4'
            }`}
            aria-label={t('common.close')}
          >
            <X className="w-4.5 h-4.5" />
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#D1835A]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('settings.controlPanel')}</span>
          </span>
          <h2 className="text-lg sm:text-xl font-black mt-0.5 text-[#232824] tracking-tight">
            {t('settings.title')}
          </h2>
          <p className="text-xs text-[#767E76] font-medium mt-0.5">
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
                    ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_rgba(70,94,79,0.28)]'
                    : 'text-[#565E57] hover:text-[#232824]'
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
                    ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_rgba(70,94,79,0.28)]'
                    : 'text-[#565E57] hover:text-[#232824]'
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
                  ? 'bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447]'
                  : notificationMsg.type === 'error'
                  ? 'bg-[#FBECE9] border border-[#EBC6BF] text-[#A24035]'
                  : 'bg-[#F7ECE4] border border-[#ECD5C5] text-[#8A4F30]'
              }`}
            >
              {notificationMsg.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-[#4B7A58] shrink-0" />
              ) : notificationMsg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#C2564A] shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#D1835A] shrink-0" />
              )}
              <span className="leading-snug">{notificationMsg.text}</span>
            </div>
          )}

          {/* TAB 0: SALARY & CYCLE SETTINGS */}
          {activeTab === 'salary' && canAccessSalary && (
            isHusband ? (
              <form onSubmit={handleSaveHouseholdSettings} className="space-y-3">
                {/* بداية ونهاية الفترة */}
                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="cycle-start-day-select" className="block text-xs font-bold text-[#565E57] mb-1">
                        بداية الفترة:
                      </label>
                      <select
                        id="cycle-start-day-select"
                        value={cycleStartDay}
                        onChange={(e) => setCycleStartDay(Number(e.target.value) || 25)}
                        className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#465E4F] text-xs sm:text-sm font-black cursor-pointer"
                      >
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                          <option key={d} value={d}>
                            يوم {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#565E57] mb-1">
                        نهاية الفترة:
                      </label>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#E5DDD0] bg-white text-[#4B7A58] text-xs sm:text-sm font-black flex items-center h-[42px] truncate">
                        {cycleStartDay === 1 ? 'نهاية الشهر' : `يوم ${cycleStartDay - 1}`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* الراتب الشهري */}
                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5">
                  <label htmlFor="salary-tab-input" className="block text-xs font-bold text-[#565E57] mb-1.5 flex items-center justify-between">
                    <span>الراتب الشهري:</span>
                    <span className="text-xs text-[#4B7A58] font-black">{currency}</span>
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
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-[#4B7A58]">
                      {currency}
                    </span>
                  </div>
                </div>

                {/* خيار مشاركة الراتب والدورة مع أفراد البيت */}
                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#232824] flex items-center gap-1.5">
                        {shareSalaryWithHousehold ? (
                          <Users className="w-4 h-4 text-[#4B7A58] shrink-0" />
                        ) : (
                          <Lock className="w-4 h-4 text-[#5D7A68] shrink-0" />
                        )}
                        <span>مشاركة الراتب والمتبقي مع أفراد البيت</span>
                      </span>
                      <span className="text-[11px] text-[#767E76] block mt-0.5 leading-snug">
                        {shareSalaryWithHousehold
                          ? 'مفعّل: يظهر الراتب والمتبقي والدورة لجميع أفراد البيت'
                          : 'خاص بالزوج فقط: مخفي عن الزوجة والأبناء'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShareSalaryWithHousehold(!shareSalaryWithHousehold)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                        shareSalaryWithHousehold ? 'bg-[#5D7A68]' : 'bg-[#D7CFC1]'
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
                  <div className="p-2.5 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#4B7A58] shrink-0" />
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
                <div className="bg-[#E7EFE9] border border-[#CFE0D2] rounded-2xl p-3 text-xs text-[#3E5447] font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#4B7A58] shrink-0" />
                  <span>معلومات الراتب والدورة مشاركة معك من قِبل الزوج (رب الأسرة)</span>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="block text-xs font-bold text-[#767E76] mb-1">بداية الفترة:</span>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#E5DDD0] bg-white text-[#465E4F] text-xs sm:text-sm font-black">
                        يوم {cycleStartDay}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs font-bold text-[#767E76] mb-1">نهاية الفترة:</span>
                      <div className="w-full px-3 py-2.5 rounded-2xl border border-[#E5DDD0] bg-white text-[#4B7A58] text-xs sm:text-sm font-black">
                        {cycleStartDay === 1 ? 'نهاية الشهر' : `يوم ${cycleStartDay - 1}`}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5">
                  <span className="block text-xs font-bold text-[#767E76] mb-1">الراتب الشهري:</span>
                  <div className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E5DDD0] bg-white text-[#232824] text-base tabular-nums font-black">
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
              <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative group shrink-0">
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-tr from-[#465E4F] to-[#6E8D79] text-white flex items-center justify-center text-xl shadow-[0_6px_16px_rgba(70,94,79,0.26)]">
                        {currentUser.avatar ? (
                          <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                        ) : (
                          getRoleEmoji(currentUser.role)
                        )}
                      </div>
                      <label
                        htmlFor="avatar-upload-input"
                        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#D1835A] text-white flex items-center justify-center text-[10px] shadow-md cursor-pointer hover:scale-110 transition-transform z-10"
                        title="تغيير الصورة الشخصية"
                      >
                        📷
                      </label>
                      <input
                        id="avatar-upload-input"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (!file.type.startsWith('image/')) {
                            setNotificationMsg({ type: 'error', text: 'يرجى اختيار ملف صورة صالح' });
                            return;
                          }
                          if (file.size > 15 * 1024 * 1024) {
                            setNotificationMsg({ type: 'error', text: 'حجم الصورة كبير جداً (الحد الأقصى 15 ميجابايت)' });
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            const rawDataUrl = event.target?.result as string;
                            if (rawDataUrl) {
                              setCropSource(rawDataUrl);
                            }
                          };
                          reader.onerror = () => {
                            setNotificationMsg({ type: 'error', text: 'تعذر قراءة الصورة المختارة' });
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-[#232824] text-sm sm:text-base truncate">
                          {currentUser.name}
                        </h3>
                        <span className={`text-[11px] font-bold ${getRoleColor(currentUser.role)}`}>
                          · {getRoleTitle(currentUser.role)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#767E76] font-mono mt-0.5 truncate" dir="ltr">
                        <Mail className="w-3 h-3 text-[#5D7A68] shrink-0" />
                        <span className="truncate">{currentUser.email}</span>
                      </div>
                    </div>
                  </div>

                  {!isEditingName && (
                    <button
                      type="button"
                      id="edit-user-name-btn"
                      onClick={() => setIsEditingName(true)}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#E5DDD0] text-[#465E4F] hover:bg-[#E7EFE9] hover:border-[#CFE0D2] transition text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      title="تعديل اسمك"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span className="text-[11px]">تعديل</span>
                    </button>
                  )}
                </div>

                {/* Inline Name Edit Form */}
                {isEditingName && (
                  <form onSubmit={handleSaveUserName} className="p-3 rounded-2xl bg-white border border-[#E5DDD0] space-y-2.5">
                    <div>
                      <label htmlFor="edit-name-input" className="block text-xs font-bold text-[#565E57] mb-1">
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
                        className="px-3.5 py-1.5 rounded-full bg-[#EFE9DF] text-[#565E57] text-xs font-bold hover:bg-[#E5DDD0] cursor-pointer"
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
                  <div className="p-2.5 rounded-xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-bold flex items-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#4B7A58] shrink-0" />
                    <span>{userSavedMsg}</span>
                  </div>
                )}
              </div>

              {/* 2. رمز الدعوة */}
              {household && (
                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#565E57]">رمز دعوة البيت:</span>
                    <div className="flex items-center gap-1.5 font-mono text-base font-black text-[#465E4F]">
                      <span>{household.inviteCode}</span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="p-1.5 rounded-full bg-white border border-[#E5DDD0] text-[#465E4F] hover:bg-[#E7EFE9] transition cursor-pointer"
                        title="نسخ الرمز"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-[#4B7A58]" /> : <Copy className="w-3.5 h-3.5" />}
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
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#4B7A58] hover:bg-[#3E684A] active:scale-[0.98] text-white font-bold text-xs shadow-[0_6px_16px_rgba(75,122,88,0.26)] transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-white" />
                    <span>مشاركة رمز البيت عبر واتساب</span>
                  </a>
                </div>
              )}

              {/* 3. تفعيل وإدارة إشعارات الطلبات والمشتريات */}
              <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-[#F7ECE4] border border-[#ECD5C5] flex items-center justify-center shrink-0 text-[#D1835A]">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[#232824] block">إشعارات الطلبات والمشتريات</span>
                      <span className="text-[11px] text-[#767E76]">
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
                      isNotificationsActive ? 'bg-[#5D7A68]' : 'bg-[#D7CFC1]'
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
                <div className="p-3 rounded-xl bg-white border border-[#E5DDD0] text-[11px] text-[#565E57] space-y-1">
                  <p className="font-bold text-[#232824]">نظام الإشعارات المشترك للزوجين:</p>
                  <ul className="space-y-0.5 text-[10.5px] text-[#767E76] list-disc list-inside">
                    <li>عند قيام أحد الزوجين بإضافة طلب جديد ➔ يصل إشعار فوري للشريك على جواله.</li>
                    <li>عند قيام أحدهما بإتمام شراء الطلب ➔ يصل إشعار للطرف الآخر باكتمال الشراء مع السعر.</li>
                    <li>الأجهزة المشتركة حالياً في البيت: <strong className="text-[#4B7A58] font-bold">{household?.pushSubscriptions?.length || (isNotificationsActive ? 1 : 0)} جهاز</strong>.</li>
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
                      className="w-full py-2.5 px-3 rounded-full bg-[#E7EFE9] border border-[#CFE0D2] hover:bg-[#DAE7DD] text-[#3E5447] text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>{testingPush ? 'جارٍ إرسال الإشعار...' : 'تجربة إرسال إشعار فوري على هذا الجوال 🔔'}</span>
                    </button>

                    {testPushResult && (
                      <p className="mt-2 text-[11px] text-[#3E5447] bg-[#E7EFE9] p-2.5 rounded-xl border border-[#CFE0D2] text-center font-bold">
                        {testPushResult}
                      </p>
                    )}
                  </div>
                )}

                {browserPerm === 'denied' && (
                  <p className="text-[11px] text-[#8E5C1D] bg-[#FBF3E4] p-2.5 rounded-xl border border-[#ECD6AD]">
                    الإشعارات محظورة بالمتصفح. يرجى الضغط على القفل 🔒 بالأعلى للسماح بها.
                  </p>
                )}

                {showIOSGuide && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#E5DDD0] text-[11px] text-[#565E57] space-y-1">
                    <div className="flex items-center justify-between text-[#232824] font-bold">
                      <span>خطوة لهواتف آيفون:</span>
                      <button onClick={() => setShowIOSGuide(false)} className="text-[#465E4F] hover:underline cursor-pointer">إغلاق</button>
                    </div>
                    <p>اضغط زر المشاركة في سفاري ثم &quot;إضافة إلى الشاشة الرئيسية&quot; لتمكين إشعارات الخلفية.</p>
                  </div>
                )}
              </div>

              {/* 4. إعدادات البيت: الاسم واللغة والعملة */}
              <form onSubmit={handleSaveHouseholdSettings} className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center gap-1.5 pb-2 border-b border-[#E5DDD0] text-xs font-black text-[#232824]">
                  <Home className="w-4 h-4 text-[#5D7A68]" />
                  <span>{t('settings.householdSettings')}</span>
                </div>

                <div>
                  <label htmlFor="settings-title-input" className="block text-xs font-bold text-[#565E57] mb-1">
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
                    <label htmlFor="settings-language-select" className="block text-xs font-bold text-[#565E57] mb-1 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-[#5D7A68]" />
                      <span>{t('settings.languageLabel')}</span>
                    </label>
                    <select
                      id="settings-language-select"
                      value={lang}
                      onChange={(e) => setLang(e.target.value as AppLanguage)}
                      className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#465E4F] text-xs font-bold cursor-pointer"
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.flag} {opt.nativeLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="settings-currency-select" className="block text-xs font-bold text-[#565E57] mb-1 flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-[#D1835A]" />
                      <span>{t('settings.currencyLabel')}</span>
                    </label>
                    <select
                      id="settings-currency-select"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="ui-input w-full px-3 py-2.5 rounded-2xl text-[#465E4F] text-xs font-bold cursor-pointer"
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
                  <div className="p-2.5 rounded-xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-bold flex items-center justify-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-[#4B7A58] shrink-0" />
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
                <div className="bg-[#FAF7F2] border border-[#E5DDD0] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-[#232824] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#5D7A68]" />
                      <span>أفراد البيت:</span>
                    </span>
                    <span className="text-[11px] text-[#465E4F] font-bold">
                      {household.members.length} متصلين
                    </span>
                  </div>

                  {otherMembers.length > 0 ? (
                    <div className="space-y-1.5">
                      {otherMembers.map((member) => (
                        <div
                          key={member.id}
                          className="p-2.5 rounded-xl bg-white border border-[#E5DDD0] flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            {member.avatar ? (
                              <img src={member.avatar} alt={member.name} className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#E5DDD0]" />
                            ) : (
                              <span className="text-lg">{getRoleEmoji(member.role)}</span>
                            )}
                            <div>
                              <span className="font-bold text-[#232824]">{member.name}</span>
                              <span className="text-[10.5px] text-[#767E76] block">{getRoleTitle(member.role)}</span>
                            </div>
                          </div>
                          <span className="text-[11px] text-[#4B7A58] font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#4B7A58]" />
                            متصل
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#767E76] leading-relaxed">
                      لم ينضم أفراد آخرون بعد. شارك رمز البيت عبر واتساب لدعوتهم فوراً.
                    </p>
                  )}
                </div>
              )}

               {/* Admin Panel button */}
              {onOpenAdmin && (
                <button
                  type="button"
                  id="settings-admin-panel-btn"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="w-full py-2.5 rounded-full border border-[#D1835A]/40 bg-[#FAF7F2] hover:bg-[#F6F2EB] text-[#D1835A] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t('header.adminPanel')}</span>
                </button>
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
                className="w-full py-2.5 rounded-full border border-[#EBC6BF] bg-[#FBECE9] text-[#A24035] hover:bg-[#F6DED9] active:scale-[0.98] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('settings.leaveBtn')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Image Cropper Modal */}
      <AvatarCropModal
        imageSrc={cropSource}
        onCancel={() => setCropSource(null)}
        onConfirm={async (croppedDataUrl) => {
          let savedOk = true;
          if (household) {
            savedOk = await onUpdateSettings({
              memberId: currentUser.id,
              memberAvatar: croppedDataUrl,
            });
          }
          if (savedOk) {
            const updatedUser: UserProfile = {
              ...currentUser,
              avatar: croppedDataUrl,
            };
            if (onUpdateUser) {
              onUpdateUser(updatedUser);
            }
            setCropSource(null);
            setNotificationMsg({ type: 'success', text: 'تم قص وحفظ الصورة الشخصية بنجاح! 📸' });
            setTimeout(() => setNotificationMsg(null), 3000);
          } else {
            setCropSource(null);
            setNotificationMsg({ type: 'error', text: 'تعذر حفظ الصورة على الخادم، يرجى المحاولة مرة أخرى.' });
            setTimeout(() => setNotificationMsg(null), 4000);
          }
        }}
      />
    </div>
  );
};
