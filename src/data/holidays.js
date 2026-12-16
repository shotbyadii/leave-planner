import { supabase } from '../lib/supabase';

export const defaultPublicHolidays2026 = [
  { id: 'def-1', date: '2026-01-01', name: 'New Year', type: 'public' },
  { id: 'def-2', date: '2026-01-14', name: 'Makara Sankranti', type: 'public' },
  { id: 'def-3', date: '2026-01-26', name: 'Republic Day', type: 'public' },
  { id: 'def-4', date: '2026-03-19', name: 'Chandramana Ugadi/Gudipadwa', type: 'public' },
  { id: 'def-5', date: '2026-05-01', name: 'May Day', type: 'public' },
  { id: 'def-6', date: '2026-05-28', name: 'Bakrid', type: 'public' },
  { id: 'def-7', date: '2026-09-14', name: 'Ganesh Chaturthi', type: 'public' },
  { id: 'def-8', date: '2026-10-02', name: 'Gandhi Jayanthi', type: 'public' },
  { id: 'def-9', date: '2026-10-19', name: 'Ayudha Pooja/Mahanavami', type: 'public' },
  { id: 'def-10', date: '2026-11-09', name: 'Deepavali/ Diwali Padwa/Vikram', type: 'public' },
  { id: 'def-11', date: '2026-12-25', name: 'Christmas', type: 'public' }
];

export const defaultPublicHolidays2027 = [
  { id: 'def-27-1', date: '2027-01-01', name: 'New Year', type: 'public' },
  { id: 'def-27-2', date: '2027-01-15', name: 'Makara Sankranti / Pongal', type: 'public' },
  { id: 'def-27-3', date: '2027-01-26', name: 'Republic Day', type: 'public' },
  { id: 'def-27-4', date: '2027-03-26', name: 'Good Friday', type: 'public' },
  { id: 'def-27-5', date: '2027-04-07', name: 'Ugadi / Gudi Padwa', type: 'public' },
  { id: 'def-27-6', date: '2027-05-01', name: 'May Day', type: 'public' },
  { id: 'def-27-7', date: '2027-08-15', name: 'Independence Day', type: 'public' },
  { id: 'def-27-8', date: '2027-09-04', name: 'Ganesh Chaturthi', type: 'public' },
  { id: 'def-27-9', date: '2027-10-02', name: 'Gandhi Jayanthi', type: 'public' },
  { id: 'def-27-10', date: '2027-10-10', name: 'Dussehra / Vijayadashami', type: 'public' },
  { id: 'def-27-11', date: '2027-10-29', name: 'Deepavali / Diwali', type: 'public' },
  { id: 'def-27-12', date: '2027-12-25', name: 'Christmas', type: 'public' }
];

export const defaultPublicHolidays = [
  ...defaultPublicHolidays2026,
  ...defaultPublicHolidays2027
];

export const STORAGE_KEY_HOLIDAYS = 'company_public_holidays';

/**
 * Deduplicates a list of holidays strictly by date (ISO YYYY-MM-DD),
 * ensuring zero duplicate dates ever exist.
 */
export const deduplicateHolidays = (list = []) => {
  if (!Array.isArray(list)) return [];
  const map = new Map();
  
  list.forEach(h => {
    if (!h || typeof h !== 'object' || !h.date) return;
    const cleanDate = String(h.date).trim();
    if (!cleanDate.match(/^\d{4}-\d{2}-\d{2}$/)) return;
    
    // If not seen or if the new one has a more descriptive name, keep it
    if (!map.has(cleanDate)) {
      map.set(cleanDate, {
        id: h.id || `hol-${cleanDate}`,
        date: cleanDate,
        name: String(h.name || 'Public Holiday').trim(),
        type: h.type || 'public'
      });
    } else {
      const existing = map.get(cleanDate);
      if (h.name && h.name.trim().length > (existing.name || '').length) {
        map.set(cleanDate, {
          ...existing,
          name: h.name.trim()
        });
      }
    }
  });

  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
};

