import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import * as webpush from 'web-push';
import bcrypt from 'bcryptjs';
import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  Firestore,
} from 'firebase/firestore';
import { getSalaryCycle, getRiyadhWallDate } from './src/utils/salaryCycle.js';

// Password hashing helpers
const hashPassword = (plain: string): string => bcrypt.hashSync(plain, 10);
const isPasswordHash = (value?: string): boolean =>
  !!value && /^\$2[aby]\$/.test(value);
const verifyPassword = (plain: string, stored?: string): boolean =>
  isPasswordHash(stored)
    ? bcrypt.compareSync(plain, stored as string)
    : plain === stored;
    const sanitizeHousehold = (house: any): any =>
  house
    ? {
        ...house,
        members: (house.members || []).map(
          ({ password, ...rest }: any) => rest
        ),
      }
    : house;
    // Session tokens for household members (HMAC-signed, stateless)
const SESSION_SECRET = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'dev-only-secret';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface SessionPayload {
  code: string;
  memberId: string;
  exp: number;
}

const createSessionToken = (code: string, memberId: string): string => {
  const payload: SessionPayload = {
    code: code.toUpperCase(),
    memberId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
};
const verifySessionToken = (token: string): SessionPayload | null => {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as SessionPayload;
    if (!payload.code || !payload.memberId || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
};

const getSession = (req: any): SessionPayload | null => {
  const header = (req.headers['authorization'] as string | undefined) || (req.query?.token ? `Bearer ${req.query.token}` : undefined);
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifySessionToken(header.slice(7));
};
export type SpouseRole = 'husband' | 'wife' | 'son' | 'daughter';

interface SpouseInfo {
  id: string;
  name: string;
  role: SpouseRole;
}

interface GroceryRequest {
  id: string;
  title: string;
  quantity?: string;
  category: string;
  urgency: 'normal' | 'urgent';
  notes?: string;
  addedBy: SpouseInfo;
  createdAt: string;
  status: 'pending' | 'purchased';
  purchasedBy?: SpouseInfo;
  purchasedAt?: string;
  price?: number;
  currency?: string;
}

interface HouseholdMember {
  id: string;
  name: string;
  email?: string;
  password?: string;
  role: SpouseRole;
  joinedAt: string;
  lastActive: string;
  status?: 'active' | 'suspended';
  avatar?: string;
}

interface PushSubscriptionRecord {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId: string;
  role: 'husband' | 'wife';
  updatedAt: string;
  deviceName?: string;
}

export interface FixedExpenseItem {
  id: string;
  title: string;
  amount: number;
  category?: string;
  dueDate?: string;
  isPaid?: boolean;
  paidCycleKey?: string;
  notes?: string;
  updatedAt?: string;
}

export const DEFAULT_FIXED_EXPENSES: FixedExpenseItem[] = [];

interface SavingsContribution {
  id: string;
  amount: number;
  date: string;
  monthLabel: string;
  note?: string;
  addedByName?: string;
}

interface SavingsGoal {
  id: string;
  title: string;
  type: 'savings' | 'investment';
  category: string;
  targetAmount: number;
  initialAmount: number;
  deductionMode: 'fixed' | 'variable';
  monthlyAmount?: number;
  durationMonths: number;
  startDate: string;
  targetDate: string;
  expectedAnnualReturn?: number;
  notes?: string;
  contributions: SavingsContribution[];
  createdAt: string;
  updatedAt: string;
}

interface HouseholdData {
  inviteCode: string;
  title?: string;
  createdAt: string;
    trialStartedAt?: string;
  subscriptionStatus?: 'trial' | 'active';
  currency: string;
  language?: 'ar' | 'en' | 'fr' | 'tr';
  monthlySalary?: number;
  salaryCycleStartDay?: number;
  shareSalaryWithHousehold?: boolean;
  fixedExpenses?: FixedExpenseItem[];
  fixedExpensesCycleKey?: string;
  shareSavingsWithWife?: boolean;
  savingsGoals?: SavingsGoal[];
  members: HouseholdMember[];
  requests: GroceryRequest[];
  pushSubscriptions?: PushSubscriptionRecord[];
}

// Data persistence with Cloud Firestore + Local Cache
const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'households.json');
const PENDING_SYNC_FILE = path.join(DATA_DIR, 'pending-sync.json');
const VAPID_FILE = path.join(DATA_DIR, 'vapid.json');
const FIREBASE_CONFIG_FILE = path.join(process.cwd(), 'firebase-applet-config.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initialize Firestore Database connection
let firestoreDb: Firestore | null = null;
let firestoreDatabaseId: string | null = null;
try {
  if (fs.existsSync(FIREBASE_CONFIG_FILE)) {
    const rawFb = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf-8');
    const fbConfig = JSON.parse(rawFb);
    const fbApp = getApps().length === 0 ? initializeApp(fbConfig) : getApps()[0];
    firestoreDatabaseId = fbConfig.firestoreDatabaseId || '(default)';
    firestoreDb = fbConfig.firestoreDatabaseId
      ? getFirestore(fbApp, fbConfig.firestoreDatabaseId)
      : getFirestore(fbApp);
    console.log(`🔥 [Firestore] Successfully connected to database: ${firestoreDatabaseId} (Project: ${fbConfig.projectId})`);
  } else {
    console.warn('⚠️ [Firestore] firebase-applet-config.json not found, using local disk storage.');
  }
} catch (fbErr) {
  console.error('⚠️ [Firestore] Error initializing Firebase Firestore:', fbErr);
}

// Helper so startup Firestore calls never block server.listen() forever
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]);
}

// Initialize VAPID Keys for Web Push Notifications (Even when closed on mobile)
let vapidKeys: { publicKey: string; privateKey: string };
try {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    vapidKeys = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  } else if (fs.existsSync(VAPID_FILE)) {
    vapidKeys = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf-8'));
  } else {
    vapidKeys = webpush.generateVAPIDKeys();
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2), 'utf-8');
  }
} catch (err) {
  console.error('Error loading VAPID keys, generating fresh pair:', err);
  vapidKeys = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2), 'utf-8');
  } catch {}
}

webpush.setVapidDetails(
  'mailto:support@bayt.app',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const households: Map<string, HouseholdData> = new Map();
const pendingSyncCodes: Set<string> = new Set();

function loadPendingSyncCodes() {
  try {
    if (fs.existsSync(PENDING_SYNC_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PENDING_SYNC_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        parsed.forEach((c) => {
          if (typeof c === 'string' && c.trim()) pendingSyncCodes.add(c.toUpperCase());
        });
      }
    }
  } catch {
    // ignore corrupt pending-sync cache
  }
}

function savePendingSyncCodes() {
  try {
    fs.writeFileSync(PENDING_SYNC_FILE, JSON.stringify(Array.from(pendingSyncCodes)), 'utf-8');
  } catch {
    // ignore
  }
}

loadPendingSyncCodes();

const lastSavedFingerprint = new Map<string, string>();
function getHouseholdFingerprint(data: HouseholdData): string {
  return crypto.createHash('sha1').update(JSON.stringify(data)).digest('hex');
}

// Helper to save a single household document to Firestore in the cloud
async function saveHouseholdToFirestore(code: string, data: HouseholdData) {
  if (!firestoreDb) return;
  const cleanCode = code.toUpperCase();
  try {
    const serialized = JSON.stringify(data);
    const hash = crypto.createHash('sha1').update(serialized).digest('hex');
    if (lastSavedFingerprint.get(cleanCode) === hash && !pendingSyncCodes.has(cleanCode)) {
      return;
    }
    const docRef = doc(firestoreDb, 'households', cleanCode);
    const payload = JSON.parse(serialized);
    await withTimeout(setDoc(docRef, payload, { merge: true }), 20000, `Firestore setDoc(${cleanCode})`);
    lastSavedFingerprint.set(cleanCode, hash);
    if (pendingSyncCodes.delete(cleanCode)) {
      savePendingSyncCodes();
    }
  } catch (err) {
    pendingSyncCodes.add(cleanCode);
    savePendingSyncCodes();
    console.error(`⚠️ [Firestore] Error saving household ${code} to cloud (queued locally):`, err);
  }
}

// Helper to delete a household document from Firestore
async function deleteHouseholdFromFirestore(code: string) {
  if (!firestoreDb) return;
  try {
    const cleanCode = code.toUpperCase();
    const docRef = doc(firestoreDb, 'households', cleanCode);
    await deleteDoc(docRef);
    console.log(`🔥 [Firestore] Deleted household ${cleanCode} from cloud database.`);
  } catch (err) {
    console.error(`⚠️ [Firestore] Error deleting household ${code} from cloud:`, err);
  }
}

// Persistent save function: coalesces Firestore writes (debounced) and local disk cache
let saveTimeout: NodeJS.Timeout | null = null;
const dirtyHouseholdCodes = new Set<string>();
let firestoreFlushTimer: NodeJS.Timeout | null = null;
function scheduleFirestoreFlush() {
  if (firestoreFlushTimer) return;
  firestoreFlushTimer = setTimeout(() => {
    firestoreFlushTimer = null;
    const codes = Array.from(dirtyHouseholdCodes);
    dirtyHouseholdCodes.clear();
    console.log(`🔥 [Firestore] Flushing ${codes.length} household(s): ${codes.join(',')}`);
    for (const code of codes) {
      const house = households.get(code);
      if (house) void saveHouseholdToFirestore(code, house);
    }
  }, 4000);
}
function persistData(specificCode?: string) {
  if (specificCode) {
    dirtyHouseholdCodes.add(specificCode.toUpperCase());
  } else {
    for (const code of households.keys()) dirtyHouseholdCodes.add(code.toUpperCase());
  }
  scheduleFirestoreFlush();
  // 2. Debounced local file backup
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      const obj: Record<string, HouseholdData> = {};
      for (const [code, data] of households.entries()) {
        obj[code] = data;
      }
      await fs.promises.writeFile(DATA_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving households to disk cache:', err);
    }
  }, 300);
}

