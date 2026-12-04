import { supabase } from '../lib/supabase';

/**
 * Universal Notification & Web Push Service for PWA & Desktop Web
 * Supports background push notifications on iOS 16.4+ (Home Screen PWA), Android (WebAPK/Chrome), and Desktop.
 */

export const DEFAULT_VAPID_PUBLIC_KEY = "BEjRlDDLNS_FxYWjYgT7nJGet-yvNYOc7V5-gB7qfRShZE0hfX22iHZOBhkSLk5cOELRRu7STSZgSMdHlbajDmA";

export const urlBase64ToUint8Array = (base64String) => {
  if (!base64String) return new Uint8Array();
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const isNotificationSupported = () => {
  return typeof window !== 'undefined' && 'Notification' in window && Boolean(window.Notification);
};

export const isPushSupported = () => {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    Boolean(window.PushManager)
  );
};

export const isNotificationGranted = () => {
  return isNotificationSupported() && Notification.permission === 'granted';
};

export const requestNotificationPermission = async () => {
  if (!isNotificationSupported()) return 'denied';
  try {
    if (typeof Notification.requestPermission === 'function') {
      const permission = await Notification.requestPermission();
      return permission;
    }
  } catch (err) {
    console.warn('[NotificationService] Permission request failed:', err);
  }
  return Notification.permission || 'denied';
};

/**
 * Retrieve active push subscription from ServiceWorker registration
 */
export const getExistingPushSubscription = async () => {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch (err) {
    console.warn('[NotificationService] Failed to get existing push subscription:', err);
    return null;
  }
};

/**
 * Subscribes the current device to Web Push and saves the subscription to Supabase.
 */
export const subscribeUserToPush = async (userId = null) => {
  if (!isNotificationSupported()) {
    console.warn('[NotificationService] Notifications are not supported in this browser.');
    return { success: false, reason: 'not_supported' };
  }

  const permission = await requestNotificationPermission();
  if (permission !== 'granted') {
    return { success: false, reason: 'permission_denied' };
  }

  if (!isPushSupported()) {
    console.warn('[NotificationService] PushManager is not supported in this context (e.g. non-installed Safari).');
    return { success: false, reason: 'push_not_supported' };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) {
    console.warn('[NotificationService] VITE_VAPID_PUBLIC_KEY is not defined in environment.');
    return { success: false, reason: 'missing_vapid_key' };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();

    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey
      });
    }

    const subJson = subscription.toJSON();
    if (subJson && subJson.keys) {
      let effectiveUserId = userId;
      if (!effectiveUserId) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user?.id) effectiveUserId = user.id;
        } catch (_) {}
      }

      const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const payload = {
        user_id: effectiveUserId || null,
        endpoint: subJson.endpoint,
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        timezone: userTimezone,
        updated_at: new Date().toISOString()
      };

      const { error } = await supabase
        .from('push_subscriptions')
        .upsert(payload, { onConflict: 'endpoint' });

      if (error) {
        console.warn('[NotificationService] Could not store subscription in Supabase:', error);
        return { success: false, error: error.message };
      } else {
        localStorage.setItem('push_subscribed', 'true');
      }
    }

    return { success: true, subscription };
  } catch (err) {
    console.error('[NotificationService] subscribeUserToPush error:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Unsubscribes the current device from Web Push and removes subscription from Supabase.
 */
export const unsubscribeUserFromPush = async () => {
  if (!isPushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();
      if (endpoint) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', endpoint);
      }
      localStorage.removeItem('push_subscribed');
      return true;
    }
  } catch (err) {
    console.warn('[NotificationService] unsubscribeUserFromPush error:', err);
  }
  return false;
};

/**
 * Show immediate notification via ServiceWorker or fallback
 */
