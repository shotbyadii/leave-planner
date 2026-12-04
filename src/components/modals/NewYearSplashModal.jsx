import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, animate } from 'framer-motion';
import {
  Sparkles, CalendarDays, Plane, Home, ArrowRight, History, X,
  CheckCircle2, ChevronLeft, ChevronRight, Zap, Award, Flame, Compass
} from 'lucide-react';
import HalftoneDotsBackground from '../HalftoneDotsBackground';
import { getStoredHolidays, isWeekend } from '../../data/holidays';
import {
  hapticSwipeCard,
  hapticSelectionTick,
  hapticSuccess,
  hapticYes,
  hapticNo,
  hapticMedium
} from '../../utils/haptics';

const TOTAL_SLIDES = 5;

const slideVariants = {
  enter: (dir) => ({
    x: dir > 0 ? 56 : -56,
    opacity: 0,
    scale: 0.97
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.3,
      ease: [0.32, 0.72, 0, 1],
      staggerChildren: 0.06,
      delayChildren: 0.04
    }
  },
  exit: (dir) => ({
    x: dir > 0 ? -56 : 56,
    opacity: 0,
    scale: 0.97,
    transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] }
  })
};

const itemVariants = {
  enter: { opacity: 0, y: 14, scale: 0.98 },
  center: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 260, damping: 22 }
  },
  exit: { opacity: 0, y: -8, transition: { duration: 0.14 } }
};

function AnimatedNumber({ value, decimals = 0, suffix = '', duration = 0.75 }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number(value) || 0;
    const controls = animate(0, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v)
    });
    return () => controls.stop();
  }, [value, duration]);

  const formatted = decimals > 0
    ? display.toFixed(decimals)
    : Math.round(display).toString();

  return <>{formatted}{suffix}</>;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const WEEKDAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

