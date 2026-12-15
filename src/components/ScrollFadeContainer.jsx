import React, { useRef, useState, useEffect, useCallback } from 'react';

/**
 * Scrollable container with dynamic top & bottom progressive blur + gradient fade
 * whenever overflow content exists above or below the viewport.
 */
export default function ScrollFadeContainer({
  children,
  className = '',
  wrapperClassName = 'relative flex-1 min-h-0 flex flex-col',
  bottomFadeClass = 'h-16',
  topFadeClass = 'h-7',
  disabled = false
}) {
  const scrollRef = useRef(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el || disabled) {
      setCanScrollUp(false);
      setCanScrollDown(false);
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = el;
    setCanScrollUp(scrollTop > 4);
    setCanScrollDown(scrollHeight - clientHeight - scrollTop > 6);
  }, [disabled]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();
    const rafId = requestAnimationFrame(updateScrollState);

    const resizeObs = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateScrollState)
      : null;
    if (resizeObs) resizeObs.observe(el);

    const mutationObs = typeof MutationObserver !== 'undefined'
      ? new MutationObserver(updateScrollState)
      : null;
    if (mutationObs) {
      mutationObs.observe(el, { childList: true, subtree: true });
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeObs) resizeObs.disconnect();
      if (mutationObs) mutationObs.disconnect();
    };
  }, [updateScrollState]);

  if (disabled) {
    return (
      <div className={wrapperClassName}>
        <div ref={scrollRef} className={className}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClassName}>
      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        className={className}
      >
        {children}
      </div>

      {/* Top progressive blur + fade when scrolled down */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 ${topFadeClass} z-10 transition-opacity duration-200 ${
          canScrollUp ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="absolute inset-0 backdrop-blur-[3px]"
          style={{
            maskImage: 'linear-gradient(to top, transparent 0%, black 100%)',
            WebkitMaskImage: 'linear-gradient(to top, transparent 0%, black 100%)'
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-card/90 via-card/45 to-transparent" />
      </div>

      {/* Bottom progressive blur + gradient fade when more content exists below */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 ${bottomFadeClass} z-10 transition-opacity duration-200 ${
          canScrollDown ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="absolute inset-0 backdrop-blur-[1.5px]"
          style={{
            maskImage: 'linear-gradient(to bottom, transparent 0%, black 55%, black 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 55%, black 100%)'
          }}
        />
        <div
          className="absolute inset-0 backdrop-blur-[5px]"
          style={{
            maskImage: 'linear-gradient(to bottom, transparent 35%, black 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 35%, black 100%)'
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-card via-card/80 to-transparent" />
      </div>
    </div>
  );
}
