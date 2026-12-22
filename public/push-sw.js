// Push Service Worker for Background Notifications
// Runs even when the browser / PWA is completely closed on mobile!

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Listen for incoming Web Push events from the server
self.addEventListener('push', (event) => {
  let data = {
    title: "Family Orders 🛒",
    body: 'وصلك تحديث جديد من شريكك!',
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    data: { url: '/' },
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (err) {
      data.body = event.data.text();
    }
  }

  const title = data.title || "Family Orders 🛒";
  const options = {
    body: data.body || 'تنبيه جديد لقائمة مشتريات البيت',
    icon: data.icon || '/app-icon-192.png',
    badge: data.badge || '/app-icon-192.png',
    vibrate: [300, 100, 300, 100, 300],
    tag: data.tag || 'household-push-' + (data.data?.requestId || Date.now()),
    renotify: true,
    requireInteraction: true,
    dir: 'rtl',
    lang: 'ar',
    data: data.data || { url: '/' },
    actions: [
      { action: 'open_app', title: 'عرض الطلبات 🛒' },
      { action: 'dismiss', title: 'إغلاق' },
    ],
  };

  event.waitUntil(
    (async () => {
      const payloadData = data.data || {};
      const reqId = payloadData.requestId;
      const isPurchase =
        payloadData.action === 'purchased' ||
        (typeof data.tag === 'string' && data.tag.startsWith('purchased-'));

      // Close the old "new request" notification immediately once that request is purchased
      if (isPurchase && reqId && typeof self.registration.getNotifications === 'function') {
        try {
          const existing = await self.registration.getNotifications({ tag: 'req-' + reqId });
          for (const n of existing) {
            n.close();
          }
        } catch {
          // ignore
        }
      }

      await self.registration.showNotification(title, options);

      // Keep the OS app icon badge synced with the real pending count
      if (typeof payloadData.pendingCount === 'number' && typeof self.navigator !== 'undefined') {
        const nav = self.navigator;
        try {
          if (payloadData.pendingCount > 0 && typeof nav.setAppBadge === 'function') {
            await nav.setAppBadge(payloadData.pendingCount);
          } else if (payloadData.pendingCount <= 0 && typeof nav.clearAppBadge === 'function') {
            await nav.clearAppBadge();
          }
        } catch {
          // ignore
        }
      }
    })()
  );
});

// Handle notification tap / click by user
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const notificationData = event.notification.data || {};
  const targetUrl = notificationData.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If app window is already open, focus it
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      // If app was completely closed, open a new window to the app
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