export default function NewYearSplashModal({
  isOpen,
  onClose,
  targetYear = 2027,
  userName = '',
  bookedDates = [],
  leavePlans = [],
  totalAnnualBankRemaining = 26,
  onStartPlanning,
  onUpdateHolidays,
  onViewArchive
}) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState(1);

  const prevYear = targetYear - 1;
  const firstName = userName && userName !== 'User' ? userName.trim().split(' ')[0] : '';

  useEffect(() => {
    if (isOpen) {
      setSlideIdx(0);
      setDirection(1);
      hapticMedium();
    }
  }, [isOpen]);

  const goNext = () => {
    if (slideIdx < TOTAL_SLIDES - 1) {
      const next = slideIdx + 1;
      setDirection(1);
      setSlideIdx(next);
      if (next === TOTAL_SLIDES - 1) {
        hapticSuccess();
      } else {
        hapticSwipeCard();
      }
    }
  };

  const goPrev = () => {
    if (slideIdx > 0) {
      setDirection(-1);
      setSlideIdx(prev => prev - 1);
      hapticSwipeCard();
    }
  };

  const goToSlide = (idx) => {
    if (idx === slideIdx || idx < 0 || idx >= TOTAL_SLIDES) return;
    setDirection(idx > slideIdx ? 1 : -1);
    setSlideIdx(idx);
    if (idx === TOTAL_SLIDES - 1) {
      hapticSuccess();
    } else {
      hapticSelectionTick();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'Escape') {
        hapticNo();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, slideIdx]);

  // Compute rich Spotify-Wrapped style insights for prevYear
  const insights = useMemo(() => {
    const prevPrefix = `${prevYear}-`;
    const prevDates = (bookedDates || []).filter(b => typeof b?.date === 'string' && b.date.startsWith(prevPrefix));
    const holidays = getStoredHolidays().filter(h => typeof h?.date === 'string' && h.date.startsWith(prevPrefix));
    const holidaySet = new Set(holidays.map(h => h.date));

    const actualLeaves = prevDates.filter(b => !['wfh', 'office'].includes(b.type));
    const leaveMap = new Map(actualLeaves.map(b => [b.date, b]));

    const leaveDays = actualLeaves.reduce((sum, b) => sum + (b.duration || 1), 0);
    const wfhDays = prevDates.filter(b => b.type === 'wfh').reduce((sum, b) => sum + (b.duration || 1), 0);
    const officeDays = prevDates.filter(b => b.type === 'office').reduce((sum, b) => sum + (b.duration || 1), 0);
    const attendanceDays = wfhDays + officeDays;
    const wfhPct = attendanceDays > 0 ? Math.round((wfhDays / attendanceDays) * 100) : 0;

    const tripsCount = (leavePlans || []).filter(p => {
      const s = String(p?.start_date || p?.startDate || '');
      return s.startsWith(prevPrefix);
    }).length;

    // Scan entire prevYear calendar to detect Bridge / Extended Weekends (3+ consecutive days off with >=1 leave day)
    let bridgeCount = 0;
    let bridgeLeaveDaysSpent = 0;
    let bridgeTotalDaysUnlocked = 0;
    let longestBreak = 0;
    let longestBreakStart = null;
    let longestBreakEnd = null;

    const start = new Date(prevYear, 0, 1);
    const end = new Date(prevYear, 11, 31);
    let currentStreak = [];

    const flushStreak = () => {
      if (currentStreak.length >= 3) {
        const leaveDaysInStreak = currentStreak.filter(d => d.isLeave);
        if (leaveDaysInStreak.length > 0) {
          bridgeCount += 1;
          bridgeLeaveDaysSpent += leaveDaysInStreak.reduce((s, d) => s + (d.duration || 1), 0);
          bridgeTotalDaysUnlocked += currentStreak.length;

          if (currentStreak.length > longestBreak) {
            longestBreak = currentStreak.length;
            longestBreakStart = currentStreak[0].dateStr;
            longestBreakEnd = currentStreak[currentStreak.length - 1].dateStr;
          }
        }
      }
      currentStreak = [];
    };

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = `${prevYear}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const booked = leaveMap.get(dateStr);
      const isOff = Boolean(booked) || isWeekend(dateStr) || holidaySet.has(dateStr);

      if (isOff) {
        currentStreak.push({
          dateStr,
          isLeave: Boolean(booked),
          duration: booked?.duration || 1
        });
      } else {
        flushStreak();
      }
    }
    flushStreak();

    const multiplier = bridgeLeaveDaysSpent > 0
      ? Number((bridgeTotalDaysUnlocked / bridgeLeaveDaysSpent).toFixed(1))
      : 0;

    // Peak leave month & favorite weekday off
    const monthCounts = new Array(12).fill(0);
    const weekdayCounts = new Array(7).fill(0);
    actualLeaves.forEach(b => {
      const parts = b.date.split('-').map(Number);
      if (parts.length === 3) {
        const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
        if (!isNaN(dObj.getTime())) {
          monthCounts[parts[1] - 1] += (b.duration || 1);
          weekdayCounts[dObj.getDay()] += (b.duration || 1);
        }
      }
    });

    let peakMonthIdx = -1;
    let peakMonthDays = 0;
    monthCounts.forEach((cnt, idx) => {
      if (cnt > peakMonthDays) {
        peakMonthDays = cnt;
        peakMonthIdx = idx;
      }
    });

    let favWeekdayIdx = -1;
    let favWeekdayDays = 0;
    weekdayCounts.forEach((cnt, idx) => {
      if (cnt > favWeekdayDays) {
        favWeekdayDays = cnt;
        favWeekdayIdx = idx;
      }
    });

    // Determine Planner Persona
    let persona = {
      title: 'The Fresh Explorer',
      badge: 'CLEAN SLATE',
      desc: `You kept ${prevYear} light and flexible. ${targetYear} is your canvas for strategic long weekends.`
    };
    if (bridgeCount >= 2 || multiplier >= 2.5) {
      persona = {
        title: 'The Bridge Architect',
        badge: 'TIME MULTIPLIER',
        desc: `You turned ${bridgeLeaveDaysSpent} leave day${bridgeLeaveDaysSpent === 1 ? '' : 's'} into ${bridgeTotalDaysUnlocked} consecutive days off by filling calendar gaps.`
      };
    } else if (longestBreak >= 6) {
      persona = {
        title: 'The Long-Haul Voyager',
        badge: 'DEEP RECHARGE',
        desc: `You prioritized real unplugging with a ${longestBreak}-day unbroken escape in ${prevYear}.`
      };
    } else if (wfhDays >= 12 && leaveDays >= 4) {
      persona = {
        title: 'The Hybrid Strategist',
        badge: 'FLEX MASTER',
        desc: `You balanced ${wfhDays} remote workdays with ${leaveDays} planned days off.`
      };
    } else if (officeDays > wfhDays && attendanceDays >= 10) {
      persona = {
        title: 'The Steady Anchor',
        badge: 'IN-OFFICE PRO',
        desc: `You showed up ${officeDays} times in-office in ${prevYear}, keeping your team rhythm strong.`
      };
    }

    const formatShortRange = (s, e) => {
      if (!s || !e) return '';
      const sObj = new Date(s);
      const eObj = new Date(e);
      if (isNaN(sObj.getTime()) || isNaN(eObj.getTime())) return '';
      return `${sObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${eObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    };

    return {
      leaveDays: Number.isInteger(leaveDays) ? leaveDays : Number(leaveDays.toFixed(1)),
      wfhDays,
      officeDays,
      attendanceDays,
      wfhPct,
      tripsCount,
      bridgeCount,
      bridgeLeaveDaysSpent,
      bridgeTotalDaysUnlocked,
      multiplier,
      longestBreak,
      longestBreakRange: formatShortRange(longestBreakStart, longestBreakEnd),
      peakMonthName: peakMonthIdx >= 0 ? MONTH_NAMES[peakMonthIdx] : 'None yet',
      peakMonthDays,
      favWeekdayName: favWeekdayIdx >= 0 ? WEEKDAY_NAMES[favWeekdayIdx] : 'Weekdays',
      favWeekdayDays,
      persona,
      totalLoggedDays: prevDates.length
    };
  }, [bookedDates, leavePlans, prevYear, targetYear]);

  const accentGlows = [
    'bg-blue-500/25 dark:bg-blue-500/20',
    'bg-amber-500/25 dark:bg-amber-500/20',
    'bg-cyan-500/25 dark:bg-cyan-500/20',
    'bg-violet-500/25 dark:bg-violet-500/20',
    'bg-emerald-500/25 dark:bg-emerald-500/20'
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[180] flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
            onClick={() => {
              hapticNo();
              onClose?.();
            }}
          />

          {/* Story Frame Card */}
          <motion.div
            layout="size"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{
              type: 'spring',
              stiffness: 280,
              damping: 26,
              layout: { duration: 0.24, ease: [0.32, 0.72, 0, 1] }
            }}
            className="relative w-full max-w-md bg-card/95 backdrop-blur-2xl rounded-[28px] border border-border/80 shadow-2xl overflow-hidden z-10 my-auto flex flex-col"
          >
            {/* Ambient Texture */}
            <div className="absolute inset-0 pointer-events-none opacity-30">
              <HalftoneDotsBackground />
            </div>

            {/* Dynamic Per-Slide Top Glow */}
            <motion.div
              animate={{ scale: [1, 1.08, 1], opacity: [0.75, 1, 0.75] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className={`absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-44 blur-3xl rounded-full pointer-events-none transition-colors duration-500 ${accentGlows[slideIdx]}`}
            />

            {/* Story Progress Bars + Header Controls */}
            <div className="relative z-20 px-5 pt-4 pb-2 flex flex-col gap-3">
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
                  const isFilled = idx < slideIdx;
                  const isActive = idx === slideIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToSlide(idx)}
                      aria-label={`Story slide ${idx + 1}`}
                      className="h-1.5 rounded-full bg-muted/80 overflow-hidden cursor-pointer active:scale-y-125 transition-transform"
                    >
                      <motion.div
                        initial={false}
                        animate={{
                          width: isFilled || isActive ? '100%' : '0%',
                          opacity: isFilled || isActive ? 1 : 0.25
                        }}
                        transition={{ duration: isActive ? 0.35 : 0.18, ease: [0.32, 0.72, 0, 1] }}
                        className={`h-full rounded-full ${isActive ? 'bg-foreground' : 'bg-foreground/60'}`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold font-mono uppercase tracking-widest text-muted-foreground">
                  {prevYear} Rewind • {slideIdx + 1}/{TOTAL_SLIDES}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    hapticNo();
                    onClose?.();
                  }}
                  aria-label="Close"
                  className="w-7 h-7 rounded-full bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Swipeable Story Body */}
            <motion.div
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_, info) => {
                if (info.offset.x < -45 || info.velocity.x < -300) {
                  goNext();
                } else if (info.offset.x > 45 || info.velocity.x > 300) {
                  goPrev();
                }
              }}
              className="relative z-10 px-6 pb-6 pt-2 min-h-[375px] flex flex-col justify-between touch-pan-y select-none"
            >
              <AnimatePresence mode="wait" custom={direction}>
                {slideIdx === 0 && (
                  <motion.div
                    key="slide-0"
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col items-center text-center my-auto py-4 gap-4"
                  >
                    <motion.div
                      variants={itemVariants}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold font-mono uppercase tracking-widest"
                    >
                      <motion.span
                        animate={{ rotate: [0, 15, -10, 0], scale: [1, 1.15, 1] }}
                        transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 }}
                      >
                        <Sparkles size={11} />
                      </motion.span>
                      New Year Rewind
                    </motion.div>

                    <motion.div variants={itemVariants} className="flex items-center justify-center gap-3 my-1">
                      <motion.span
                        initial={{ opacity: 0.9, scale: 1 }}
                        animate={{ opacity: 0.4, scale: 0.95 }}
                        transition={{ delay: 0.25, duration: 0.45 }}
                        className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-muted-foreground line-through"
                      >
                        {prevYear}
                      </motion.span>
                      <motion.span
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.2 }}
                        className="text-muted-foreground font-mono text-lg"
                      >
                        →
                      </motion.span>
                      <div className="overflow-hidden h-12 flex items-center">
                        <motion.span
                          initial={{ y: 36, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 210, damping: 18, delay: 0.16 }}
                          className="text-4xl sm:text-5xl font-black font-mono tracking-tight text-foreground"
                        >
                          {targetYear}
                        </motion.span>
                      </div>
                    </motion.div>

                    <motion.div variants={itemVariants}>
                      <h2 className="text-xl font-bold text-foreground tracking-tight">
                        {firstName ? `Happy New Year, ${firstName}` : 'Happy New Year'}
                      </h2>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 max-w-xs leading-relaxed mx-auto">
                        Before we unlock your fresh {targetYear} ledger, let&apos;s unwrap how you mastered your time in {prevYear}.
                      </p>
                    </motion.div>

                    <motion.div
                      variants={itemVariants}
                      className="mt-2 px-4 py-2.5 rounded-2xl bg-muted/40 border border-border/70 flex items-center gap-3"
                    >
                      <span className="text-lg font-black font-mono text-foreground">
                        <AnimatedNumber value={insights.totalLoggedDays} />
                      </span>
                      <span className="text-xs font-medium text-muted-foreground text-left">
                        days tracked across leaves &amp; attendance in {prevYear}
                      </span>
                    </motion.div>
                  </motion.div>
                )}

                {slideIdx === 1 && (
                  <motion.div
                    key="slide-1"
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col my-auto py-2 gap-4"
                  >
                    <motion.div
                      variants={itemVariants}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold font-mono uppercase tracking-widest w-fit"
                    >
                      <Zap size={11} /> Bridge Day Mastery
                    </motion.div>

                    <motion.div variants={itemVariants}>
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-4xl sm:text-5xl font-black font-mono tracking-tight text-foreground">
                          <AnimatedNumber value={insights.bridgeCount} />
                        </span>
                        <span className="text-sm font-bold text-muted-foreground font-mono uppercase">
                          Long Weekends Engineered
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-2 leading-relaxed">
                        {insights.bridgeCount > 0
                          ? `You bridged calendar gaps ${insights.bridgeCount} time${insights.bridgeCount === 1 ? '' : 's'}—turning ${insights.bridgeLeaveDaysSpent} leave day${insights.bridgeLeaveDaysSpent === 1 ? '' : 's'} into ${insights.bridgeTotalDaysUnlocked} consecutive days off.`
                          : `You didn't bridge any holiday gaps in ${prevYear}. In ${targetYear}, 1 strategic leave day can unlock a 4-day weekend.`}
                      </p>
                    </motion.div>

                    <motion.div variants={itemVariants} className="grid grid-cols-2 gap-2.5 mt-1">
                      <div className="bg-muted/35 border border-border/70 rounded-2xl p-3.5 flex flex-col gap-1">
                        <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground">
                          Time Multiplier
                        </span>
                        <span className="text-2xl font-black font-mono text-amber-500">
                          {insights.multiplier > 0 ? <AnimatedNumber value={insights.multiplier} decimals={1} suffix="x" /> : '—'}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          Days off per leave spent
                        </span>
                      </div>
                      <div className="bg-muted/35 border border-border/70 rounded-2xl p-3.5 flex flex-col gap-1">
                        <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground">
                          Longest Break
                        </span>
                        <span className="text-2xl font-black font-mono text-foreground">
                          {insights.longestBreak > 0 ? <AnimatedNumber value={insights.longestBreak} suffix="d" /> : '—'}
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate">
                          {insights.longestBreakRange || 'Unbroken recharge'}
                        </span>
                      </div>
                    </motion.div>
                  </motion.div>
                )}

                {slideIdx === 2 && (
                  <motion.div
                    key="slide-2"
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col my-auto py-2 gap-4"
                  >
                    <motion.div
                      variants={itemVariants}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 text-[10px] font-bold font-mono uppercase tracking-widest w-fit"
                    >
                      <Home size={11} /> Work Rhythm
                    </motion.div>

                    <motion.div variants={itemVariants}>
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-4xl sm:text-5xl font-black font-mono tracking-tight text-foreground">
                          {insights.attendanceDays > 0
                            ? <AnimatedNumber value={insights.wfhPct} suffix="%" />
                            : <AnimatedNumber value={insights.leaveDays} suffix="d" />}
                        </span>
                        <span className="text-sm font-bold text-muted-foreground font-mono uppercase">
                          {insights.attendanceDays > 0 ? 'Remote Ratio' : 'Leaves Taken'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
                        {insights.attendanceDays > 0
                          ? `Logged ${insights.wfhDays} WFH and ${insights.officeDays} In-Office days across ${prevYear}.`
                          : `You logged ${insights.leaveDays} leave day${insights.leaveDays === 1 ? '' : 's'} across ${insights.tripsCount} planned trip${insights.tripsCount === 1 ? '' : 's'}.`}
                      </p>
                    </motion.div>

                    {insights.attendanceDays > 0 && (
                      <motion.div variants={itemVariants} className="w-full h-2.5 rounded-full bg-muted overflow-hidden flex">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${insights.wfhPct}%` }}
                          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                          className="h-full bg-cyan-500"
                        />
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${100 - insights.wfhPct}%` }}
                          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                          className="h-full bg-zinc-400 dark:bg-zinc-600"
                        />
                      </motion.div>
                    )}

                    <motion.div variants={itemVariants} className="grid grid-cols-2 gap-2.5">
                      <div className="bg-muted/35 border border-border/70 rounded-2xl p-3.5 flex flex-col gap-1">
                        <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                          <Flame size={11} className="text-orange-500" /> Peak Month
                        </span>
                        <span className="text-lg font-black font-mono text-foreground truncate">
                          {insights.peakMonthName}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {insights.peakMonthDays > 0 ? `${insights.peakMonthDays} leave days` : 'No leaves logged'}
                        </span>
                      </div>
                      <div className="bg-muted/35 border border-border/70 rounded-2xl p-3.5 flex flex-col gap-1">
                        <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                          <Compass size={11} className="text-blue-500" /> Favorite Day Off
                        </span>
                        <span className="text-lg font-black font-mono text-foreground truncate">
                          {insights.favWeekdayName}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {insights.favWeekdayDays > 0 ? `${insights.favWeekdayDays} times taken` : 'Most frequent'}
                        </span>
                      </div>
                    </motion.div>
                  </motion.div>
                )}

                {slideIdx === 3 && (
                  <motion.div
                    key="slide-3"
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col my-auto py-2 gap-4"
                  >
                    <motion.div
                      variants={itemVariants}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 text-[10px] font-bold font-mono uppercase tracking-widest w-fit"
                    >
                      <Award size={11} /> {prevYear} Planner Persona
                    </motion.div>

                    <motion.div
                      variants={itemVariants}
                      className="bg-muted/35 border border-border/80 rounded-2xl p-4 flex flex-col gap-2"
                    >
                      <span className="text-[10px] font-bold font-mono uppercase tracking-widest text-violet-500">
                        {insights.persona.badge}
                      </span>
                      <h3 className="text-2xl font-black tracking-tight text-foreground">
                        {insights.persona.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {insights.persona.desc}
                      </p>
                    </motion.div>

                    <motion.div variants={itemVariants} className="grid grid-cols-3 gap-2">
                      <div className="bg-card/80 border border-border/60 rounded-xl p-2.5 flex flex-col items-center text-center">
                        <Plane size={13} className="text-blue-500 mb-1" />
                        <span className="text-base font-black font-mono text-foreground">
                          <AnimatedNumber value={insights.leaveDays} />
                        </span>
                        <span className="text-[10px] text-muted-foreground">Leave Days</span>
                      </div>
                      <div className="bg-card/80 border border-border/60 rounded-xl p-2.5 flex flex-col items-center text-center">
                        <CalendarDays size={13} className="text-emerald-500 mb-1" />
                        <span className="text-base font-black font-mono text-foreground">
                          <AnimatedNumber value={insights.tripsCount} />
                        </span>
                        <span className="text-[10px] text-muted-foreground">Trips</span>
                      </div>
                      <div className="bg-card/80 border border-border/60 rounded-xl p-2.5 flex flex-col items-center text-center">
                        <Zap size={13} className="text-amber-500 mb-1" />
                        <span className="text-base font-black font-mono text-foreground">
                          <AnimatedNumber value={insights.bridgeCount} />
                        </span>
                        <span className="text-[10px] text-muted-foreground">Bridges</span>
                      </div>
                    </motion.div>
                  </motion.div>
                )}

                {slideIdx === 4 && (
                  <motion.div
                    key="slide-4"
                    custom={direction}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="flex flex-col my-auto py-2 gap-4"
                  >
                    <motion.div
                      variants={itemVariants}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold font-mono uppercase tracking-widest w-fit"
                    >
                      <CheckCircle2 size={11} /> Ready for {targetYear}
                    </motion.div>

                    <motion.div variants={itemVariants}>
                      <h3 className="text-2xl font-black font-mono tracking-tight text-foreground">
                        Welcome to {targetYear}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
                        Your annual quota bank is refreshed, and your {prevYear} ledger is safely archived anytime you want to look back.
                      </p>
                    </motion.div>

                    <motion.div
                      variants={itemVariants}
                      className="flex items-center justify-between px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20"
                    >
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 size={16} className="text-emerald-500 flex-shrink-0" />
                        <div className="flex flex-col">
                          <span className="text-xs font-bold text-foreground">{targetYear} Annual Bank Unlocked</span>
                          <span className="text-[10px] font-mono text-muted-foreground">Quotas &amp; monthly WFH reset</span>
                        </div>
                      </div>
                      <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                        <AnimatedNumber
                          value={totalAnnualBankRemaining}
                          decimals={Number.isInteger(totalAnnualBankRemaining) ? 0 : 1}
                          suffix="d"
                        />
                      </span>
                    </motion.div>

                    <motion.div variants={itemVariants} className="flex flex-col gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          hapticSuccess();
                          onStartPlanning?.();
                        }}
                        className="w-full py-3 px-4 rounded-xl bg-primary text-primary-foreground font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        Start Planning {targetYear} <ArrowRight size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticYes();
                          onUpdateHolidays?.();
                        }}
                        className="w-full py-2.5 px-4 rounded-xl bg-muted/60 hover:bg-muted text-foreground border border-border/80 font-bold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                      >
                        <CalendarDays size={14} className="text-purple-500" /> Update {targetYear} Company Holidays
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticSelectionTick();
                          onViewArchive?.();
                        }}
                        className="w-full py-1.5 text-[11px] font-mono font-bold text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <History size={12} /> View {prevYear} Archive
                      </button>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Story Footer Navigation */}
              <div className="flex items-center justify-between pt-3 border-t border-border/60 mt-2">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={slideIdx === 0}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold font-mono text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-30 disabled:pointer-events-none flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronLeft size={14} /> Back
                </button>

                {slideIdx < TOTAL_SLIDES - 1 ? (
                  <button
                    type="button"
                    onClick={goNext}
                    className="px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold font-mono flex items-center gap-1.5 shadow-sm hover:opacity-95 active:scale-[0.96] transition-all cursor-pointer"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {targetYear} Ready
                  </span>
                )}
              </div>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
