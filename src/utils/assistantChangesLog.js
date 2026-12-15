const STORAGE_KEY = 'assistant_changes_history';
const MAX_ENTRIES = 40;

/**
 * Reads the persisted commit-style assistant changes log.
 */
export function getAssistantChangesLog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Appends a commit-style entry whenever an assistant action is applied.
 */
export function recordAssistantChange({ action, details }) {
  try {
    const dates = Array.isArray(details?.dates) && details.dates.length > 0
      ? details.dates
      : (details?.startDate ? [details.startDate] : []);
    const start = details?.startDate || dates[0] || '';
    const end = details?.endDate || dates[dates.length - 1] || start;
    const count = details?.leaveDaysCost || dates.length || 1;
    const leaveType = (details?.leaveType || (action === 'log_wfh' ? 'wfh' : 'pl')).toLowerCase();

    const kind = (action === 'cancel_leave' || action === 'delete_leave')
      ? 'reverted'
      : action === 'log_wfh'
        ? 'wfh'
        : action === 'stage_plan'
          ? 'planned'
          : 'booked';

    const entry = {
      id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      kind,
      action,
      title: details?.planName || (
        kind === 'reverted' ? 'Cancelled Leave'
        : kind === 'wfh' ? 'Work From Home'
        : `${leaveType.toUpperCase()} Leave`
      ),
      leaveType,
      startDate: start,
      endDate: end,
      count
    };

    const existing = getAssistantChangesLog();
    const next = [entry, ...existing].slice(0, MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return getAssistantChangesLog();
  }
}

export function clearAssistantChangesLog() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  return [];
}