// Ensure fixed expenses are automatically reset to unpaid (غير مسدد) at the start of every monthly cycle
function ensureFixedExpensesResetForCurrentCycle(house: HouseholdData): boolean {
  if (!house) return false;
  const cycleStartDay = house.salaryCycleStartDay || 25;
  const currentCycleKey = getSalaryCycle(getRiyadhWallDate(), cycleStartDay).key;
  const expenses = Array.isArray(house.fixedExpenses) ? house.fixedExpenses : [];

  let changed = false;

  if (house.fixedExpensesCycleKey === currentCycleKey) {
    // Already on current cycle: validate no stale paidCycleKey remains
    for (const item of expenses) {
      if (item.isPaid) {
        if (item.paidCycleKey && item.paidCycleKey !== currentCycleKey) {
          item.isPaid = false;
          delete item.paidCycleKey;
          changed = true;
        } else if (!item.paidCycleKey) {
          if (item.updatedAt) {
            const itemCycleKey = getSalaryCycle(getRiyadhWallDate(item.updatedAt), cycleStartDay).key;
            if (itemCycleKey !== currentCycleKey) {
              item.isPaid = false;
              changed = true;
            } else {
              item.paidCycleKey = currentCycleKey;
              changed = true;
            }
          } else {
            item.isPaid = false;
            changed = true;
          }
        }
      } else if (item.paidCycleKey) {
        delete item.paidCycleKey;
        changed = true;
      }
    }
    return changed;
  }

  // New cycle started or first migration without fixedExpensesCycleKey
  const isFirstMigration = !house.fixedExpensesCycleKey;

  for (const item of expenses) {
    if (item.isPaid) {
      if (isFirstMigration) {
        const itemCycleKey = item.paidCycleKey
          ? item.paidCycleKey
          : item.updatedAt
            ? getSalaryCycle(getRiyadhWallDate(item.updatedAt), cycleStartDay).key
            : '';
        if (itemCycleKey === currentCycleKey) {
          item.paidCycleKey = currentCycleKey;
          changed = true;
        } else {
          item.isPaid = false;
          delete item.paidCycleKey;
          changed = true;
        }
      } else {
        item.isPaid = false;
        delete item.paidCycleKey;
        changed = true;
      }
    } else if (item.paidCycleKey) {
      delete item.paidCycleKey;
      changed = true;
    }
  }

  house.fixedExpensesCycleKey = currentCycleKey;
  changed = true;

  if (changed) {
    console.log(`🔄 [FixedExpenses] Reset unpaid state for household ${house.inviteCode} for monthly cycle ${currentCycleKey} (start day: ${cycleStartDay})`);
  }

  return changed;
}

// Load all households from Cloud Firestore and local disk cache
async function loadPersistedData() {
  // A. Load from local cache for immediate availability
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed: Record<string, HouseholdData> = JSON.parse(raw);
      for (const [code, data] of Object.entries(parsed)) {
        households.set(code.toUpperCase(), data);
      }
      console.log(`Loaded ${households.size} households from local disk cache.`);
    }
  } catch (err) {
    console.error('Error loading persisted households from disk:', err);
  }

  // B. Load and sync from Cloud Firestore (primary cloud database)
  if (firestoreDb) {
    try {
      console.log('☁️ [Firestore] Loading households from Cloud Firestore...');
      const snapshot = await withTimeout(
        getDocs(collection(firestoreDb, 'households')),
        10000,
        'Firestore getDocs(households)'
      );
      const firestoreCodes = new Set<string>();
      let firestoreCount = 0;
      const getLatestHouseholdTs = (h?: HouseholdData): number => {
        if (!h) return 0;
        let maxTs = Date.parse(h.createdAt || '') || 0;
        for (const r of h.requests || []) {
          maxTs = Math.max(maxTs, Date.parse(r.purchasedAt || '') || 0, Date.parse(r.createdAt || '') || 0);
        }
        for (const m of h.members || []) {
          maxTs = Math.max(maxTs, Date.parse(m.lastActive || '') || 0, Date.parse(m.joinedAt || '') || 0);
        }
        for (const f of h.fixedExpenses || []) {
          maxTs = Math.max(maxTs, Date.parse(f.updatedAt || '') || 0);
        }
        for (const g of h.savingsGoals || []) {
          maxTs = Math.max(maxTs, Date.parse(g.updatedAt || '') || 0, Date.parse(g.createdAt || '') || 0);
        }
        return maxTs;
      };
      snapshot.forEach((d) => {
        const data = d.data() as HouseholdData;
        const code = d.id.toUpperCase();
        firestoreCodes.add(code);
        const localCopy = households.get(code);
        const keepLocal =
          pendingSyncCodes.has(code) &&
          !!localCopy &&
          getLatestHouseholdTs(localCopy) > getLatestHouseholdTs(data);
        if (!keepLocal) {
          households.set(code, data);
          lastSavedFingerprint.set(code, getHouseholdFingerprint(data));
          if (pendingSyncCodes.delete(code)) {
            savePendingSyncCodes();
          }
        }
        firestoreCount++;
      });
      console.log(`☁️ [Firestore] Successfully loaded ${firestoreCount} households from Cloud Firestore!`);

      // Push local-only households or ones whose local copy is strictly newer than Firestore
      for (const [code, data] of households.entries()) {
        if (!firestoreCodes.has(code) || pendingSyncCodes.has(code)) {
          void saveHouseholdToFirestore(code, data);
        }
      }
    } catch (err) {
      console.error('⚠️ [Firestore] Error fetching from Cloud Firestore:', err);
    }
  }

  // C. Fresh start: keep households empty until the first user registers a new household
  if (households.size === 0) {
    console.log('🌱 [Firestore] Database is empty — ready for first-time user registration.');
  }

  // D. Ensure fixed expenses are reset to unpaid for the current monthly cycle
  for (const [code, data] of households.entries()) {
    if (ensureFixedExpensesResetForCurrentCycle(data)) {
      persistData(code);
    }
  }

}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) code += alphabet[bytes[i] % alphabet.length];
  if (households.has(code)) return generateInviteCode();
  return code;
}
const rooms: Map<string, Set<WebSocket>> = new Map();
const sseClients: Map<string, Set<express.Response>> = new Map();

function broadcastToHousehold(inviteCode: string, message: object) {
  const code = inviteCode.toUpperCase();
  const json = JSON.stringify(message);

  const wsSet = rooms.get(code);
  if (wsSet) {
    for (const client of wsSet) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(json);
        } catch (err) {
          console.error('WS send error:', err);
        }
      }
    }
  }

  const sseSet = sseClients.get(code);
  if (sseSet) {
    for (const res of sseSet) {
      try {
        res.write(`data: ${json}\n\n`);
      } catch (err) {
        console.error('SSE send error:', err);
      }
    }
  }
}

interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: Record<string, unknown>;
}

// Background Push Notification sender via Web Push API
// Delivers notifications even when the browser or mobile app is closed!
async function sendBackgroundPush(
  inviteCode: string,
  excludeUserId: string | undefined,
  targetRole: 'husband' | 'wife' | 'all',
  payload: PushPayload
) {
  const code = inviteCode.toUpperCase();
  const house = households.get(code);
  if (!house || !house.pushSubscriptions || house.pushSubscriptions.length === 0) {
    return;
  }

  const notificationPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: payload.icon || '/app-icon-192.png',
    badge: payload.badge || '/app-icon-192.png',
    tag: payload.tag || 'bayt-' + Date.now(),
    data: payload.data || { url: '/' },
  });

  let targets = house.pushSubscriptions.filter((sub) => {
    if (excludeUserId && sub.userId === excludeUserId) {
      return false;
    }
    if (targetRole !== 'all' && sub.role !== targetRole) {
      return false;
    }
    return true;
  });

  // If excludeUserId filtered out all devices (e.g. testing with only 1 phone before spouse connects),
  // fallback to delivering to the available device so notifications never silently drop!
  if (targets.length === 0 && house.pushSubscriptions.length > 0) {
    targets = house.pushSubscriptions;
  }

  if (targets.length === 0) return;

  const staleEndpoints: string[] = [];

  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          notificationPayload,
          {
            TTL: 60 * 60 * 24, // 24 hours
            urgency: 'high',
          }
        );
      } catch (err: unknown) {
        const errorWithStatus = err as { statusCode?: number; message?: string };
        console.warn('Push notification delivery note:', errorWithStatus?.statusCode || errorWithStatus?.message);
        // 404 Not Found or 410 Gone means the subscription is expired or revoked
        if (errorWithStatus?.statusCode === 410 || errorWithStatus?.statusCode === 404) {
          staleEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  if (staleEndpoints.length > 0) {
    house.pushSubscriptions = house.pushSubscriptions.filter(
      (s) => !staleEndpoints.includes(s.endpoint)
    );
    persistData(code);
  }
}

async function startServer() {
  await loadPersistedData();
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ limit: '5mb', extended: true }));
  app.use(express.static(path.join(process.cwd(), 'public')));