export const showAppNotification = async (title, options = {}) => {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const notificationOptions = {
    icon: options.icon || '/app-icon-192.png',
    badge: options.badge || '/app-icon-192.png',
    vibrate: [200, 100, 200],
    renotify: true,
    tag: options.tag || 'leave-vault-attendance',
    ...options
  };

  // 1. Mobile & PWA: Prefer ServiceWorker showNotification (mandatory on Android / iOS PWA)
  if ('serviceWorker' in navigator) {
    try {
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      }

      const activeReg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(reg), 2500))
      ]) || reg;

      if (activeReg && typeof activeReg.showNotification === 'function') {
        await activeReg.showNotification(title, notificationOptions);
        return true;
      }
    } catch (swErr) {
      console.warn('[NotificationService] ServiceWorker showNotification failed, trying fallback:', swErr);
    }
  }

  // 2. Desktop Fallback: Standard window Notification constructor
  try {
    new Notification(title, notificationOptions);
    return true;
  } catch (deskErr) {
    console.warn('[NotificationService] Desktop Notification constructor failed:', deskErr);
  }

  return false;
};

/**
 * Trigger a server-side test push via the Supabase Edge Function
 */
export const triggerTestWebPush = async (userId = null) => {
  try {
    let effectiveUserId = userId;
    if (!effectiveUserId) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.id) effectiveUserId = user.id;
      } catch (_) {}
    }
    const { data, error } = await supabase.functions.invoke('send-push', {
      body: {
        action: 'test',
        userId: effectiveUserId || null
      }
    });
    if (error) throw error;
    return { success: true, data };
  } catch (err) {
    console.warn('[NotificationService] triggerTestWebPush failed:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Triggers a rich ongoing / live activity notification for single-day attendance check-in.
 * Specifically crafted for ColorOS 15/16 Fluid Cloud / Live Alert capsules on Oppo / OnePlus devices.
 */
export const showAttendanceLiveActivity = async ({ dateStr = null, userId = null } = {}) => {
  if (!isNotificationSupported()) {
    return false;
  }

  const effectiveDate = dateStr || new Date().toISOString().split('T')[0];

  let effectiveUserId = userId;
  let accessToken = null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id && !effectiveUserId) {
      effectiveUserId = session.user.id;
    }
    if (session?.access_token) {
      accessToken = session.access_token;
    }
  } catch (_) {}

  let dateLabel = 'today';
  try {
    const [y, m, d] = effectiveDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateLabel = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch (_) {}

  const title = 'Attendance Check-in';
  const body = `Where are you working ${dateLabel}?`;

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: 'leave-vault-attendance',
    renotify: true,
    requireInteraction: true,
    vibrate: [150, 80, 150],
    actions: [
      { action: 'action_wfh', title: '🏠 WFH' },
      { action: 'action_office', title: '🏢 Office' },
      { action: 'action_leave', title: '🌴 Leave' }
    ],
    data: {
      url: `/?action=attendance&date=${effectiveDate}`,
      date: effectiveDate,
      userId: effectiveUserId || null,
      accessToken: accessToken || null,
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
      supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    }
  };

  return await showAppNotification(title, options);
};

/**
 * Triggers a follow-up reminder notification when attendance is still unlogged
 * several hours after the user's preferred check-in time.
 */
export const showAttendanceReminderNotification = async ({ dateStr = null, userId = null } = {}) => {
  if (!isNotificationSupported()) {
    return false;
  }

  const effectiveDate = dateStr || new Date().toISOString().split('T')[0];

  let effectiveUserId = userId;
  let accessToken = null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id && !effectiveUserId) {
      effectiveUserId = session.user.id;
    }
    if (session?.access_token) {
      accessToken = session.access_token;
    }
  } catch (_) {}

  let dateLabel = 'today';
  try {
    const [y, m, d] = effectiveDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateLabel = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch (_) {}

  const title = 'Attendance Reminder';
  const body = `Still haven't logged attendance for ${dateLabel}. Are you Working From Home or In-Office?`;

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: 'leave-vault-attendance-reminder',
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200, 100, 200],
    actions: [
      { action: 'action_wfh', title: '🏠 WFH' },
      { action: 'action_office', title: '🏢 Office' },
      { action: 'action_leave', title: '🌴 Leave' }
    ],
    data: {
      url: `/?action=attendance&date=${effectiveDate}`,
      date: effectiveDate,
      userId: effectiveUserId || null,
      accessToken: accessToken || null,
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
      supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    }
  };

  return await showAppNotification(title, options);
};

