import { ChevronRightIcon } from '@/components/icons';
import type { JourneyStep } from './model';

/** The steps of a journey as a compact row: "Screen /cart > Event payment.success". */
export function StepChips({ steps, className = '' }: { steps: JourneyStep[]; className?: string }) {
  return (
    <ol className={`flex flex-wrap items-center gap-1 ${className}`}>
      {steps.map((step, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: stored steps never reorder; a name may repeat.
        <li key={`${step.kind}:${step.name}:${index}`} className="flex items-center gap-1">
          {index > 0 && <ChevronRightIcon className="size-3 text-ink-3" />}
          <span className="inline-flex max-w-56 items-center gap-1 rounded-md border border-line bg-night px-1.5 py-0.5 text-2xs">
            <span className="font-medium text-ink-3 uppercase">
              {step.kind === 'screen' ? 'Screen' : 'Event'}
            </span>
            <span className="truncate font-mono text-ink-2" title={step.name}>
              {step.name}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