export const getStoredHolidays = () => {
  if (typeof window === 'undefined') return defaultPublicHolidays;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOLIDAYS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const deduped = deduplicateHolidays(parsed);
        let merged = deduped;
        const has2026 = merged.some(h => h.date?.startsWith('2026-'));
        const has2027 = merged.some(h => h.date?.startsWith('2027-'));
        if (!has2026) {
          merged = deduplicateHolidays([...defaultPublicHolidays2026, ...merged]);
        }
        if (!has2027) {
          merged = deduplicateHolidays([...merged, ...defaultPublicHolidays2027]);
        }
        return merged;
      }
    }
  } catch (err) {
    console.error('Failed to load stored holidays:', err);
  }
  return defaultPublicHolidays;
};

/**
 * Save holidays locally and sync to Supabase `company_holidays` table (scoped by user_id and year).
 */
export const saveStoredHolidays = async (holidays, targetYear = null) => {
  if (typeof window === 'undefined') return;
  const deduped = deduplicateHolidays(holidays);

  // 1. Save to local storage & dispatch event immediately for UI reactivity
  try {
    localStorage.setItem(STORAGE_KEY_HOLIDAYS, JSON.stringify(deduped));
    window.dispatchEvent(new CustomEvent('company_holidays_updated', { detail: deduped }));
  } catch (err) {
    console.error('Failed to save holidays to localStorage:', err);
  }

  // 2. Sync to Supabase in background (explicitly scoped to authenticated user_id & year)
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id || null;
    if (!userId) return;

    const scopedList = targetYear
      ? deduped.filter(h => typeof h.date === 'string' && h.date.startsWith(`${targetYear}-`))
      : deduped;

    let deleteQuery = supabase
      .from('company_holidays')
      .delete()
      .eq('user_id', userId);

    if (targetYear) {
      deleteQuery = deleteQuery.eq('year', Number(targetYear));
    }

    const { error: deleteError } = await deleteQuery;
    if (deleteError) {
      console.warn('Supabase holiday delete warning:', deleteError);
    }

    if (scopedList.length > 0) {
      const rowsToInsert = scopedList.map(h => {
        const rowYear = Number(String(h.date || '').slice(0, 4)) || new Date().getFullYear();
        const baseId = h.id || `custom-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
        const scopedId = String(baseId).startsWith(`${userId}-`) ? baseId : `${userId}-${rowYear}-${baseId}`;
        return {
          id: scopedId,
          user_id: userId,
          year: rowYear,
          date: h.date,
          name: h.name,
          type: h.type || 'public'
        };
      });

      const { error: insertError } = await supabase
        .from('company_holidays')
        .upsert(rowsToInsert, { onConflict: 'id' });

      if (insertError) {
        console.warn('Supabase holiday insert warning:', insertError);
      }
    }
  } catch (err) {
    console.error('Supabase holiday sync error:', err);
  }
};

/**
 * Load year-specific holidays from Supabase into localStorage on app startup
 */
export const loadHolidaysFromSupabase = async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id || null;
    if (!userId) return getStoredHolidays();

    const { data, error } = await supabase
      .from('company_holidays')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: true });

    if (error) {
      console.warn('Could not fetch company_holidays from Supabase:', error);
      return getStoredHolidays();
    }

    if (data && data.length > 0) {
      const formatted = deduplicateHolidays(data.map(h => ({
        id: h.id,
        year: h.year || (h.date ? Number(String(h.date).slice(0, 4)) : new Date().getFullYear()),
        date: h.date,
        name: h.name,
        type: h.type || 'public'
      })));

      // Merge with defaults for any year not yet customized in DB (e.g. 2027)
      const has2027 = formatted.some(h => h.date?.startsWith('2027-'));
      const merged = has2027 ? formatted : deduplicateHolidays([...formatted, ...defaultPublicHolidays2027]);

      localStorage.setItem(STORAGE_KEY_HOLIDAYS, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('company_holidays_updated', { detail: merged }));
      return merged;
    }
  } catch (err) {
    console.error('Error fetching company_holidays from Supabase:', err);
  }
  return getStoredHolidays();
};

export const publicHolidays = getStoredHolidays();

export const isHoliday = (dateString, customList = null) => {
  const list = customList || getStoredHolidays();
  return list.find(h => h.date === dateString);
};

export const isWeekend = (dateString) => {
  if (typeof dateString === 'string' && dateString.includes('-')) {
    const [y, m, d] = dateString.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const day = date.getDay();
    return day === 0 || day === 6;
  }
  const date = new Date(dateString);
  const day = date.getDay();
  return day === 0 || day === 6; // 0 is Sunday, 6 is Saturday
};
