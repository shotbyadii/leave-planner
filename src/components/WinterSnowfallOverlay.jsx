import React, { useEffect, useRef, useState } from 'react';

/**
 * Checks whether the given date falls in the winter holiday window:
 * December 1 – January 7 (inclusive).
 */
export function isWinterSnowWindow(dateObj) {
  const d = dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : new Date();
  const month = d.getMonth(); // 0 = Jan, 11 = Dec
  const day = d.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

/**
 * Interactive canvas snowfall that falls across the viewport, collects and
 * forms a continuous snowdrift layer along the bottom of the topbar header
 * (Desktop & Mobile) as well as on top of the Mobile Floating Dock navbar,
 * and reacts to mouse/touch movement.
 * Active only from Dec 1 through Jan 7.
 */
export default function WinterSnowfallOverlay({ todayDate, headerRef }) {
  const canvasRef = useRef(null);
  const pointerRef = useRef({ x: -9999, y: -9999, vx: 0, vy: 0, active: false });
  const [isDark, setIsDark] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return true;
  });

  const active = isWinterSnowWindow(todayDate);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const update = () => setIsDark(document.documentElement.classList.contains('dark'));
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const BIN_SIZE = 6;
    const MAX_DRIFT_HEIGHT = 8.5;
    let numBins = Math.ceil(width / BIN_SIZE) + 1;
    let headerSnowLayer = new Float32Array(numBins);
    let dockSnowLayer = new Float32Array(numBins);

    // Seed a subtle initial snow layer so both surfaces look alive immediately
    for (let b = 0; b < numBins; b++) {
      headerSnowLayer[b] = 1.2 + Math.sin(b * 0.22) * 0.6 + Math.random() * 0.5;
      dockSnowLayer[b] = 1.0 + Math.cos(b * 0.25) * 0.5 + Math.random() * 0.4;
    }

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const nextBins = Math.ceil(width / BIN_SIZE) + 1;
      const nextHeader = new Float32Array(nextBins);
      const nextDock = new Float32Array(nextBins);
      for (let i = 0; i < Math.min(numBins, nextBins); i++) {
        nextHeader[i] = headerSnowLayer[i];
        nextDock[i] = dockSnowLayer[i];
      }
      numBins = nextBins;
      headerSnowLayer = nextHeader;
      dockSnowLayer = nextDock;
    };
    resize();

    // Scale flake count proportionally to screen width, with 40% fewer flakes on mobile
    const baseCount = Math.max(46, Math.min(160, Math.round(width / 9.5)));
    const FLAKE_COUNT = width < 768 ? Math.round(baseCount * 0.6) : baseCount;

    const createFlake = (randomY = false) => {
      const roll = Math.random();
      const settleTarget = width < 768
        ? (roll < 0.20 ? 'header' : (roll < 0.85 ? 'dock' : 'none'))
        : (roll < 0.72 ? 'header' : 'none');
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -8 - Math.random() * 40,
        r: 0.8 + Math.random() * 1.6,
        vy: 0.5 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.28,
        swayOffset: Math.random() * Math.PI * 2,
        swaySpeed: 0.012 + Math.random() * 0.018,
        alpha: 0.34 + Math.random() * 0.52,
        settleTarget
      };
    };

    const flakes = Array.from({ length: FLAKE_COUNT }, () => createFlake(true));
    const scatterBurst = [];

    const handlePointerMove = (clientX, clientY) => {
      const prev = pointerRef.current;
      pointerRef.current = {
        x: clientX,
        y: clientY,
        vx: (clientX - (prev.active ? prev.x : clientX)) * 0.35,
        vy: (clientY - (prev.active ? prev.y : clientY)) * 0.35,
        active: true
      };
    };

    const onMouseMove = (e) => handlePointerMove(e.clientX, e.clientY);
    const onTouchMove = (e) => {
      if (e.touches && e.touches[0]) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('mouseleave', onPointerLeave);

    const depositIntoLayer = (layer, xPos, r, minBin = 0, maxBin = numBins - 1, weight = 1) => {
      const bin = Math.max(minBin, Math.min(maxBin, Math.floor(xPos / BIN_SIZE)));
      const deposit = r * 0.65 * weight;
      layer[bin] = Math.min(MAX_DRIFT_HEIGHT, layer[bin] + deposit);
      if (bin > minBin) layer[bin - 1] = Math.min(MAX_DRIFT_HEIGHT, layer[bin - 1] + deposit * 0.5);
      if (bin < maxBin) layer[bin + 1] = Math.min(MAX_DRIFT_HEIGHT, layer[bin + 1] + deposit * 0.5);
    };

    const drawSnowLayer = (layer, baseY, startX, endX, cornerRadius = 0, edgeLeft = startX, edgeRight = endX) => {
      const startBin = Math.max(0, Math.floor(startX / BIN_SIZE));
      const endBin = Math.min(numBins - 1, Math.ceil(endX / BIN_SIZE));
      if (endBin <= startBin) return;

      const getSurfaceY = (x) => {
        if (!cornerRadius || cornerRadius <= 0) return baseY;
        const distLeft = x - edgeLeft;
        const distRight = edgeRight - x;
        const dist = Math.min(distLeft, distRight);
        if (dist < cornerRadius) {
          const clamped = Math.max(0, dist);
          const dx = cornerRadius - clamped;
          return baseY + (cornerRadius - Math.sqrt(Math.max(0, cornerRadius * cornerRadius - dx * dx)));
        }
        return baseY;
      };

      const getEdgeTaper = (x) => {
        if (!cornerRadius || cornerRadius <= 0) return 1;
        const distLeft = x - edgeLeft;
        const distRight = edgeRight - x;
        const dist = Math.min(distLeft, distRight);
        // Feather snow to 0 along the top shoulder before the steep vertical corner drop
        const minInset = cornerRadius * 0.42;
        const taperSpan = cornerRadius * 0.78;
        if (dist <= minInset) return 0;
        if (dist < minInset + taperSpan) {
          const t = (dist - minInset) / taperSpan;
          return t * t * (3 - 2 * t);
        }
        return 1;
      };

      ctx.save();
      ctx.beginPath();
      const firstX = startBin * BIN_SIZE;
      ctx.moveTo(firstX, getSurfaceY(firstX));

      for (let b = startBin; b <= endBin; b++) {
        const x0 = b * BIN_SIZE;
        const y0 = getSurfaceY(x0) - layer[b] * getEdgeTaper(x0);
        const x1 = (b + 1) * BIN_SIZE;
        const nextVal = layer[Math.min(endBin, b + 1)] ?? layer[b];
        const y1 = getSurfaceY(x1) - nextVal * getEdgeTaper(x1);
        const midX = (x0 + x1) * 0.5;
        const midY = (y0 + y1) * 0.5;
        if (b === startBin) {
          ctx.lineTo(x0, y0);
        } else {
          ctx.quadraticCurveTo(x0, y0, midX, midY);
        }
      }

      // Trace back along the curved dock/header top edge so the bottom never forms a floating flat line
      for (let b = endBin; b >= startBin; b--) {
        const x = b * BIN_SIZE;
        ctx.lineTo(x, getSurfaceY(x));
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - MAX_DRIFT_HEIGHT, 0, baseY + 8);
      if (isDark) {
        grad.addColorStop(0, 'rgba(240, 248, 255, 0.78)');
        grad.addColorStop(1, 'rgba(186, 220, 255, 0.25)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
        grad.addColorStop(1, 'rgba(186, 214, 245, 0.45)');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      // Stroke ONLY the top snowdrift curve (not the bottom seam)
      ctx.beginPath();
      for (let b = startBin; b <= endBin; b++) {
        const x0 = b * BIN_SIZE;
        const y0 = getSurfaceY(x0) - layer[b] * getEdgeTaper(x0);
        const x1 = (b + 1) * BIN_SIZE;
        const nextVal = layer[Math.min(endBin, b + 1)] ?? layer[b];
        const y1 = getSurfaceY(x1) - nextVal * getEdgeTaper(x1);
        const midX = (x0 + x1) * 0.5;
        const midY = (y0 + y1) * 0.5;
        if (b === startBin) {
          ctx.moveTo(x0, y0);
        } else {
          ctx.quadraticCurveTo(x0, y0, midX, midY);
        }
      }
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.38)' : 'rgba(148, 178, 214, 0.48)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.restore();
    };

    const loop = () => {
      if (document.hidden) {
        animId = requestAnimationFrame(loop);
        return;
      }
      ctx.clearRect(0, 0, width, height);

      const headerRect = headerRef?.current?.getBoundingClientRect();
      const headerBaseY = headerRect ? headerRect.bottom : 56;

      const dockEl = width < 768 ? document.getElementById('mobile-floating-dock') : null;
      const rawDockRect = dockEl ? dockEl.getBoundingClientRect() : null;
      const dockRect = rawDockRect && rawDockRect.height < 160 ? rawDockRect : null;
      const dockCornerRadius = 28;
      const dockStartX = dockRect ? dockRect.left + 12 : 0;
      const dockEndX = dockRect ? dockRect.right - 12 : 0;
      const dockBaseY = dockRect ? dockRect.top + 1 : height;

      const ptr = pointerRef.current;
      const flakeColor = isDark ? '226, 240, 255' : '100, 128, 165';

      // 1. Update & draw falling flakes
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.swayOffset += f.swaySpeed;
        f.x += f.vx + Math.sin(f.swayOffset) * 0.25;
        f.y += f.vy;

        // Interactive pointer swirl/repel
        if (ptr.active) {
          const dx = f.x - ptr.x;
          const dy = f.y - ptr.y;
          const distSq = dx * dx + dy * dy;
          const radius = 85;
          if (distSq < radius * radius && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 1.4;
            f.x += (dx / dist) * force + ptr.vx * 0.12;
            f.y += (dy / dist) * force * 0.6;
          }
        }

        // Collide with topbar bottom
        if (f.settleTarget === 'header' && headerRect && f.y >= headerBaseY - 2 && f.y <= headerBaseY + 3) {
          depositIntoLayer(headerSnowLayer, f.x, f.r);
          flakes[i] = createFlake(false);
          continue;
        }

        // Collide with mobile floating dock top edge
        if (
          f.settleTarget === 'dock' &&
          dockRect &&
          f.x >= dockStartX &&
          f.x <= dockEndX &&
          f.y >= dockBaseY - 2 &&
          f.y <= dockBaseY + 3
        ) {
          const minDockBin = Math.max(0, Math.floor(dockStartX / BIN_SIZE));
          const maxDockBin = Math.min(numBins - 1, Math.ceil(dockEndX / BIN_SIZE));
          depositIntoLayer(dockSnowLayer, f.x, f.r, minDockBin, maxDockBin, 2.6);
          flakes[i] = createFlake(false);
          continue;
        }

        // Wrap horizontally or reset at bottom
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;
        if (f.y > height + 10) {
          flakes[i] = createFlake(false);
          continue;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${flakeColor}, ${f.alpha})`;
        ctx.fill();
      }

      // 2. Smooth & gently melt accumulated snow layers (very slow melt so Desktop & Mobile both build nicely)
      for (let b = 0; b < numBins; b++) {
        if (b > 0 && b < numBins - 1) {
          headerSnowLayer[b] = (headerSnowLayer[b - 1] + headerSnowLayer[b] * 4 + headerSnowLayer[b + 1]) / 6;
          dockSnowLayer[b] = (dockSnowLayer[b - 1] + dockSnowLayer[b] * 4 + dockSnowLayer[b + 1]) / 6;
        }
        if (headerSnowLayer[b] > 1.0) headerSnowLayer[b] = Math.max(1.0, headerSnowLayer[b] - 0.0006);
        if (dockSnowLayer[b] > 0.8) dockSnowLayer[b] = Math.max(0.8, dockSnowLayer[b] - 0.0006);
      }

      // Interactive brush-off on topbar snow layer
      const brushSurface = (layer, baseY) => {
        if (!ptr.active || Math.abs(ptr.y - baseY) >= 28) return;
        const centerBin = Math.floor(ptr.x / BIN_SIZE);
        const brushRadiusBins = 5;
        for (let b = Math.max(0, centerBin - brushRadiusBins); b <= Math.min(numBins - 1, centerBin + brushRadiusBins); b++) {
          const distFactor = 1 - Math.abs(b - centerBin) / (brushRadiusBins + 1);
          const removed = layer[b] * 0.35 * distFactor;
          if (removed > 0.15 && scatterBurst.length < 40) {
            scatterBurst.push({
              x: b * BIN_SIZE + Math.random() * BIN_SIZE,
              y: baseY - layer[b] * 0.5,
              vx: ptr.vx * 0.25 + (Math.random() - 0.5) * 1.4,
              vy: 0.6 + Math.random() * 1.2,
              r: 0.9 + Math.random() * 1.1,
              alpha: 0.75
            });
          }
          layer[b] = Math.max(0, layer[b] - removed);
        }
      };

      if (headerRect) {
        brushSurface(headerSnowLayer, headerBaseY);
        drawSnowLayer(headerSnowLayer, headerBaseY, 0, width);
      }
      if (dockRect && dockEndX > dockStartX) {
        brushSurface(dockSnowLayer, dockBaseY);
        drawSnowLayer(dockSnowLayer, dockBaseY, dockStartX, dockEndX, dockCornerRadius, dockRect.left, dockRect.right);
      }

      // 3. Draw brushed-off scatter particles
      for (let i = scatterBurst.length - 1; i >= 0; i--) {
        const p = scatterBurst[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.alpha -= 0.025;
        if (p.alpha <= 0.02 || p.y > height) {
          scatterBurst.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${flakeColor}, ${p.alpha})`;
        ctx.fill();
      }

      pointerRef.current.vx *= 0.85;
      pointerRef.current.vy *= 0.85;

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('mouseleave', onPointerLeave);
    };
  }, [active, isDark, headerRef]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[55]"
    />
  );
}
