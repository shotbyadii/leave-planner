// Service Worker for Leave Vault PWA Installation, Auto-Update & Offline Support
const CACHE_NAME = 'leave-vault-v0.8.15';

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

  // 1. Direct Background 1-Tap Check-in (ColorOS 16 Live Activity / Fluid Cloud)
  if (action === 'action_wfh' || action === 'action_office') {
    notif.close();
    dismissAttendanceNotifications();

    const isWfh = action === 'action_wfh';
    const statusType = isWfh ? 'wfh' : 'office';
    const statusLabel = isWfh ? 'Work From Home' : 'In-Office';

    // A. Store in IndexedDB for robust offline/closed-app persistence
    const idbPromise = recordPendingAttendance({
      date: targetDate,
      statusType,
      note: statusLabel,
      userId: data.userId || null,
      timestamp: Date.now()
    });

    // B. Broadcast update to any active window/tab via BroadcastChannel
    try {
      const bc = new BroadcastChannel('leave-vault-sync');
      bc.postMessage({ type: 'QUICK_ATTENDANCE_LOGGED', date: targetDate, statusType, note: statusLabel });
      bc.close();
    } catch (_) {}

    // C. Post to all active clients
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      clients.forEach(c => {
        c.postMessage({ type: 'QUICK_ATTENDANCE_LOGGED', date: targetDate, statusType, note: statusLabel });
      });
    });

    // D. Background sync to Supabase (Edge Function service role or Direct REST)
    const promises = [idbPromise];
    if (data.supabaseUrl && data.supabaseKey && data.userId) {
      const syncPromise = fetch(`${data.supabaseUrl}/functions/v1/send-push`, {
        method: 'POST',
        headers: {
          'apikey': data.supabaseKey,
          'Authorization': `Bearer ${data.supabaseKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action: 'log_attendance',
          userId: data.userId,
          date: targetDate,
          leaveType: statusType,
          note: statusLabel
        })
      }).then(res => {
        if (!res.ok) throw new Error(`Edge function returned ${res.status}`);
        return res.json();
      }).catch(async (edgeErr) => {
        console.warn('[SW] Edge function log_attendance fallback to direct REST:', edgeErr);
        const authHeader = data.accessToken ? `Bearer ${data.accessToken}` : `Bearer ${data.supabaseKey}`;
        return fetch(`${data.supabaseUrl}/rest/v1/leaves?on_conflict=user_id,date`, {
          method: 'POST',
          headers: {
            'apikey': data.supabaseKey,
            'Authorization': authHeader,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({
            user_id: data.userId,
            date: targetDate,
            leave_type: statusType,
            status: 'planned',
            duration: 1,
            note: statusLabel
          })
        });
      }).catch(err => console.warn('[SW] Background leave insert failed:', err));

      promises.push(syncPromise);
    }

    // Display temporary confirmation notification
    const confirmPromise = self.registration.showNotification('Leave Vault', {
      body: `✅ Recorded as ${statusLabel} for ${targetDate}`,
      icon: '/app-icon-192.png',
      badge: '/app-icon-192.png',
      tag: 'leave-vault-attendance-confirmed',
      renotify: true
    }).then(() => {
      setTimeout(async () => {
        const activeNotifs = await self.registration.getNotifications({ tag: 'leave-vault-attendance-confirmed' });
        activeNotifs.forEach(n => n.close());
      }, 2500);
    });
    promises.push(confirmPromise);

    event.waitUntil(Promise.all(promises));
    return;
  }

  // 2. Direct Background Batch Log: All unrecorded days marked as In-Office
  if (action === 'action_all_office') {
    notif.close();
    dismissAttendanceNotifications();
    const dates = Array.isArray(data.dates) && data.dates.length > 0 ? data.dates : [targetDate];

    // Record each in IndexedDB
    const idbPromises = dates.map(d => recordPendingAttendance({
      date: d,
      statusType: 'office',
      note: 'In-Office',
      userId: data.userId || null,
      timestamp: Date.now()
    }));

    try {
      const bc = new BroadcastChannel('leave-vault-sync');
      bc.postMessage({ type: 'QUICK_ATTENDANCE_LOGGED', batch: true, dates, statusType: 'office' });
      bc.close();
    } catch (_) {}

    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      clients.forEach(c => {
        c.postMessage({ type: 'QUICK_ATTENDANCE_LOGGED', batch: true, dates, statusType: 'office' });
      });
    });

    const promises = [...idbPromises];
    if (data.supabaseUrl && data.supabaseKey && data.userId) {
      const syncPromise = fetch(`${data.supabaseUrl}/functions/v1/send-push`, {
        method: 'POST',
        headers: {
          'apikey': data.supabaseKey,
          'Authorization': `Bearer ${data.supabaseKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action: 'log_attendance',
          userId: data.userId,
          dates: dates,
          leaveType: 'office',
          note: 'In-Office'
        })
      }).then(res => {
        if (!res.ok) throw new Error(`Edge function returned ${res.status}`);
        return res.json();
      }).catch(async (edgeErr) => {
        console.warn('[SW] Batch Edge function log_attendance fallback to direct REST:', edgeErr);
        const authHeader = data.accessToken ? `Bearer ${data.accessToken}` : `Bearer ${data.supabaseKey}`;
        const restPromises = dates.map(d => {
          return fetch(`${data.supabaseUrl}/rest/v1/leaves?on_conflict=user_id,date`, {
            method: 'POST',
            headers: {
              'apikey': data.supabaseKey,
              'Authorization': authHeader,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({
              user_id: data.userId,
              date: d,
              leave_type: 'office',
              status: 'planned',
              duration: 1,
              note: 'In-Office'
            })
          }).catch(err => console.warn('[SW] Background batch leave insert failed for date:', d, err));
        });
        return Promise.all(restPromises);
      });

      promises.push(syncPromise);
    }

    const confirmPromise = self.registration.showNotification('Attendance Recorded', {
      body: `✅ Recorded ${dates.length} day${dates.length === 1 ? '' : 's'} as In-Office`,
      icon: '/app-icon-192.png',
      badge: '/app-icon-192.png',
      tag: 'leave-vault-attendance-confirmed',
      renotify: true
    }).then(() => {
      setTimeout(async () => {
        const activeNotifs = await self.registration.getNotifications({ tag: 'leave-vault-attendance-confirmed' });
        activeNotifs.forEach(n => n.close());
      }, 2500);
    });
    promises.push(confirmPromise);

    event.waitUntil(Promise.all(promises));
    return;
  }

  // 3. Navigation & Deep Linking Actions
  notif.close();
  let targetUrl = '/';
  if (action === 'action_leave') {
    targetUrl = `/?action=leave&date=${targetDate}`;
  } else if (action === 'action_catchup_review') {
    targetUrl = '/?action=attendance&mode=catchup';
  } else if (action === 'action_view_plan' || action === 'action_view_tracker') {
    targetUrl = '/?action=tracker';
  } else if (action === 'action_view_calendar') {
    targetUrl = '/?action=calendar';
  } else {
    targetUrl = data.url || `/?action=attendance&date=${targetDate}`;
  }

  // Focus existing open window or open a new one
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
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
