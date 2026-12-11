import { type ReactNode, ViewTransition } from 'react';

/**
 * Route-change motion. A template remounts when its child segment changes,
 * so React's <ViewTransition> plays the exit/enter pair on navigation —
 * never on search-param changes, refreshes or form actions (default "none").
 * The animations (`.page-in` / `.page-out`) live in globals.css and are off
 * under prefers-reduced-motion; browsers without the View Transitions API
 * swap the content instantly, as before.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </ViewTransition>
  );
}
