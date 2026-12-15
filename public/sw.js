// Service Worker for Leave Vault PWA Installation, Auto-Update & Offline Support
const CACHE_NAME = 'leave-vault-v0.9.5';

// IndexedDB Helper for Background Offline/Notification Attendance
const IDB_NAME = 'leave-vault-db';
const IDB_VERSION = 1;
const IDB_STORE = 'pending_attendance';

function openAttendanceDb() {
  return new Promise((resolve) => {
    if (!('indexedDB' in self)) return resolve(null);
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'date' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function recordPendingAttendance(record) {
  try {
    const db = await openAttendanceDb();
    if (!db) return false;
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (err) {
    console.warn('[SW] recordPendingAttendance error:', err);
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        '/',
        '/favicon.svg',
        '/app-icon-192.png',
        '/manifest.webmanifest'
      ]).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Never cache cross-origin API requests (e.g. Supabase REST/Auth) or localhost dev / Vite HMR requests
  const reqUrl = new URL(event.request.url);
  if (
    reqUrl.origin !== self.location.origin ||
    reqUrl.hostname === 'localhost' ||
    reqUrl.hostname === '127.0.0.1' ||
    reqUrl.pathname.startsWith('/src/') ||
    reqUrl.pathname.startsWith('/@') ||
    reqUrl.pathname.includes('node_modules')
  ) {
    return;
  }

  // Network-first strategy for HTML navigations: ensures PWA loads latest deployed bundle when online
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first with background network revalidation
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

// Handle Web Push event (Background notifications on iOS, Android & Desktop)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Attendance Check-in',
    body: 'Where are you working today?',
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: 'leave-vault-attendance',
    data: { url: '/?action=attendance', date: new Date().toISOString().split('T')[0] },
    renotify: true,
    requireInteraction: true,
    vibrate: [150, 80, 150],
    actions: [
      { action: 'action_wfh', title: '🏠 WFH' },
      { action: 'action_office', title: '🏢 Office' },
      { action: 'action_leave', title: '🌴 Leave' }
    ]
  };

  if (event.data) {
    try {
      const data = event.data.json();
      payload = {
        ...payload,
        ...data,
        data: {
          url: data.url || (data.data && data.data.url) || '/?action=attendance',
          date: data.date || (data.data && data.data.date) || new Date().toISOString().split('T')[0],
          ...(data.data || {})
        }
      };
    } catch (err) {
      const rawText = event.data.text();
      if (rawText) {
        payload.body = rawText;
      }
    }
  }

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/app-icon-192.png',
    badge: payload.badge || '/app-icon-192.png',
    tag: payload.tag || 'leave-vault-attendance',
    data: payload.data || { url: '/?action=attendance', date: new Date().toISOString().split('T')[0] },
    renotify: payload.renotify ?? true,
    requireInteraction: payload.requireInteraction ?? true,
    vibrate: payload.vibrate || [150, 80, 150],
    actions: payload.actions || [
      { action: 'action_wfh', title: '🏠 WFH' },
      { action: 'action_office', title: '🏢 Office' },
      { action: 'action_leave', title: '🌴 Leave' }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, notificationOptions)
  );
});

// Handle Notification clicks on Mobile & Desktop
self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const notif = event.notification;
  const data = notif.data || {};
  const targetDate = data.date || new Date().toISOString().split('T')[0];

  // Helper to close any pending attendance/reminder notifications in the tray
  const dismissAttendanceNotifications = async () => {
    try {
      const active = await self.registration.getNotifications();
      active.forEach(n => {
        if (n.tag && (
          n.tag.includes('attendance') ||
          n.tag.includes('reminder') ||
          n.tag.includes('catchup') ||
          n.tag.includes('wfh-')
        )) {
          n.close();
        }
      });
    } catch (_) {}
  };

  notif.close();

  let targetUrl = '/';
  let swActionMessage = null;

  if (action === 'action_wfh' || action === 'action_office') {
    const statusType = action === 'action_wfh' ? 'wfh' : 'office';
    targetUrl = `/?action=attendance&status=${statusType}&date=${targetDate}`;
    swActionMessage = { type: 'TRIGGER_ATTENDANCE_ACTION', statusType, date: targetDate };
  } else if (action === 'action_all_office') {
    const dates = Array.isArray(data.dates) && data.dates.length > 0 ? data.dates : [targetDate];
    targetUrl = `/?action=attendance&mode=catchup&status=all_office&dates=${encodeURIComponent(dates.join(','))}`;
    swActionMessage = { type: 'TRIGGER_ATTENDANCE_ACTION', statusType: 'all_office', dates, date: targetDate };
  } else if (action === 'action_leave') {
    targetUrl = `/?action=attendance&status=leave&date=${targetDate}`;
    swActionMessage = { type: 'TRIGGER_ATTENDANCE_ACTION', statusType: 'leave', date: targetDate };
  } else if (action === 'action_catchup_review') {
    targetUrl = '/?action=attendance&mode=catchup';
    swActionMessage = { type: 'TRIGGER_ATTENDANCE_ACTION', statusType: null, mode: 'catchup', date: targetDate };
  } else if (action === 'action_view_plan' || action === 'action_view_tracker') {
    targetUrl = '/?action=tracker';
  } else if (action === 'action_view_calendar') {
    targetUrl = '/?action=calendar';
  } else {
    targetUrl = data.url || `/?action=attendance&date=${targetDate}`;
    if (targetUrl.includes('action=attendance')) {
      swActionMessage = { type: 'TRIGGER_ATTENDANCE_ACTION', statusType: null, date: targetDate };
    }
  }

  // Dismiss stale attendance/reminder notifications, then focus existing window or open a new one
  event.waitUntil(
    Promise.all([
      action && (action.includes('wfh') || action.includes('office') || action.includes('leave') || action.includes('catchup'))
        ? dismissAttendanceNotifications()
        : Promise.resolve(),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            if (swActionMessage) {
              client.postMessage(swActionMessage);
              return client.focus();
            }
            if ('navigate' in client) {
              client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
    ])
  );
});

self.addEventListener('notificationclose', (event) => {
  // Notification dismissed by user
});

// Explicit update trigger from App Modal ("Refresh App")
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
