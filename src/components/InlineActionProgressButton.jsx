import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { getShortform } from '../utils/colorUtils';
import { hapticTickerStep, hapticSuccess } from '../utils/haptics';

const BAR_THEMES = {
  blue: {
    shell: 'bg-blue-500/12 border-blue-500/35 text-blue-600 dark:text-blue-300',
    fill: 'bg-blue-500/30 dark:bg-blue-500/35',
    dot: 'bg-blue-500'
  },
  orange: {
    shell: 'bg-orange-500/12 border-orange-500/35 text-orange-600 dark:text-orange-300',
    fill: 'bg-orange-500/30 dark:bg-orange-500/35',
    dot: 'bg-orange-500'
  },
  green: {
    shell: 'bg-emerald-500/12 border-emerald-500/35 text-emerald-600 dark:text-emerald-300',
    fill: 'bg-emerald-500/30 dark:bg-emerald-500/35',
    dot: 'bg-emerald-500'
  },
  cyan: {
    shell: 'bg-cyan-500/12 border-cyan-500/35 text-cyan-600 dark:text-cyan-300',
    fill: 'bg-cyan-500/30 dark:bg-cyan-500/35',
    dot: 'bg-cyan-400'
  },
  pink: {
    shell: 'bg-pink-500/12 border-pink-500/35 text-pink-600 dark:text-pink-300',
    fill: 'bg-pink-500/30 dark:bg-pink-500/35',
    dot: 'bg-pink-500'
  },
  purple: {
    shell: 'bg-purple-500/12 border-purple-500/35 text-purple-600 dark:text-purple-300',
    fill: 'bg-purple-500/30 dark:bg-purple-500/35',
    dot: 'bg-purple-500'
  },
  zinc: {
    shell: 'bg-zinc-500/15 border-zinc-500/35 text-zinc-700 dark:text-zinc-200',
    fill: 'bg-zinc-500/30 dark:bg-zinc-400/30',
    dot: 'bg-zinc-400'
  }
};

/**
 * Seamless inline button-sized progress bar for AI chat action cards.
 * Animates horizontally from initialPct -> targetPct in the leave type's color,
 * then fires onComplete so the button morphs directly into the Logged state.
 */
export default function InlineActionProgressButton({
  initialValue = 10,
  targetValue = 9,
  totalQuota = 10,
  leaveType = 'pl',
  leaveLabel = '',
  leaveColor = 'blue',
  actionType = 'leave',
  onComplete,
  durationMs = 1550
}) {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const completedRef = useRef(false);

  const safeTotal = Math.max(1, Number(totalQuota) || 1);
  const safeInit = Math.max(0, Number(initialValue) || 0);
  const safeTarget = Math.max(0, Number(targetValue) || 0);

  const initialPct = Math.min(100, Math.max(0, (safeInit / safeTotal) * 100));
  const targetPct = Math.min(100, Math.max(0, (safeTarget / safeTotal) * 100));

  const theme = BAR_THEMES[leaveColor] || BAR_THEMES.blue;
  const code = getShortform(leaveLabel || leaveType, leaveType.toUpperCase());
  const isRestore = actionType === 'restore' || safeTarget > safeInit;

  useEffect(() => {
    completedRef.current = false;
    hapticTickerStep(safeInit, safeTotal);

    const midTimer = setTimeout(() => {
      hapticSuccess();
    }, Math.round(durationMs * 0.7));

    const doneTimer = setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (onCompleteRef.current) onCompleteRef.current();
    }, durationMs);

    return () => {
      clearTimeout(midTimer);
      clearTimeout(doneTimer);
    };
  }, [durationMs]);

  const fmt = (v) => (Number.isInteger(v) ? v : Number(v.toFixed(1)));

  return (
    <motion.div
      initial={{ opacity: 0.7, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0.7, scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.32, 0.72, 0, 1] }}
      className={`relative flex-1 h-[34px] rounded-xl border overflow-hidden flex items-center justify-between px-3 select-none ${theme.shell}`}
    >
      {/* Horizontal animated fill bar */}
      <motion.div
        initial={{ width: `${initialPct}%` }}
        animate={{ width: `${targetPct}%` }}
        transition={{ delay: 0.18, duration: 0.95, ease: [0.32, 0.72, 0, 1] }}
        className={`absolute inset-y-0 left-0 ${theme.fill}`}
      />

      <div className="relative z-10 flex items-center gap-1.5 text-[11px] font-mono font-black tracking-tight">
        <span className={`w-1.5 h-1.5 rounded-full ${theme.dot}`} />
        <span>{code}</span>
        <span className="opacity-70 font-semibold">
          {isRestore ? 'Restoring' : 'Updating'}
        </span>
      </div>

      <div className="relative z-10 text-[11px] font-mono font-black tracking-tight">
        {fmt(safeInit)} &rarr; {fmt(safeTarget)} left
      </div>
    </motion.div>
  );
}
