'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Reveal } from './reveal';

export interface StoryStep {
  key: string;
  /** Short label for the progress chips ("Issue", "Session"…). */
  label: string;
  /** Title shown in the sticky window's chrome. */
  windowTitle: string;
  text: ReactNode;
  mock: ReactNode;
}

/**
 * Scroll storytelling (Apple/Stripe-style). On large screens the copy
 * scrolls on the left while a sticky product window on the right swaps to
 * the step crossing the middle of the viewport. On small screens every step
 * simply carries its own mock below the copy.
 *
 * Only class names change — no inline styles (nonce CSP). Without
 * JavaScript, the first window stays and every step reads normally.
 */
export function StoryScroller({ steps }: { steps: StoryStep[] }) {
  const [active, setActive] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [motion, setMotion] = useState(false);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    setHydrated(true);
    setMotion(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.index);
          if (Number.isInteger(index)) setActive(index);
        }
      },
      // A thin band across the middle of the viewport decides the step.
      { rootMargin: '-45% 0px -45% 0px' },
    );
    for (const element of stepRefs.current) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid grid-cols-1 gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
      <ol className="relative flex flex-col gap-20 lg:gap-0">
        {/* The rail and its fill (desktop): how far through the story you are. */}
        <span
          aria-hidden="true"
          className="absolute top-8 bottom-8 left-5 hidden w-px bg-line lg:block"
        />
        <span
          aria-hidden="true"
          className={`m-story-fill m-story-fill-${Math.min(active, 3)} absolute top-8 bottom-8 left-5 hidden w-px bg-linear-to-b from-series to-(--m-violet) lg:block`}
        />
        {steps.map((step, index) => (
          <li
            key={step.key}
            ref={(element) => {
              stepRefs.current[index] = element;
            }}
            data-index={index}
            className={`m-story-step relative lg:flex lg:min-h-[68vh] lg:items-center lg:pl-16 ${
              hydrated && index !== active ? 'lg:opacity-40' : ''
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-1/2 left-5 hidden size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors duration-300 lg:block ${
                index <= active ? 'border-series bg-series' : 'border-line-strong bg-night'
              }`}
            />
            <div className="w-full">
              {step.text}
              <Reveal className="mt-10 lg:hidden">
                <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-panel">
                  <div className="truncate border-b border-line px-4 py-2.5 text-2xs font-medium text-ink-3">
                    {step.windowTitle}
                  </div>
                  <div className="p-4">{step.mock}</div>
                </div>
              </Reveal>
            </div>
          </li>
        ))}
      </ol>

      {/* Desktop: one sticky window, the mock of the active step inside. */}
      <div aria-hidden="true" className="hidden lg:block">
        <div className="sticky top-[calc(50vh-15rem)]">
          <div className="mb-4 flex items-center gap-2">
            {steps.map((step, index) => (
              <span
                key={step.key}
                className={`rounded-full border px-3 py-1 text-2xs font-medium transition-colors duration-300 ${
                  index === active
                    ? 'border-series/50 bg-series/10 text-series'
                    : 'border-line text-ink-3'
                }`}
              >
                {step.label}
              </span>
            ))}
          </div>
          <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <span className="flex gap-1.5">
                <span className="size-2.5 rounded-full bg-critical/70" />
                <span className="size-2.5 rounded-full bg-warning/70" />
                <span className="size-2.5 rounded-full bg-good/70" />
              </span>
              <span className="relative h-4 flex-1 overflow-hidden text-2xs font-medium text-ink-3">
                {steps.map((step, index) => (
                  <span
                    key={step.key}
                    className={`m-story-panel absolute inset-0 truncate ${index === active ? 'is-active' : ''}`}
                  >
                    {step.windowTitle}
                  </span>
                ))}
              </span>
            </div>
            <div className="relative grid min-h-[20rem] items-center p-6">
              {steps.map((step, index) => (
                <div
                  key={step.key}
                  inert={index !== active}
                  className={`m-story-panel col-start-1 row-start-1 ${index === active ? 'is-active' : ''} ${
                    motion ? `m-armed ${index === active ? 'm-inview' : ''}` : ''
                  }`}
                >
                  {step.mock}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
