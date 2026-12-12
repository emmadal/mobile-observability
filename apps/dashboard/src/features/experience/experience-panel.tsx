import Link from 'next/link';
import { Panel } from '@/components/ui';
import { formatCount, formatDateTime, timeAgo } from '@/features/telemetry/format';
import { FAILED_REQUESTS_THRESHOLD, frustrationReasons, SCORE_BANDS, scoreBand } from './model';
import type { Experience, UserToCallBack } from './service';

const BAND_TONES = {
  good: 'text-good',
  fair: 'text-warning',
  poor: 'text-critical',
} as const;

function Score({ score, size = 'lg' }: { score: number | null; size?: 'lg' | 'sm' }) {
  if (score === null) return <span className="text-ink-3">–</span>;
  const band = scoreBand(score);
  return (
    <span className={`tabular ${BAND_TONES[band]}`}>
      <span
        className={
          size === 'lg' ? 'font-wide text-3xl font-semibold tracking-tight' : 'font-semibold'
        }
      >
        {score}
      </span>
      <span className={size === 'lg' ? 'ml-1 text-sm text-ink-3' : 'text-2xs text-ink-3'}>
        /100 {SCORE_BANDS[band].label.toLowerCase()}
      </span>
    </span>
  );
}

/**
 * The experience score and the users support should call back: those with
 * the most frustrated sessions (crash, freeze, rage tap, failing network).
 */
export function ExperiencePanel({
  experience,
  userHref,
  segmentHref,
}: {
  experience: Experience;
  userHref: (userId: string) => string;
  segmentHref: (segment: string | null) => string;
}) {
  const reasons = [
    { label: 'Crashed', value: experience.reasons.crashed },
    { label: 'Froze', value: experience.reasons.froze },
    { label: 'Rage taps', value: experience.reasons.rageTap },
    {
      label: `${FAILED_REQUESTS_THRESHOLD}+ failed requests`,
      value: experience.reasons.failingNetwork,
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
      <Panel
        title="Experience score"
        description="Share of sessions without a crash, a freeze, a rage tap or repeated failed requests."
      >
        <div className="flex flex-col gap-4 px-5 pt-3 pb-5">
          <div className="flex items-baseline justify-between gap-3">
            <Score score={experience.score} />
            <span className="text-2xs text-ink-3">
              {formatCount(experience.frustrated)} frustrated of {formatCount(experience.sessions)}{' '}
              sessions
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {reasons.map((reason) => (
              <div key={reason.label} className="flex justify-between gap-2">
                <dt className="text-ink-3">{reason.label}</dt>
                <dd className="text-ink-2 tabular">{formatCount(reason.value)}</dd>
              </div>
            ))}
          </dl>
          {experience.segments.length > 0 && (
            <ul className="flex flex-col gap-1.5 border-t border-line pt-3">
              {experience.segments.map((segment) => (
                <li
                  key={segment.segment ?? '-'}
                  className="flex items-center justify-between gap-3"
                >
                  <Link
                    href={segmentHref(segment.segment)}
                    className="text-2xs font-medium text-ink-2 uppercase hover:text-ink"
                  >
                    {segment.segment ?? 'No segment'}
                  </Link>
                  <span className="flex items-center gap-3 text-xs">
                    <span className="text-2xs text-ink-3 tabular">
                      {formatCount(segment.sessions)} sessions
                    </span>
                    <Score score={segment.score} size="sm" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
      <Panel
        title="Users to call back"
        description="The identified users with the most frustrated sessions in the range: reach out before they churn."
      >
        {experience.callBack.length === 0 ? (
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            No identified user had a frustrated session in this range.
          </p>
        ) : (
          <CallBackTable users={experience.callBack} userHref={userHref} />
        )}
      </Panel>
    </div>
  );
}

function CallBackTable({
  users,
  userHref,
}: {
  users: UserToCallBack[];
  userHref: (userId: string) => string;
}) {
  const now = Date.now();
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-xs">
        <thead className="border-y border-line text-ink-3">
          <tr>
            <th scope="col" className="px-5 py-2 font-medium">
              User
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Frustrated
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              What went wrong
            </th>
            <th scope="col" className="px-5 py-2 text-right font-medium">
              Last seen
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => (
            <tr key={user.userId} className="border-b border-line last:border-b-0">
              <td className="px-5 py-3">
                <Link
                  href={userHref(user.userId)}
                  className="font-mono font-medium wrap-anywhere text-ink hover:underline"
                >
                  {user.phone ?? user.userId}
                </Link>
                <p className="mt-0.5 text-2xs text-ink-3">
                  {user.phone && <span className="font-mono">{user.userId}</span>}
                  {user.segment && (
                    <span className="ml-1.5 rounded bg-raised px-1.5 py-0.5 font-medium text-ink-2 uppercase">
                      {user.segment}
                    </span>
                  )}
                </p>
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap tabular">
                <span className="font-semibold text-critical">{formatCount(user.frustrated)}</span>
                <span className="text-ink-3"> / {formatCount(user.sessions)}</span>
              </td>
              <td className="px-3 py-3 text-ink-2">
                {frustrationReasons({
                  crashed: user.crashed > 0,
                  hangs: user.hangs,
                  rageTaps: user.rageTaps,
                  failedRequests: user.failedRequests,
                })
                  .map((reason) =>
                    reason === 'Crashed' && user.crashed > 1 ? `Crashed ${user.crashed}×` : reason,
                  )
                  .join(', ') || 'Repeated failures'}
              </td>
              <td className="px-5 py-3 text-right whitespace-nowrap text-ink-3 tabular">
                <time dateTime={user.lastSeen.toISOString()} title={formatDateTime(user.lastSeen)}>
                  {timeAgo(user.lastSeen, now)}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