app.use('/api/households/:code', (req, res, next) => {
  const session = getSession(req);
  if (!session || session.code !== req.params.code.toUpperCase()) {
    return res.status(401).json({ error: 'جلسة غير صالحة، سجل الدخول من جديد' });
  }
  next();
});
  // Security: never send passwords or push subscriptions to the client
  app.use((_req, res, next) => {
    const originalJson = res.json.bind(res);
    const stripSecrets = (value: any): any => {
      if (Array.isArray(value)) return value.map(stripSecrets);
      if (value && typeof value === 'object') {
        const clean: any = {};
        for (const [key, val] of Object.entries(value)) {
          if (key === 'password' || key === 'pushSubscriptions') continue;
          clean[key] = stripSecrets(val);
        }
        return clean;
      }
      return value;
    };
    res.json = (body: any) => originalJson(stripSecrets(body));
    next();
  });
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: firestoreDb ? 'connected_firestore' : 'local_cache',
      firestoreDatabaseId: firestoreDb ? firestoreDatabaseId : null,
      householdsCount: households.size,
      time: new Date().toISOString(),
    });
  });

  // PUSH NOTIFICATION API ROUTES (Background Push even when closed)
  // 1. Get Public VAPID Key for client-side subscription
  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  // 2. Register mobile / browser push subscription
  app.post('/api/push/subscribe', (req, res) => {
    const { inviteCode, userId, role, subscription, deviceName } = req.body;
    if (!inviteCode || !subscription || !subscription.endpoint || !subscription.keys) {
      return res.status(400).json({ error: 'بيانات الاشتراك غير مكتملة' });
    }

    const code = String(inviteCode).trim().toUpperCase();
    const house = households.get(code);
    if (!house) {
      return res.status(404).json({ error: 'البيت غير موجود' });
    }

    if (!house.pushSubscriptions) {
      house.pushSubscriptions = [];
    }

    const existing = house.pushSubscriptions.find(
      (s) => s.endpoint === subscription.endpoint
    );
    if (
      existing &&
      existing.keys?.p256dh === subscription.keys.p256dh &&
      existing.keys?.auth === subscription.keys.auth &&
      existing.userId === (userId || 'unknown')
    ) {
      return res.json({ success: true, count: house.pushSubscriptions.length, unchanged: true });
    }

    // Replace if same endpoint exists
    house.pushSubscriptions = house.pushSubscriptions.filter((s) => s.endpoint !== subscription.endpoint);
    const allowedRole = role === 'wife' || role === 'husband' ? role : 'husband';
    house.pushSubscriptions.push({
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      userId: userId || 'unknown',
      role: allowedRole,
      updatedAt: new Date().toISOString(),
      deviceName: deviceName || 'جوال',
    });

    persistData(code);
    res.json({ success: true, count: house.pushSubscriptions.length });
  });

  // 3. Unsubscribe from push notifications
  app.post('/api/push/unsubscribe', (req, res) => {
    const { inviteCode, endpoint } = req.body;
    if (inviteCode && endpoint) {
      const code = String(inviteCode).trim().toUpperCase();
      const house = households.get(code);
      if (house && house.pushSubscriptions) {
        house.pushSubscriptions = house.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
        persistData(code);
      }
    }
    res.json({ success: true });
  });

  // 4. Test Background Push Notification to device
  app.post('/api/push/test', async (req, res) => {
    const { inviteCode, endpoint, title, body } = req.body;
    const code = String(inviteCode || '').trim().toUpperCase();
    const house = households.get(code);

    if (!house || !house.pushSubscriptions || house.pushSubscriptions.length === 0) {
      return res.status(404).json({ error: 'لم يتم العثور على أجهزة مشتركة بالإشعارات في هذا البيت' });
    }

    const sub = endpoint
      ? house.pushSubscriptions.find((s) => s.endpoint === endpoint)
      : house.pushSubscriptions[house.pushSubscriptions.length - 1];

    if (!sub) {
      return res.status(404).json({ error: 'لم يتم العثور على اشتراك الإشعار لهذا الجهاز' });
    }

    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys,
        },
        JSON.stringify({
          title: title || "🔔 إشعار تجريبي من تطبيق Family Order's",
          body: body || 'إشعارات الجوال بالخلفية تعمل بنجاح تام حتى والتطبيق مغلق!',
          icon: '/app-icon-192.png',
          badge: '/app-icon-192.png',
          tag: 'test-push-' + Date.now(),
          data: { url: '/' },
        }),
        {
          TTL: 120,
          urgency: 'high',
        }
      );
      res.json({ success: true, message: 'تم إرسال الإشعار بنجاح إلى جهازك!' });
    } catch (err: unknown) {
      const errorWithMsg = err as { message?: string };
      console.error('Test push error:', err);
      res.status(500).json({ error: 'تعذر إرسال الإشعار التجريبي: ' + (errorWithMsg?.message || 'خطأ غير معروف') });
    }
  });

  // 5. Get push status for household
  app.get('/api/push/status/:code', (req, res) => {
    const code = req.params.code.toUpperCase();
    const house = households.get(code);
    if (!house) {
      return res.status(404).json({ error: 'البيت غير موجود' });
    }
    const subs = house.pushSubscriptions || [];
    const husbandDevices = subs.filter((s) => s.role === 'husband').length;
    const wifeDevices = subs.filter((s) => s.role === 'wife').length;
    res.json({
      total: subs.length,
      husbandDevices,
      wifeDevices,
    });
  });

  // 1. REGISTER NEW HOUSEHOLD WITH EMAIL & PASSWORD
  app.post('/api/auth/register', (req, res) => {
    const { email: rawEmail, password, name, role, title, currency, language, monthlySalary, salaryCycleStartDay } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!email) {
      return res.status(400).json({ error: 'البريد الإلكتروني مطلوب للتسجيل' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف أو أرقام' });
    }

    // Check if email already registered in ANY household
    for (const house of households.values()) {
      const existing = house.members.find(m => m.email && m.email.toLowerCase() === email);
      if (existing) {
        return res.status(400).json({
          error: 'هذا البريد الإلكتروني مسجل بالفعل. يرجى التوجه لخانة "تسجيل الدخول" للعودة إلى بيتك.'
        });
      }
    }

    const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
    const memberRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');
    const defaultRoleName =
      memberRole === 'husband' ? 'الزوج' :
      memberRole === 'wife' ? 'الزوجة' :
      memberRole === 'son' ? 'الابن' : 'الابنة';
    const memberName = name?.trim() || defaultRoleName;
    const code = generateInviteCode();

    const newMember: HouseholdMember = {
      id: 'user-' + Date.now(),
      name: memberName,
      email: email,
      password: hashPassword(String(password)),
      role: memberRole,
      joinedAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
    };

    const allowedLangs = ['ar', 'en', 'fr', 'tr'] as const;
    const householdLang = allowedLangs.includes(language) ? language : 'ar';

    const newHousehold: HouseholdData = {
      inviteCode: code,
      title: title?.trim() || 'بيت الأسرة',
      createdAt: new Date().toISOString(),
      trialStartedAt: new Date().toISOString(),
      subscriptionStatus: 'trial',
      currency: currency || 'ر.س',
      language: householdLang,
      monthlySalary: Number(monthlySalary) > 0 ? Number(monthlySalary) : 12000,
      salaryCycleStartDay: Number(salaryCycleStartDay) >= 1 && Number(salaryCycleStartDay) <= 28 ? Math.floor(Number(salaryCycleStartDay)) : 25,
      shareSalaryWithHousehold: false,
      fixedExpenses: [],
      members: [newMember],
      requests: [],
    };

    households.set(code, newHousehold);
    persistData();

    res.status(201).json({
       token: createSessionToken(code, newMember.id),
      household: sanitizeHousehold(newHousehold),
      user: {
        id: newMember.id,
        name: newMember.name,
        email: newMember.email,
        role: newMember.role,
      },
    });
  });

  // 2. JOIN EXISTING HOUSEHOLD WITH INVITE CODE, EMAIL & PASSWORD
  app.post('/api/auth/join', async (req, res) => {
    const { inviteCode: rawCode, email: rawEmail, password, name, role } = req.body;
    const code = rawCode ? String(rawCode).trim().toUpperCase() : '';
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!code) {
      return res.status(400).json({ error: 'يرجى إدخال رمز دعوة الشريك' });
    }
    let data = households.get(code);
    if (!data && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'households', code));
        if (snap.exists()) {
          data = snap.data() as HouseholdData;
          households.set(code, data);
        }
      } catch (err) {
        console.error('Firestore join query error:', err);
      }
    }
    if (!data) {
      return res.status(404).json({ error: 'رمز الدعوة غير صحيح أو لم يتم العثور على البيت' });
    }

    if (!email) {
      return res.status(400).json({ error: 'البريد الإلكتروني مطلوب' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف أو أرقام' });
    }

    // Check if email already registered in another household
    for (const [otherCode, house] of households.entries()) {
      if (otherCode !== code) {
        const inOther = house.members.find(m => m.email && m.email.toLowerCase() === email);
        if (inOther) {
          return res.status(400).json({
            error: 'هذا البريد مسجل بالفعل في بيت آخر. يمكنك تسجيل الدخول مباشرة ببريدك وكلمة المرور.'
          });
        }
      }
    }

    const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
    const memberRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');
    const defaultRoleName =
      memberRole === 'husband' ? 'الزوج' :
      memberRole === 'wife' ? 'الزوجة' :
      memberRole === 'son' ? 'الابن' : 'الابنة';
    const memberName = name?.trim() || defaultRoleName;

    // Check if member with this email already exists in THIS household
    let member = data.members.find(m => m.email && m.email.toLowerCase() === email);
    if (member) {
      if (member.status === 'suspended') {
        return res.status(403).json({
          error: 'تم تجميد هذا الحساب من قِبل إدارة النظام. يرجى التواصل مع المشرف لإعادة تفعيله.'
        });
      }
      if (member.password && !verifyPassword(String(password), member.password)) {
        return res.status(401).json({ error: 'كلمة المرور غير صحيحة لهذا الحساب' });
      }
      if (!member.password) {
        member.password = hashPassword(String(password));
      }
      member.lastActive = new Date().toISOString();
      persistData(code);

      return res.json({
        token: createSessionToken(code, member.id),
        household: sanitizeHousehold(data),
        user: {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          avatar: member.avatar,
        },
      });
    }

    // Role duplicate checks (allow multiple sons and daughters, but safeguard single husband/wife)
    if (memberRole === 'husband') {
      const existingHusband = data.members.find(m => m.role === 'husband');
      if (existingHusband) {
        return res.status(400).json({
          error: 'حساب الزوج مسجل بالفعل في هذا البيت. إذا كنت أحد الأبناء، يرجى اختيار صفة (الابن) أو (الابنة).'
        });
      }
    } else if (memberRole === 'wife') {
      const existingWife = data.members.find(m => m.role === 'wife');
      if (existingWife) {
        return res.status(400).json({
          error: 'حساب الزوجة مسجل بالفعل في هذا البيت. إذا كنت أحد الأبناء، يرجى اختيار صفة (الابن) أو (الابنة).'
        });
      }
    }

    // Add member (spouse or child) to the household
    const newMember: HouseholdMember = {
      id: 'user-' + Date.now(),
      name: memberName,
      email: email,
      password: hashPassword(String(password)),
      role: memberRole,
      joinedAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
    };
    data.members.push(newMember);
    persistData(code);

    const { password: _removedPassword, ...safeNewMember } = newMember;
    broadcastToHousehold(code, {
      type: 'MEMBER_JOINED',
      payload: { member: safeNewMember },
    });

    res.json({
      token: createSessionToken(code, newMember.id),
      household: sanitizeHousehold(data),
      user: {
        id: newMember.id,
        name: newMember.name,
        email: newMember.email,
        role: newMember.role,
      },
    });
  });

  // 3. LOGIN WITH EMAIL & PASSWORD
  app.post('/api/auth/login', async (req, res) => {
    const { email: rawEmail, password } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!email) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني' });
    }
    if (!password) {
      return res.status(400).json({ error: 'يرجى إدخال كلمة المرور' });
    }

    let foundHouse: HouseholdData | null = null;
    let foundMember: HouseholdMember | null = null;

    for (const house of households.values()) {
      const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === email);
      if (m) {
        foundHouse = house;
        foundMember = m;
        break;
      }
    }

    // If not in memory, query Firestore directly
    if ((!foundHouse || !foundMember) && firestoreDb) {
      try {
        const snap = await getDocs(collection(firestoreDb, 'households'));
        for (const d of snap.docs) {
          const house = d.data() as HouseholdData;
          households.set(d.id.toUpperCase(), house);
          const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === email);
          if (m) {
            foundHouse = house;
            foundMember = m;
            break;
          }
        }
      } catch (err) {
        console.error('Firestore login query error:', err);
      }
    }

    if (!foundHouse || !foundMember) {
      return res.status(404).json({
        error: 'البريد الإلكتروني غير مسجل. يرجى إنشاء حساب جديد أو الانضمام برمز الدعوة.'
      });
    }

    if (foundMember.status === 'suspended') {
      return res.status(403).json({
        error: 'تم تجميد هذا الحساب من قِبل إدارة النظام. يرجى التواصل مع المشرف لإعادة تفعيله.'
      });
    }

    if (foundMember.password && !verifyPassword(String(password), foundMember.password)) {
      return res.status(401).json({ error: 'كلمة المرور غير صحيحة، يرجى المحاولة مرة أخرى' });
    }
    const trialStart = foundHouse.trialStartedAt || foundHouse.createdAt;
    if (foundHouse.subscriptionStatus !== 'active' && trialStart) {
      const elapsedDays = (Date.now() - new Date(trialStart).getTime()) / 86400000;
      if (elapsedDays > 14) {
        return res.status(403).json({
          error: 'انتهت فترتك التجريبية (14 يوم). للاشتراك وتفعيل حسابك، تواصل معنا عبر واتساب.',
          code: 'TRIAL_EXPIRED',
          whatsapp: 'https://wa.me/966557844901',
        });
      }
    }

    // If legacy account without password, set it now
    let shouldPersist = false;
    if (!foundMember.password) {
      foundMember.password = hashPassword(String(password));
      shouldPersist = true;
    }

    const prevLastActiveMs = Date.parse(foundMember.lastActive || '') || 0;
    const nowMs = Date.now();
    foundMember.lastActive = new Date(nowMs).toISOString();
    if (shouldPersist || nowMs - prevLastActiveMs > 15 * 60 * 1000) {
      persistData(foundHouse.inviteCode);
    }
    res.json({
      token: createSessionToken(foundHouse.inviteCode, foundMember.id),
      household: sanitizeHousehold(foundHouse),
          user: {
        id: foundMember.id,
        name: foundMember.name,
        email: foundMember.email,
        role: foundMember.role,
        avatar: foundMember.avatar,
      },
    });
  });

  // 4. FORGOT PASSWORD - RESET & SEND NEW PASSWORD TO EMAIL
  app.post('/api/auth/forgot-password', async (req, res) => {
    const { email: rawEmail } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!email) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني لاستعادة كلمة المرور' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة' });
    }

    let foundHouse: HouseholdData | null = null;
    let foundMember: HouseholdMember | null = null;

    for (const house of households.values()) {
      const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === email);
      if (m) {
        foundHouse = house;
        foundMember = m;
        break;
      }
    }

    if ((!foundHouse || !foundMember) && firestoreDb) {
      try {
        const snap = await getDocs(collection(firestoreDb, 'households'));
        for (const d of snap.docs) {
          const house = d.data() as HouseholdData;
          households.set(d.id.toUpperCase(), house);
          const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === email);
          if (m) {
            foundHouse = house;
            foundMember = m;
            break;
          }
        }
      } catch (err) {
        console.error('Firestore forgot-password query error:', err);
      }
    }

    if (!foundHouse || !foundMember) {
      return res.status(404).json({
        error: 'لم نتمكن من العثور على حساب مسجل بهذا البريد الإلكتروني. يرجى التأكد من البريد أو إنشاء بيت جديد.',
      });
    }

    // Generate readable, secure temporary password (e.g. Bayt482910)
    const randomDigits = Math.floor(100000 + Math.random() * 900000);
    const newPassword = `Bayt${randomDigits}`;

    foundMember.password = hashPassword(newPassword);
    foundMember.lastActive = new Date().toISOString();
    persistData();

    console.log(`📧 [EMAIL SERVICE] Sent new password to ${email}: ${newPassword}`);

    res.json({
      success: true,
      message: `تم إرسال كلمة المرور الجديدة بنجاح إلى بريدك الإلكتروني (${email})`,
      email: foundMember.email,
      newPassword,
    });
  });

  // ==========================================
  // 👑 ADMIN DASHBOARD & USER CONTROL APIs
  // ==========================================
  const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@bayt.app').toLowerCase();
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
  const ALLOWED_ADMIN_EMAILS = [ADMIN_EMAIL, 'mohamedfarouk32@gmail.com'];
  const activeAdminTokens = new Set<string>();

  // Admin authorization middleware
  const requireAdmin = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'غير مصرح لك بالوصول إلى لوحة الإدارة. يرجى تسجيل الدخول بحساب المشرف أولاً.' });
    }
    const token = authHeader.split(' ')[1];
    if (!token || !activeAdminTokens.has(token)) {
      return res.status(403).json({ error: 'جلسة المشرف غير صالحة أو منتهية، يرجى إعادة تسجيل الدخول.' });
    }
    next();
  };

  // 1. Admin Login (Admin only can login)
  app.post('/api/admin/login', (req, res) => {
    const { email: rawEmail, password } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';
    const pwd = password ? String(password) : '';

    if (!email || !pwd) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور للمشرف' });
    }

    const isDesignatedAdmin = ALLOWED_ADMIN_EMAILS.includes(email);
    let isAuthenticated = false;
    let adminName = 'مدير النظام';

    // Primary check: Master Admin password or env credentials
    if (isDesignatedAdmin && (!!ADMIN_PASSWORD && pwd === ADMIN_PASSWORD)) {
      isAuthenticated = true;
      adminName = email === 'mohamedfarouk32@gmail.com' ? 'محمد فاروق (المشرف العام)' : 'مدير المنظومة الرئيسي';
    } else if (isDesignatedAdmin) {
      // Check if user is registered with this email in any household and matched password
      for (const house of households.values()) {
        const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === email);
        if (m && verifyPassword(pwd, m.password)) {
          isAuthenticated = true;
          adminName = `${m.name} (المشرف العام)`;
          break;
        }
      }
    }

    if (!isAuthenticated) {
      return res.status(401).json({
        error: 'بيانات دخول المشرف غير صحيحة. لوحة التحكم مخصصة للإدارة فقط.',
      });
    }

    // Generate secure admin token
    const token = 'adm_' + Math.random().toString(36).substring(2) + Date.now().toString(36) + Math.random().toString(36).substring(2);
    activeAdminTokens.add(token);

    console.log(`👑 [ADMIN] Admin logged in successfully: ${email} (${adminName})`);

    res.json({
      success: true,
      token,
      admin: {
        email,
        name: adminName,
        role: 'admin',
      },
    });
  });

  // 2. Verify Admin Session Token
  app.get('/api/admin/verify', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ authenticated: false });
    }
    const token = authHeader.split(' ')[1];
    if (!token || !activeAdminTokens.has(token)) {
      return res.status(401).json({ authenticated: false });
    }
    res.json({ authenticated: true });
  });

  // 3. Admin Logout
  app.post('/api/admin/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      activeAdminTokens.delete(token);
    }
    res.json({ success: true, message: 'تم تسجيل خروج المشرف بنجاح' });
  });

  // 4. Admin Dashboard Stats
  app.get('/api/admin/stats', requireAdmin, (req, res) => {
    let totalUsers = 0;
    let activeUsers = 0;
    let suspendedUsers = 0;
    let totalRequests = 0;
    let pendingRequests = 0;
    let purchasedRequests = 0;
    let totalSpent = 0;

    for (const house of households.values()) {
      for (const m of house.members) {
        totalUsers++;
        if (m.status === 'suspended') {
          suspendedUsers++;
        } else {
          activeUsers++;
        }
      }
      for (const r of house.requests) {
        totalRequests++;
        if (r.status === 'pending') {
          pendingRequests++;
        } else if (r.status === 'purchased') {
          purchasedRequests++;
          if (typeof r.price === 'number') {
            totalSpent += r.price;
          }
        }
      }
    }

    res.json({
      totalHouseholds: households.size,
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalRequests,
      pendingRequests,
      purchasedRequests,
      totalSpent: Math.round(totalSpent * 100) / 100,
    });
  });

  // 5. List All Users across Households with Control Info
  app.get('/api/admin/users', requireAdmin, (req, res) => {
    const usersList: any[] = [];

    for (const [code, house] of households.entries()) {
      for (const m of house.members) {
        const userRequestsCount = house.requests.filter(
          r => r.addedBy && r.addedBy.id === m.id
        ).length;

        usersList.push({
          id: m.id,
          name: m.name,
          email: m.email || 'غير مسجل',
          role: m.role,
          status: m.status || 'active',
          joinedAt: m.joinedAt,
          lastActive: m.lastActive,
          householdCode: code,
          householdTitle: house.title || 'بيت الأسرة',
          currency: house.currency || 'ر.س',
          requestsCount: userRequestsCount,
        });
      }
    }

    // Sort users by last active descending
    usersList.sort((a, b) => new Date(b.lastActive || 0).getTime() - new Date(a.lastActive || 0).getTime());

    res.json(usersList);
  });

  // 6. Update User Profile & Status (Activate/Suspend/Rename/Role)
  app.put('/api/admin/users/:userId', requireAdmin, (req, res) => {
    const { userId } = req.params;
    const { name, email, role, status } = req.body;

    let targetHouse: HouseholdData | null = null;
    let targetMember: HouseholdMember | null = null;

    for (const house of households.values()) {
      const m = house.members.find(mem => mem.id === userId);
      if (m) {
        targetHouse = house;
        targetMember = m;
        break;
      }
    }

    if (!targetHouse || !targetMember) {
      return res.status(404).json({ error: 'لم يتم العثور على حساب المستخدم المحدد' });
    }

    if (name && typeof name === 'string' && name.trim()) {
      targetMember.name = name.trim();
    }
    if (email && typeof email === 'string' && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        targetMember.email = cleanEmail;
      }
    }
    if (role === 'husband' || role === 'wife' || role === 'son' || role === 'daughter') {
      targetMember.role = role;
    }
    if (status === 'active' || status === 'suspended') {
      targetMember.status = status;
    }

    targetMember.lastActive = new Date().toISOString();
    persistData();

    // Broadcast updated household state to clients if any is connected
    broadcastToHousehold(targetHouse.inviteCode, {
      type: 'INIT',
      payload: targetHouse,
    });

    res.json({
      success: true,
      message: 'تم تحديث بيانات الحساب بنجاح',
      user: {
        id: targetMember.id,
        name: targetMember.name,
        email: targetMember.email,
        role: targetMember.role,
        status: targetMember.status || 'active',
      },
    });
  });

  // 7. Admin Reset User Password
  app.post('/api/admin/users/:userId/reset-password', requireAdmin, (req, res) => {
    const { userId } = req.params;
    const { newPassword: customPassword } = req.body;

    let targetHouse: HouseholdData | null = null;
    let targetMember: HouseholdMember | null = null;

    for (const house of households.values()) {
      const m = house.members.find(mem => mem.id === userId);
      if (m) {
        targetHouse = house;
        targetMember = m;
        break;
      }
    }

    if (!targetHouse || !targetMember) {
      return res.status(404).json({ error: 'لم يتم العثور على المستخدم' });
    }

    // Use custom password if provided, or generate a neat readable one
    const newPassword =
      customPassword && String(customPassword).trim().length >= 6
        ? String(customPassword).trim()
        : `Bayt${Math.floor(100000 + Math.random() * 900000)}`;

    targetMember.password = hashPassword(newPassword);
    targetMember.lastActive = new Date().toISOString();
    persistData();

    console.log(`👑 [ADMIN] Password reset for user ${targetMember.email || targetMember.id}: ${newPassword}`);

    res.json({
      success: true,
      message: `تم إعادة تعيين كلمة مرور المستخدم (${targetMember.name}) بنجاح`,
      userId: targetMember.id,
      email: targetMember.email,
      newPassword,
    });
  });

  // 8. Admin Delete User Account
  app.delete('/api/admin/users/:userId', requireAdmin, (req, res) => {
    const { userId } = req.params;

    let targetHouse: HouseholdData | null = null;

    for (const house of households.values()) {
      const exists = house.members.some(m => m.id === userId);
      if (exists) {
        targetHouse = house;
        break;
      }
    }

    if (!targetHouse) {
      return res.status(404).json({ error: 'المستخدم غير موجود أو تم حذفه مسبقاً' });
    }

    targetHouse.members = targetHouse.members.filter(m => m.id !== userId);
    persistData();

    // Broadcast update
    broadcastToHousehold(targetHouse.inviteCode, {
      type: 'INIT',
      payload: targetHouse,
    });

    res.json({
      success: true,
      message: 'تم حذف حساب المستخدم من البيت بنجاح',
    });
  });

  // 9. Admin Create New User / Household
  app.post('/api/admin/users/create', requireAdmin, (req, res) => {
    const { email: rawEmail, password, name, role, inviteCode, householdTitle, currency } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 6 أحرف' });
    }

    // Check if email already registered
    for (const house of households.values()) {
      if (house.members.some(m => m.email && m.email.toLowerCase() === email)) {
        return res.status(400).json({ error: 'هذا البريد الإلكتروني مسجل بالفعل لمستخدم آخر' });
      }
    }

    const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
    const memberRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');
    const defaultRoleName =
      memberRole === 'husband' ? 'الزوج' :
      memberRole === 'wife' ? 'الزوجة' :
      memberRole === 'son' ? 'الابن' : 'الابنة';
    const memberName = name?.trim() || defaultRoleName;

    // If inviteCode is specified and exists, join that household
    if (inviteCode) {
      const code = String(inviteCode).trim().toUpperCase();
      const existingHouse = households.get(code);
      if (existingHouse) {
        const newMember: HouseholdMember = {
          id: 'user-' + Date.now(),
          name: memberName,
          email,
          password: hashPassword(String(password)),
          role: memberRole,
          joinedAt: new Date().toISOString(),
          lastActive: new Date().toISOString(),
          status: 'active',
        };
        existingHouse.members.push(newMember);
        persistData();
        broadcastToHousehold(code, { type: 'INIT', payload: existingHouse });
        return res.status(201).json({
          success: true,
          message: 'تم إضافة المستخدم إلى البيت المحدد بنجاح',
          household: sanitizeHousehold(existingHouse),
          user: newMember,
        });
      }
    }

    // Otherwise create a fresh household
    const newCode = inviteCode ? String(inviteCode).trim().toUpperCase() : generateInviteCode();
    const newMember: HouseholdMember = {
      id: 'user-' + Date.now(),
      name: memberName,
      email,
      password: hashPassword(String(password)),
      role: memberRole,
      joinedAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
      status: 'active',
    };

    const newHousehold: HouseholdData = {
      inviteCode: newCode,
      title: householdTitle?.trim() || 'بيت الأسرة',
      createdAt: new Date().toISOString(),
      currency: currency || 'ر.س',
      fixedExpenses: [],
      members: [newMember],
      requests: [],
    };

    households.set(newCode, newHousehold);
    persistData();

    res.status(201).json({
      success: true,
      message: 'تم إنشاء الحساب ومساحة البيت بنجاح',
      household: sanitizeHousehold(newHousehold),
      user: newMember,
    });
  });

  // 10. List All Households
  app.get('/api/admin/households', requireAdmin, (req, res) => {
    const list: any[] = [];
    for (const [code, house] of households.entries()) {
      const pendingCount = house.requests.filter(r => r.status === 'pending').length;
      const purchasedCount = house.requests.filter(r => r.status === 'purchased').length;
      list.push({
        inviteCode: code,
        title: house.title || 'بيت الأسرة',
        createdAt: house.createdAt,
        currency: house.currency || 'ر.س',
        membersCount: house.members.length,
        members: house.members.map(m => ({
          id: m.id,
          name: m.name,
          email: m.email,
          role: m.role,
          status: m.status || 'active',
          lastActive: m.lastActive,
        })),
        requestsCount: house.requests.length,
        pendingCount,
        purchasedCount,
      });
    }
    list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    res.json(list);
  });

  // 11. Delete Household
  app.delete('/api/admin/households/:inviteCode', requireAdmin, async (req, res) => {
    const code = req.params.inviteCode.toUpperCase();
    if (!households.has(code) && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'households', code));
        if (!snap.exists()) {
          return res.status(404).json({ error: 'البيت غير موجود' });
        }
      } catch {}
    } else if (!households.has(code)) {
      return res.status(404).json({ error: 'البيت غير موجود' });
    }
    households.delete(code);
    await deleteHouseholdFromFirestore(code);
    persistData();
    res.json({ success: true, message: `تم حذف البيت (${code}) بنجاح` });
  });

  // 4. OAUTH & SOCIAL LOGIN STATUS
  app.get('/api/auth/oauth/status', (req, res) => {
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.json({
      googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      appleConfigured: Boolean(process.env.APPLE_CLIENT_ID),
      appUrl,
      callbackUrl: `${appUrl}/auth/callback`,
    });
  });

  // 5. GOOGLE OAUTH URL
  app.get('/api/auth/oauth/google', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const callbackUrl = `${appUrl}/auth/callback`;

    if (!clientId) {
      return res.json({
        configured: false,
        callbackUrl,
        message: 'Google Client ID is not configured in environment',
      });
    }

    const stateObj = {
      provider: 'google',
      inviteCode: req.query.inviteCode ? String(req.query.inviteCode).trim().toUpperCase() : '',
      role: req.query.role || 'husband',
      time: Date.now(),
    };

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state: Buffer.from(JSON.stringify(stateObj)).toString('base64'),
    });

    res.json({
      configured: true,
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      callbackUrl,
    });
  });

  // 6. APPLE OAUTH URL
  app.get('/api/auth/oauth/apple', (req, res) => {
    const clientId = process.env.APPLE_CLIENT_ID;
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const callbackUrl = `${appUrl}/auth/callback`;

    if (!clientId) {
      return res.json({
        configured: false,
        callbackUrl,
        message: 'Apple Client ID is not configured in environment',
      });
    }

    const stateObj = {
      provider: 'apple',
      inviteCode: req.query.inviteCode ? String(req.query.inviteCode).trim().toUpperCase() : '',
      role: req.query.role || 'husband',
      time: Date.now(),
    };

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'name email',
      response_mode: 'form_post',
      state: Buffer.from(JSON.stringify(stateObj)).toString('base64'),
    });

    res.json({
      configured: true,
      url: `https://appleid.apple.com/auth/authorize?${params.toString()}`,
      callbackUrl,
    });
  });

  // 7. SOCIAL DIRECT AUTH (Google / Apple seamless linking & sign-in)
  app.post('/api/auth/social', (req, res) => {
    const { provider, email: rawEmail, name, role, inviteCode: rawCode, householdTitle, currency } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';
    const cleanCode = rawCode ? String(rawCode).trim().toUpperCase() : '';

    if (!email) {
      return res.status(400).json({ error: 'البريد الإلكتروني لحساب ' + (provider === 'apple' ? 'Apple' : 'Google') + ' مطلوب' });
    }

    // A. Check if user with this email already exists in ANY household -> Log in directly
    for (const house of households.values()) {
      const existingMember = house.members.find(m => m.email && m.email.toLowerCase() === email);
      if (existingMember) {
        existingMember.lastActive = new Date().toISOString();
        persistData();
        return res.json({
          token: createSessionToken(house.inviteCode, existingMember.id),
          isNew: false,
          household: sanitizeHousehold(house),
          user: {
            id: existingMember.id,
            name: existingMember.name,
            email: existingMember.email,
            role: existingMember.role,
            avatar: existingMember.avatar,
          },
        });
      }
    }

    // B. If invite code provided -> Join existing household
    if (cleanCode) {
      const targetHouse = households.get(cleanCode);
      if (!targetHouse) {
        return res.status(404).json({ error: 'رمز دعوة الشريك غير صحيح أو غير موجود' });
      }
      const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
      const assignedRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');

      if (assignedRole === 'husband') {
        const existingHusband = targetHouse.members.find(m => m.role === 'husband');
        if (existingHusband) {
          return res.status(400).json({
            error: 'حساب الزوج مسجل بالفعل في هذا البيت. إذا كنت أحد الأبناء يرجى اختيار صفة (الابن) أو (الابنة).'
          });
        }
      } else if (assignedRole === 'wife') {
        const existingWife = targetHouse.members.find(m => m.role === 'wife');
        if (existingWife) {
          return res.status(400).json({
            error: 'حساب الزوجة مسجل بالفعل في هذا البيت. إذا كنت أحد الأبناء يرجى اختيار صفة (الابن) أو (الابنة).'
          });
        }
      }

      const defaultRoleName =
        assignedRole === 'husband' ? 'الزوج' :
        assignedRole === 'wife' ? 'الزوجة' :
        assignedRole === 'son' ? 'الابن' : 'الابنة';
      const memberName = name?.trim() || defaultRoleName;
      const newMember: HouseholdMember = {
        id: 'user-' + Date.now(),
        name: memberName,
        email: email,
        role: assignedRole,
        joinedAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
      };
      targetHouse.members.push(newMember);
      persistData();

      broadcastToHousehold(cleanCode, {
        type: 'MEMBER_JOINED',
        payload: { member: newMember },
      });

      return res.json({
        token: createSessionToken(cleanCode, newMember.id),
        isNew: true,
        household: sanitizeHousehold(targetHouse),
        user: {
          id: newMember.id,
          name: newMember.name,
          email: newMember.email,
          role: newMember.role,
        },
      });
    }

    // C. Otherwise create brand new household
    const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
    const assignedRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');
    const defaultRoleName =
      assignedRole === 'husband' ? 'الزوج' :
      assignedRole === 'wife' ? 'الزوجة' :
      assignedRole === 'son' ? 'الابن' : 'الابنة';
    const memberName = name?.trim() || defaultRoleName;
    const newCode = generateInviteCode();

    const newMember: HouseholdMember = {
      id: 'user-' + Date.now(),
      name: memberName,
      email: email,
      role: assignedRole,
      joinedAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
    };

    const newHousehold: HouseholdData = {
      inviteCode: newCode,
      title: householdTitle?.trim() || 'بيت الأسرة',
      createdAt: new Date().toISOString(),
      currency: currency || 'ر.س',
      fixedExpenses: [],
      members: [newMember],
      requests: [],
    };

    households.set(newCode, newHousehold);
    persistData();

        return res.status(201).json({
      token: createSessionToken(newCode, newMember.id),
      isNew: true,
      household: sanitizeHousehold(newHousehold),
      user: {
        id: newMember.id,
        name: newMember.name,
        email: newMember.email,
        role: newMember.role,
      },
    });
  });

  // 8. OAUTH CALLBACK HANDLER (Both GET and POST for Apple form_post)
  const oauthCallbackHandler = async (req: express.Request, res: express.Response) => {
    const code = (req.query.code || req.body?.code) as string;
    const rawState = (req.query.state || req.body?.state) as string;
    let stateData: { provider?: string; inviteCode?: string; role?: string } = {};

    try {
      if (rawState) {
        stateData = JSON.parse(Buffer.from(rawState, 'base64').toString('utf-8'));
      }
    } catch {}

    const provider = stateData.provider || 'google';

    let userEmail = '';
    let userName = '';

    // If Google OAuth code exchange
    if (provider === 'google' && code && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
      try {
        const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
        const redirectUri = `${appUrl}/auth/callback`;
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: process.env.GOOGLE_CLIENT_ID,
            client_secret: process.env.GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        });
        const tokenData = await tokenRes.json();
        if (tokenData.access_token) {
          const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
          });
          const userData = await userRes.json();
          userEmail = userData.email || '';
          userName = userData.name || '';
        }
      } catch (err) {
        console.error('Error exchanging Google OAuth code:', err);
      }
    }

    // If Apple OAuth callback
    if (provider === 'apple' && req.body?.user) {
      try {
        const appleUser = typeof req.body.user === 'string' ? JSON.parse(req.body.user) : req.body.user;
        if (appleUser.email) userEmail = appleUser.email;
        if (appleUser.name) userName = `${appleUser.name.firstName || ''} ${appleUser.name.lastName || ''}`.trim();
      } catch {}
    }

    // Resolve or find household
    let authPayload: any = null;
    if (userEmail) {
      // Find existing
      for (const house of households.values()) {
        const m = house.members.find(mem => mem.email && mem.email.toLowerCase() === userEmail.toLowerCase());
        if (m) {
          m.lastActive = new Date().toISOString();
          persistData();
                    authPayload = {
            token: createSessionToken(house.inviteCode, m.id),
            household: sanitizeHousehold(house),
            user: { id: m.id, name: m.name, email: m.email, role: m.role, avatar: m.avatar },
          };
          break;
        }
      }

      // If not existing, create or join
      if (!authPayload) {
        const role: SpouseRole =
          stateData.role === 'wife'
            ? 'wife'
            : stateData.role === 'son'
            ? 'son'
            : stateData.role === 'daughter'
            ? 'daughter'
            : 'husband';
        const defaultRoleName =
          role === 'husband' ? 'الزوج' :
          role === 'wife' ? 'الزوجة' :
          role === 'son' ? 'الابن' : 'الابنة';
        const name = userName || defaultRoleName;

        if (stateData.inviteCode && households.has(stateData.inviteCode)) {
          const house = households.get(stateData.inviteCode)!;
          const newMem: HouseholdMember = {
            id: 'user-' + Date.now(),
            name,
            email: userEmail,
            role,
            joinedAt: new Date().toISOString(),
            lastActive: new Date().toISOString(),
          };
          house.members.push(newMem);
          persistData();
          broadcastToHousehold(stateData.inviteCode, {
            type: 'MEMBER_JOINED',
            payload: { member: newMem },
          });
                    authPayload = { token: createSessionToken(stateData.inviteCode, newMem.id), household: sanitizeHousehold(house), user: newMem };
        }

        if (!authPayload) {
          const newCode = generateInviteCode();
          const newMem: HouseholdMember = {
            id: 'user-' + Date.now(),
            name,
            email: userEmail,
            role,
            joinedAt: new Date().toISOString(),
            lastActive: new Date().toISOString(),
          };
          const newHouse: HouseholdData = {
            inviteCode: newCode,
            title: 'بيت الأسرة',
            createdAt: new Date().toISOString(),
            currency: 'ر.س',
            fixedExpenses: [],
            members: [newMem],
            requests: [],
          };
          households.set(newCode, newHouse);
          persistData();
                    authPayload = { token: createSessionToken(newCode, newMem.id), household: sanitizeHousehold(newHouse), user: newMem };
        }
      }
    }

    // Send postMessage and close popup according to oauth-integration guidelines
    res.send(`
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="utf-8">
          <title>تسجيل الدخول</title>
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #0F172A; color: white; text-align: center; }
            .box { background: #1E293B; border: 1px solid #334155; padding: 32px; border-radius: 24px; max-width: 360px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
            h2 { margin: 0 0 12px; font-size: 18px; color: #38BDF8; }
            p { margin: 0; color: #94A3B8; font-size: 14px; }
          </style>
        </head>
        <body>
          <div class="box">
            <h2>✨ تم تسجيل الدخول بنجاح!</h2>
            <p>جارٍ نقلك إلى بيتك وإغلاق هذه النافذة تلقائياً...</p>
          </div>
          <script>
            try {
              if (window.opener) {
                window.opener.postMessage({
                  type: 'OAUTH_AUTH_SUCCESS',
                  provider: ${JSON.stringify(provider)},
                  email: ${JSON.stringify(userEmail)},
                  payload: ${JSON.stringify(authPayload)}
                }, '*');
                setTimeout(function() { window.close(); }, 700);
              } else {
                window.location.href = '/';
              }
            } catch(e) {
              window.location.href = '/';
            }
          </script>
        </body>
      </html>
    `);
  };

  app.get(['/auth/callback', '/auth/callback/'], oauthCallbackHandler);
  app.post(['/auth/callback', '/auth/callback/'], oauthCallbackHandler);

  app.post('/api/households', (req, res) => {
    const { title, creatorEmail, creatorName, creatorRole, currency, requestedCode } = req.body;
    const email = creatorEmail ? String(creatorEmail).trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني للتسجيل' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
    }

    let code = requestedCode ? String(requestedCode).trim().toUpperCase() : generateInviteCode();
    if (requestedCode && households.has(code)) {
      return res.status(400).json({ error: 'رمز الدعوة هذا مستخدم بالفعل، يرجى اختيار رمز آخر' });
    }

    const newHousehold: HouseholdData = {
      inviteCode: code,
      title: title?.trim() || 'بيت الأسرة',
      createdAt: new Date().toISOString(),
      currency: currency || 'ر.س',
      fixedExpenses: [],
      members: [
        {
          id: 'user-' + Date.now(),
          name: creatorName?.trim() || (creatorRole === 'husband' ? 'الزوج' : 'الزوجة'),
          email: email,
          role: creatorRole === 'wife' ? 'wife' : 'husband',
          joinedAt: new Date().toISOString(),
          lastActive: new Date().toISOString(),
        },
      ],
      requests: [],
    };

    households.set(code, newHousehold);
    persistData();

    res.status(201).json(newHousehold);
  });

  app.get('/api/households/lookup/:email', (req, res) => {
    const email = decodeURIComponent(req.params.email).trim().toLowerCase();
    const matches: { inviteCode: string; title?: string; role: string; member: HouseholdMember }[] = [];
    for (const [code, house] of households.entries()) {
      const mem = house.members.find(m => m.email && m.email.toLowerCase() === email);
      if (mem) {
        matches.push({
          inviteCode: code,
          title: house.title,
          role: mem.role,
          member: mem,
        });
      }
    }
    res.json({ found: matches.length > 0, households: matches });
  });

  app.get('/api/households/:code', async (req, res) => {
    const code = req.params.code.toUpperCase();
    let data = households.get(code);
    if (!data && firestoreDb) {
      try {
        const snap = await getDoc(doc(firestoreDb, 'households', code));
        if (snap.exists()) {
          data = snap.data() as HouseholdData;
          households.set(code, data);
        }
      } catch (err) {
        console.error('Firestore get household error:', err);
      }
    }
    if (!data) {
      return res.status(404).json({ error: 'لم يتم العثور على بيت بهذا الرمز، تأكد من صحة رمز الدعوة' });
    }
    if (ensureFixedExpensesResetForCurrentCycle(data)) {
      persistData(code);
    }
    res.json(sanitizeHousehold(data));
  });

  app.post('/api/households/:code/join', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) {
      return res.status(404).json({ error: 'رمز الدعوة غير صحيح أو لم يتم العثور على البيت' });
    }

    const { email: rawEmail, name, role } = req.body;
    const email = rawEmail ? String(rawEmail).trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني للانضمام' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة' });
    }

    const validRoles: SpouseRole[] = ['husband', 'wife', 'son', 'daughter'];
    const memberRole: SpouseRole = validRoles.includes(role) ? role : (role === 'wife' ? 'wife' : 'husband');
    const defaultRoleName =
      memberRole === 'husband' ? 'الزوج' :
      memberRole === 'wife' ? 'الزوجة' :
      memberRole === 'son' ? 'الابن' : 'الابنة';
    const memberName = name?.trim() || defaultRoleName;

    let member = data.members.find(m => (m.email && m.email.toLowerCase() === email) || (m.role === memberRole && m.name === memberName));
    if (!member) {
      member = {
        id: 'user-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        name: memberName,
        email: email,
        role: memberRole,
        joinedAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
      };
      data.members.push(member);
      persistData();

      broadcastToHousehold(code, {
        type: 'MEMBER_JOINED',
        payload: { member },
      });
    } else {
      member.email = email;
      member.name = memberName;
      member.lastActive = new Date().toISOString();
      persistData();
    }

    if (ensureFixedExpensesResetForCurrentCycle(data)) {
      persistData(code);
    }

    res.json({
      token: createSessionToken(code, member.id),
      household: sanitizeHousehold(data),
      user: {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        avatar: member.avatar,
      },
    });
  });

  app.post('/api/households/:code/requests', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) {
      return res.status(404).json({ error: 'البيت غير موجود' });
    }

    const { title, quantity, category, urgency, notes, addedBy } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'اسم الطلب مطلوب' });
    }

    const newRequest: GroceryRequest = {
      id: 'req-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      title: title.trim(),
      quantity: quantity ? quantity.trim() : '',
      category: category || 'أخرى',
      urgency: urgency === 'urgent' ? 'urgent' : 'normal',
      notes: notes ? notes.trim() : undefined,
      addedBy: {
        id: addedBy?.id || 'anon',
        name: addedBy?.name || 'طرف العائلة',
        role: addedBy?.role || 'wife',
      },
      createdAt: new Date().toISOString(),
      status: 'pending',
    };

    data.requests.unshift(newRequest);
    persistData(code);

    broadcastToHousehold(code, {
      type: 'ITEM_ADDED',
      payload: { request: newRequest, actor: newRequest.addedBy },
    });

    // Send background push notification to all other household members (works even when app/browser is closed!)
    const actorRole = newRequest.addedBy.role;
    const defaultActorName =
      actorRole === 'husband' ? 'الزوج' :
      actorRole === 'wife' ? 'الزوجة' :
      actorRole === 'son' ? 'الابن' : 'الابنة';
    const actorName = newRequest.addedBy.name || defaultActorName;
    const isUrgent = newRequest.urgency === 'urgent';
    const pushTitle = isUrgent ? `🚨 طلب عاجل للبيت من ${actorName}!` : `🛒 طلب جديد للبيت من ${actorName}`;
    const pushBody = `${newRequest.title}${newRequest.quantity ? ` (${newRequest.quantity})` : ''}${newRequest.notes ? ` - ${newRequest.notes}` : ''}`;

    const pendingCountAfterAdd = data.requests.filter((r) => r.status === 'pending').length;
    sendBackgroundPush(
      code,
      newRequest.addedBy.id,
      'all',
      {
        title: pushTitle,
        body: pushBody,
        icon: '/app-icon-192.png',
        badge: '/app-icon-192.png',
        tag: 'req-' + newRequest.id,
        data: {
          url: '/',
          requestId: newRequest.id,
          action: 'added',
          pendingCount: pendingCountAfterAdd,
        },
      }
    ).catch((err) => console.warn('Background push error on item add:', err));

    res.status(201).json(newRequest);
  });

  app.patch('/api/households/:code/requests/:id/purchase', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const reqItem = data.requests.find(r => r.id === req.params.id);
    if (!reqItem) return res.status(404).json({ error: 'الطلب غير موجود' });

    const { price, purchasedBy, currency } = req.body;
    let parsedPrice: number | undefined = undefined;
    if (price !== undefined && price !== null && price !== '') {
      const p = typeof price === 'number' ? price : parseFloat(price);
      if (!isNaN(p) && p >= 0) {
        parsedPrice = p;
      }
    }

    reqItem.status = 'purchased';
    reqItem.price = parsedPrice;
    reqItem.currency = currency || data.currency || 'ر.س';
    reqItem.purchasedAt = new Date().toISOString();
    reqItem.purchasedBy = {
      id: purchasedBy?.id || 'unknown',
      name: purchasedBy?.name || (purchasedBy?.role === 'husband' ? 'الزوج' : 'الزوجة'),
      role: purchasedBy?.role || 'husband',
    };

    persistData(code);

    broadcastToHousehold(code, {
      type: 'ITEM_PURCHASED',
      payload: { request: reqItem, actor: reqItem.purchasedBy },
    });

    // Send background push notification to all other household members upon purchase
    const purchaserRole = reqItem.purchasedBy.role;
    const defaultPurchaserName =
      purchaserRole === 'husband' ? 'الزوج' :
      purchaserRole === 'wife' ? 'الزوجة' :
      purchaserRole === 'son' ? 'الابن' : 'الابنة';
    const purchaserName = reqItem.purchasedBy.name || defaultPurchaserName;
    const priceText = reqItem.price ? ` بمبلغ ${reqItem.price} ${reqItem.currency || ''}` : '';

    const pendingCountAfterPurchase = data.requests.filter((r) => r.status === 'pending').length;
    sendBackgroundPush(
      code,
      reqItem.purchasedBy.id,
      'all',
      {
        title: `✅ تم شراء طلب للبيت!`,
        body: `${purchaserName} قام بشراء: ${reqItem.title}${priceText}`,
        icon: '/app-icon-192.png',
        badge: '/app-icon-192.png',
        tag: 'purchased-' + reqItem.id,
        data: {
          url: '/',
          requestId: reqItem.id,
          action: 'purchased',
          pendingCount: pendingCountAfterPurchase,
        },
      }
    ).catch((err) => console.warn('Background push error on purchase:', err));

    res.json(reqItem);
  });

  app.patch('/api/households/:code/requests/:id/unpurchase', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const reqItem = data.requests.find(r => r.id === req.params.id);
    if (!reqItem) return res.status(404).json({ error: 'الطلب غير موجود' });

    reqItem.status = 'pending';
    reqItem.purchasedAt = undefined;
    reqItem.purchasedBy = undefined;
    reqItem.price = undefined;

    persistData(code);

    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json(reqItem);
  });

  app.delete('/api/households/:code/requests/:id', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const idx = data.requests.findIndex(r => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'الطلب غير موجود' });

    data.requests.splice(idx, 1);
    persistData(code);

    broadcastToHousehold(code, {
      type: 'ITEM_DELETED',
      payload: { requestId: req.params.id, actor: { id: 'actor', name: 'عضو', role: 'husband' } },
    });

    res.json({ success: true, id: req.params.id });
  });

  app.patch('/api/households/:code/settings', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const { currency, language, title, memberId, memberName, memberAvatar, monthlySalary, fixedExpenses, salaryCycleStartDay, shareSalaryWithHousehold } = req.body;
    if (currency) data.currency = currency;
    if (language && ['ar', 'en', 'fr', 'tr'].includes(language)) {
      data.language = language;
    }
    if (title) data.title = title;
    if (typeof monthlySalary === 'number') {
      data.monthlySalary = Math.max(0, monthlySalary);
    }
    if (typeof salaryCycleStartDay === 'number' && salaryCycleStartDay >= 1 && salaryCycleStartDay <= 28) {
      const nextStartDay = Math.floor(salaryCycleStartDay);
      if (data.salaryCycleStartDay !== nextStartDay) {
        data.salaryCycleStartDay = nextStartDay;
        const newCycleKey = getSalaryCycle(getRiyadhWallDate(), nextStartDay).key;
        data.fixedExpensesCycleKey = newCycleKey;
        if (Array.isArray(data.fixedExpenses)) {
          data.fixedExpenses.forEach((f) => {
            if (f.isPaid) f.paidCycleKey = newCycleKey;
            else delete f.paidCycleKey;
          });
        }
      }
    }
    if (typeof shareSalaryWithHousehold === 'boolean') {
      data.shareSalaryWithHousehold = shareSalaryWithHousehold;
    }
    const userRole = req.headers['x-user-role'] as string;
    if (Array.isArray(fixedExpenses) && userRole === 'husband') {
      const currentCycleKey = getSalaryCycle(getRiyadhWallDate(), data.salaryCycleStartDay || 25).key;
      data.fixedExpensesCycleKey = currentCycleKey;
      data.fixedExpenses = fixedExpenses.map((f: FixedExpenseItem) => {
        const copy = { ...f };
        if (copy.isPaid) copy.paidCycleKey = copy.paidCycleKey || currentCycleKey;
        else delete copy.paidCycleKey;
        return copy;
      });
    }
    if (memberId) {
      const member = data.members.find((m) => m.id === memberId);
      if (member) {
        if (memberName && typeof memberName === 'string') {
          member.name = memberName.trim();
        }
        if (typeof memberAvatar === 'string') {
          member.avatar = memberAvatar;
        }
      }
    }

    persistData(code);

    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json(sanitizeHousehold(data));
  });

  // Dedicated endpoint to update monthly salary
  app.put('/api/households/:code/salary', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const { salary } = req.body;
    const numSalary = Number(salary);
    if (isNaN(numSalary) || numSalary < 0) {
      return res.status(400).json({ error: 'يرجى إدخال قيمة صحيحة للراتب' });
    }

    data.monthlySalary = numSalary;
    persistData();
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, monthlySalary: data.monthlySalary });
  });

  // Dedicated endpoints for fixed expenses (مقتصرة على حساب الزوج فقط)
  app.put('/api/households/:code/fixed-expenses', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (!userRole || userRole !== 'husband') {
      return res.status(403).json({ error: 'تعديل المصروفات الثابتة متاح للزوج فقط' });
    }

    const { fixedExpenses } = req.body;
    if (!Array.isArray(fixedExpenses)) {
      return res.status(400).json({ error: 'قائمة المصروفات الثابتة غير صالحة' });
    }

    const currentCycleKey = getSalaryCycle(getRiyadhWallDate(), data.salaryCycleStartDay || 25).key;
    data.fixedExpensesCycleKey = currentCycleKey;
    data.fixedExpenses = fixedExpenses.map((f: FixedExpenseItem) => {
      const copy = { ...f };
      if (copy.isPaid) copy.paidCycleKey = copy.paidCycleKey || currentCycleKey;
      else delete copy.paidCycleKey;
      return copy;
    });
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, fixedExpenses: data.fixedExpenses });
  });

  // Add new fixed expense (Husband only)
  app.post('/api/households/:code/fixed-expenses', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (!userRole || userRole !== 'husband') {
      return res.status(403).json({ error: 'إضافة المصروفات الثابتة متاحة للزوج فقط' });
    }

    const { title, amount, category, dueDate, notes } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'اسم المصروف الثابت مطلوب' });
    }

    ensureFixedExpensesResetForCurrentCycle(data);
    const expenses: FixedExpenseItem[] = Array.isArray(data.fixedExpenses) ? [...data.fixedExpenses] : [];

    const newItem: FixedExpenseItem = {
      id: 'fixed-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      title: title.trim(),
      amount: Math.max(0, Number(amount) || 0),
      category: category || 'أخرى',
      dueDate: dueDate?.trim() || 'شهرياً',
      isPaid: false,
      notes: notes?.trim() || '',
      updatedAt: new Date().toISOString(),
    };

    expenses.push(newItem);
    data.fixedExpenses = expenses;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.status(201).json({ success: true, item: newItem, fixedExpenses: data.fixedExpenses });
  });

  // Toggle paid status of fixed expense (Husband only)
  app.patch('/api/households/:code/fixed-expenses/:id/toggle-paid', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (!userRole || userRole !== 'husband') {
      return res.status(403).json({ error: 'تعديل حالة السداد متاح للزوج فقط' });
    }

    ensureFixedExpensesResetForCurrentCycle(data);
    const currentCycleKey = getSalaryCycle(getRiyadhWallDate(), data.salaryCycleStartDay || 25).key;
    const expenses: FixedExpenseItem[] = Array.isArray(data.fixedExpenses) ? [...data.fixedExpenses] : [];
    const item = expenses.find(f => f.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'بند المصروف الثابت غير موجود' });

    item.isPaid = !item.isPaid;
    if (item.isPaid) {
      item.paidCycleKey = currentCycleKey;
    } else {
      delete item.paidCycleKey;
    }
    item.updatedAt = new Date().toISOString();
    data.fixedExpenses = expenses;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, item, fixedExpenses: data.fixedExpenses });
  });

  // Delete fixed expense (Husband only)
  app.delete('/api/households/:code/fixed-expenses/:id', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (!userRole || userRole !== 'husband') {
      return res.status(403).json({ error: 'حذف المصروفات الثابتة متاح للزوج فقط' });
    }

    ensureFixedExpensesResetForCurrentCycle(data);
    const expenses: FixedExpenseItem[] = Array.isArray(data.fixedExpenses) ? [...data.fixedExpenses] : [];
    data.fixedExpenses = expenses.filter(f => f.id !== req.params.id);
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, fixedExpenses: data.fixedExpenses });
  });

  // ==========================================
  // 💎 SAVINGS & INVESTMENT PLANNER (Husband-managed, optionally shared with Wife)
  // ==========================================
  app.patch('/api/households/:code/savings/share', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'التحكم في مشاركة خطط الادخار متاح للزوج فقط' });
    }

    data.shareSavingsWithWife = Boolean(req.body?.shareSavingsWithWife);
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, shareSavingsWithWife: data.shareSavingsWithWife });
  });

  app.post('/api/households/:code/savings/goals', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'إنشاء خطط الادخار والاستثمار متاح للزوج فقط' });
    }

    const {
      title,
      type,
      category,
      targetAmount,
      initialAmount,
      deductionMode,
      monthlyAmount,
      durationMonths,
      startDate,
      expectedAnnualReturn,
      notes,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'اسم الهدف مطلوب' });
    }

    const target = Math.max(1, Number(targetAmount) || 0);
    const initial = Math.max(0, Number(initialAmount) || 0);
    const months = Math.max(1, Math.min(360, Math.round(Number(durationMonths) || 12)));
    const start = startDate ? new Date(startDate) : new Date();
    const validStart = isNaN(start.getTime()) ? new Date() : start;
    const targetDateObj = new Date(validStart);
    targetDateObj.setMonth(targetDateObj.getMonth() + months);

    const mode: 'fixed' | 'variable' = deductionMode === 'variable' ? 'variable' : 'fixed';
    const remaining = Math.max(0, target - initial);
    const computedMonthly =
      mode === 'fixed'
        ? Math.max(0, Number(monthlyAmount) || Math.ceil(remaining / months))
        : Number(monthlyAmount) > 0
        ? Number(monthlyAmount)
        : undefined;

    const now = new Date().toISOString();
    const newGoal: SavingsGoal = {
      id: 'sav-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      title: String(title).trim(),
      type: type === 'investment' ? 'investment' : 'savings',
      category: String(category || 'شراء أصل').trim(),
      targetAmount: target,
      initialAmount: initial,
      deductionMode: mode,
      monthlyAmount: computedMonthly,
      durationMonths: months,
      startDate: validStart.toISOString().slice(0, 10),
      targetDate: targetDateObj.toISOString().slice(0, 10),
      expectedAnnualReturn:
        type === 'investment' ? Math.max(0, Math.min(100, Number(expectedAnnualReturn) || 0)) : undefined,
      notes: notes ? String(notes).trim() : '',
      contributions: [],
      createdAt: now,
      updatedAt: now,
    };

    const list: SavingsGoal[] = Array.isArray(data.savingsGoals) ? [...data.savingsGoals] : [];
    list.unshift(newGoal);
    data.savingsGoals = list;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.status(201).json({ success: true, goal: newGoal, savingsGoals: data.savingsGoals });
  });

  app.put('/api/households/:code/savings/goals/:id', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'تعديل خطط الادخار والاستثمار متاح للزوج فقط' });
    }

    const list: SavingsGoal[] = Array.isArray(data.savingsGoals) ? [...data.savingsGoals] : [];
    const idx = list.findIndex((g) => g.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'خطة الادخار غير موجودة' });

    const prev = list[idx];
    const body = req.body || {};
    const target = body.targetAmount !== undefined ? Math.max(1, Number(body.targetAmount) || prev.targetAmount) : prev.targetAmount;
    const initial = body.initialAmount !== undefined ? Math.max(0, Number(body.initialAmount) || 0) : prev.initialAmount;
    const months = body.durationMonths !== undefined ? Math.max(1, Math.min(360, Math.round(Number(body.durationMonths) || prev.durationMonths))) : prev.durationMonths;
    const startStr = body.startDate ? String(body.startDate).slice(0, 10) : prev.startDate;
    const startObj = new Date(startStr);
    const validStart = isNaN(startObj.getTime()) ? new Date(prev.startDate) : startObj;
    const targetDateObj = new Date(validStart);
    targetDateObj.setMonth(targetDateObj.getMonth() + months);

    const nextType: 'savings' | 'investment' =
      body.type === 'investment' ? 'investment' : body.type === 'savings' ? 'savings' : prev.type;
    const nextMode: 'fixed' | 'variable' =
      body.deductionMode === 'variable' ? 'variable' : body.deductionMode === 'fixed' ? 'fixed' : prev.deductionMode;

    const totalContributed = prev.contributions.reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const remaining = Math.max(0, target - initial - totalContributed);
    const nextMonthly =
      nextMode === 'fixed'
        ? Math.max(0, Number(body.monthlyAmount ?? prev.monthlyAmount) || Math.ceil(remaining / months))
        : Number(body.monthlyAmount) > 0
        ? Number(body.monthlyAmount)
        : undefined;

    const updatedGoal: SavingsGoal = {
      ...prev,
      title: body.title ? String(body.title).trim() : prev.title,
      type: nextType,
      category: body.category ? String(body.category).trim() : prev.category,
      targetAmount: target,
      initialAmount: initial,
      deductionMode: nextMode,
      monthlyAmount: nextMonthly,
      durationMonths: months,
      startDate: validStart.toISOString().slice(0, 10),
      targetDate: targetDateObj.toISOString().slice(0, 10),
      expectedAnnualReturn:
        nextType === 'investment'
          ? Math.max(0, Math.min(100, Number(body.expectedAnnualReturn ?? prev.expectedAnnualReturn) || 0))
          : undefined,
      notes: body.notes !== undefined ? String(body.notes).trim() : prev.notes,
      updatedAt: new Date().toISOString(),
    };

    list[idx] = updatedGoal;
    data.savingsGoals = list;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, goal: updatedGoal, savingsGoals: data.savingsGoals });
  });

  app.delete('/api/households/:code/savings/goals/:id', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'حذف خطط الادخار والاستثمار متاح للزوج فقط' });
    }

    const list: SavingsGoal[] = Array.isArray(data.savingsGoals) ? [...data.savingsGoals] : [];
    data.savingsGoals = list.filter((g) => g.id !== req.params.id);
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, savingsGoals: data.savingsGoals });
  });

  app.post('/api/households/:code/savings/goals/:id/contribute', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'تسجيل الاستقطاعات متاح للزوج فقط' });
    }

    const list: SavingsGoal[] = Array.isArray(data.savingsGoals) ? [...data.savingsGoals] : [];
    const goal = list.find((g) => g.id === req.params.id);
    if (!goal) return res.status(404).json({ error: 'خطة الادخار غير موجودة' });

    const { amount, monthLabel, note, addedByName, date } = req.body || {};
    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'يرجى إدخال مبلغ صحيح أكبر من الصفر' });
    }

    const contribDate = date ? String(date).slice(0, 10) : new Date().toISOString().slice(0, 10);
    const dObj = new Date(contribDate);
    const defaultMonth = !isNaN(dObj.getTime())
      ? dObj.toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' })
      : contribDate;

    const contribution: SavingsContribution = {
      id: 'dep-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      amount: parsedAmount,
      date: contribDate,
      monthLabel: monthLabel ? String(monthLabel).trim() : defaultMonth,
      note: note ? String(note).trim() : undefined,
      addedByName: addedByName ? String(addedByName).trim() : 'الزوج',
    };

    goal.contributions = [contribution, ...(goal.contributions || [])];
    goal.updatedAt = new Date().toISOString();
    data.savingsGoals = list;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.status(201).json({ success: true, contribution, goal, savingsGoals: data.savingsGoals });
  });

  app.delete('/api/households/:code/savings/goals/:id/contributions/:contribId', (req, res) => {
    const code = req.params.code.toUpperCase();
    const data = households.get(code);
    if (!data) return res.status(404).json({ error: 'البيت غير موجود' });

    const userRole = req.headers['x-user-role'] as string;
    if (userRole !== 'husband') {
      return res.status(403).json({ error: 'حذف الاستقطاعات متاح للزوج فقط' });
    }

    const list: SavingsGoal[] = Array.isArray(data.savingsGoals) ? [...data.savingsGoals] : [];
    const goal = list.find((g) => g.id === req.params.id);
    if (!goal) return res.status(404).json({ error: 'خطة الادخار غير موجودة' });

    goal.contributions = (goal.contributions || []).filter((c) => c.id !== req.params.contribId);
    goal.updatedAt = new Date().toISOString();
    data.savingsGoals = list;
    persistData(code);
    broadcastToHousehold(code, { type: 'INIT', payload: data });
    res.json({ success: true, goal, savingsGoals: data.savingsGoals });
  });

  app.get('/api/households/:code/stream', (req, res) => {
    const code = req.params.code.toUpperCase();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (!sseClients.has(code)) {
      sseClients.set(code, new Set());
    }
    sseClients.get(code)!.add(res);

    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', code })}\n\n`);

    // 25s heartbeat keeps SSE alive through Cloud Run and mobile NAT timeouts
    const keepAliveTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAliveTimer);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAliveTimer);
      const set = sseClients.get(code);
      if (set) {
        set.delete(res);
        if (set.size === 0) sseClients.delete(code);
      }
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Track liveness for 25s WebSocket heartbeat
  const wsAliveMap = new WeakMap<WebSocket, boolean>();
  const wsHeartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (wsAliveMap.get(client) === false) {
        try {
          client.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      wsAliveMap.set(client, false);
      try {
        client.ping();
      } catch {
        // ignore
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(wsHeartbeat);
  });

  wss.on('connection', (ws) => {
    let currentCode: string | null = null;
    wsAliveMap.set(ws, true);

    ws.on('pong', () => {
      wsAliveMap.set(ws, true);
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'JOIN_ROOM') {
          const code = String(msg.inviteCode || '').toUpperCase();
          currentCode = code;
          if (!rooms.has(code)) {
            rooms.set(code, new Set());
          }
          rooms.get(code)!.add(ws);

          const house = households.get(code);
          if (house) {
            if (ensureFixedExpensesResetForCurrentCycle(house)) {
              persistData(code);
            }
            ws.send(JSON.stringify({ type: 'INIT', payload: house }));
          }
        }
      } catch (err) {
        console.error('WS message parse error:', err);
      }
    });

    ws.on('close', () => {
      if (currentCode && rooms.has(currentCode)) {
        rooms.get(currentCode)!.delete(ws);
        if (rooms.get(currentCode)!.size === 0) {
          rooms.delete(currentCode);
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Periodic background check every 5 minutes to reset fixed expenses when a new monthly cycle starts
  setInterval(() => {
    for (const [code, house] of households.entries()) {
      if (ensureFixedExpensesResetForCurrentCycle(house)) {
        persistData(code);
        broadcastToHousehold(code, { type: 'INIT', payload: house });
      }
    }
  }, 5 * 60 * 1000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});