/**
 * Triggers a smart catch-up notification when multiple past working days are unrecorded.
 * Provides quick actions to review swipe cards or record all as In-Office.
 */
export const showAttendanceCatchupNotification = async ({ count = 1, unloggedDates = [], userId = null } = {}) => {
  if (!isNotificationSupported()) return false;

  let effectiveUserId = userId;
  let accessToken = null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.id && !effectiveUserId) {
      effectiveUserId = session.user.id;
    }
    if (session?.access_token) {
      accessToken = session.access_token;
    }
  } catch (_) {}

  const title = 'Attendance Catch-up';
  const body = count === 1 
    ? 'You have 1 past unrecorded working day this month.' 
    : `You have ${count} past unrecorded working days this month.`;

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: 'leave-vault-catchup',
    renotify: true,
    requireInteraction: true,
    vibrate: [150, 80, 150],
    actions: [
      { action: 'action_catchup_review', title: '🗂️ Review' },
      { action: 'action_all_office', title: '🏢 All Office' }
    ],
    data: {
      url: '/?action=attendance&mode=catchup',
      dates: unloggedDates,
      userId: effectiveUserId || null,
      accessToken: accessToken || null,
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
      supabaseKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    }
  };

  return await showAppNotification(title, options);
};

/**
 * Triggers a timely reminder on the evening before a booked leave or vacation begins.
 */
export const showUpcomingLeaveNotification = async ({ planName = 'Your planned leave', startDate = null, daysCount = 1 } = {}) => {
  if (!isNotificationSupported()) return false;

  const title = 'Upcoming Leave Tomorrow';
  const daysText = daysCount > 1 ? ` (${daysCount} days off)` : '';
  const body = `${planName} begins tomorrow${daysText}. Have a restful break!`;

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: `upcoming-leave-${startDate || 'tomorrow'}`,
    renotify: false,
    requireInteraction: false,
    actions: [
      { action: 'action_view_plan', title: '✈️ View Plan' }
    ],
    data: {
      url: '/?action=tracker'
    }
  };

  return await showAppNotification(title, options);
};

/**
 * Triggers an alert when approaching or exhausting monthly WFH or annual leave quotas.
 */
export const showQuotaAlertNotification = async ({ type = 'wfh', used = 0, total = 10, remaining = 0 } = {}) => {
  if (!isNotificationSupported()) return false;

  let title = 'Quota Alert';
  let body = '';

  if (type === 'wfh') {
    title = 'WFH Quota Alert';
    body = remaining === 0
      ? `All ${total} monthly WFH days have been used. In-office attendance expected for remaining workdays.`
      : `You've used ${used} of ${total} monthly WFH days (${remaining} remaining).`;
  } else {
    title = 'Leave Bank Depleted';
    body = 'All annual leave days are currently used. Unpaid Leave (LOP) is now active.';
  }

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: `quota-alert-${type}`,
    renotify: true,
    actions: [
      { action: 'action_view_tracker', title: '📊 View Tracker' }
    ],
    data: {
      url: '/?action=tracker'
    }
  };

  return await showAppNotification(title, options);
};

/**
 * Triggers a reminder on the eve of a public holiday or natural long weekend.
 */
export const showHolidayNotification = async ({ holidayName = 'Public Holiday', dateStr = null, isLongWeekend = false } = {}) => {
  if (!isNotificationSupported()) return false;

  const title = isLongWeekend ? 'Long Weekend Ahead' : 'Public Holiday Tomorrow';
  const body = `Office is closed tomorrow for ${holidayName}. Enjoy your day off!`;

  const options = {
    body,
    icon: '/app-icon-192.png',
    badge: '/app-icon-192.png',
    tag: `holiday-${dateStr || 'tomorrow'}`,
    renotify: false,
    actions: [
      { action: 'action_view_calendar', title: '🗓️ Calendar' }
    ],
    data: {
      url: '/?action=calendar'
    }
  };

  return await showAppNotification(title, options);
};
