import { supabase } from '../lib/supabase';
import {
  fetchDemoLeaves,
  addDemoLeave,
  removeDemoLeave,
  resetDemoLeaves,
  fetchDemoPlans,
  createDemoPlan,
  updateDemoPlan,
  deleteDemoPlan
} from './demoService';

// Helper to prevent crashes if user hasn't added real keys yet
const _url = import.meta.env.VITE_SUPABASE_URL || '';
const _key = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const isConfigured = _url !== '' && _url !== 'https://placeholder.supabase.co'
                  && _key !== '' && _key !== 'placeholder-key';

export const isDemoModeActive = () => {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = new URLSearchParams(window.location.search);
  return (
    path.startsWith('/demo') ||
    hash.startsWith('#/demo') ||
    hash.startsWith('#demo') ||
    search.get('mode') === 'demo' ||
    search.get('demo') === 'true' ||
    search.has('demo') ||
    sessionStorage.getItem('is_demo_mode') === 'true'
  );
};


// ─── Local Cache Helpers (Instant Hydration on Load) ───────

const getLeavesCacheKey = (userId) => `cached_booked_leaves_${userId || 'anon'}`;
const getPlansCacheKey = (userId) => `cached_leave_plans_${userId || 'anon'}`;

export const getCachedBookedLeaves = (userId = null) => {
  if (typeof window === 'undefined' || isDemoModeActive()) return null;
  try {
    const raw = localStorage.getItem(getLeavesCacheKey(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
};

const setCachedBookedLeaves = (userId, leaves) => {
  if (typeof window === 'undefined' || isDemoModeActive() || !Array.isArray(leaves)) return;
  try {
    localStorage.setItem(getLeavesCacheKey(userId), JSON.stringify(leaves));
  } catch (_) {}
};

export const getCachedLeavePlans = (userId = null) => {
  if (typeof window === 'undefined' || isDemoModeActive()) return null;
  try {
    const raw = localStorage.getItem(getPlansCacheKey(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
};

const setCachedLeavePlans = (userId, plans) => {
  if (typeof window === 'undefined' || isDemoModeActive() || !Array.isArray(plans)) return;
  try {
    localStorage.setItem(getPlansCacheKey(userId), JSON.stringify(plans));
  } catch (_) {}
};

// ─── Leave Plans ───────────────────────────────────────────

export const fetchLeavePlans = async (userId = null) => {
  if (isDemoModeActive()) {
    return await fetchDemoPlans();
  }
  if (!isConfigured) return [];
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }

  let query = supabase.from('leave_plans').select('*').order('start_date', { ascending: true });
  if (targetUserId) {
    query = query.eq('user_id', targetUserId);
  } else {
    query = query.is('user_id', null);
  }
  
  const { data, error } = await query;
  if (error) {
    console.error('Supabase fetch leave_plans error:', error);
    return null;
  }
  const mappedPlans = (data || []).map(p => {
    const rawStart = p.start_date || p.startDate;
    const rawEnd = p.end_date || p.endDate;
    const s = typeof rawStart === 'string' ? rawStart : (Array.isArray(rawStart) ? rawStart[0] : (rawStart ? String(rawStart) : ''));
    const e = typeof rawEnd === 'string' ? rawEnd : (Array.isArray(rawEnd) ? rawEnd[rawEnd.length - 1] : (rawEnd ? String(rawEnd) : s));
    return {
      ...p,
      start_date: s,
      end_date: e,
      startDate: s,
      endDate: e
    };
  });
  setCachedLeavePlans(targetUserId, mappedPlans);
  return mappedPlans;
};

export const createLeavePlan = async (name, startDate, endDate, userId = null) => {
  const rawStart = startDate;
  const rawEnd = endDate;
  const s = typeof rawStart === 'string' ? rawStart : (Array.isArray(rawStart) ? rawStart[0] : (rawStart ? String(rawStart) : ''));
  const e = typeof rawEnd === 'string' ? rawEnd : (Array.isArray(rawEnd) ? rawEnd[rawEnd.length - 1] : (rawEnd ? String(rawEnd) : s));
  if (isDemoModeActive()) {
    return await createDemoPlan(name, s, e);
  }
  if (!isConfigured) return null;
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }

  // Check if a plan with the same name & date range already exists
  try {
    let checkQuery = supabase.from('leave_plans').select('*').eq('name', name).eq('start_date', s).eq('end_date', e);
    if (targetUserId) checkQuery = checkQuery.eq('user_id', targetUserId);
    const { data: existing } = await checkQuery;
    if (existing && existing.length > 0) {
      return existing[0];
    }
  } catch (err) {
    // proceed to insert
  }

  const payload = { name, start_date: s, end_date: e };
  if (targetUserId) payload.user_id = targetUserId;

  const { data, error } = await supabase
    .from('leave_plans')
    .insert([payload])
    .select()
    .single();
  if (error) {
    console.error('Supabase create leave_plan error:', error);
    return null;
  }
  return data;
};

export const updateLeavePlan = async (planId, updates, userId = null) => {
  if (isDemoModeActive()) {
    return await updateDemoPlan(planId, updates);
  }
  if (!isConfigured) return null;
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }
  let query = supabase.from('leave_plans').update(updates).eq('id', planId);
  if (targetUserId) query = query.eq('user_id', targetUserId);

  const { data, error } = await query.select().single();
  if (error) {
    console.error('Supabase update leave_plan error:', error);
    return null;
  }
  return data;
};

export const deleteLeavePlan = async (planId, userId = null) => {
  if (isDemoModeActive()) {
    return await deleteDemoPlan(planId);
  }
  if (!isConfigured) return;
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }
  let query = supabase.from('leave_plans').delete().eq('id', planId);
  if (targetUserId) query = query.eq('user_id', targetUserId);

  const { error } = await query;
  if (error) {
    console.error('Supabase delete leave_plan error:', error);
    return { success: false, error };
  }
  return { success: true, error: null };
};

// ─── Individual Leaves ─────────────────────────────────────

export const fetchBookedLeaves = async (userId = null) => {
  if (isDemoModeActive()) {
    return await fetchDemoLeaves();
  }
  if (!isConfigured) return [];
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }

  let query = supabase.from('leaves').select('*, leave_plans(name)');
  if (targetUserId) {
    query = query.eq('user_id', targetUserId);
  } else {
    query = query.is('user_id', null);
  }

  const { data, error } = await query;
  if (error) {
    console.error('Supabase fetch error:', error);
    return null;
  }
  const mappedLeaves = data.map(row => ({
    date: row.date,
    type: row.leave_type || 'pl',
    note: row.note || '',
    plan_id: row.plan_id || null,
    plan_name: row.leave_plans?.name || null,
    duration: row.duration !== undefined ? Number(row.duration) : 1
  }));
  setCachedBookedLeaves(targetUserId, mappedLeaves);
  return mappedLeaves;
};

export const addLeave = async (dateStr, type = 'pl', note = '', planId = null, duration = 1, userId = null) => {
  if (isDemoModeActive()) {
    return await addDemoLeave(dateStr, type, note, planId, duration);
  }
  if (!isConfigured) return;
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }
  const payload = {
    date: dateStr,
    leave_type: type,
    status: 'planned',
    duration,
    note: note || null,
    plan_id: planId || null
  };
  if (targetUserId) payload.user_id = targetUserId;

  if (!targetUserId) {
    // Without user_id, leaves table has no unique constraint on (date) alone;
    // remove any existing unowned row for this date first, then insert.
    await supabase.from('leaves').delete().eq('date', dateStr).is('user_id', null);
    const { error } = await supabase.from('leaves').insert([payload]);
    if (error) {
      console.error('Supabase insert error:', error);
      return { success: false, error };
    }
    return { success: true, error: null };
  }

  const { error } = await supabase.from('leaves').upsert([payload], { onConflict: 'user_id,date' });
  if (error) {
    console.error('Supabase insert error:', error);
    return { success: false, error };
  }
  return { success: true, error: null };
};

