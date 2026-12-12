'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDownIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useIsClient } from '@/hooks/use-is-client';
import { AUDIT_ACTIONS, auditActionLabel } from './audit-actions';

/**
 * The action and person filters of the audit log. Selecting a value navigates
 * to the same settings page with the new query params, so the list stays
 * server-rendered and the filter state lives in the URL.
 */
export function AuditFilters({
  actors,
  selectedAction,
  selectedActor,
}: {
  actors: { actorId: string | null; actorEmail: string }[];
  selectedAction: string | null;
  selectedActor: string | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Base UI Select renders a hidden input with an inline style, which the
  // nonce CSP blocks in server HTML: look-alike buttons until mounted.
  const isClient = useIsClient();

  function hrefWithout(...keys: string[]): string {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of keys) params.delete(key);
    params.delete('logCursor');
    return `/settings/audit?${params.toString()}`;
  }

  function setParam(key: 'logAction' | 'logActor', value: string): void {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    // A new filter starts from the newest entries.
    params.delete('logCursor');
    router.push(`/settings/audit?${params.toString()}`);
  }

  const groups = [...new Set(AUDIT_ACTIONS.map((action) => action.group))];
  // Base UI shows an item's label in the trigger only when it knows the items.
  const actionItems = [
    { value: 'all', label: 'All actions' },
    ...AUDIT_ACTIONS.map((action) => ({ value: action.id as string, label: action.label })),
  ];
  const actorItems = [
    { value: 'all', label: 'Everyone' },
    ...actors.map((actor) => ({ value: actor.actorId ?? 'unknown', label: actor.actorEmail })),
  ];

  if (!isClient) {
    const actor = actors.find((item) => item.actorId === selectedActor)?.actorEmail;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {[
          {
            label: 'Filter by action',
            text: selectedAction ? auditActionLabel(selectedAction) : 'All actions',
          },
          { label: 'Filter by person', text: actor ?? 'Everyone' },
        ].map((item) => (
          <Button
            key={item.label}
            variant="outline"
            aria-label={item.label}
            className="w-52 justify-between font-normal"
          >
            <span className="truncate">{item.text}</span>
            <ChevronDownIcon data-icon="inline-end" className="text-muted-foreground" />
          </Button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        items={actionItems}
        value={selectedAction ?? 'all'}
        onValueChange={(value) => setParam('logAction', !value || value === 'all' ? '' : value)}
      >
        <SelectTrigger className="w-52" aria-label="Filter by action">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All actions</SelectItem>
          {groups.map((group) => (
            <SelectGroup key={group}>
              <SelectLabel>{group}</SelectLabel>
              {AUDIT_ACTIONS.filter((action) => action.group === group).map((action) => (
                <SelectItem key={action.id} value={action.id}>
                  {action.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={actorItems}
        value={selectedActor ?? 'all'}
        onValueChange={(value) => setParam('logActor', !value || value === 'all' ? '' : value)}
      >
        <SelectTrigger className="w-52" aria-label="Filter by person">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Everyone</SelectItem>
          {actors.map((actor) => (
            <SelectItem key={actor.actorId} value={actor.actorId ?? 'unknown'}>
              {actor.actorEmail}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {(selectedAction || selectedActor) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push(hrefWithout('logAction', 'logActor'))}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
