/**
 * The four feature pages, one template (T12). Content only — the template
 * lives in src/app/(marketing)/features/[slug]/page.tsx.
 */
export interface FeatureContent {
  slug: 'crashes' | 'network' | 'sessions' | 'performance';
  name: string;
  title: string;
  description: string;
  /** The promise the page leads with. */
  headline: string;
  body: string;
  /** What the reader gets, shown as a ticked list. */
  points: string[];
  /** One concrete story, to make it feel real. */
  story: { situation: string; outcome: string };
  /** Which dashboard page shows it. */
  page: string;
}

export const FEATURES: FeatureContent[] = [
  {
    slug: 'crashes',
    name: 'Crashes & errors',
    title: 'Crashes & errors',
    description:
      'Grouped issues with symbolicated stack traces, breadcrumbs and the session that hit them, for React Native, Expo and Flutter apps.',
    headline: 'Readable crashes, grouped into work you can finish.',
    body: 'Every crash and caught error arrives with its stack resolved against the source maps your CI uploaded, or the file and line Dart reported, plus the breadcrumbs that led to it and the attributes of the session it happened in. Identical crashes group into one issue, so fixing the top item fixes hundreds of sessions.',
    points: [
      'Fatal and non-fatal errors grouped by cause, with regression markers when a fixed issue comes back',
      'Symbolicated stack traces from the source maps of your builds (EAS builds supported), or Dart traces with their file and line',
      'Breadcrumbs: navigation, network calls and log events, in order, capped on device',
      'Resolve or ignore an issue; a resolved issue that comes back is flagged as a regression',
      'Alert rules on crash-free rate and API error rate, re-checked on the server as data arrives',
    ],
    story: {
      situation:
        'A payment screen starts crashing on one device family after an update. Fourteen sessions share the same fatal exception, all after the same screen.',
      outcome:
        'The issue page shows the symbolicated frame, the breadcrumbs show the payment sheet mounting twice, and the release marker shows which version introduced it.',
    },
    page: 'Issues',
  },
  {
    slug: 'network',
    name: 'Network',
    title: 'Network',
    description:
      'Every request from your app with its status, method and path, and a clear answer when a fetch fails: bad API or bad network.',
    headline: 'Know whether the API failed or the network did.',
    body: 'The SDK captures fetch and XMLHttpRequest in React Native, and dart:io requests in Flutter, so every request appears with its status, method and path, next to the user segment that sent it. A failed request says which: an answered 500 is an API problem, a refused connection is a network problem, and the two never get mixed up.',
    points: [
      'Requests per user segment, with failure rates and p50 / p95 latency',
      'Per-session request traces, in order, next to the errors of the same session',
      'Credential-like keys and query values (tokens, passwords, OTPs, PINs) redacted on device',
      'Full request URLs and response bodies available on the Enterprise plan, opt-in per project',
      'p95 next to the median, so the slow tail shows instead of hiding in an average',
    ],
    story: {
      situation:
        'Checkout conversions drop in one region. The network page shows the payment API answering 200 while the identity API times out.',
      outcome:
        'The trace proves the API never answered, so the fix is a timeout on the SDK side, not a retry storm against a healthy endpoint.',
    },
    page: 'Network',
  },
  {
    slug: 'sessions',
    name: 'Sessions & users',
    title: 'Sessions & users',
    description:
      'Follow one session end to end: the user and segment it belongs to, the screens it visited and the crash it ended with.',
    headline: 'One session, the whole story, one page.',
    body: 'A session starts when the app starts and carries everything: the user and their segment, the screens visited, the requests made, the errors thrown. When a user reports a problem, their session is the case file: open it and read what happened, in order.',
    points: [
      'Users per segment, filterable: find "all merchants in the KYC flow" in one click',
      'Session timelines: navigation, network and errors interleaved in one list',
      'Crash-free sessions as the health signal, per project and per release',
      'No phone number unless you send one: identifying data goes out only when you decide',
      'Segments you define, such as a product line or a role, in your own vocabulary',
    ],
    story: {
      situation:
        'A user writes in: "the app logged me out mid-checkout". You have their segment and their session id.',
      outcome:
        'Their session shows a 401 from the token refresh call right after a background sync, and the fix ships the same day.',
    },
    page: 'Sessions',
  },
  {
    slug: 'performance',
    name: 'Performance & releases',
    title: 'Performance & releases',
    description:
      'Cold launch and navigation timings against the targets you set, with a release view that shows which version regressed.',
    headline: 'The speed your users feel, on a number you can watch.',
    body: 'The SDK measures cold launch from process start to first render and times every navigation. Targets come from the protocol defaults or your own numbers, so the dashboard answers a yes/no question: is the app as fast as we promised?',
    points: [
      'Cold launch p75 with a target line, so a slowdown shows before users complain',
      'Navigation timings per screen, so slow screens name themselves',
      'Releases page: adoption, crash-free rate and launch time per app version',
      'Alerts on cold launch p75, re-checked on the server; firing alerts lead the overview',
      'Update and bare builds both supported; releases are tagged from your build pipeline',
    ],
    story: {
      situation:
        'A release doubles the size of a list screen. Cold launch is unchanged, so dashboards that only track startup stay green.',
      outcome:
        'The performance page shows the navigation p75 of that screen tripling against its target, and the release marker points at the version that did it.',
    },
    page: 'Performance',
  },
];

export function featureForSlug(slug: string): FeatureContent | null {
  return FEATURES.find((feature) => feature.slug === slug) ?? null;
}
