// Audio, Vibration, and Web Notification Helper

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks AudioContext on first user gesture so instant notification chimes
 * play reliably on mobile iOS/Android browsers when requests arrive.
 */
export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Emit a tiny silent buffer on iOS Safari to fully unlock audio output
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

function triggerVibration(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore
  }
}

/**
 * Plays a pleasant chime sound when a new request is created
 * Clear two-tone melodic chime: A5 (880Hz) followed by E6 (1318Hz)
 */
export function playNewRequestSound(withVibration = false): void {
  if (withVibration) {
    triggerVibration([140, 60, 140]);
  }
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Note 1: A5 (880Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);

    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.3, now + 0.04);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.5);

    // Note 2: E6 (1318Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.5, now + 0.12);

    gain2.gain.setValueAtTime(0.001, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.35, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);

    osc2.start(now + 0.12);
    osc2.stop(now + 0.7);
  } catch (err) {
    console.warn('Could not play new request sound:', err);
  }
}

/**
 * Plays a warm celebration chord sound when an item is purchased
 * Major chord arpeggio: C5 (523Hz), E5 (659Hz), G5 (784Hz), C6 (1046Hz)
 */
export function playPurchaseSound(withVibration = false): void {
  if (withVibration) {
    triggerVibration([100, 50, 180]);
  }
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 784.0, 1046.5];

    notes.forEach((freq, idx) => {
      const startTime = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.25, startTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.6);
    });
  } catch (err) {
    console.warn('Could not play purchase sound:', err);
  }
}

/**
 * Check if notifications are supported and permitted
 */
export function getNotificationPermissionStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/**
 * Request notification permission from user
 */
export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch (err) {
    console.warn('Failed to request notification permission:', err);
    return Notification.permission;
  }
}

/**
 * Send an OS / mobile notification if permitted.
 * Uses ServiceWorkerRegistration.showNotification() first because mobile browsers
 * (especially Android Chrome) disallow `new Notification()`.
 */
export function sendPushNotification(title: string, options?: NotificationOptions): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const fullOptions: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    lang: 'ar',
    dir: 'rtl',
    renotify: true,
    vibrate: [220, 100, 220],
    ...options,
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && typeof reg.showNotification === 'function') {
          return reg.showNotification(title, fullOptions);
        }
        return navigator.serviceWorker.ready.then((readyReg) => {
          if (readyReg && typeof readyReg.showNotification === 'function') {
            return readyReg.showNotification(title, fullOptions);
          }
          new Notification(title, fullOptions);
        });
      })
      .catch(() => {
        try {
          new Notification(title, fullOptions);
        } catch {
          // ignore on unsupported environments
        }
      });
    return;
  }

  try {
    new Notification(title, fullOptions);
  } catch (err) {
    console.warn('Notification display failed:', err);
  }
}

/**
 * Close any lingering OS notification(s) for a specific request (e.g. after it is purchased or deleted).
 */
export async function closeRequestNotification(requestId: string): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || typeof reg.getNotifications !== 'function') return;
    const notifications = await reg.getNotifications({ tag: 'req-' + requestId });
    for (const n of notifications) {
      try {
        n.close();
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Close stale notifications for any requests that are no longer pending and keep
 * the PWA / OS app icon badge strictly synchronized with the real pending count.
 */
export async function syncAppBadgeWithPending(
  pendingRequestIds: string[],
  pendingCount: number
): Promise<void> {
  if (typeof window === 'undefined') return;

  // 1. Close OS notifications for requests that have already been purchased or deleted
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.getNotifications === 'function') {
        const activePending = new Set(pendingRequestIds.map((id) => 'req-' + id));
        const allNotifications = await reg.getNotifications();
        for (const n of allNotifications) {
          if (n.tag && n.tag.startsWith('req-') && !activePending.has(n.tag)) {
            try {
              n.close();
            } catch {
              // ignore
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // 2. Sync or clear the OS app icon badge count (Badging API)
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (pendingCount > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(pendingCount);
    } else if (pendingCount <= 0 && typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
    }
  } catch {
    // ignore unsupported / blocked badge API
  }
}

