import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  Home,
  UserPlus,
  RefreshCw,
  LogOut,
  ArrowRight,
  Search,
  Key,
  Edit2,
  Trash2,
  Mail,
  Copy,
  Check,
  AlertCircle,
  CheckCircle2,
  Ban,
  UserCheck,
  Eye,
  EyeOff,
  ShoppingBag,
  ListTodo,
  Clock,
  Sparkles,
} from 'lucide-react';
import { AdminStats, AdminUserView, AdminHouseholdView, SpouseRole } from '../types';
import { copyToClipboard } from '../utils/shareAndClipboard';

interface AdminDashboardProps {
  onBackToApp: () => void;
}

interface AdminAuthInfo {
  email: string;
  name: string;
  role: string;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToApp }) => {
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('bayt_admin_token') || sessionStorage.getItem('bayt_admin_token') || null;
  });
  const [adminInfo, setAdminInfo] = useState<AdminAuthInfo | null>(() => {
    const saved = localStorage.getItem('bayt_admin_info');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return null;
  });

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<'users' | 'households' | 'create'>('users');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUserView[]>([]);
  const [households, setHouseholds] = useState<AdminHouseholdView[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | SpouseRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<AdminUserView | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<SpouseRole>('husband');
  const [editStatus, setEditStatus] = useState<'active' | 'suspended'>('active');
  const [savingEdit, setSavingEdit] = useState(false);

  // Reset Password Modal
  const [resetUser, setResetUser] = useState<AdminUserView | null>(null);
  const [customResetPwd, setCustomResetPwd] = useState('');
  const [resetResult, setResetResult] = useState<{ userEmail: string; newPassword: string } | null>(null);
  const [copiedResetPwd, setCopiedResetPwd] = useState(false);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ type: 'user' | 'household'; id: string; name: string } | null>(null);

  // Create User Form
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<SpouseRole>('husband');
  const [newInviteCode, setNewInviteCode] = useState('');
  const [newHouseholdTitle, setNewHouseholdTitle] = useState('بيت الأسرة');
  const [newCurrency] = useState('ر.س');
  const [creatingUser, setCreatingUser] = useState(false);

  // Clipboard helper
  const [copiedEmailId, setCopiedEmailId] = useState<string | null>(null);

  const showNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ type, text });
    setTimeout(() => {
      setActionMessage(null);
    }, 4000);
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

  const getRoleTitle = (role: string) => {
    switch (role) {
      case 'husband': return 'الزوج';
      case 'wife': return 'الزوجة';
      case 'son': return 'الابن';
      case 'daughter': return 'الابنة';
      default: return 'فرد';
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'husband': return 'text-[#2D6BE0]';
      case 'wife': return 'text-[#DB2777]';
      case 'son': return 'text-[#16A34A]';
      case 'daughter': return 'text-[#7C3AED]';
      default: return 'text-[#64748B]';
    }
  };

  // 1. Check & verify admin token
  const verifyToken = useCallback(async (authToken: string) => {
    try {
      const res = await fetch('/api/admin/verify', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        setToken(null);
        setAdminInfo(null);
        localStorage.removeItem('bayt_admin_token');
        localStorage.removeItem('bayt_admin_info');
      }
    } catch {
      // offline or error
    }
  }, []);

  // 2. Fetch all dashboard data
  const fetchData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [statsRes, usersRes, housesRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch('/api/admin/users', { headers }),
        fetch('/api/admin/households', { headers }),
      ]);

      if (statsRes.status === 401 || statsRes.status === 403) {
        setToken(null);
        setAdminInfo(null);
        localStorage.removeItem('bayt_admin_token');
        return;
      }

      if (statsRes.ok) {
        setStats(await statsRes.json());
      }
      if (usersRes.ok) {
        setUsers(await usersRes.json());
      }
      if (housesRes.ok) {
        setHouseholds(await housesRes.json());
      }
    } catch (err) {
      console.error('Failed to fetch admin data', err);
      showNotification('تعذر تحديث بيانات الإدارة، تأكد من الاتصال بالخادم', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      verifyToken(token);
      fetchData();
    }
  }, [token, verifyToken, fetchData]);

  // Admin Login Handler
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = loginEmail.trim().toLowerCase();
    const pwd = loginPassword.trim();

    if (!email || !pwd) {
      setLoginError('يرجى إدخال البريد الإلكتروني وكلمة المرور للمشرف');
      return;
    }

    setLoginLoading(true);
    setLoginError(null);

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pwd }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل تسجيل دخول المشرف');
      }

      setToken(data.token);
      setAdminInfo(data.admin);
      localStorage.setItem('bayt_admin_token', data.token);
      localStorage.setItem('bayt_admin_info', JSON.stringify(data.admin));
      setLoginEmail('');
      setLoginPassword('');
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'خطأ أثناء تسجيل الدخول');
    } finally {
      setLoginLoading(false);
    }
  };

  // Admin Logout Handler
  const handleAdminLogout = async () => {
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {}
    }
    setToken(null);
    setAdminInfo(null);
    localStorage.removeItem('bayt_admin_token');
    localStorage.removeItem('bayt_admin_info');
  };

  // Toggle user suspension
  const handleToggleSuspend = async (user: AdminUserView) => {
    if (!token) return;
    const newStatus = user.status === 'suspended' ? 'active' : 'suspended';
    const actionName = newStatus === 'suspended' ? 'تجميد' : 'تنشيط';

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشل تحديث حالة الحساب');

      showNotification(`تم ${actionName} حساب (${user.name}) بنجاح`);
      fetchData();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'تعذر تغيير حالة الحساب', 'error');
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (user: AdminUserView) => {
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditStatus(user.status);
  };

  // Save User Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingUser) return;

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          role: editRole,
          status: editStatus,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر حفظ التعديلات');

      showNotification(`تم تحديث بيانات المستخدم (${editName}) بنجاح`);
      setEditingUser(null);
      fetchData();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'خطأ في التعديل', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  // Open Reset Password Modal
  const handleOpenResetPwd = (user: AdminUserView) => {
    setResetUser(user);
    setCustomResetPwd('');
    setResetResult(null);
    setCopiedResetPwd(false);
  };

  // Execute Password Reset
  const handleExecuteResetPwd = async () => {
    if (!token || !resetUser) return;

    setResettingPwd(true);
    try {
      const res = await fetch(`/api/admin/users/${resetUser.id}/reset-password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          newPassword: customResetPwd.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إعادة تعيين كلمة المرور');

      setResetResult({
        userEmail: resetUser.email,
        newPassword: data.newPassword,
      });
      showNotification(`تم إعادة تعيين كلمة المرور بنجاح للمستخدم: ${resetUser.name}`);
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'خطأ أثناء إعادة تعيين كلمة المرور', 'error');
    } finally {
      setResettingPwd(false);
    }
  };

  // Delete User Account Execution
  const executeDeleteUser = async (userId: string, userName: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر حذف الحساب');

      showNotification(`تم حذف حساب المستخدم (${userName}) بنجاح`);
      setConfirmTarget(null);
      fetchData();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'خطأ أثناء الحذف', 'error');
    }
  };

  // Delete Household Execution
  const executeDeleteHousehold = async (inviteCode: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/households/${inviteCode}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر حذف مساحة البيت');

      showNotification(`تم حذف البيت (${inviteCode}) بنجاح`);
      setConfirmTarget(null);
      fetchData();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'خطأ في حذف البيت', 'error');
    }
  };

  const handleDeleteUser = (user: AdminUserView) => {
    setConfirmTarget({
      type: 'user',
      id: user.id,
      name: `${user.name} (${user.email})`,
    });
  };

  const handleDeleteHousehold = (house: AdminHouseholdView) => {
    setConfirmTarget({
      type: 'household',
      id: house.inviteCode,
      name: `البيت ${house.inviteCode} - ${house.title}`,
    });
  };

  // Create User Account Form
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setCreatingUser(true);
    try {
      const res = await fetch('/api/admin/users/create', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: newEmail,
          password: newPassword,
          name: newName,
          role: newRole,
          inviteCode: newInviteCode,
          householdTitle: newHouseholdTitle,
          currency: newCurrency,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء الحساب');

      showNotification(data.message || 'تم إنشاء الحساب ومساحة البيت بنجاح');
      setNewEmail('');
      setNewPassword('');
      setNewName('');
      setNewInviteCode('');
      setActiveTab('users');
      fetchData();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : 'خطأ في إنشاء الحساب', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  // Filter Users List
  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.householdCode.toLowerCase().includes(q) ||
      u.householdTitle.toLowerCase().includes(q);

    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesStatus = statusFilter === 'all' || u.status === statusFilter;

    return matchesQuery && matchesRole && matchesStatus;
  });

  // Format date helper
  const formatDate = (isoStr?: string) => {
    if (!isoStr) return 'غير متوفر';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('ar-SA', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  // =========================================================================
  // VIEW 1: ADMIN LOGIN SCREEN (When not logged in as Admin)
  // =========================================================================
  if (!token) {
    return (
      <div
        className="min-h-screen text-[#0F172A] flex flex-col items-center justify-center p-4 selection:bg-[#4B89F5]/20 selection:text-[#1D4ED8] relative overflow-hidden"
        dir="rtl"
      >
        <div className="ambient-aura-layer" aria-hidden="true" />

        {/* Floating Back to App Button */}
        <div className="absolute top-4 left-4 z-10">
          <button
            type="button"
            onClick={onBackToApp}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/85 hover:bg-white text-[#2D6BE0] border border-white text-xs font-bold transition shadow-[0_8px_22px_rgba(30,58,108,0.12)] backdrop-blur-xl cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى تطبيق البيت</span>
          </button>
        </div>

        <div className="relative z-10 w-full max-w-md bg-white/92 rounded-[32px] border border-white shadow-[0_24px_64px_rgba(30,58,108,0.18),inset_0_1px_0_rgba(255,255,255,1)] p-6 sm:p-8 backdrop-blur-2xl text-right animate-fadeIn">
          {/* Sapphire Crystal Orb Hero */}
          <div className="text-center mb-6">
            <div className="crystal-orb w-20 h-20 mx-auto mb-4 flex items-center justify-center">
              <ShieldCheck className="w-8 h-8 text-white relative z-10 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]" />
            </div>
            <h1 className="text-2xl font-black tracking-tight text-[#0F172A]">لوحة الإدارة والتحكم</h1>
            <p className="text-xs text-[#64748B] mt-1.5 font-medium leading-relaxed">
              الوصول مقيد ومخصص حصراً للمشرفين المعتمدين لإدارة ومراقبة حسابات المستخدمين.
            </p>
          </div>

          {/* Security Notice */}
          <div className="mb-5 p-3 rounded-2xl bg-[#EEF4FF] border border-[#CFE0FB] text-xs text-[#1E3A6C] flex items-start gap-2.5 leading-relaxed">
            <Sparkles className="w-4 h-4 text-[#2D6BE0] shrink-0 mt-0.5" />
            <span>
              يحق للمشرف فقط الدخول للوحة التحكم لمتابعة المستخدمين، وتعديل بياناتهم، وإعادة تعيين كلمات المرور، أو تجميد وتنشيط الحسابات.
            </span>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] text-xs font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          {/* Admin Login Form */}
          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-login-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                البريد الإلكتروني للمشرف:
              </label>
              <div className="relative">
                <input
                  id="admin-login-email"
                  type="email"
                  required
                  dir="ltr"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="ui-input w-full px-4 py-3 pl-11 rounded-2xl text-sm text-left"
                />
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label htmlFor="admin-login-password" className="block text-xs font-bold text-[#334155] mb-1.5">
                كلمة مرور الإدارة:
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  dir="ltr"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="ui-input w-full px-4 py-3 pl-11 rounded-2xl text-sm text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword(!showLoginPassword)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#2D6BE0] p-1 transition cursor-pointer"
                  title={showLoginPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              id="admin-login-submit-btn"
              type="submit"
              disabled={loginLoading}
              className="btn-primary-blue w-full py-3.5 rounded-full text-sm font-black disabled:opacity-50 flex items-center justify-center gap-2 mt-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loginLoading ? 'جارٍ التحقق من المشرف...' : 'تسجيل دخول المشرف 🔐'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FULL ADMIN DASHBOARD (When Authenticated as Admin)
  // =========================================================================
  return (
    <div
      className="min-h-screen text-[#0F172A] flex flex-col selection:bg-[#4B89F5]/20 selection:text-[#1D4ED8] relative"
      dir="rtl"
    >
      <div className="ambient-aura-layer" aria-hidden="true" />

      {/* Action Notification Banner */}
      {actionMessage && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full shadow-[0_14px_34px_rgba(30,58,108,0.18)] border text-xs font-bold flex items-center gap-2 backdrop-blur-xl animate-fadeIn ${
            actionMessage.type === 'success'
              ? 'bg-white/95 text-[#166534] border-[#BBF7D0]'
              : 'bg-[#FFF1F2]/95 text-[#BE123C] border-[#FECDD3]'
          }`}
        >
          {actionMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
          )}
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* Top Admin Header */}
      <header className="sticky top-0 z-20 bg-[#F4F7FC]/85 backdrop-blur-xl border-b border-white/80 shadow-[0_4px_20px_rgba(30,58,108,0.06)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Logo & Title */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#2D6BE0] to-[#6EA4FC] flex items-center justify-center shadow-[0_6px_18px_rgba(45,107,224,0.32)] text-white">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold tracking-widest text-[#2D6BE0] uppercase">
                    FAMILY ORDER'S ADMIN
                  </span>
                  <span className="text-[10.5px] font-bold text-[#16A34A] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    المشرف العام
                  </span>
                </div>
                <h1 className="text-base sm:text-lg font-black tracking-tight text-[#0F172A]">
                  لوحة إدارة المستخدمين والبيوت
                </h1>
              </div>
            </div>

            {/* Admin Profile & Actions */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex flex-col text-left px-3.5 py-1.5 bg-white/85 rounded-2xl border border-white shadow-xs">
                <span className="text-xs font-bold text-[#0F172A] text-right">{adminInfo?.name || 'مدير المنظومة'}</span>
                <span className="text-[10px] text-[#2D6BE0] font-mono text-left">{adminInfo?.email}</span>
              </div>

              <button
                type="button"
                onClick={fetchData}
                disabled={loadingData}
                className="btn-rim-circle w-10 h-10 flex items-center justify-center text-[#2D6BE0] cursor-pointer"
                title="تحديث البيانات"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={onBackToApp}
                className="btn-primary-blue flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold cursor-pointer"
                title="الرجوع إلى شاشة التطبيق الرئيسية"
              >
                <Home className="w-4 h-4" />
                <span>العودة للتطبيق</span>
              </button>

              <button
                type="button"
                onClick={handleAdminLogout}
                className="w-10 h-10 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#E11D48] flex items-center justify-center transition cursor-pointer"
                title="تسجيل خروج المشرف"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Admin Content */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="glass-ui-card p-4 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#64748B] mb-2">
              <span className="text-xs font-bold">البيوت المسجلة</span>
              <Home className="w-4 h-4 text-[#2D6BE0]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#0F172A] tabular-nums">
                {stats ? stats.totalHouseholds : '...'}
              </span>
              <span className="text-[11px] text-[#64748B] block font-medium">مساحة عائلية</span>
            </div>
          </div>

          <div className="glass-ui-card p-4 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#64748B] mb-2">
              <span className="text-xs font-bold">إجمالي المستخدمين</span>
              <Users className="w-4 h-4 text-[#4B89F5]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#2D6BE0] tabular-nums">
                {stats ? stats.totalUsers : '...'}
              </span>
              <span className="text-[11px] text-[#64748B] block font-medium">حساب مسجل</span>
            </div>
          </div>

          <div className="glass-ui-card p-4 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#16A34A] mb-2">
              <span className="text-xs font-bold">الحسابات النشطة</span>
              <UserCheck className="w-4 h-4 text-[#16A34A]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#16A34A] tabular-nums">
                {stats ? stats.activeUsers : '...'}
              </span>
              <span className="text-[11px] text-[#16A34A]/80 block font-medium">جاهز للاستخدام</span>
            </div>
          </div>

          <div className="glass-ui-card p-4 rounded-3xl border-[#FECDD3] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#E11D48] mb-2">
              <span className="text-xs font-bold">الحسابات المجمّدة</span>
              <Ban className="w-4 h-4 text-[#E11D48]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#E11D48] tabular-nums">
                {stats ? stats.suspendedUsers : '...'}
              </span>
              <span className="text-[11px] text-[#E11D48]/80 block font-medium">موقوف مؤقتاً</span>
            </div>
          </div>

          <div className="glass-ui-card p-4 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#64748B] mb-2">
              <span className="text-xs font-bold">إجمالي الطلبات</span>
              <ListTodo className="w-4 h-4 text-[#DB2777]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#DB2777] tabular-nums">
                {stats ? stats.totalRequests : '...'}
              </span>
              <span className="text-[11px] text-[#64748B] block font-medium">
                {stats ? `${stats.pendingRequests} قيد الشراء` : ''}
              </span>
            </div>
          </div>

          <div className="glass-ui-card p-4 rounded-3xl flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#64748B] mb-2">
              <span className="text-xs font-bold">المشتريات المنفذة</span>
              <ShoppingBag className="w-4 h-4 text-[#0284C7]" />
            </div>
            <div>
              <span className="text-2xl font-black text-[#0284C7] tabular-nums">
                {stats ? stats.purchasedRequests : '...'}
              </span>
              <span className="text-[11px] text-[#64748B] block font-medium">
                {stats ? `${stats.totalSpent} ر.س تم شراؤها` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="segmented-obsidian inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full">
          <button
            type="button"
            id="admin-tab-users-btn"
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'users'
                ? 'bg-gradient-to-r from-[#2D6BE0] to-[#5B95F7] text-white shadow-[0_6px_18px_rgba(45,107,224,0.32)]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>إدارة حسابات المستخدمين ({users.length})</span>
          </button>

          <button
            type="button"
            id="admin-tab-households-btn"
            onClick={() => setActiveTab('households')}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'households'
                ? 'bg-gradient-to-r from-[#2D6BE0] to-[#5B95F7] text-white shadow-[0_6px_18px_rgba(45,107,224,0.32)]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>مساحات البيوت ({households.length})</span>
          </button>

          <button
            type="button"
            id="admin-tab-create-btn"
            onClick={() => setActiveTab('create')}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition cursor-pointer ${
              activeTab === 'create'
                ? 'bg-gradient-to-r from-[#2D6BE0] to-[#5B95F7] text-white shadow-[0_6px_18px_rgba(45,107,224,0.32)]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>إنشاء حساب أو بيت جديد</span>
          </button>
        </div>

        {/* ================================================================= */}
        {/* TAB 1: USERS MANAGEMENT */}
        {/* ================================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            {/* Search & Filter Controls */}
            <div className="glass-ui-card p-4 rounded-3xl flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-[#64748B] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم، الإيميل، أو رمز البيت..."
                  className="ui-input w-full pr-10 pl-4 py-2.5 rounded-full text-xs sm:text-sm"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#475569]">الصفة:</span>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as 'all' | SpouseRole)}
                  className="ui-input px-3.5 py-2 rounded-full text-xs font-bold text-[#2D6BE0] cursor-pointer"
                >
                  <option value="all">الكل (الأزواج والزوجات)</option>
                  <option value="husband">👨 الزوج</option>
                  <option value="wife">👩 الزوجة</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#475569]">الحالة:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
                  className="ui-input px-3.5 py-2 rounded-full text-xs font-bold text-[#2D6BE0] cursor-pointer"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="active">🟢 نشط</option>
                  <option value="suspended">🔴 مجمّد</option>
                </select>
              </div>
            </div>

            {/* Users Table */}
            {filteredUsers.length === 0 ? (
              <div className="glass-ui-card p-12 rounded-3xl text-center space-y-2">
                <Users className="w-12 h-12 text-[#94A3B8] mx-auto" />
                <h3 className="text-base font-black text-[#0F172A]">لا توجد حسابات مطابقة لمعايير البحث</h3>
                <p className="text-xs text-[#64748B]">جرب تعديل كلمة البحث أو خيارات التصفية.</p>
              </div>
            ) : (
              <div className="glass-ui-card rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#F4F7FC] border-b border-[#E2E8F0] text-[#334155] font-black">
                      <tr>
                        <th className="py-3.5 px-4">المستخدم</th>
                        <th className="py-3.5 px-4">البريد الإلكتروني</th>
                        <th className="py-3.5 px-4">البيت التابع له</th>
                        <th className="py-3.5 px-4">الحالة</th>
                        <th className="py-3.5 px-4">آخر نشاط</th>
                        <th className="py-3.5 px-4">الطلبات</th>
                        <th className="py-3.5 px-4 text-center">إجراءات التحكم والضبط</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F7]">
                      {filteredUsers.map((user) => {
                        const isSuspended = user.status === 'suspended';
                        return (
                          <tr
                            key={user.id}
                            className={`hover:bg-[#F7FAFF] transition ${
                              isSuspended ? 'bg-[#FFF1F2]/50' : ''
                            }`}
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <span className="text-xl shrink-0">{getRoleEmoji(user.role)}</span>
                                <div>
                                  <span className="font-black text-[#0F172A] block">{user.name}</span>
                                  <span className={`text-[11px] font-bold ${getRoleColor(user.role)}`}>
                                    {getRoleTitle(user.role)}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 font-mono text-[#475569]">
                              <div className="flex items-center gap-1.5">
                                <span dir="ltr">{user.email}</span>
                                {user.email && user.email !== 'غير مسجل' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const ok = await copyToClipboard(user.email);
                                      if (ok) {
                                        setCopiedEmailId(user.id);
                                        setTimeout(() => setCopiedEmailId(null), 2000);
                                      }
                                    }}
                                    className="p-1 text-[#94A3B8] hover:text-[#2D6BE0] cursor-pointer"
                                    title="نسخ الإيميل"
                                  >
                                    {copiedEmailId === user.id ? (
                                      <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4">
                              <div>
                                <span className="font-bold text-[#0F172A] block">
                                  {user.householdTitle}
                                </span>
                                <span className="font-mono text-[10.5px] font-black text-[#2D6BE0]">
                                  {user.householdCode}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 px-4">
                              {isSuspended ? (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E11D48]">
                                  <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
                                  مجمّد
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#16A34A]">
                                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                                  نشط
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-[11px] text-[#64748B]">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#4B89F5]" />
                                <span>{formatDate(user.lastActive)}</span>
                              </span>
                            </td>

                            <td className="py-3.5 px-4 font-bold text-[#0F172A] tabular-nums">
                              {user.requestsCount} طلب
                            </td>

                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(user)}
                                  className="w-8 h-8 rounded-full bg-[#F4F7FC] hover:bg-[#EEF4FF] border border-[#DCE5F2] text-[#2D6BE0] flex items-center justify-center transition cursor-pointer"
                                  title="تعديل بيانات الحساب"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenResetPwd(user)}
                                  className="w-8 h-8 rounded-full bg-[#F4F7FC] hover:bg-[#EEF4FF] border border-[#DCE5F2] text-[#475569] hover:text-[#2D6BE0] flex items-center justify-center transition cursor-pointer"
                                  title="إعادة تعيين كلمة المرور"
                                >
                                  <Key className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleSuspend(user)}
                                  className={`w-8 h-8 rounded-full border flex items-center justify-center transition cursor-pointer ${
                                    isSuspended
                                      ? 'bg-[#ECFDF5] hover:bg-[#DCFCE7] border-[#BBF7D0] text-[#16A34A]'
                                      : 'bg-[#FFFBEB] hover:bg-[#FEF3C7] border-[#FDE68A] text-[#D97706]'
                                  }`}
                                  title={isSuspended ? 'إلغاء التجميد وتنشيط الحساب' : 'تجميد الحساب ومنع الدخول'}
                                >
                                  {isSuspended ? <UserCheck className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(user)}
                                  className="w-8 h-8 rounded-full bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#E11D48] flex items-center justify-center transition cursor-pointer"
                                  title="حذف الحساب نهائياً"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: HOUSEHOLDS MANAGEMENT */}
        {/* ================================================================= */}
        {activeTab === 'households' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {households.map((house) => (
                <div
                  key={house.inviteCode}
                  className="glass-ui-card p-5 rounded-3xl flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-black text-base text-[#0F172A]">{house.title}</h3>
                      <span className="font-mono text-xs font-black px-2.5 py-1 bg-[#EEF4FF] text-[#2D6BE0] border border-[#CFE0FB] rounded-full">
                        {house.inviteCode}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#64748B]">
                      تاريخ الإنشاء: {formatDate(house.createdAt)} · العملة: {house.currency}
                    </p>

                    <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs">
                      <div className="flex justify-between font-bold">
                        <span className="text-[#64748B]">عدد الأفراد المسجلين:</span>
                        <span className="text-[#0F172A]">{house.membersCount} (زوج / زوجة)</span>
                      </div>
                      <div className="flex justify-between font-bold">
                        <span className="text-[#64748B]">الطلبات المسجلة:</span>
                        <span className="text-[#0F172A] tabular-nums">
                          {house.requestsCount} ({house.pendingCount} متبقٍ / {house.purchasedCount} تم شراؤها)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery(house.inviteCode);
                        setActiveTab('users');
                      }}
                      className="text-xs font-bold text-[#2D6BE0] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>عرض المستخدمين</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteHousehold(house)}
                      className="px-3 py-1.5 rounded-full text-xs font-bold text-[#E11D48] bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] transition flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف البيت</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: CREATE USER / HOUSEHOLD */}
        {/* ================================================================= */}
        {activeTab === 'create' && (
          <div className="max-w-2xl mx-auto glass-ui-card p-6 sm:p-8 rounded-3xl">
            <div className="mb-5 pb-4 border-b border-[#E2E8F0]">
              <h2 className="text-lg font-black text-[#0F172A] flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#2D6BE0]" />
                <span>إنشاء حساب مستخدم جديد كإدارة</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-1 font-medium">
                يمكنك كمسؤول إضافة مستخدم مباشرة، وربطه ببيت قائم أو إنشاء مساحة بيت جديدة له فوراً.
              </p>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    البريد الإلكتروني: <span className="text-[#2D6BE0]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    كلمة المرور: <span className="text-[#2D6BE0]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    dir="ltr"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Bayt123456"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">الاسم / الكنية:</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="أبو محمد أو أم محمد"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">الصفة في البيت:</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as SpouseRole)}
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold text-[#2D6BE0] cursor-pointer"
                  >
                    <option value="husband">👨 الزوج</option>
                    <option value="wife">👩 الزوجة</option>
                    <option value="son">👦 الابن</option>
                    <option value="daughter">👧 الابنة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    رمز دعوة البيت (اختياري للربط ببيت قائم):
                  </label>
                  <input
                    type="text"
                    value={newInviteCode}
                    onChange={(e) => setNewInviteCode(e.target.value.toUpperCase())}
                    placeholder="اتركه فارغاً لإنشاء بيت جديد"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-[#2D6BE0] text-sm uppercase font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    اسم البيت (في حال إنشاء بيت جديد):
                  </label>
                  <input
                    type="text"
                    value={newHouseholdTitle}
                    onChange={(e) => setNewHouseholdTitle(e.target.value)}
                    placeholder="بيت الأسرة"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="btn-primary-blue w-full py-3.5 rounded-full font-black text-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{creatingUser ? 'جارٍ إنشاء الحساب...' : 'إنشاء الحساب ومساحة البيت'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* ===================================================================== */}
      {/* MODAL 1: EDIT USER DETAILS */}
      {/* ===================================================================== */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/35 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-white/95 rounded-[28px] shadow-[0_24px_64px_rgba(30,58,108,0.22)] border border-white p-6 text-right space-y-4 text-[#0F172A]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-base font-black text-[#0F172A] flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-[#2D6BE0]" />
                <span>تعديل بيانات حساب المستخدم</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="btn-rim-circle w-8 h-8 flex items-center justify-center text-[#475569] text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">الاسم / الكنية:</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">البريد الإلكتروني:</label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm text-left font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">الصفة:</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as SpouseRole)}
                    className="ui-input w-full px-3 py-2.5 rounded-2xl text-xs font-bold text-[#2D6BE0] cursor-pointer"
                  >
                    <option value="husband">👨 الزوج</option>
                    <option value="wife">👩 الزوجة</option>
                    <option value="son">👦 الابن</option>
                    <option value="daughter">👧 الابنة</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">حالة الحساب:</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended')}
                    className="ui-input w-full px-3 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                  >
                    <option value="active">🟢 نشط</option>
                    <option value="suspended">🔴 مجمّد</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-full text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="btn-primary-blue px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
                >
                  {savingEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: RESET PASSWORD MODAL */}
      {/* ===================================================================== */}
      {resetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/35 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md bg-white/95 rounded-[28px] shadow-[0_24px_64px_rgba(30,58,108,0.22)] border border-white p-6 text-right space-y-4 text-[#0F172A]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-base font-black text-[#0F172A] flex items-center gap-2">
                <Key className="w-4 h-4 text-[#2D6BE0]" />
                <span>إعادة تعيين كلمة مرور المستخدم</span>
              </h3>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="btn-rim-circle w-8 h-8 flex items-center justify-center text-[#475569] text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {resetResult ? (
              <div className="p-4 rounded-2xl bg-[#EEF4FF] border border-[#CFE0FB] space-y-3">
                <div className="flex items-center gap-2 font-black text-xs text-[#2D6BE0]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تم توليد وتعيين كلمة المرور الجديدة بنجاح!</span>
                </div>
                <p className="text-xs text-[#334155]">
                  تم تعيين كلمة المرور التالية للمستخدم ({resetResult.userEmail}):
                </p>

                <div className="p-3 bg-white rounded-xl border border-[#DCE5F2] text-center">
                  <div className="font-mono text-lg font-black text-[#2D6BE0] select-all">
                    {resetResult.newPassword}
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(resetResult.newPassword);
                      if (ok) {
                        setCopiedResetPwd(true);
                        setTimeout(() => setCopiedResetPwd(false), 2000);
                      }
                    }}
                    className="btn-primary-blue px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedResetPwd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedResetPwd ? 'تم النسخ!' : 'نسخ كلمة المرور'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setResetUser(null)}
                    className="px-4 py-2 rounded-full text-xs font-bold text-[#475569] hover:bg-white cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#475569] leading-relaxed">
                  أنت على وشك تعيين كلمة مرور جديدة لحساب المستخدم:{' '}
                  <span className="font-black text-[#0F172A]">{resetUser.name}</span> ({resetUser.email}).
                </p>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    كلمة المرور المخصصة (اتركها فارغة للتوليد التلقائي):
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={customResetPwd}
                    onChange={(e) => setCustomResetPwd(e.target.value)}
                    placeholder="مثال: Bayt123456 (أو فارغة لتوليد تلقائي)"
                    className="ui-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono text-left"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setResetUser(null)}
                    className="px-4 py-2 rounded-full text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteResetPwd}
                    disabled={resettingPwd}
                    className="btn-primary-blue px-5 py-2 rounded-full text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {resettingPwd ? 'جارٍ التعيين...' : 'تأكيد إعادة التعيين'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal (Replaces window.confirm) */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/35 backdrop-blur-md animate-fadeIn"
          dir="rtl"
        >
          <div className="w-full max-w-sm rounded-[28px] bg-white/95 border border-[#FECDD3] p-5 shadow-[0_24px_60px_rgba(30,58,108,0.22)] text-right text-[#0F172A] space-y-4">
            <div className="flex items-center gap-2.5 text-[#E11D48]">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-black text-[#0F172A]">
                {confirmTarget.type === 'user' ? 'تأكيد حذف الحساب' : 'تأكيد حذف البيت'}
              </h3>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              هل أنت متأكد تماماً من رغبتك في حذف{' '}
              <strong className="text-[#0F172A]">({confirmTarget.name})</strong>؟ هذا الإجراء نهائي ولا يمكن التراجع عنه.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 rounded-full text-xs font-bold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmTarget.type === 'user') {
                    executeDeleteUser(confirmTarget.id, confirmTarget.name);
                  } else {
                    executeDeleteHousehold(confirmTarget.id);
                  }
                }}
                className="px-5 py-2 rounded-full text-white text-xs font-bold bg-[#E11D48] hover:bg-[#BE123C] shadow-md cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
