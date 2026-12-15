import React from 'react';
import { motion } from 'framer-motion';
import { GitCommitHorizontal, RotateCcw, Home, CalendarCheck2, Trash2 } from 'lucide-react';

const formatShortTimestamp = (iso) => {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' · ' +
      d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
};

const formatDateSpan = (start, end) => {
  if (!start) return '';
  const fmt = (s) => {
    const d = new Date(`${s}T00:00:00`);
    return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  if (!end || end === start) return fmt(start);
  return `${fmt(start)} – ${fmt(end)}`;
};

/**
 * Commit-style changes history view for Assistant actions (Desktop & Mobile parity).
 */
export default function AssistantChangesTimeline({ entries = [], onClear, onBack }) {
  return (
    <motion.div
      key="changes-history-view"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-border/70 bg-muted/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <GitCommitHorizontal size={14} className="text-muted-foreground flex-shrink-0" />
          <span className="text-[11px] font-black font-mono uppercase tracking-wider text-foreground truncate">
            Changes Log ({entries.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {entries.length > 0 && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="px-2 py-1 rounded-lg text-[10px] font-mono font-bold text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer flex items-center gap-1"
            >
              <Trash2 size={11} /> Clear
            </button>
          )}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-card border border-border text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              Back
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
        {entries.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4 py-8 gap-2">
            <div className="w-9 h-9 rounded-2xl bg-muted border border-border flex items-center justify-center text-muted-foreground">
              <GitCommitHorizontal size={16} />
            </div>
            <p className="text-xs font-bold text-foreground">No changes recorded yet</p>
            <p className="text-[11px] text-muted-foreground max-w-[220px]">
              Bookings, WFH check-ins, and cancellations applied from the assistant will appear here.
            </p>
          </div>
        ) : (
          entries.map((entry) => {
            const isReverted = entry.kind === 'reverted';
            const isWfh = entry.kind === 'wfh';
            const Icon = isReverted ? RotateCcw : (isWfh ? Home : CalendarCheck2);
            const badgeStyle = isReverted
              ? 'bg-red-500/10 text-red-500 border-red-500/20'
              : isWfh
                ? 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20'
                : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';

            return (
              <div
                key={entry.id}
                className="p-2.5 rounded-2xl bg-card border border-border flex items-start gap-2.5 shadow-2xs"
              >
                <div className={`w-6 h-6 rounded-lg border flex items-center justify-center flex-shrink-0 mt-0.5 ${badgeStyle}`}>
                  <Icon size={12} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground truncate">{entry.title}</span>
                    <span className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${badgeStyle}`}>
                      {entry.kind}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-muted-foreground">
                    <span className="truncate">
                      {formatDateSpan(entry.startDate, entry.endDate)} · {entry.count}d
                    </span>
                    <span className="flex-shrink-0 opacity-80">{formatShortTimestamp(entry.timestamp)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
