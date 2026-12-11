'use client';

import { useRouter, useSearchParams } from 'next/navigation';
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
import { AUDIT_ACTIONS } from './audit-actions';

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

  function hrefWithout(...keys: string[]): string {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of keys) params.delete(key);
    return `/settings?${params.toString()}#audit`;
  }

  function setParam(key: 'logAction' | 'logActor', value: string): void {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/settings?${params.toString()}#audit`);
  }

  const groups = [...new Set(AUDIT_ACTIONS.map((action) => action.group))];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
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
