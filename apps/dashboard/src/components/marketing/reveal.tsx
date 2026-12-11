'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * The public site's one piece of JavaScript: marks its wrapper with classes
 * as it enters the viewport, so CSS can play entrance animations
 * (`.m-armed` → hidden, `.m-inview` → playing). Without JavaScript nothing
 * is ever hidden, and under prefers-reduced-motion the wrapper never arms —
 * the content just is.
 */
export function Reveal({
  children,
  className = '',
  once = true,
}: {
  children: ReactNode;
  className?: string;
  once?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.classList.add('m-armed');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            element.classList.add('m-inview');
            if (once) observer.disconnect();
          } else if (!once) {
            element.classList.remove('m-inview');
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [once]);
  return (
    <div ref={ref} className={`m-reveal ${className}`}>
      {children}
    </div>
  );
}

/** Formats a count-up number once its wrapper enters the viewport. */
export function CountUp({
  value,
  suffix = '',
  duration = 1200,
}: {
  value: number;
  /** Rendered right after the number ("min", " days"). */
  suffix?: string;
  duration?: number;
}) {
  const [display, setDisplay] = useState<number | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const progress = Math.min((now - start) / duration, 1);
          // Ease-out: fast start, gentle landing.
          const eased = 1 - (1 - progress) ** 3;
          setDisplay(Math.round(eased * value));
          if (progress < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [value, duration]);
  return (
    <span ref={ref}>
      {display === null ? value : display}
      {suffix}
    </span>
  );
}
