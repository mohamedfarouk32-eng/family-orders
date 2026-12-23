import { useState, useEffect, useCallback, useRef } from 'react';
import {
  HouseholdData,
  GroceryRequest,
  UserProfile,
  RealtimeEvent,
  FixedExpenseItem,
  SavingsGoal,
  SavingsGoalType,
  SavingsDeductionMode,
} from '../types';
import {
  playNewRequestSound,
  playPurchaseSound,
  sendPushNotification,
  closeRequestNotification,
} from '../utils/soundAndNotification';
import confetti from 'canvas-confetti';
function authFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const token = localStorage.getItem('sessionToken');
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}

export interface ToastMessage {
  id: string;
  type: 'added' | 'purchased' | 'info';
  title: string;
  description: string;
  timestamp: number;
}

export function useHouseholdRealtime(inviteCode: string | null, currentUser: UserProfile | null) {
  const [household, setHousehold] = useState<HouseholdData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const currentUserRef = useRef<UserProfile | null>(currentUser);
  currentUserRef.current = currentUser;

  // Deduplicate realtime events arriving simultaneously via WebSocket & SSE (or echoed back)
  const processedEventsRef = useRef<Set<string>>(new Set());

  const markEventProcessed = useCallback((key: string): boolean => {
    const set = processedEventsRef.current;
    if (set.has(key)) return false;
    set.add(key);
    // Keep bounded memory
    if (set.size > 300) {
      const oldest = set.values().next().value;
      if (oldest) set.delete(oldest);
    }
    return true;
  }, []);

  // Add toast helper
  const addToast = useCallback((type: 'added' | 'purchased' | 'info', title: string, description: string) => {
    const id = 'toast-' + Date.now() + '-' + Math.random();
    setToasts((prev) => [...prev.slice(-4), { id, type, title, description, timestamp: Date.now() }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch household data from server (silent mode avoids flashing spinner on reconnect)
  const fetchHousehold = useCallback(async (code: string, silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      const res = await authFetch(`/api/households/${code}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'تعذر تحميل بيانات العائلة');
      }
      const data: HouseholdData = await res.json();
      setHousehold(data);
    } catch (err: unknown) {
      if (!silent) {
        const msg = err instanceof Error ? err.message : 'خطأ غير معروف';
        setError(msg);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  // Handle incoming real-time events
  const handleRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      const user = currentUserRef.current;

      switch (event.type) {
        case 'INIT': {
          setHousehold(event.payload);
          break;
        }
        case 'ITEM_ADDED': {
          const { request, actor } = event.payload;
          setHousehold((prev) => {
            if (!prev) return prev;
            if (prev.requests.some((r) => r.id === request.id)) {
              return prev;
            }
            return {
              ...prev,
              requests: [request, ...prev.requests],
            };
          });

          // Deduplicate notifications across WS + SSE + echo
          if (!markEventProcessed(`ITEM_ADDED:${request.id}`)) {
            break;
          }

          // Deliver instant notification to everyone except the sender (compare by id so same-role members still receive it)
          const isFromOtherMember = user ? actor.id !== user.id : true;
          if (isFromOtherMember) {
            const spouseLabel =
              actor.role === 'husband'
                ? 'الزوج'
                : actor.role === 'wife'
                ? 'الزوجة'
                : actor.role === 'son'
                ? 'الابن'
                : 'الابنة';
            const actorName = actor.name || spouseLabel;
            const isUrgent = request.urgency === 'urgent';
            const notifTitle = isUrgent
              ? `🚨 طلب عاجل من ${actorName}!`
              : `🔔 طلب منزلي جديد من ${actorName}`;
            const notifBody = `${request.title}${request.quantity ? ` (${request.quantity})` : ''}`;

            playNewRequestSound(true);
            sendPushNotification(notifTitle, {
              body: notifBody,
              tag: 'req-' + request.id,
              requireInteraction: isUrgent,
              data: { url: '/', requestId: request.id },
            });
            addToast('added', notifTitle, notifBody);
          }
          break;
        }
        case 'ITEM_PURCHASED': {
          const { request, actor } = event.payload;
          setHousehold((prev) => {
            if (!prev) return prev;
            const exists = prev.requests.some((r) => r.id === request.id);
            return {
              ...prev,
              requests: exists
                ? prev.requests.map((r) => (r.id === request.id ? request : r))
                : [request, ...prev.requests],
            };
          });

          // Immediately close the pending-request OS notification for this item
          void closeRequestNotification(request.id);

          // Deduplicate notifications across WS + SSE + echo
          const purchaseKey = `ITEM_PURCHASED:${request.id}:${request.purchasedAt || ''}`;
          if (!markEventProcessed(purchaseKey)) {
            break;
          }

          const isFromOtherMember = user ? actor.id !== user.id : true;
          const spouseLabel =
            actor.role === 'husband'
              ? 'الزوج'
              : actor.role === 'wife'
              ? 'الزوجة'
              : actor.role === 'son'
              ? 'الابن'
              : 'الابنة';
          const actorName = actor.name || spouseLabel;
          const priceText = request.price ? ` بمبلغ ${request.price} ${request.currency || 'ر.س'}` : '';
          const notifTitle = `✅ تم الشراء بواسطة ${actorName}`;
          const notifBody = `${request.title}${priceText}`;

          // Celebrate on screen for receiver (buyer already got immediate feedback in markPurchased)
          if (isFromOtherMember) {
            playPurchaseSound(true);
            try {
              confetti({
                particleCount: 70,
                spread: 60,
                origin: { y: 0.7 },
                colors: ['#5D7A68', '#D1835A', '#8CA595', '#E2A27E'],
              });
            } catch {
              // ignore
            }
            sendPushNotification(notifTitle, {
              body: notifBody,
              tag: 'purchased-' + request.id,
              data: { url: '/', requestId: request.id },
            });
            addToast('purchased', notifTitle, notifBody);
          }
          break;
        }
        case 'ITEM_DELETED': {
          const { requestId } = event.payload;
          setHousehold((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              requests: prev.requests.filter((r) => r.id !== requestId),
            };
          });
          void closeRequestNotification(requestId);
          break;
        }
        case 'MEMBER_JOINED': {
          const { member } = event.payload;
          setHousehold((prev) => {
            if (!prev) return prev;
            if (prev.members.some((m) => m.id === member.id)) return prev;
            return {
              ...prev,
              members: [...prev.members, member],
            };
          });
          if (markEventProcessed(`MEMBER_JOINED:${member.id}`)) {
            addToast('info', 'انضمام شريك', `انضم ${member.name} إلى مساحة المنزل.`);
          }
          break;
        }
      }
    },
    [addToast, markEventProcessed]
  );

  // Setup resilient WebSocket (with auto-reconnect) + SSE backup + visibility/online resync
  useEffect(() => {
    if (!inviteCode) {
      setHousehold(null);
      setLoading(false);
      setIsConnected(false);
      return;
    }

    const code = inviteCode.toUpperCase();
    fetchHousehold(code);

    let ws: WebSocket | null = null;
    let sse: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;
    let isSubscribed = true;

    const connectWebSocket = () => {
      if (!isSubscribed) return;
      if (ws) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onclose = null;
          ws.onerror = null;
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        const socket = new WebSocket(wsUrl);
        ws = socket;
        wsRef.current = socket;

        socket.onopen = () => {
          if (!isSubscribed) return;
          reconnectAttempt = 0;
          setIsConnected(true);
          socket.send(
            JSON.stringify({
              type: 'JOIN_ROOM',
              inviteCode: code,
            })
          );
        };

        socket.onmessage = (event) => {
          try {
            const data: RealtimeEvent = JSON.parse(event.data);
            handleRealtimeEvent(data);
          } catch (e) {
            console.error('Failed to parse WS event:', e);
          }
        };

        socket.onclose = () => {
          if (!isSubscribed) return;
          setIsConnected(false);
          // Exponential backoff reconnect (1s -> 2s -> 4s -> max 15s)
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempt), 15000);
          reconnectAttempt += 1;
          reconnectTimer = setTimeout(() => {
            connectWebSocket();
          }, delay);
        };

        socket.onerror = () => {
          if (isSubscribed) setIsConnected(false);
        };
      } catch (err) {
        console.warn('WebSocket setup failed, falling back to SSE:', err);
      }
    };

    const connectSSE = () => {
      if (!isSubscribed) return;
      if (sse) {
        try {
          sse.close();
        } catch {
          // ignore
        }
      }
      try {
        sse = new EventSource(`/api/households/${code}/stream`);
        sse.onopen = () => {
          if (isSubscribed) setIsConnected(true);
        };
        sse.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data && data.type && data.type !== 'CONNECTED') {
              handleRealtimeEvent(data as RealtimeEvent);
            }
          } catch {
            // ignore ping
          }
        };
      } catch {
        // ignore
      }
    };

    connectWebSocket();
    connectSSE();

    const handleResumeSync = () => {
      if (!isSubscribed) return;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        reconnectAttempt = 0;
        connectWebSocket();
      }
      fetchHousehold(code, true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleResumeSync();
      }
    };

    window.addEventListener('online', handleResumeSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isSubscribed = false;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      window.removeEventListener('online', handleResumeSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (ws) {
        ws.onclose = null;
        ws.close();
        wsRef.current = null;
      }
      if (sse) {
        sse.close();
      }
    };
  }, [inviteCode, fetchHousehold, handleRealtimeEvent]);

  // Actions
  const addRequest = async (item: {
    title: string;
    quantity?: string;
    category: string;
    urgency: 'normal' | 'urgent';
    notes?: string;
  }) => {
    if (!inviteCode || !currentUser) return null;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...item,
          addedBy: currentUser,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر إضافة الطلب');
      }
      const newReq: GroceryRequest = await res.json();

      // Prevent echo toast/sound duplication
      markEventProcessed(`ITEM_ADDED:${newReq.id}`);

      setHousehold((prev) => {
        if (!prev) return prev;
        if (prev.requests.some((r) => r.id === newReq.id)) return prev;
        return { ...prev, requests: [newReq, ...prev.requests] };
      });

      // Immediate feedback for creator
      playNewRequestSound(false);
      addToast('added', '✅ تم إرسال الطلب فوراً', `وصل إشعار فوري لشريكك بطلب: ${newReq.title}`);

      return newReq;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في إضافة الطلب';
      addToast('info', '⚠️ تنبيه', msg);
      return null;
    }
  };

  const markPurchased = async (requestId: string, price?: number) => {
    if (!inviteCode || !currentUser) return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/requests/${requestId}/purchase`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: price !== undefined ? price : null,
          purchasedBy: currentUser,
          currency: household?.currency || 'ر.س',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر تسجيل الشراء');
      }
      const updatedReq: GroceryRequest = await res.json();

      // Prevent echo duplicate celebration/sound
      markEventProcessed(`ITEM_PURCHASED:${updatedReq.id}:${updatedReq.purchasedAt || ''}`);

      setHousehold((prev) => {
        if (!prev) return prev;
        const exists = prev.requests.some((r) => r.id === requestId);
        return {
          ...prev,
          requests: exists
            ? prev.requests.map((r) => (r.id === requestId ? updatedReq : r))
            : [updatedReq, ...prev.requests],
        };
      });

      void closeRequestNotification(requestId);

      playPurchaseSound(true);
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#5D7A68', '#D1835A', '#8CA595', '#E2A27E'],
        });
      } catch {
        // ignore
      }

      const priceText = updatedReq.price ? ` بمبلغ ${updatedReq.price} ${updatedReq.currency || 'ر.س'}` : '';
      addToast('purchased', '✅ تم تسجيل الشراء وإشعار شريكك', `${updatedReq.title}${priceText}`);

      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في تحديث الشراء';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const unmarkPurchased = async (requestId: string) => {
    if (!inviteCode) return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/requests/${requestId}/unpurchase`, {
        method: 'PATCH',
      });
      if (!res.ok) throw new Error('تعذر إلغاء حالة الشراء');
      const updatedReq: GroceryRequest = await res.json();
      setHousehold((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          requests: prev.requests.map((r) => (r.id === requestId ? updatedReq : r)),
        };
      });
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في إلغاء حالة الشراء';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const deleteRequest = async (requestId: string) => {
    if (!inviteCode) return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/requests/${requestId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('تعذر حذف الطلب');
      setHousehold((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          requests: prev.requests.filter((r) => r.id !== requestId),
        };
      });
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في الحذف';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const updateHouseholdSettings = async (settings: {
    currency?: string;
    language?: 'ar' | 'en' | 'fr' | 'tr';
    title?: string;
    memberId?: string;
    memberName?: string;
    memberAvatar?: string;
    monthlySalary?: number;
    salaryCycleStartDay?: number;
    shareSalaryWithHousehold?: boolean;
    fixedExpenses?: FixedExpenseItem[];
  }) => {
    if (!inviteCode) return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error('تعذر تحديث الإعدادات');
      const updated: HouseholdData = await res.json();
      setHousehold(updated);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في حفظ الإعدادات';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const updateMonthlySalary = async (salary: number) => {
    if (!inviteCode) return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/salary`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ salary }),
      });
      if (!res.ok) throw new Error('تعذر تحديث الراتب');
      setHousehold((prev) => (prev ? { ...prev, monthlySalary: salary } : prev));
      addToast('info', '💰 تم تحديث الراتب', `تم ضبط الراتب الشهري إلى ${salary.toLocaleString('ar-SA')}`);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في تحديث الراتب';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const addFixedExpense = async (item: {
    title: string;
    amount: number;
    category?: string;
    dueDate?: string;
    notes?: string;
  }) => {
    if (!inviteCode) return false;
    if (currentUser?.role !== 'husband') {
      addToast('info', '🔒 صلاحية مقيدة', 'إضافة وتعديل المصروفات الثابتة متاح للزوج فقط');
      return false;
    }
    try {
      const res = await authFetch(`/api/households/${inviteCode}/fixed-expenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser?.role || '',
        },
        body: JSON.stringify(item),
      });
      if (!res.ok) throw new Error('تعذر إضافة المصروف الثابت');
      const data = await res.json();
      if (data.fixedExpenses) {
        setHousehold((prev) => (prev ? { ...prev, fixedExpenses: data.fixedExpenses } : prev));
      }
      addToast('added', '📑 مصروف ثابت جديد', `تمت إضافة ${item.title} بقيمة ${item.amount}`);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في إضافة المصروف';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const updateFixedExpenses = async (expenses: FixedExpenseItem[]) => {
    if (!inviteCode) return false;
    if (currentUser?.role !== 'husband') {
      addToast('info', '🔒 صلاحية مقيدة', 'تعديل المصروفات الثابتة متاح للزوج فقط');
      return false;
    }
    try {
      const res = await authFetch(`/api/households/${inviteCode}/fixed-expenses`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser?.role || '',
        },
        body: JSON.stringify({ fixedExpenses: expenses }),
      });
      if (!res.ok) throw new Error('تعذر تحديث المصروفات الثابتة');
      const data = await res.json();
      if (data.fixedExpenses) {
        setHousehold((prev) => (prev ? { ...prev, fixedExpenses: data.fixedExpenses } : prev));
      }
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في الحفظ';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const toggleFixedExpensePaid = async (id: string) => {
    if (!inviteCode) return false;
    if (currentUser?.role !== 'husband') {
      addToast('info', '🔒 صلاحية مقيدة', 'تعديل حالة السداد متاح للزوج فقط');
      return false;
    }
    try {
      const res = await authFetch(`/api/households/${inviteCode}/fixed-expenses/${id}/toggle-paid`, {
        method: 'PATCH',
        headers: {
          'x-user-role': currentUser?.role || '',
        },
      });
      if (!res.ok) throw new Error('تعذر تعديل حالة السداد');
      const data = await res.json();
      if (data.fixedExpenses) {
        setHousehold((prev) => (prev ? { ...prev, fixedExpenses: data.fixedExpenses } : prev));
      }
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في تعديل الحالة';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const deleteFixedExpense = async (id: string) => {
    if (!inviteCode) return false;
    if (currentUser?.role !== 'husband') {
      addToast('info', '🔒 صلاحية مقيدة', 'حذف المصروفات الثابتة متاح للزوج فقط');
      return false;
    }
    try {
      const res = await authFetch(`/api/households/${inviteCode}/fixed-expenses/${id}`, {
        method: 'DELETE',
        headers: {
          'x-user-role': currentUser?.role || '',
        },
      });
      if (!res.ok) throw new Error('تعذر حذف المصروف الثابت');
      const data = await res.json();
      if (data.fixedExpenses) {
        setHousehold((prev) => (prev ? { ...prev, fixedExpenses: data.fixedExpenses } : prev));
      }
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في الحذف';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  // Savings & Investment Plan Actions (Husband only)
  const toggleShareSavingsWithWife = async (share: boolean) => {
    if (!inviteCode) return false;
    if (currentUser?.role !== 'husband') {
      addToast('info', '🔒 صلاحية مقيدة', 'مشاركة خطط الادخار مع الزوجة متاح للزوج فقط');
      return false;
    }
    try {
      const res = await authFetch(`/api/households/${inviteCode}/savings/share`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser.role,
        },
        body: JSON.stringify({ shareSavingsWithWife: share }),
      });
      if (!res.ok) throw new Error('تعذر تحديث حالة المشاركة');
      setHousehold((prev) => (prev ? { ...prev, shareSavingsWithWife: share } : prev));
      addToast(
        'info',
        share ? 'تمت المشاركة مع الزوجة' : 'تم إخفاء الشاشة عن الزوجة',
        share
          ? 'يمكن للزوجة الآن متابعة خطط الادخار والاستثمار بشكل مباشر'
          : 'أصبحت شاشة الادخار والاستثمار خاصة بحساب الزوج فقط'
      );
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في تحديث المشاركة';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const addSavingsGoal = async (payload: {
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
  }) => {
    if (!inviteCode || currentUser?.role !== 'husband') return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/savings/goals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser.role,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر إنشاء خطة الادخار');
      }
      const data = await res.json();
      if (data.savingsGoals) {
        setHousehold((prev) => (prev ? { ...prev, savingsGoals: data.savingsGoals } : prev));
      }
      addToast('added', 'تم إنشاء الخطة بنجاح', `بدأ هدف «${payload.title}» بقيمة ${payload.targetAmount.toLocaleString('ar-SA')}`);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في إنشاء الخطة';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const updateSavingsGoal = async (
    id: string,
    payload: Partial<Omit<SavingsGoal, 'id' | 'contributions' | 'createdAt' | 'updatedAt'>>
  ) => {
    if (!inviteCode || currentUser?.role !== 'husband') return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/savings/goals/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser.role,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر تحديث الخطة');
      }
      const data = await res.json();
      if (data.savingsGoals) {
        setHousehold((prev) => (prev ? { ...prev, savingsGoals: data.savingsGoals } : prev));
      }
      addToast('info', 'تم تحديث الخطة', 'تم حفظ تعديلات هدف الادخار بنجاح');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في التحديث';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const deleteSavingsGoal = async (id: string) => {
    if (!inviteCode || currentUser?.role !== 'husband') return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/savings/goals/${id}`, {
        method: 'DELETE',
        headers: { 'x-user-role': currentUser.role },
      });
      if (!res.ok) throw new Error('تعذر حذف الخطة');
      const data = await res.json();
      if (data.savingsGoals) {
        setHousehold((prev) => (prev ? { ...prev, savingsGoals: data.savingsGoals } : prev));
      }
      addToast('info', 'تم حذف الخطة', 'تمت إزالة الهدف من القائمة');
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في الحذف';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const addSavingsContribution = async (
    goalId: string,
    payload: { amount: number; monthLabel?: string; note?: string; date?: string }
  ) => {
    if (!inviteCode || currentUser?.role !== 'husband') return false;
    try {
      const res = await authFetch(`/api/households/${inviteCode}/savings/goals/${goalId}/contribute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': currentUser.role,
        },
        body: JSON.stringify({ ...payload, addedByName: currentUser.name }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تعذر تسجيل الاستقطاع');
      }
      const data = await res.json();
      if (data.savingsGoals) {
        setHousehold((prev) => (prev ? { ...prev, savingsGoals: data.savingsGoals } : prev));
      }
      const g: SavingsGoal | undefined = data.goal;
      if (g) {
        const saved =
          (Number(g.initialAmount) || 0) +
          (g.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
        if (saved >= g.targetAmount) {
          playPurchaseSound(true);
          try {
            confetti({
              particleCount: 110,
              spread: 80,
              origin: { y: 0.6 },
              colors: ['#5D7A68', '#D1835A', '#8CA595', '#C8A27A'],
            });
          } catch {
            // ignore
          }
          addToast('purchased', 'مبروك! تحقق الهدف 🎉', `وصل هدف «${g.title}» إلى 100% بنجاح`);
          return true;
        }
      }
      addToast('purchased', 'تم تسجيل الاستقطاع الشهري', `أُضيف مبلغ ${payload.amount.toLocaleString('ar-SA')} إلى الخطة`);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في تسجيل الاستقطاع';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  const deleteSavingsContribution = async (goalId: string, contribId: string) => {
    if (!inviteCode || currentUser?.role !== 'husband') return false;
    try {
      const res = await authFetch(
        `/api/households/${inviteCode}/savings/goals/${goalId}/contributions/${contribId}`,
        {
          method: 'DELETE',
          headers: { 'x-user-role': currentUser.role },
        }
      );
      if (!res.ok) throw new Error('تعذر حذف الدفعة');
      const data = await res.json();
      if (data.savingsGoals) {
        setHousehold((prev) => (prev ? { ...prev, savingsGoals: data.savingsGoals } : prev));
      }
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ في حذف الدفعة';
      addToast('info', '⚠️ تنبيه', msg);
      return false;
    }
  };

  return {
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
    refresh: () => inviteCode && fetchHousehold(inviteCode.toUpperCase()),
  };
}
