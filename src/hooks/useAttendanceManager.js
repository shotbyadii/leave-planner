import { useState, useEffect, useRef } from 'react';
import { isHoliday, isWeekend } from '../data/holidays';
import { addLeave } from '../services/leaveService';
import { LOP_CONFIG } from '../services/leaveConfigService';
import { 
  showAttendanceLiveActivity, 
  showAttendanceReminderNotification,
  showAttendanceCatchupNotification,
  showUpcomingLeaveNotification,
  showHolidayNotification,
  showQuotaAlertNotification,
  isNotificationGranted,
  isPushSupported,
  subscribeUserToPush
} from '../utils/notificationService';
import { getMissingAttendanceDays } from '../utils/attendanceCatchupUtils';
import { getPendingAttendance, clearPendingAttendance } from '../utils/pendingAttendance';

export function useAttendanceManager({
  currentUser,
  isDemoMode = false,
  bookedDates = [],
  leaveConfigs = [],
  leaveNames = {},
  leaves = {},
  leavePlans = [],
  holidays = [],
  devDateStr = null,
  isLeavesLoaded = false,
  loadLeaves,
  onOpenLeaveBooking
}) {
  const [wfhModalOpen, setWfhModalOpen] = useState(false);
  const [wfhTargetDate, setWfhTargetDate] = useState(null);
  const [pendingNotifAction, setPendingNotifAction] = useState(null);
  const [missingAttendanceDays, setMissingAttendanceDays] = useState([]);
  const [hasPromptedWfh, setHasPromptedWfh] = useState(false);
  const [wfhPromptHour, setWfhPromptHour] = useState(() => localStorage.getItem('wfh_prompt_hour') || '12');
  const [attendanceCatchupMode, setAttendanceCatchupMode] = useState(() => localStorage.getItem('attendance_catchup_mode') || 'multi_day');
  const hasCheckedSessionPromptRef = useRef(false);

  const getTodayStr = () => {
    if (import.meta.env.DEV && devDateStr) return devDateStr;
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  const checkAndTriggerAttendancePrompt = (allowAutoOpen = false) => {
    const todayStr = getTodayStr();
    if (isHoliday(todayStr, holidays) || isWeekend(todayStr)) return;

    const missingDays = getMissingAttendanceDays({
      todayDate: todayStr,
      bookedDates,
      holidays,
      promptHour: wfhPromptHour,
      devDateOverride: devDateStr,
      mode: attendanceCatchupMode
    });
    setMissingAttendanceDays(missingDays);

    const hasLogToday = (bookedDates || []).some(b => b && b.date === todayStr) || Boolean(localStorage.getItem(`attendance_logged_${todayStr}`));

    const now = new Date();
    const currentHour = now.getHours();
    const targetHour = parseInt(wfhPromptHour, 10) || 12;

    // Daily Check-in Prompt (only auto-open on initial session load / refresh, never mid-session when deleting leaves)
    if (allowAutoOpen && !hasLogToday && currentHour >= targetHour && !hasPromptedWfh) {
      if (attendanceCatchupMode === 'multi_day' && missingDays.length > 0) {
        setMissingAttendanceDays(missingDays);
        setWfhTargetDate(missingDays[0]);
      } else {
        setMissingAttendanceDays([todayStr]);
        setWfhTargetDate(todayStr);
      }
      setWfhModalOpen(true);
      setHasPromptedWfh(true);
    }

    // Staggered Notifications
    if (currentHour >= targetHour && !hasLogToday) {
      const todayPromptKey = `notif_daily_prompt_${todayStr}`;
      if (localStorage.getItem(todayPromptKey) !== 'true') {
        showAttendanceLiveActivity({ dateStr: todayStr, userId: currentUser?.id });
        localStorage.setItem(todayPromptKey, 'true');
      }
    }

    // Follow-up Reminder Notification: A few hours (3 hours) after user's preferred time if still unlogged
    const followUpHour = Math.min(19, targetHour + 3);
    if (currentHour >= followUpHour && !hasLogToday) {
      const followUpPromptKey = `notif_followup_reminder_${todayStr}`;
      if (localStorage.getItem(followUpPromptKey) !== 'true') {
        showAttendanceReminderNotification({ dateStr: todayStr, userId: currentUser?.id });
        localStorage.setItem(followUpPromptKey, 'true');

        // Also prompt the attendance modal only if this is the initial session check
        if (allowAutoOpen && !wfhModalOpen) {
          setWfhTargetDate(todayStr);
          setWfhModalOpen(true);
        }
      }
    }

    // Multi-day Catch-up Notification
    const unloggedPastDays = missingDays.filter(d => d !== todayStr);
    if (unloggedPastDays.length > 0 && (currentHour >= 17 || (currentHour >= 9 && currentHour < 12))) {
      const catchupPromptKey = `notif_catchup_${todayStr}_count_${unloggedPastDays.length}`;
      if (localStorage.getItem(catchupPromptKey) !== 'true') {
        showAttendanceCatchupNotification({
          count: unloggedPastDays.length,
          unloggedDates: unloggedPastDays,
          userId: currentUser?.id
        });
        localStorage.setItem(catchupPromptKey, 'true');
      }
    }

    // Upcoming Leave Eve Reminder
    if (currentHour >= 17) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
      
      const tomorrowPlan = (leavePlans || []).find(p => p.start_date === tomorrowStr || p.startDate === tomorrowStr);
      if (tomorrowPlan && localStorage.getItem(`notif_plan_eve_${tomorrowPlan.id}`) !== 'true') {
        showUpcomingLeaveNotification({
          planName: tomorrowPlan.name,
          startDate: tomorrowStr,
          daysCount: (bookedDates || []).filter(b => b.plan_id === tomorrowPlan.id).length || 1
        });
        localStorage.setItem(`notif_plan_eve_${tomorrowPlan.id}`, 'true');
      }

      // Public Holiday Eve Notice
      const tomorrowHoliday = (holidays || []).find(h => h.date === tomorrowStr);
      if (tomorrowHoliday && localStorage.getItem(`notif_holiday_eve_${tomorrowStr}`) !== 'true') {
        showHolidayNotification({
          holidayName: tomorrowHoliday.name,
          dateStr: tomorrowStr,
          isLongWeekend: Boolean(tomorrow.getDay() === 1 || tomorrow.getDay() === 5)
        });
        localStorage.setItem(`notif_holiday_eve_${tomorrowStr}`, 'true');
      }
    }
  };

  // Keep missingAttendanceDays strictly synced with registered leaves
  useEffect(() => {
    if (!isLeavesLoaded) return;
    const todayStr = getTodayStr();
    const missing = getMissingAttendanceDays({
      todayDate: todayStr,
      bookedDates,
      holidays,
      promptHour: wfhPromptHour,
      devDateOverride: devDateStr,
      mode: attendanceCatchupMode
    });
    setMissingAttendanceDays(missing);
    if (missing.length === 0 && wfhModalOpen && !pendingNotifAction) {
      setWfhModalOpen(false);
    }
  }, [isLeavesLoaded, bookedDates, holidays, wfhPromptHour, devDateStr, attendanceCatchupMode, wfhModalOpen, pendingNotifAction]);

  // Sync listener and interval checks
  useEffect(() => {
    if (!isLeavesLoaded) return;

    const isInitialSessionCheck = !hasCheckedSessionPromptRef.current;
    if (isInitialSessionCheck) {
      hasCheckedSessionPromptRef.current = true;
    }
    checkAndTriggerAttendancePrompt(isInitialSessionCheck);

    const handleSyncAndCheck = async () => {
      // Drain any offline/background attendance logged from notifications
      try {
        const pending = await getPendingAttendance();
        if (pending && pending.length > 0) {
          for (const item of pending) {
            await handleWfhStatusSelect(item.statusType, item.date);
            await clearPendingAttendance(item.date);
          }
        }
      } catch (err) {
        console.warn('[useAttendanceManager] Pending attendance sync error:', err);
      }

      if (currentUser?.id || isDemoMode) {
        if (loadLeaves) await loadLeaves(currentUser);
      }
      checkAndTriggerAttendancePrompt(false);
    };

    const intervalId = setInterval(handleSyncAndCheck, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleSyncAndCheck();
      }
    };

    window.addEventListener('focus', handleSyncAndCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleSyncAndCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isLeavesLoaded, bookedDates, hasPromptedWfh, devDateStr, wfhPromptHour, attendanceCatchupMode, currentUser]);

  // Passive Web Push Registration: If notifications were already granted by user, ensure device endpoint is synced to Supabase
  useEffect(() => {
    if (isNotificationGranted() && isPushSupported()) {
      subscribeUserToPush(currentUser?.id).catch((err) => {
        console.warn('[useAttendanceManager] Passive push subscription sync error:', err);
      });
    }
  }, [currentUser?.id]);

  const handleWfhStatusSelect = async (statusType, targetDateStr = null) => {
    const targetDate = targetDateStr || getTodayStr();
    const isLop = statusType === 'lop';
    const isWfh = statusType === 'wfh';
    const isOffice = statusType === 'office';
    const activeCfg = isLop ? LOP_CONFIG : (Array.isArray(leaveConfigs) ? leaveConfigs.find(c => c.id === statusType) : null);

    // Guard: Prevent logging regular leave if quota is exhausted
    if (!isLop && !isWfh && !isOffice) {
      const curRemaining = leaves && leaves[statusType] 
        ? Math.max(0, (leaves[statusType].total ?? activeCfg?.quota ?? 0) - (leaves[statusType].used ?? 0))
        : 1;
      if (curRemaining < 1) {
        console.warn(`Cannot log ${statusType}: quota exhausted.`);
        return;
      }
    }

    // Optimistically update missing attendance days immediately
    setMissingAttendanceDays(prev => prev.filter(d => d !== targetDate));

    // Mark today as logged in localStorage to prevent notification re-prompting
    localStorage.setItem(`notif_daily_prompt_${targetDate}`, 'true');
    localStorage.setItem(`notif_followup_reminder_${targetDate}`, 'true');
    localStorage.setItem(`attendance_logged_${targetDate}`, statusType);

    const note = isWfh ? 'Work From Home' : (isOffice ? 'In-Office' : (isLop ? 'Unpaid Leave (LOP)' : (activeCfg?.name || leaveNames[statusType] || statusType.toUpperCase())));
    const addResult = await addLeave(targetDate, statusType, note, null, 1, currentUser?.id);
    if (addResult && addResult.success === false) {
      console.error('[useAttendanceManager] Failed to persist attendance:', addResult.error);
      localStorage.removeItem(`attendance_logged_${targetDate}`);
      if (loadLeaves) await loadLeaves(currentUser);
      return addResult;
    }
    if (loadLeaves) await loadLeaves(currentUser);

    // Check WFH Quota Threshold
    if (isWfh) {
      const curMonthKey = targetDate.substring(0, 7);
      const curWfhCount = (bookedDates || []).filter(b => b.type === 'wfh' && b.date?.startsWith(curMonthKey)).length + 1;
      const quota = parseInt(localStorage.getItem('quota_wfh') || '10', 10);
      if (curWfhCount >= quota - 1 && localStorage.getItem(`wfh_alert_${curMonthKey}_${curWfhCount}`) !== 'true') {
        showQuotaAlertNotification({
          type: 'wfh',
          used: curWfhCount,
          total: quota,
          remaining: Math.max(0, quota - curWfhCount)
        });
        localStorage.setItem(`wfh_alert_${curMonthKey}_${curWfhCount}`, 'true');
      }
    }

    setMissingAttendanceDays(prev => {
      const updated = prev.filter(d => d !== targetDate);
      if (updated.length === 0) {
        setHasPromptedWfh(true);
        setWfhModalOpen(false);
      }
      return updated;
    });

    try {
      const bc = new BroadcastChannel('leave-vault-sync');
      bc.postMessage({ type: 'LEAVES_UPDATED', todayStr: targetDate, statusType });
      bc.close();
    } catch (e) {}
  };

  const handleBatchWfhStatusSelect = async (statusType, targetDates = []) => {
    if (!Array.isArray(targetDates) || targetDates.length === 0) return;
    const isLop = statusType === 'lop';
    const isWfh = statusType === 'wfh';
    const isOffice = statusType === 'office';
    const activeCfg = isLop ? LOP_CONFIG : (Array.isArray(leaveConfigs) ? leaveConfigs.find(c => c.id === statusType) : null);
    // Optimistically update missing attendance days immediately
    setMissingAttendanceDays(prev => prev.filter(d => !targetDates.includes(d)));

    targetDates.forEach(d => {
      localStorage.setItem(`notif_daily_prompt_${d}`, 'true');
      localStorage.setItem(`notif_followup_reminder_${d}`, 'true');
      localStorage.setItem(`attendance_logged_${d}`, statusType);
    });

    const note = isWfh ? 'Work From Home' : (isOffice ? 'In-Office' : (isLop ? 'Unpaid Leave (LOP)' : (activeCfg?.name || leaveNames[statusType] || statusType.toUpperCase())));

    for (const d of targetDates) {
      await addLeave(d, statusType, note, null, 1, currentUser?.id);
    }
    if (loadLeaves) await loadLeaves();
    setMissingAttendanceDays(prev => prev.filter(d => !targetDates.includes(d)));
    setHasPromptedWfh(true);
    setWfhModalOpen(false);

    try {
      const bc = new BroadcastChannel('leave-vault-sync');
      bc.postMessage({ type: 'LEAVES_UPDATED', batch: true, statusType });
      bc.close();
    } catch (e) {}
  };

  const handleWfhMarkLeave = (targetDateStr = null) => {
    const targetDate = targetDateStr || getTodayStr();
    setWfhModalOpen(false);
    if (onOpenLeaveBooking) {
      onOpenLeaveBooking(targetDate);
    }
  };

  return {
    wfhModalOpen,
    setWfhModalOpen,
    wfhTargetDate,
    setWfhTargetDate,
    pendingNotifAction,
    setPendingNotifAction,
    missingAttendanceDays,
    setMissingAttendanceDays,
    hasPromptedWfh,
    setHasPromptedWfh,
    wfhPromptHour,
    setWfhPromptHour,
    attendanceCatchupMode,
    setAttendanceCatchupMode,
    handleWfhStatusSelect,
    handleBatchWfhStatusSelect,
    handleWfhMarkLeave,
    checkAndTriggerAttendancePrompt
  };
}
