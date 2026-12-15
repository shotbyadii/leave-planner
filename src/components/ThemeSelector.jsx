import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sun, Moon, Monitor, Check } from 'lucide-react';

const ThemeSelector = ({ theme = 'light', setTheme, className = '', direction = 'down', variant = 'icon' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, right: 0 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setCoords({
      top: direction === 'up' ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      right: Math.max(12, window.innerWidth - rect.right)
    });
  }, [direction]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const handleClickOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  const options = [
    { id: 'light', label: 'Light Theme', icon: Sun },
    { id: 'dark', label: 'Dark Theme', icon: Moon },
    { id: 'system', label: 'Device Theme', icon: Monitor }
  ];

  const currentOption = options.find(o => o.id === theme) || options[0];
  const CurrentIcon = currentOption.icon;

  return (
    <div className={`relative ${variant === 'full' || variant === 'compact' ? 'flex-1' : 'inline-block'} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={
          variant === 'full'
            ? "w-full flex items-center justify-center gap-2 py-2.5 bg-muted/60 border border-border text-foreground rounded-2xl text-xs font-bold hover:bg-muted transition-colors cursor-pointer"
            : variant === 'compact'
              ? "w-full h-full flex items-center justify-center gap-1.5 px-2 bg-muted/60 hover:bg-muted border border-border/80 text-foreground rounded-xl text-[11px] font-bold transition-all active:scale-95 shadow-2xs cursor-pointer"
              : "p-2 border border-border/80 rounded-xl bg-card hover:bg-muted transition-all active:scale-95 shadow-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer"
        }
        title="Change Theme"
      >
        <CurrentIcon size={variant === 'compact' ? 12 : variant === 'full' ? 15 : 16} className="text-foreground" />
        {variant === 'full' && <span>{currentOption.label}</span>}
        {variant === 'compact' && <span>{theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'Auto'}</span>}
      </button>

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, y: direction === 'up' ? 6 : -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: direction === 'up' ? 6 : -6, scale: 0.96 }}
              transition={{ duration: 0.15 }}
              style={{
                position: 'fixed',
                top: direction === 'up' ? undefined : coords.top,
                bottom: direction === 'up' ? window.innerHeight - coords.top : undefined,
                left: direction === 'up' ? coords.left : undefined,
                right: direction === 'up' ? undefined : coords.right,
                transformOrigin: direction === 'up' ? 'bottom left' : 'top right'
              }}
              className="z-[999] w-40 bg-card/95 backdrop-blur-2xl border border-border rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5"
            >
            <div className="px-2 py-1 text-[9px] font-black uppercase tracking-wider text-muted-foreground font-mono border-b border-border/60 mb-0.5">
              Theme Mode
            </div>

            {options.map((opt) => {
              const Icon = opt.icon;
              const isSelected = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    if (e && typeof document !== 'undefined') {
                      document.documentElement.style.setProperty('--ripple-x', `${e.clientX}px`);
                      document.documentElement.style.setProperty('--ripple-y', `${e.clientY}px`);
                    }
                    setTheme(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isSelected 
                      ? 'bg-primary text-primary-foreground shadow-sm' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon size={14} />
                    <span>{opt.label}</span>
                  </div>
                  {isSelected && <Check size={14} strokeWidth={2.5} />}
                </button>
              );
            })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

export default ThemeSelector;
