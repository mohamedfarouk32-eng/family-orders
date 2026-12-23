import React, { useState, useEffect } from 'react';
import { UserProfile, SpouseRole } from '../types';
import { AppLogo } from './AppLogo';
import { copyToClipboard } from '../utils/shareAndClipboard';
import { useI18n } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, CURRENCY_OPTIONS } from '../i18n/config';
import {
  HeartHandshake,
  KeyRound,
  PlusCircle,
  LogIn,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Key,
  ArrowRight,
  Copy,
  Check,
  Send,
  ShieldCheck,
  DollarSign,
  Calendar,
  Globe,
  Coins,
} from 'lucide-react';

interface AuthModalProps {
  onAuthenticate: (inviteCode: string, user: UserProfile) => void;
  onOpenAdmin?: () => void;
}

type AuthTab = 'create' | 'join' | 'login' | 'forgot';

export const AuthModal: React.FC<AuthModalProps> = ({ onAuthenticate, onOpenAdmin }) => {
  const { lang, setLang, dir, isRTL, t, roleLabel, currencyDisplay } = useI18n();
  const [tab, setTab] = useState<AuthTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('join') || params.get('code')) {
        return 'join';
      }
    } catch {}
    return 'login';
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inviteCode, setInviteCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('join') || params.get('code') || '').toUpperCase();
    } catch {}
    return '';
  });
  const [invitedFromUrl, setInvitedFromUrl] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return !!(params.get('join') || params.get('code'));
    } catch {}
    return false;
  });

  // Automatically sync invite code from URL if query changes
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = (params.get('join') || params.get('code') || '').trim().toUpperCase();
      if (code) {
        setInviteCode(code);
        setTab('join');
        setInvitedFromUrl(true);
      }
    } catch {}
  }, []);
  const [name, setName] = useState('');
  const [role, setRole] = useState<SpouseRole>('husband');
  const [salary, setSalary] = useState<number>(12000);
  const [cycleStartDay, setCycleStartDay] = useState<number>(25);
  const [householdTitle, setHouseholdTitle] = useState('بيت الأسرة');
  const [currency, setCurrency] = useState('ر.س');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [trialWhatsapp, setTrialWhatsapp] = useState<string | null>(null);
  // Forgot Password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState<{
    message: string;
    email: string;
    newPassword?: string;
  } | null>(null);
  const [copiedNewPassword, setCopiedNewPassword] = useState(false);

  const validateEmail = (val: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
  };

  // 1. Create new household & register first spouse
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage(t('auth.errEmailRequired'));
      return;
    }
    if (!validateEmail(cleanEmail)) {
      setErrorMessage(t('auth.errEmailInvalid'));
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage(t('auth.errPasswordMin'));
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          name: roleLabel(role),
          role,
          title: householdTitle.trim() || t('auth.defaultHouseholdTitle'),
          currency,
          language: lang,
          monthlySalary: salary > 0 ? salary : 12000,
          salaryCycleStartDay: cycleStartDay,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إنشاء مساحة البيت');
      }
      if (data.token) {
  localStorage.setItem('sessionToken', data.token);
}
      onAuthenticate(data.household.inviteCode, data.user);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'خطأ في إنشاء الحساب');
    } finally {
      setLoading(false);
    }
  };

  // 2. Join partner's household using invite code, email & password
  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = inviteCode.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanCode) {
      setErrorMessage(t('auth.errCodeRequired'));
      return;
    }
    if (!cleanEmail) {
      setErrorMessage(t('auth.errEmailRequired'));
      return;
    }
    if (!validateEmail(cleanEmail)) {
      setErrorMessage(t('auth.errEmailInvalid'));
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage(t('auth.errPasswordMin'));
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/auth/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: cleanCode,
          email: cleanEmail,
          password,
          name: name.trim() || (role === 'husband' ? 'الزوج' : role === 'wife' ? 'الزوجة' : role === 'son' ? 'الابن' : 'الابنة'),
          role,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر الانضمام للبيت');
      }
      if (data.token) {
  localStorage.setItem('sessionToken', data.token);
}

      onAuthenticate(data.household.inviteCode, data.user);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'خطأ في الاتصال بالبيت');
    } finally {
      setLoading(false);
    }
  };

  // 3. Login with email and password
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMessage(t('auth.errEmailRequired'));
      return;
    }
    if (!password) {
      setErrorMessage(t('auth.errPasswordRequired'));
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
               if (data.code === 'TRIAL_EXPIRED' && data.whatsapp) {
          setTrialWhatsapp(data.whatsapp);
        } throw new Error(data.error || 'تعذر تسجيل الدخول');
      }
      if (data.token) {
  localStorage.setItem('sessionToken', data.token);
}

      onAuthenticate(data.household.inviteCode, data.user);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'خطأ أثناء تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  // 4. Request password reset / send new password to email
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = (forgotEmail || email).trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني لإرسال كلمة المرور');
      return;
    }
    if (!validateEmail(cleanEmail)) {
      setErrorMessage('يرجى إدخال بريد إلكتروني صحيح');
      return;
    }

    setForgotLoading(true);
    setErrorMessage(null);
    setForgotSuccess(null);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إرسال كلمة المرور');
      }

      setForgotSuccess({
        message: data.message || 'تم إرسال كلمة المرور الجديدة إلى بريدك بنجاح',
        email: data.email || cleanEmail,
        newPassword: data.newPassword,
      });
      // Pre-populate login fields for immediate convenience
      setEmail(cleanEmail);
      if (data.newPassword) {
        setPassword(data.newPassword);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'حدث خطأ أثناء استعادة كلمة المرور');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleCopyNewPassword = async () => {
    if (!forgotSuccess?.newPassword) return;
    const ok = await copyToClipboard(forgotSuccess.newPassword);
    if (ok) {
      setCopiedNewPassword(true);
      setTimeout(() => setCopiedNewPassword(false), 2500);
    }
  };

  const switchToLoginWithNewPassword = () => {
    if (forgotSuccess?.newPassword) {
      setPassword(forgotSuccess.newPassword);
    }
    setTab('login');
    setForgotSuccess(null);
    setErrorMessage(null);
  };

  return (
    <div
      id="auth-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      dir={dir}
    >
      <div className="ambient-aura-layer" aria-hidden="true">
        <div className="ambient-aura ambient-aura-1" />
        <div className="ambient-aura ambient-aura-2" />
        <div className="ambient-aura ambient-aura-3" />
      </div>
      <div
        id="auth-modal-card"
        className={`w-full max-w-md bg-white/97 backdrop-blur-2xl rounded-[32px] shadow-[0_28px_72px_-16px_rgba(45,52,42,0.22),inset_0_1px_0_rgba(255,255,255,1)] border border-[#E5DDD0] overflow-hidden my-auto max-h-[94dvh] flex flex-col text-[#232824] relative z-10 animate-fadeIn ${
          isRTL ? 'text-right' : 'text-left'
        }`}
      >
        {/* Top Banner inspired by Reference Warm Cream & Sand */}
        <div className="bg-gradient-to-b from-[#FFFFFF] via-[#FAF7F2] to-[#EFE9DF]/90 border-b border-[#E5DDD0] p-5 sm:p-6 text-center relative overflow-hidden shrink-0">
          {/* Quick Language Switcher at Registration Start */}
          <div className="relative z-20 flex items-center justify-center mb-3.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/90 backdrop-blur-md border border-[#E5DDD0] shadow-xs">
              <Globe className="w-3.5 h-3.5 text-[#5D7A68] mx-1.5 shrink-0" />
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  id={`auth-lang-${opt.code}-btn`}
                  onClick={() => setLang(opt.code)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black transition cursor-pointer flex items-center gap-1 ${
                    lang === opt.code
                      ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-xs'
                      : 'text-[#565E57] hover:text-[#232824] hover:bg-[#F6F2EB]'
                  }`}
                >
                  <span>{opt.code === 'ar' ? opt.nativeLabel : opt.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="relative z-10 flex justify-center">
            <AppLogo size="md" showGlow={false} />
          </div>
        </div>

        {/* 3 Segmented Pill Switchers */}
        <div className="px-4 pt-4 pb-1 shrink-0 bg-white">
          <div className="segmented-obsidian grid grid-cols-3 rounded-full p-1 gap-1">
            <button
              id="tab-login-btn"
              type="button"
              onClick={() => {
                setTab('login');
                setErrorMessage(null);
              }}
              className={`py-2 px-1 text-[11px] font-black rounded-full transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                tab === 'login'
                  ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.42)]'
                  : 'text-[#767E76] hover:text-[#232824]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('auth.tabLogin')}</span>
            </button>

            <button
              id="tab-join-btn"
              type="button"
              onClick={() => {
                setTab('join');
                setErrorMessage(null);
              }}
              className={`py-2 px-1 text-[11px] font-black rounded-full transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                tab === 'join'
                  ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.42)]'
                  : 'text-[#767E76] hover:text-[#232824]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t('auth.tabJoin')}</span>
            </button>

            <button
              id="tab-create-btn"
              type="button"
              onClick={() => {
                setTab('create');
                setErrorMessage(null);
              }}
              className={`py-2 px-1 text-[11px] font-black rounded-full transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                tab === 'create'
                  ? 'bg-gradient-to-r from-[#5D7A68] to-[#465E4F] text-white shadow-[0_6px_16px_-4px_rgba(70,94,79,0.42)]'
                  : 'text-[#767E76] hover:text-[#232824]'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{t('auth.tabCreate')}</span>
            </button>
          </div>
        </div>

        {/* Modal Form Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-white">
          {/* FORGOT PASSWORD VIEW */}
          {tab === 'forgot' ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] text-xs text-[#565E57] space-y-1">
                <div className="flex items-center gap-2 font-black text-[#232824]">
                  <Key className="w-4 h-4 text-[#D1835A]" />
                  <span>{t('auth.forgotTitle')}</span>
                </div>
                <p className="text-[11px] text-[#767E76] leading-relaxed font-medium">
                  {t('auth.forgotDesc')}
                </p>
              </div>

              {errorMessage && (
                <div className="p-3 rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] text-[#A24035] text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#C2564A] shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {forgotSuccess ? (
                <div className="p-4 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] space-y-3">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-5 h-5 text-[#4B7A58] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-black text-[#3E5447]">{forgotSuccess.message}</h4>
                      <p className="text-[11px] text-[#4B7A58] mt-0.5">
                        تم تحديث كلمة المرور لحسابك المسجل بهذا الإيميل.
                      </p>
                    </div>
                  </div>

                  {forgotSuccess.newPassword && (
                    <div className="p-3 bg-white rounded-2xl border border-[#CFE0D2] text-center space-y-2">
                      <span className="text-[11px] font-bold text-[#767E76] block">
                        {t('auth.forgotNewPasswordLabel')}
                      </span>
                      <div className="text-lg font-black font-mono tracking-wider text-[#3E5447] select-all bg-[#E7EFE9] py-1.5 px-3 rounded-xl border border-[#CFE0D2] inline-block">
                        {forgotSuccess.newPassword}
                      </div>
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyNewPassword}
                          className="px-3 py-1.5 rounded-full text-xs font-bold bg-[#F7ECE4] hover:bg-[#EFE0D4] text-[#9C5735] transition flex items-center gap-1 cursor-pointer"
                        >
                          {copiedNewPassword ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#4B7A58]" />
                              <span>{t('common.copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[#D1835A]" />
                              <span>{t('common.copy')}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={switchToLoginWithNewPassword}
                          className="btn-primary-blue px-4 py-1.5 rounded-full text-xs font-black transition flex items-center gap-1 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>{t('auth.forgotLoginNow')}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('login');
                        setForgotSuccess(null);
                      }}
                      className="text-xs font-black text-[#465E4F] hover:underline cursor-pointer"
                    >
                      {t('auth.forgotBack')}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword} className="space-y-3.5">
                  <div>
                    <label htmlFor="forgot-email-input" className="text-xs font-black text-[#232824] mb-1.5 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#5D7A68]" />
                      <span>{t('auth.forgotEmailLabel')}</span>
                      <span className="text-[#C2564A]">*</span>
                    </label>
                    <input
                      id="forgot-email-input"
                      type="email"
                      required
                      dir="ltr"
                      value={forgotEmail || email}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        setEmail(e.target.value);
                      }}
                      placeholder="name@example.com"
                      className="ui-input w-full px-4 py-2.5 rounded-2xl text-sm font-medium text-left"
                    />
                  </div>

                  <button
                    id="send-forgot-password-btn"
                    type="submit"
                    disabled={forgotLoading}
                    className="btn-primary-blue w-full py-3.5 rounded-full font-black text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4 text-white" />
                    <span>{forgotLoading ? t('auth.forgotSending') : t('auth.forgotSubmit')}</span>
                  </button>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('login');
                        setErrorMessage(null);
                      }}
                      className="text-xs font-bold text-[#767E76] hover:text-[#465E4F] transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>{t('auth.forgotBack')}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <>
              <div className="mb-3.5 p-3 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0] text-[11px] text-[#565E57] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D1835A] shrink-0" />
                <span className="font-medium leading-relaxed">
                  {tab === 'create' && t('auth.descCreate')}
                  {tab === 'join' && t('auth.descJoin')}
                  {tab === 'login' && t('auth.descLogin')}
                </span>
              </div>

              {errorMessage && (
                <div className="mb-4 p-3 rounded-2xl bg-[#FBECE9] border border-[#EBC6BF] text-[#A24035] text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#C2564A] shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
 {trialWhatsapp && (
                  <a href={trialWhatsapp} target="_blank" rel="noreferrer" className="block mb-4 p-3 rounded-2xl bg-[#25D366] text-white text-center text-sm font-black">
                    تواصل عبر واتساب لتفعيل اشتراكك
                  </a>
                )}
              <form
                onSubmit={
                  tab === 'create' ? handleCreate : tab === 'join' ? handleJoin : handleLogin
                }
                className="space-y-3"
              >
                {tab === 'join' && (
                  <div>
                    {invitedFromUrl && inviteCode && (
                      <div className="mb-2.5 p-2.5 rounded-2xl bg-[#E7EFE9] border border-[#CFE0D2] text-[#3E5447] text-xs font-bold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#4B7A58] shrink-0" />
                        <span>تم تفعيل رمز دعوة البيت تلقائياً من الرابط!</span>
                      </div>
                    )}
                    <label htmlFor="join-invite-code" className="text-xs font-black text-[#232824] mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-[#D1835A]" />
                        <span>{t('auth.inviteCode')}</span>
                      </span>
                      <span className="text-[#D1835A] text-[11px] font-bold">{t('common.required')}</span>
                    </label>
                    <input
                      id="join-invite-code"
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="BAYT-1001"
                      className="ui-input w-full text-center font-mono font-bold tracking-widest text-lg px-4 py-2.5 rounded-2xl text-[#465E4F] uppercase"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email-input" className="text-xs font-black text-[#232824] mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#5D7A68]" />
                    <span>{t('auth.email')}</span>
                    <span className="text-[#C2564A]">*</span>
                  </label>
                  <input
                    id="auth-email-input"
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="ui-input w-full px-4 py-2.5 rounded-2xl text-sm font-medium text-left"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password-input" className="text-xs font-black text-[#232824] mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#5D7A68]" />
                      <span>{t('auth.password')}</span>
                      <span className="text-[#C2564A]">*</span>
                    </span>
                    {tab !== 'login' && (
                      <span className="text-[10px] text-[#767E76]">{t('auth.passwordMin')}</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      dir="ltr"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="ui-input w-full px-4 py-2.5 pr-4 pl-11 rounded-2xl text-sm font-medium text-left"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#767E76] hover:text-[#465E4F] transition p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex justify-end pt-1.5">
                    <button
                      type="button"
                      id="forgot-password-link-btn"
                      onClick={() => {
                        setTab('forgot');
                        setErrorMessage(null);
                        setForgotSuccess(null);
                        if (email) setForgotEmail(email);
                      }}
                      className="text-xs font-bold text-[#B96D46] hover:text-[#8E4F30] transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Key className="w-3.5 h-3.5" />
                      <span>{t('auth.forgotPassword')}</span>
                    </button>
                  </div>
                </div>

                {tab !== 'login' && (
                  <>
                    <div>
                      <label className="block text-xs font-black text-[#232824] mb-1.5">
                        {t('auth.roleLabel')} <span className="text-[#C2564A]">*</span>
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'husband', emoji: '👨' },
                            { id: 'wife', emoji: '👩' },
                            { id: 'son', emoji: '👦' },
                            { id: 'daughter', emoji: '👧' },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            id={`role-select-${item.id}-btn`}
                            onClick={() => setRole(item.id)}
                            className={`py-2 px-2 rounded-2xl border text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                              role === item.id
                                ? 'border-[#5D7A68] bg-[#E7EFE9] text-[#3E5447] shadow-xs'
                                : 'border-[#E5DDD0] bg-[#FAF7F2] text-[#565E57] hover:bg-[#E7EFE9]/60'
                            }`}
                          >
                            <span className="text-lg">{item.emoji}</span>
                            <span className="truncate">{roleLabel(item.id)}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {tab === 'join' && (
                      <div>
                        <label htmlFor="auth-name-input" className="block text-xs font-black text-[#232824] mb-1.5">
                          الاسم أو الكنية
                        </label>
                        <input
                          id="auth-name-input"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={
                            role === 'husband'
                              ? 'مثال: أبو محمد، أحمد...'
                              : role === 'wife'
                              ? 'مثال: أم محمد، سارة...'
                              : role === 'son'
                              ? 'مثال: محمد، عبد الله...'
                              : 'مثال: فاطمة، مريم...'
                          }
                          className="ui-input w-full px-4 py-2 rounded-2xl text-sm"
                        />
                      </div>
                    )}
                  </>
                )}

                {tab === 'create' && (
                  <>
                    {/* Language & Currency prominently at start of registration */}
                    <div className="p-3 rounded-2xl bg-[#E7EFE9]/70 border border-[#CFE0D2]">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="create-language-select" className="block text-xs font-black text-[#232824] mb-1 flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5 text-[#5D7A68]" />
                            <span>{t('auth.languageLabel')}</span>
                          </label>
                          <select
                            id="create-language-select"
                            value={lang}
                            onChange={(e) => setLang(e.target.value as typeof lang)}
                            className="w-full px-3 py-2 rounded-xl border border-[#CFE0D2] bg-white text-[#465E4F] text-xs font-black outline-none cursor-pointer"
                          >
                            {LANGUAGE_OPTIONS.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.flag} {opt.nativeLabel}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="create-currency-select" className="block text-xs font-black text-[#232824] mb-1 flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5 text-[#D1835A]" />
                            <span>{t('auth.currencyLabel')}</span>
                          </label>
                          <select
                            id="create-currency-select"
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-[#CFE0D2] bg-white text-[#465E4F] text-xs font-black outline-none cursor-pointer"
                          >
                            {CURRENCY_OPTIONS.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.flag} {opt.labels[lang]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="create-salary-input" className="block text-xs font-black text-[#232824] mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <DollarSign className="w-4 h-4 text-[#4B7A58]" />
                          <span>{t('auth.salaryLabel')}</span>
                        </span>
                        <span className="text-[11px] text-[#4B7A58] font-bold">{t('auth.budgetBadge')}</span>
                      </label>
                      <div className="relative">
                        <input
                          id="create-salary-input"
                          type="number"
                          min="0"
                          step="any"
                          value={salary}
                          onChange={(e) => setSalary(Math.max(0, Number(e.target.value) || 0))}
                          placeholder="12000"
                          className={`ui-input w-full px-4 py-2.5 rounded-2xl text-base font-mono font-bold tabular-nums ${
                            isRTL ? 'pl-16' : 'pr-16'
                          }`}
                        />
                        <span
                          className={`absolute top-1/2 -translate-y-1/2 text-xs font-black text-[#4B7A58] ${
                            isRTL ? 'left-3.5' : 'right-3.5'
                          }`}
                        >
                          {currencyDisplay(currency)}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E5DDD0]">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="create-cycle-start-select" className="block text-xs font-bold text-[#232824] mb-1">
                            {t('auth.cycleStart')}
                          </label>
                          <select
                            id="create-cycle-start-select"
                            value={cycleStartDay}
                            onChange={(e) => setCycleStartDay(Number(e.target.value) || 25)}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5DDD0] bg-white text-[#465E4F] text-xs sm:text-sm font-black outline-none cursor-pointer"
                          >
                            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                              <option key={d} value={d}>
                                {t('auth.dayPrefix')} {d}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#232824] mb-1">
                            {t('auth.cycleEnd')}
                          </label>
                          <div className="w-full px-3 py-2 rounded-xl border border-[#E5DDD0] bg-white text-[#4B7A58] text-xs sm:text-sm font-black flex items-center h-[38px] truncate">
                            {cycleStartDay === 1 ? t('auth.endOfMonth') : `${t('auth.dayPrefix')} ${cycleStartDay - 1}`}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="create-household-title" className="block text-xs font-black text-[#232824] mb-1.5">
                        {t('auth.householdTitle')}
                      </label>
                      <input
                        id="create-household-title"
                        type="text"
                        value={householdTitle}
                        onChange={(e) => setHouseholdTitle(e.target.value)}
                        placeholder={t('auth.defaultHouseholdTitle')}
                        className="ui-input w-full px-4 py-2 rounded-2xl text-sm font-bold"
                      />
                    </div>
                  </>
                )}

                <button
                  id="auth-submit-btn"
                  type="submit"
                  disabled={loading}
                  className="btn-primary-blue w-full py-3.5 rounded-full text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 mt-4 cursor-pointer"
                >
                  {tab === 'create' && (
                    <>
                      <PlusCircle className="w-4 h-4 text-white" />
                      <span>{loading ? t('auth.submitCreating') : t('auth.submitCreate')}</span>
                    </>
                  )}
                  {tab === 'join' && (
                    <>
                      <KeyRound className="w-4 h-4 text-white" />
                      <span>{loading ? t('auth.submitJoining') : t('auth.submitJoin')}</span>
                    </>
                  )}
                  {tab === 'login' && (
                    <>
                      <LogIn className="w-4 h-4 text-white" />
                      <span>{loading ? t('auth.submitLoggingIn') : t('auth.submitLogin')}</span>
                    </>
                  )}
                </button>
              </form>
            </>
          )}

          {onOpenAdmin && (
            <div className="mt-5 pt-3 border-t border-[#E5DDD0] flex items-center justify-between text-xs">
              <span className="text-[#767E76] font-medium">{t('auth.adminEntryLabel')}</span>
              <button
                type="button"
                id="auth-open-admin-btn"
                onClick={onOpenAdmin}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF7F2] hover:bg-[#E7EFE9] border border-[#E5DDD0] text-[#465E4F] font-bold transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('auth.adminEntryBtn')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
