import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Minus, Palette, Shield, ChevronDown, ChevronUp, Edit3, Check } from 'lucide-react';
import { COLOR_PALETTE, SELECTABLE_LEAVE_PALETTE } from '../utils/colorUtils';
import { hapticSelectionTick, hapticLight } from '../utils/haptics';
import ConsecutiveLimitControl from './ConsecutiveLimitControl';

const AppleWheelPicker = ({ 
  value = 10, 
  onChange, 
  min = 0, 
  max = 30, 
  label = '', 
  code = '',
  unit = 'days',
  customName = '',
  onCustomNameChange,
  color = 'blue',
  onColorChange,
  onRemove = null,
  maxConsecutive = null,
  onMaxConsecutiveChange = null,
  requiresNote = false,
  onRequiresNoteChange = null,
  collapsible = false,
  isExpanded: controlledIsExpanded,
  onToggleExpand = null,
  dimmed = false
}) => {
  const scrollRef = useRef(null);
  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef(null);
  const lastHapticValueRef = useRef(value);
  const itemHeight = 36;

  const numbers = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const [internalValue, setInternalValue] = useState(value);
  const [localIsExpanded, setLocalIsExpanded] = useState(!collapsible);
  const isExpanded = controlledIsExpanded !== undefined ? controlledIsExpanded : localIsExpanded;
  const [showColors, setShowColors] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Sync internal value with prop when not actively scrolling or when expanded
  useEffect(() => {
    setInternalValue(value);
    lastHapticValueRef.current = value;
    if (isExpanded && scrollRef.current && !isScrollingRef.current) {
      const selectedIndex = numbers.indexOf(value);
      if (selectedIndex !== -1) {
        scrollRef.current.scrollTop = selectedIndex * itemHeight;
      }
    }
  }, [value, min, max, isExpanded]);

  // Initial position sync on mount
  useEffect(() => {
    if (scrollRef.current) {
      const selectedIndex = numbers.indexOf(value);
      if (selectedIndex !== -1) {
        scrollRef.current.scrollTop = selectedIndex * itemHeight;
      }
    }
  }, []);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    if (scrollRef.current.scrollLeft !== 0) {
      scrollRef.current.scrollLeft = 0;
    }
    isScrollingRef.current = true;

    const scrollTop = scrollRef.current.scrollTop;
    const index = Math.round(scrollTop / itemHeight);
    const clampedIndex = Math.min(Math.max(0, index), numbers.length - 1);
    const selectedNum = numbers[clampedIndex];

    if (selectedNum !== undefined && selectedNum !== internalValue) {
      setInternalValue(selectedNum);
      // Sharp, focused haptic on every gear notch
      if (selectedNum !== lastHapticValueRef.current) {
        lastHapticValueRef.current = selectedNum;
        hapticSelectionTick();
      }
    }

    // Debounce calling the parent onChange so scroll momentum is never blocked
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = false;
      if (selectedNum !== undefined && onChange) {
        onChange(selectedNum);
      }
    }, 80);
  }, [numbers, internalValue, onChange]);

  const selectNumber = (num) => {
    if (!scrollRef.current) return;
    const idx = numbers.indexOf(num);
    if (idx !== -1) {
      scrollRef.current.scrollTo({
        top: idx * itemHeight,
        behavior: 'smooth'
      });
      setInternalValue(num);
      lastHapticValueRef.current = num;
      hapticSelectionTick();
      if (onChange) onChange(num);
    }
  };

  const currentColor = COLOR_PALETTE.find(c => c.id === color) || COLOR_PALETTE[0];

  const getShortform = (name, fallbackCode) => {
    if (!name || typeof name !== 'string') return fallbackCode;
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return fallbackCode;
    if (words.length === 1) {
      return words[0].substring(0, 3).toUpperCase();
    }
    return words.map(w => w[0]).join('').substring(0, 4).toUpperCase();
  };

  const displayShortform = getShortform(customName, code);

  const currentColorObj = SELECTABLE_LEAVE_PALETTE.find(c => c.id === color) || SELECTABLE_LEAVE_PALETTE[0];

  return (
    <div className={`flex flex-col bg-card/80 border border-border/80 rounded-2xl p-3.5 shadow-apple-sm flex-1 min-w-[140px] transition-opacity duration-200 ${dimmed ? 'opacity-40 pointer-events-none select-none' : ''}`}>
      
      {/* Header Badge + Summary / Edit Toggle + Collapsible Color Trigger + Remove */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className={`text-[10px] font-black uppercase tracking-wider font-mono px-2 py-0.5 rounded-md border flex-shrink-0 ${currentColor.badge}`}>
            {displayShortform}
          </span>
          {collapsible && !isExpanded && (
            <span className="text-xs font-bold text-foreground truncate">
              {customName || label}
            </span>
          )}
          {onColorChange && (!collapsible || isExpanded) && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setShowColors((prev) => !prev);
              }}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-mono transition-colors cursor-pointer ${
                showColors
                  ? 'bg-muted border-border text-foreground'
                  : 'bg-muted/40 border-border/50 text-muted-foreground hover:text-foreground'
              }`}
              title="Change badge color"
            >
              <span className={`w-2.5 h-2.5 rounded-full ${currentColorObj.bg}`} />
              <Palette size={10} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {collapsible && (
            <button
              type="button"
              disabled={dimmed}
              onClick={() => {
                if (dimmed) return;
                hapticLight();
                if (onToggleExpand) {
                  onToggleExpand();
                } else {
                  setLocalIsExpanded((prev) => !prev);
                }
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                isExpanded
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/50 hover:bg-muted text-foreground border-border/70'
              }`}
              title={isExpanded ? 'Done editing' : 'Edit quota & rules'}
            >
              {!isExpanded && (
                <span>{internalValue} {internalValue === 1 && unit === 'days' ? 'day' : unit}</span>
              )}
              {isExpanded ? <Check size={12} strokeWidth={2.5} /> : <Edit3 size={11} className="text-muted-foreground" />}
            </button>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onRemove();
              }}
              className="w-5 h-5 rounded-full bg-muted/60 hover:bg-red-500/10 text-muted-foreground hover:text-red-500 flex items-center justify-center transition-colors cursor-pointer border border-border/40"
              title="Remove category"
            >
              <X size={12} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Body (always expanded when collapsible=false) */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            key="wheel-picker-body"
            initial={collapsible ? { opacity: 0, height: 0 } : false}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 pt-2.5">

      {/* Animated Collapsible Color Swatches */}
      <AnimatePresence initial={false}>
        {onColorChange && showColors && (
          <motion.div
            key="color-swatches"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl bg-muted/40 border border-border/50">
              {SELECTABLE_LEAVE_PALETTE.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onColorChange(c.id);
                    setShowColors(false);
                  }}
                  className={`w-4 h-4 rounded-full ${c.bg} transition-transform duration-150 cursor-pointer ${
                    color === c.id 
                      ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card scale-110' 
                      : 'opacity-70 hover:opacity-100 hover:scale-105'
                  }`}
                  title={c.name}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Name Entry Field */}
      {onCustomNameChange && (
        <input
          type="text"
          value={customName}
          onChange={(e) => onCustomNameChange(e.target.value)}
          placeholder={`${code || label} Name...`}
          className="w-full bg-muted/40 border border-border/60 rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors"
        />
      )}

      {/* Compact Wheel Tumbler */}
      <div className="relative h-24 w-full overflow-hidden rounded-xl bg-muted/30 border border-border/40 flex items-center justify-center select-none touch-pan-y group">
        
        {/* Top & Bottom Fade Gradients with Apple depth */}
        <div className="absolute top-0 inset-x-0 h-8 bg-gradient-to-b from-card via-card/75 to-transparent z-10 pointer-events-none" />
        <div className="absolute bottom-0 inset-x-0 h-8 bg-gradient-to-t from-card via-card/75 to-transparent z-10 pointer-events-none" />
        
        {/* Central Selection Slot Lens */}
        <div className={`absolute h-9 inset-x-1.5 ${currentColor.badge} rounded-lg pointer-events-none z-0 border-y border-foreground/15 dark:border-white/10 shadow-xs flex items-center justify-between px-2`} />

        {/* Quick Stepper Buttons inside Lens Slot */}
        <div className="absolute inset-x-2.5 h-9 flex items-center justify-between pointer-events-none z-20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (internalValue > min) {
                selectNumber(internalValue - 1);
              }
            }}
            disabled={internalValue <= min}
            className="w-6 h-6 rounded-md bg-card/85 dark:bg-card/90 hover:bg-card text-muted-foreground hover:text-foreground border border-border/60 shadow-2xs flex items-center justify-center transition-all pointer-events-auto active:scale-90 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
            title="Decrease by 1"
          >
            <Minus size={11} strokeWidth={2.5} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (internalValue < max) {
                selectNumber(internalValue + 1);
              }
            }}
            disabled={internalValue >= max}
            className="w-6 h-6 rounded-md bg-card/85 dark:bg-card/90 hover:bg-card text-muted-foreground hover:text-foreground border border-border/60 shadow-2xs flex items-center justify-center transition-all pointer-events-auto active:scale-90 disabled:opacity-20 disabled:pointer-events-none cursor-pointer"
            title="Increase by 1"
          >
            <Plus size={11} strokeWidth={2.5} />
          </button>
        </div>

        {/* Scrollable Number Wheel with 3D Tumbler Scale Curve */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          style={{ touchAction: 'pan-y', overscrollBehaviorX: 'none' }}
          className="h-full w-full overflow-y-scroll overflow-x-hidden snap-y snap-mandatory no-scrollbar relative z-10 py-[30px] overscroll-contain touch-pan-y"
        >
          {numbers.map((num) => {
            const isSelected = num === internalValue;
            const distance = Math.abs(num - internalValue);

            const styleClasses = isSelected 
              ? `text-xl font-black ${currentColor.text} font-mono scale-110 opacity-100 z-10` 
              : distance === 1
                ? 'text-sm font-bold text-muted-foreground/60 font-mono scale-95 opacity-55'
                : 'text-xs font-semibold text-muted-foreground/30 font-mono scale-85 opacity-25';

            return (
              <div
                key={num}
                onClick={() => selectNumber(num)}
                className={`h-[36px] w-full max-w-full snap-center flex items-center justify-center gap-1 transition-all duration-100 cursor-pointer select-none ${styleClasses}`}
              >
                <span>{num}</span>
                {isSelected && <span className="text-[9px] font-bold text-muted-foreground uppercase">{unit}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Unified Collapsible Rules & Policy Section */}
      {(onMaxConsecutiveChange || onRequiresNoteChange) && (
        <div className="pt-2 border-t border-border/40 flex flex-col">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setShowRules((prev) => !prev);
            }}
            className="w-full flex items-center justify-between text-[11px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-0.5"
          >
            <span className="flex items-center gap-1.5 font-mono">
              <Shield size={11} className="text-amber-500" />
              <span>Rules & Policy</span>
            </span>
            {showRules ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          <AnimatePresence initial={false}>
            {showRules && (
              <motion.div
                key="policy-rules"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-2.5 pt-2.5">
                  {onMaxConsecutiveChange && (
                    <ConsecutiveLimitControl
                      value={maxConsecutive}
                      onChange={onMaxConsecutiveChange}
                      compact={true}
                      defaultLimit={2}
                    />
                  )}
                  {onRequiresNoteChange && (
                    <div
                      onClick={() => {
                        hapticLight();
                        onRequiresNoteChange(!requiresNote);
                      }}
                      className="flex items-center justify-between gap-2 pt-2 border-t border-border/30 cursor-pointer select-none group"
                    >
                      <span className={`text-[11px] font-medium font-mono transition-colors ${
                        requiresNote ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'
                      }`}>
                        Require note / document
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(requiresNote)}
                        onClick={(e) => {
                          e.stopPropagation();
                          hapticLight();
                          onRequiresNoteChange(!requiresNote);
                        }}
                        className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer flex-shrink-0 ${
                          requiresNote ? 'bg-emerald-500' : 'bg-muted-foreground/30 border border-border'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full bg-white shadow-xs absolute top-0.5 left-0.5 transition-transform duration-150 ${
                          requiresNote ? 'translate-x-4' : 'translate-x-0'
                        }`} />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AppleWheelPicker;
