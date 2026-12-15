import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';
import { hapticSelectionTick } from '../utils/haptics';

const WHEEL_ITEM_HEIGHT = 36;

/**
 * Custom Slate-themed dropdown selector matching ThemeSelector's popover aesthetic.
 * Supports `wheel={true}` for a compact 3-item ticker-scroller (1 active center, 2 dimmed).
 * Portals its menu to document.body to avoid overflow clipping and stacking context issues.
 */
export default function SlateSelect({
  value,
  onChange,
  options = [],
  label = '',
  className = '',
  menuWidth = 'w-44',
  wheel = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, right: 0, openUp: false });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const wheelScrollRef = useRef(null);
  const wheelDebounceRef = useRef(null);
  const lastTickIdxRef = useRef(-1);

  const selectedIndex = Math.max(0, options.findIndex((opt) => String(opt.value) === String(value)));
  const selectedOption = options[selectedIndex] || options[0];
  const [activeWheelIdx, setActiveWheelIdx] = useState(selectedIndex);

  useEffect(() => {
    setActiveWheelIdx(selectedIndex);
    lastTickIdxRef.current = selectedIndex;
  }, [selectedIndex]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = wheel
      ? 108 + (label ? 34 : 12)
      : Math.min(options.length * 36 + 36, 260);
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    setCoords({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
      openUp
    });
  }, [options.length, wheel, label]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    if (wheel) {
      requestAnimationFrame(() => {
        if (wheelScrollRef.current) {
          wheelScrollRef.current.scrollTop = selectedIndex * WHEEL_ITEM_HEIGHT;
        }
      });
    }

    const handleClickOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = (e) => {
      if (wheelScrollRef.current && wheelScrollRef.current.contains(e.target)) return;
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      if (wheelDebounceRef.current) clearTimeout(wheelDebounceRef.current);
    };
  }, [isOpen, updatePosition, wheel, selectedIndex]);

  const handleWheelScroll = () => {
    const el = wheelScrollRef.current;
    if (!el) return;
    const idx = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT)));
    if (idx !== activeWheelIdx) {
      setActiveWheelIdx(idx);
      if (idx !== lastTickIdxRef.current) {
        lastTickIdxRef.current = idx;
        hapticSelectionTick();
      }
    }
    if (wheelDebounceRef.current) clearTimeout(wheelDebounceRef.current);
    wheelDebounceRef.current = setTimeout(() => {
      const opt = options[idx];
      if (opt && String(opt.value) !== String(value)) {
        onChange(opt.value);
      }
    }, 90);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between gap-2 bg-card hover:bg-muted border border-border rounded-xl px-2.5 py-1.5 text-xs font-bold text-foreground transition-colors cursor-pointer shadow-2xs ${className}`}
      >
        <span className="truncate">{selectedOption?.label ?? value}</span>
        <ChevronDown
          size={13}
          className={`text-muted-foreground transition-transform duration-150 flex-shrink-0 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.96 }}
                transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
                style={{
                  position: 'fixed',
                  right: coords.right,
                  top: coords.openUp ? undefined : coords.top,
                  bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
                  transformOrigin: coords.openUp ? 'bottom right' : 'top right'
                }}
                className={`z-[999] ${menuWidth} bg-card/95 backdrop-blur-2xl border border-border rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5`}
              >
                {label && (
                  <div className="px-2 py-1 text-[9px] font-black uppercase tracking-wider text-muted-foreground font-mono border-b border-border/60 mb-0.5 flex-shrink-0">
                    {label}
                  </div>
                )}

                {wheel ? (
                  <div className="relative h-[108px] overflow-hidden">
                    {/* Center active selection indicator */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-[36px] left-0.5 right-0.5 h-[36px] rounded-xl bg-primary shadow-sm"
                    />
                    <div
                      ref={wheelScrollRef}
                      onScroll={handleWheelScroll}
                      className="relative z-10 h-full overflow-y-auto snap-y snap-mandatory no-scrollbar overscroll-contain py-[36px]"
                    >
                      {options.map((opt, idx) => {
                        const isActive = idx === activeWheelIdx;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              if (wheelScrollRef.current) {
                                wheelScrollRef.current.scrollTo({
                                  top: idx * WHEEL_ITEM_HEIGHT,
                                  behavior: 'smooth'
                                });
                              }
                              setActiveWheelIdx(idx);
                              onChange(opt.value);
                              setIsOpen(false);
                            }}
                            className={`w-full h-[36px] snap-center flex items-center justify-between px-3 text-xs font-bold font-mono transition-all cursor-pointer ${
                              isActive
                                ? 'text-primary-foreground opacity-100 scale-100'
                                : 'text-muted-foreground opacity-35 scale-95 hover:opacity-65'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {isActive && <Check size={13} strokeWidth={2.5} className="flex-shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto no-scrollbar flex flex-col gap-0.5">
                    {options.map((opt) => {
                      const isSelected = String(opt.value) === String(value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            onChange(opt.value);
                            setIsOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && <Check size={13} strokeWidth={2.5} className="flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
