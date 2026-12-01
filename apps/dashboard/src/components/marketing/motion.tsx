'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/**
 * Pointer-driven effects for the public site. Both only write CSS custom
 * properties through the CSSOM (`style.setProperty`), which the nonce CSP
 * allows — no style attribute ever reaches the HTML. Both stay inert on
 * touch screens and under prefers-reduced-motion.
 */

function finePointerWithMotion(): boolean {
  return (
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Lights up every `.m-spot` card inside around the pointer (Linear-style). */
export function Spotlight({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || !finePointerWithMotion()) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      for (const card of root.querySelectorAll<HTMLElement>('.m-spot')) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--m-x', `${x - rect.left}px`);
        card.style.setProperty('--m-y', `${y - rect.top}px`);
      }
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    root.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      root.removeEventListener('pointermove', onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div ref={ref} className={`m-spots ${className}`}>
      {children}
    </div>
  );
}

/** Tilts its content a few degrees toward the pointer, then settles back. */
export function Tilt({
  children,
  className = '',
  max = 5,
}: {
  children: ReactNode;
  className?: string;
  /** Largest rotation, degrees. */
  max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !finePointerWithMotion()) return;
    let frame = 0;
    let rx = 0;
    let ry = 0;
    const paint = () => {
      frame = 0;
      element.style.setProperty('--m-rx', `${rx.toFixed(2)}deg`);
      element.style.setProperty('--m-ry', `${ry.toFixed(2)}deg`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width - 0.5;
      const py = (event.clientY - rect.top) / rect.height - 0.5;
      ry = px * max * 2;
      rx = -py * max * 2;
      schedule();
    };
    const onLeave = () => {
      rx = 0;
      ry = 0;
      schedule();
    };
    element.addEventListener('pointermove', onMove, { passive: true });
    element.addEventListener('pointerleave', onLeave);
    return () => {
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerleave', onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [max]);
  return (
    <div ref={ref} className={`m-tilt ${className}`}>
      {children}
    </div>
  );
}
