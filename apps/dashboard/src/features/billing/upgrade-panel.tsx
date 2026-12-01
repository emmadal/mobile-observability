import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons';
import { Panel } from '@/components/ui';
import type { PlanId } from '@/lib/billing/plans';
import { PlanOptions } from './plan-options';

/**
 * Shown in place of a feature the organization's plan does not include. It
 * always lists every plan above the current one, so a Free workspace sees
 * both paid plans instead of only Starter.
 */
export function UpgradePanel({
  feature,
  description,
  currentPlanId,
  canManage,
}: {
  feature: string;
  description: string;
  currentPlanId: PlanId | null;
  canManage: boolean;
}) {
  return (
    <div className="px-5 py-8 sm:px-8">
      <Panel
        title={`${feature} is part of the paid plans`}
        description={description}
        className="max-w-3xl"
      >
        <PlanOptions currentPlanId={currentPlanId} canManage={canManage} compact />
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs">
          <Link href="/billing" className="font-medium text-ink hover:underline">
            See your plan and usage
          </Link>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-ink-3 hover:text-ink"
          >
            Compare all plans
            <ArrowRightIcon className="size-3.5" />
          </Link>
        </div>
      </Panel>
    </div>
  );
}
