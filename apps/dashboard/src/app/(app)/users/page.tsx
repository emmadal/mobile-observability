import { SearchIcon } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeader, Panel } from '@/components/ui';
import { MAX_EVENT_SEARCH_LENGTH, singleParam } from '@/features/events/filters';
import { ExperiencePanel } from '@/features/experience/experience-panel';
import { getExperience } from '@/features/experience/service';
import {
  parseOverviewFilters,
  rangeLabel,
  resolveWindow,
  toSearchParams,
} from '@/features/overview/filters';
import { OverviewFrame } from '@/features/overview/overview-frame';
import { getFilterOptions } from '@/features/overview/service';
import { OverviewToolbar } from '@/features/overview/toolbar';
import { getOrgContext } from '@/features/projects/access';
import {
  formatCompact,
  formatCount,
  formatDateTime,
  formatPercent,
  timeAgo,
} from '@/features/telemetry/format';
import {
  listUsers,
  MAX_SEGMENT_LENGTH,
  NO_SEGMENT,
  type SegmentSummary,
  USERS_PAGE_SIZE,
} from '@/features/users/service';

export const metadata = { title: 'Users' };

export default function UsersPage({ searchParams }: PageProps<'/users'>) {
  return (
    <>
      <PageHeader
        title="Users"
        description="Identified users, their experience score and the ones to call back, with their crash and error footprint."
        aside="Times in UTC"
      />
      <Suspense fallback={<UsersSkeleton />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function UsersContent({ searchParams }: Pick<PageProps<'/users'>, 'searchParams'>) {
  const context = await getOrgContext();
  if (!context) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
      </div>
    );
  }

  const params = await searchParams;
  const now = new Date();
  const parsed = parseOverviewFilters(params, now);
  const options = await getFilterOptions(context.organizationId);
  if (options.projects.length === 0) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <Panel title="No projects yet" className="max-w-2xl">
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            Create a project in Settings, then identified users appear here as they use your apps.
          </p>
        </Panel>
      </div>
    );
  }

  const filters = options.projects.some((project) => project.id === parsed.project)
    ? parsed
    : { ...parsed, project: null };
  const query = singleParam(params.q, MAX_EVENT_SEARCH_LENGTH) ?? null;
  const segment = singleParam(params.segment, MAX_SEGMENT_LENGTH) ?? null;
  const window = resolveWindow(filters.range, now);
  const [page, experience] = await Promise.all([
    listUsers(options, filters, window, {
      query,
      segment,
      cursor: singleParam(params.cursor, 512) ?? null,
    }),
    getExperience(options, filters, window, { segment }),
  ]);

  return (
    <OverviewFrame
      filters={filters}
      toolbar={<OverviewToolbar options={options} asOf={now.toISOString()} />}
    >
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
        <Panel>
          <dl className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x lg:grid-cols-7">
            <Stat
              label="Users"
              value={formatCount(page.totals.users)}
              detail={`${rangeLabel(filters.range).toLowerCase()}`}
            />
            <Stat
              label="Sessions"
              value={formatCompact(page.totals.sessions)}
              detail={`${formatCount(page.totals.crashedSessions)} crashed`}
            />
            <Stat
              label="Errors"
              value={formatCompact(page.totals.errors)}
              detail="Across identified users"
            />
            <Stat
              label="Crash-free sessions"
              value={
                page.totals.sessions === 0
                  ? 'No data'
                  : formatPercent(1 - page.totals.crashedSessions / page.totals.sessions)
              }
              detail="Identified users only"
            />
            <Stat label="DAU" value={formatCount(page.totals.dau)} detail="Active last 24 h" />
            <Stat label="WAU" value={formatCount(page.totals.wau)} detail="Active last 7 days" />
            <Stat
              label="MAU"
              value={formatCount(page.totals.mau)}
              detail={`${formatCount(page.totals.newUsers)} new in range`}
            />
          </dl>
        </Panel>

        <ExperiencePanel
          experience={experience}
          userHref={(id) => `/users/detail?${buildQuery(filters, { id })}`}
          segmentHref={(value) =>
            `/users?${buildQuery(filters, { segment: value ?? NO_SEGMENT, q: query })}`
          }
        />

        <SegmentPanel
          segments={page.segments}
          selected={segment}
          hrefFor={(value) => `/users?${buildQuery(filters, { segment: value, q: query })}`}
        />

        <form action="/users" method="get" className="flex items-center gap-2">
          {[...toSearchParams(filters)].map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
          {segment && <input type="hidden" name="segment" value={segment} />}
          <label htmlFor="user-search" className="sr-only">
            Search users
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
            <input
              id="user-search"
              name="q"
              type="search"
              defaultValue={query ?? ''}
              maxLength={MAX_EVENT_SEARCH_LENGTH}
              placeholder="Search by user id or phone"
              className="h-8 w-64 rounded-md border border-line-strong bg-night pr-3 pl-8 text-xs text-ink placeholder:text-ink-3 outline-none transition-colors hover:border-ink-3 focus:border-focus focus:ring-2 focus:ring-focus/30"
            />
          </div>
          <button
            type="submit"
            className="h-8 rounded-md border border-line-strong px-3 text-xs font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
          >
            Search
          </button>
          {query && (
            <Link
              href={`/users?${buildQuery(filters, { segment })}`}
              className="text-xs text-ink-3 hover:text-ink"
            >
              Clear
            </Link>
          )}
        </form>

        <Panel
          title={segment ? `Active users in ${segmentLabel(segment)}` : 'Active users'}
          description={`${rangeLabel(filters.range)}, most recently active first. Anonymous sessions are not listed.`}
        >
          {page.users.length === 0 ? (
            <p className="px-5 pt-3 pb-5 text-sm text-ink-2">
              No identified users in this range. Users appear once your app calls{' '}
              <code className="font-mono text-xs text-ink">{'Observe.setUser({ id })'}</code> after
              sign-in. Sessions without a user id are counted under Sessions, not here.
            </p>
          ) : (
            <UserTable users={page.users} filters={filters} now={now.getTime()} />
          )}
          {(page.cursor || params.cursor) && (
            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
              <p className="text-2xs text-ink-3">
                Newest activity first, {USERS_PAGE_SIZE} users per page
              </p>
              <div className="flex items-center gap-3 text-xs">
                {params.cursor && (
                  <Link
                    href={`/users?${buildQuery(filters, { segment, q: query })}`}
                    className="text-ink-3 hover:text-ink"
                  >
                    Back to newest
                  </Link>
                )}
                {page.cursor && (
                  <Link
                    href={`/users?${buildQuery(filters, { cursor: page.cursor, q: query, segment })}`}
                    className="font-medium text-ink hover:underline"
                  >
                    Older users
                  </Link>
                )}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </OverviewFrame>
  );
}

function buildQuery(
  filters: ReturnType<typeof parseOverviewFilters>,
  extra: Record<string, string | null | undefined>,
): string {
  const query = toSearchParams(filters);
  for (const [key, value] of Object.entries(extra)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  return query.toString();
}

function UserTable({
  users,
  filters,
  now,
}: {
  users: Awaited<ReturnType<typeof listUsers>>['users'];
  filters: ReturnType<typeof parseOverviewFilters>;
  now: number;
}) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[58rem] text-left text-xs">
        <thead className="border-y border-line text-ink-3">
          <tr>
            <th scope="col" className="w-[30%] px-5 py-2 font-medium">
              User
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Segment
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Sessions
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Crashes
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Errors
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Events
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Last device
            </th>
            <th scope="col" className="px-5 py-2 text-right font-medium">
              Last seen
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const detail = `/users/detail?${buildQuery(filters, { id: user.userId })}`;
            return (
              <tr
                key={user.userId}
                className="border-b border-line last:border-b-0 hover:bg-raised/40"
              >
                <td className="px-5 py-3">
                  <Link
                    href={detail}
                    className="block wrap-anywhere font-mono text-xs font-medium text-ink hover:underline"
                    title={user.userId}
                  >
                    {user.phone ?? user.userId}
                  </Link>
                  <p className="mt-0.5 text-2xs text-ink-3">
                    {user.phone && <span className="font-mono">{user.userId}, </span>}
                    {formatCount(user.projects)} {user.projects === 1 ? 'project' : 'projects'},{' '}
                    {user.appVersion ?? 'n/a'}
                  </p>
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {user.segment ? (
                    <span className="rounded bg-raised px-1.5 py-0.5 text-2xs font-medium text-ink-2 uppercase">
                      {user.segment}
                    </span>
                  ) : (
                    <span className="text-2xs text-ink-3">n/a</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap text-ink tabular">
                  {formatCount(user.sessions)}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap tabular">
                  {user.crashedSessions > 0 ? (
                    <span className="text-critical tabular">
                      {formatCount(user.crashedSessions)}
                    </span>
                  ) : (
                    <span className="text-ink-3 tabular">0</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap text-ink-2 tabular">
                  {formatCount(user.errors)}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap text-ink-2 tabular">
                  {formatCount(user.events)}
                </td>
                <td className="px-3 py-3 whitespace-nowrap text-ink-2">{user.device ?? 'n/a'}</td>
                <td className="px-5 py-3 text-right whitespace-nowrap text-ink-3 tabular">
                  <time
                    dateTime={user.lastSeen.toISOString()}
                    title={formatDateTime(user.lastSeen)}
                  >
                    {timeAgo(user.lastSeen, now)}
                  </time>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function segmentLabel(segment: string | null): string {
  return !segment || segment === NO_SEGMENT ? 'No segment' : segment.toUpperCase();
}

/**
 * Users per segment (kyc, kya, ftth, merchant...): the segment the app passed to
 * Observe.setUser, or the "segment:" prefix of its user ids. Each card filters.
 */
function SegmentPanel({
  segments,
  selected,
  hrefFor,
}: {
  segments: SegmentSummary[];
  selected: string | null;
  hrefFor: (segment: string | null) => string;
}) {
  if (segments.length === 0) return null;
  const total = segments.reduce((sum, entry) => sum + entry.users, 0);
  return (
    <Panel
      title="Users by segment"
      description="From the segment passed to Observe.setUser, or the prefix of ids such as kyc. Select one to filter."
    >
      <ul className="mt-3 grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
        <SegmentCard
          label="All segments"
          users={total}
          detail={`${formatCount(segments.length)} segments`}
          href={hrefFor(null)}
          selected={!selected}
        />
        {segments.map((entry) => {
          const value = entry.segment ?? NO_SEGMENT;
          return (
            <SegmentCard
              key={value}
              label={segmentLabel(entry.segment)}
              users={entry.users}
              detail={`${formatCount(entry.activeLast24h)} active in 24 h, ${formatCompact(entry.sessions)} ${entry.sessions === 1 ? 'session' : 'sessions'}`}
              href={hrefFor(value)}
              selected={selected === value}
            />
          );
        })}
      </ul>
    </Panel>
  );
}

function SegmentCard({
  label,
  users,
  detail,
  href,
  selected,
}: {
  label: string;
  users: number;
  detail: string;
  href: string;
  selected: boolean;
}) {
  return (
    <li className="bg-panel">
      <Link
        href={href}
        aria-current={selected ? 'true' : undefined}
        className={`flex h-full flex-col gap-1 px-5 py-3.5 transition-colors hover:bg-raised/60 ${
          selected ? 'bg-raised shadow-[inset_0_-2px_0_0_var(--color-ink)]' : ''
        }`}
      >
        <span className="text-2xs font-medium tracking-wide text-ink-3 uppercase">{label}</span>
        <span className="font-wide text-lg font-semibold tracking-tight text-ink tabular">
          {formatCount(users)}{' '}
          <span className="text-xs font-normal text-ink-3">{users === 1 ? 'user' : 'users'}</span>
        </span>
        <span className="text-2xs text-ink-3">{detail}</span>
      </Link>
    </li>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="flex flex-col gap-1 border-line px-5 py-4 max-sm:border-b max-sm:odd:border-r">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="font-wide text-lg font-semibold tracking-tight text-ink">{value}</dd>
      <dd className="wrap-anywhere text-2xs text-ink-3" title={detail}>
        {detail}
      </dd>
    </div>
  );
}

function UsersSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-24 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-8 w-96 motion-safe:animate-pulse rounded-md bg-raised" />
      <div className="h-80 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
