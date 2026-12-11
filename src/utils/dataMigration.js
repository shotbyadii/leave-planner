import { fetchBookedLeaves, fetchLeavePlans, addLeave, createLeavePlan, resetAllLeaves } from '../services/leaveService';

/**
 * Export all user leaves (PL, EL, RH, WFH, Office), plans, and settings into a JSON backup file.
 */
export const exportUserDataToJson = async (leavesQuota = { pl: 15, el: 10, rh: 1 }, userId = null) => {
  try {
    const bookedLeaves = await fetchBookedLeaves(userId);
    const leavePlans = await fetchLeavePlans(userId);

    const backupData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      quotaSettings: {
        pl: leavesQuota?.pl?.total || 15,
        el: leavesQuota?.el?.total || 10,
        rh: leavesQuota?.rh?.total || 1
      },
      leaves: (bookedLeaves || []).map(b => ({
        date: b.date,
        type: b.type,
        note: b.note || '',
        status: b.status || 'planned',
        duration: b.duration || 1,
        plan_id: b.plan_id || null
      })),
      plans: (leavePlans || []).map(p => ({
        id: p.id,
        name: p.name,
        startDate: p.start_date || p.startDate,
        endDate: p.end_date || p.endDate,
        status: p.status || 'planned'
      }))
    };

    const jsonString = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const todayStr = new Date().toISOString().split('T')[0];
    const link = document.createElement('a');
    link.href = url;
    link.download = `leave_planner_backup_${todayStr}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { success: true, count: backupData.leaves.length };
  } catch (err) {
    console.error('Failed to export data:', err);
    return { success: false, error: err.message };
  }
};

/**
 * Import user leaves (including WFH/Office) and plans from a JSON backup file directly into Supabase.
 * Deletes existing plans and leaves for the target profile first to prevent duplicate plans.
 */
export const importUserDataFromJson = async (jsonFile, userId = null) => {
  return new Promise((resolve) => {
    if (!jsonFile || jsonFile.size > 5 * 1024 * 1024) {
      resolve({ success: false, error: 'Backup file exceeds the 5 MB safety limit.' });
      return;
    }

    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const content = e.target.result;
        const backupData = JSON.parse(content);

        if (!backupData || typeof backupData !== 'object' || !Array.isArray(backupData.leaves)) {
          throw new Error('Invalid backup file format: missing "leaves" array.');
        }

        const datePattern = /^\d{4}-\d{2}-\d{2}$/;
        const typePattern = /^[a-z0-9_-]{1,32}$/i;

        // Validate and sanitize records BEFORE wiping existing data
        const sanitizedPlans = Array.isArray(backupData.plans)
          ? backupData.plans
              .filter(p => p && typeof p === 'object' && datePattern.test(String(p.startDate || '')) && datePattern.test(String(p.endDate || '')))
              .slice(0, 500)
              .map(p => ({
                id: typeof p.id === 'string' && p.id !== '__proto__' && p.id !== 'constructor' ? p.id : null,
                name: String(p.name || 'Untitled Plan').slice(0, 120),
                startDate: String(p.startDate),
                endDate: String(p.endDate)
              }))
          : [];

        const sanitizedLeaves = backupData.leaves
          .filter(l => l && typeof l === 'object' && datePattern.test(String(l.date || '')) && typePattern.test(String(l.type || '')))
          .slice(0, 5000)
          .map(l => ({
            date: String(l.date),
            type: String(l.type).toLowerCase(),
            note: String(l.note || '').slice(0, 300),
            plan_id: typeof l.plan_id === 'string' && l.plan_id !== '__proto__' && l.plan_id !== 'constructor' ? l.plan_id : null,
            duration: Number(l.duration) === 0.5 ? 0.5 : 1
          }));

        // Clean slate: Delete existing leave plans and leaves for this user profile to prevent duplicates
        await resetAllLeaves(userId);

        let importedLeavesCount = 0;
        let importedPlansCount = 0;

        // Import plans first if available (scoped to userId) using null-prototype map
        const planIdMap = Object.create(null);
        for (const plan of sanitizedPlans) {
          const created = await createLeavePlan(plan.name, plan.startDate, plan.endDate, userId);
          if (created && created.id) {
            if (plan.id) planIdMap[plan.id] = created.id;
            importedPlansCount++;
          }
        }

        // Import leaves (including WFH and Office records, scoped to userId)
        for (const leaveItem of sanitizedLeaves) {
          const mappedPlanId = leaveItem.plan_id ? (planIdMap[leaveItem.plan_id] || null) : null;
          await addLeave(leaveItem.date, leaveItem.type, leaveItem.note, mappedPlanId, leaveItem.duration, userId);
          importedLeavesCount++;
        }

        resolve({
          success: true,
          leavesCount: importedLeavesCount,
          plansCount: importedPlansCount,
          quotaSettings: backupData.quotaSettings || null
        });
      } catch (err) {
        console.error('Import failed:', err);
        resolve({
          success: false,
          error: err.message || 'Unknown error occurred while parsing JSON backup.'
        });
      }
    };

    reader.onerror = () => {
      resolve({
        success: false,
        error: 'Failed to read backup file.'
      });
    };

    reader.readAsText(jsonFile);
  });
};

/**
 * Export leave records to a formatted CSV file.
 */
export const exportUserDataToCsv = async (userId = null) => {
  try {
    const bookedLeaves = await fetchBookedLeaves(userId);
    
    if (!bookedLeaves || bookedLeaves.length === 0) {
      return { success: false, error: 'No leave records found to export.' };
    }

    const headers = ['Date', 'Leave Type', 'Duration', 'Plan Name', 'Note'];
    const rows = bookedLeaves.map(b => [
      b.date,
      (b.type || 'PL').toUpperCase(),
      b.duration || 1,
      `"${(b.plan_name || '').replace(/"/g, '""')}"`,
      `"${(b.note || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const todayStr = new Date().toISOString().split('T')[0];
    const link = document.createElement('a');
    link.href = url;
    link.download = `leave_records_${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { success: true, count: bookedLeaves.length };
  } catch (err) {
    console.error('Failed to export CSV:', err);
    return { success: false, error: err.message };
  }
};
