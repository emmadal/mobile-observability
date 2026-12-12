'use client';

import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

interface PlatformTab {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * A small platform switcher for setup snippets. Every panel stays in the
 * document (hidden when inactive), so crawlers and find-in-page still see
 * both the React Native and Flutter instructions.
 */
export function PlatformTabs({
  tabs,
  label = 'Platform',
}: {
  tabs: PlatformTab[];
  /** Accessible name, when several switchers share one page. */
  label?: string;
}) {
  const [active, setActive] = useState(tabs[0]?.id ?? '');
  const baseId = useId();

  const focusTab = (index: number) => {
    const tab = tabs[index];
    if (!tab) return;
    setActive(tab.id);
    document.getElementById(`${baseId}-tab-${tab.id}`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const offset = event.key === 'ArrowRight' ? 1 : -1;
    focusTab((index + offset + tabs.length) % tabs.length);
  };

  return (
    <div className="min-w-0">
      <div
        role="tablist"
        aria-label={label}
        className="mb-3 inline-flex max-w-full flex-wrap rounded-full border border-line bg-panel/70 p-1"
      >
        {tabs.map((tab, index) => {
          const selected = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`m-cta rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selected ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={active !== tab.id}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
