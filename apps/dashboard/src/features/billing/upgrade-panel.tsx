import Link from 'next/link';
import { Panel, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { PLANS, type PlanId } from '@/lib/billing/plans';

/** Shown in place of a feature the organization's plan does not include. */
export function UpgradePanel({
  feature,
  description,
  plan,
}: {
  feature: string;
  description: string;
  /** Smallest plan that includes the feature. */
  plan: PlanId;
}) {
  return (
    <div className="px-5 py-8 sm:px-8">
      <Panel title={`${feature} is part of ${PLANS[plan].name}`} className="max-w-2xl">
        <div className="px-5 pt-2 pb-5 text-sm text-ink-2">
          <p>{description}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link href="/settings#billing" className={primaryButtonClass}>
              Upgrade to {PLANS[plan].name}
            </Link>
            <Link href="/pricing" className={secondaryButtonClass}>
              Compare plans
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  );
}