export const removeLeave = async (dateStr, userId = null) => {
  try {
    if (typeof window !== 'undefined' && dateStr) {
      localStorage.removeItem(`attendance_logged_${dateStr}`);
    }
  } catch (e) {}

  if (isDemoModeActive()) {
    await removeDemoLeave(dateStr);
    return { success: true, error: null, deletedCount: 1 };
  }
  if (!isConfigured) return { success: false, error: new Error('Supabase not configured'), deletedCount: 0 };
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }
  let query = supabase.from('leaves').delete().eq('date', dateStr);
  if (targetUserId) {
    query = query.eq('user_id', targetUserId);
  } else {
    query = query.is('user_id', null);
  }

  const { data, error } = await query.select('id');
  if (error) {
    console.error('Supabase delete error:', error);
    return { success: false, error, deletedCount: 0 };
  }
  return { success: true, error: null, deletedCount: data?.length ?? 0 };
};

export const resetAllLeaves = async (userId = null) => {
  if (isDemoModeActive()) {
    return await resetDemoLeaves();
  }
  if (!isConfigured) return;
  let targetUserId = userId;
  if (!targetUserId) {
    const { data: { session } } = await supabase.auth.getSession();
    targetUserId = session?.user?.id || null;
  }

  if (targetUserId) {
    const { error: planError } = await supabase.from('leave_plans').delete().eq('user_id', targetUserId);
    if (planError) console.error('Supabase reset user plans error:', planError);

    const { error: leaveError } = await supabase.from('leaves').delete().eq('user_id', targetUserId);
    if (leaveError) console.error('Supabase reset user leaves error:', leaveError);
    return { success: !planError && !leaveError, error: planError || leaveError || null };
  } else {
    console.warn('Supabase reset aborted: No authenticated user_id provided.');
    return { success: false, error: new Error('No authenticated user_id provided') };
  }
};
