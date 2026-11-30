import Link from 'next/link';
import { IssuesIcon, NetworkIcon, PerformanceIcon, SessionsIcon } from '@/components/icons';
import {
  CtaBlock,
  heroButtonClass,
  IncludedPoint,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { PlanCard } from '@/components/marketing/plan-card';
import { planCards } from '@/components/marketing/pricing-data';
import {
  IssueRows,
  LaunchChart,
  RequestRows,
  SessionsChart,
  SessionTimeline,
} from '@/components/marketing/product-window';
import { CountUp, Reveal } from '@/components/marketing/reveal';

export const metadata = {
  title: {
    absolute: 'Mobile Observability — crashes, errors and startup performance for React Native',
  },
  description:
    'Know every crash back to the session that caused it. Errors, launch times, network and releases for React Native and Expo apps — self-hosted or on our cloud.',
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <FactStrip />
      <FeatureRows />
      <HowItWorks />
      <PricingTeaser />
      <Faq />
      <ClosingCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-line">
      {/* The aurora: two soft gradients drifting behind the content (CSS only). */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="m-drift-a absolute -top-32 left-[8%] h-96 w-[36rem] rounded-full bg-series/15 blur-3xl" />
        <div className="m-drift-b absolute top-24 right-[4%] h-80 w-[30rem] rounded-full bg-good/10 blur-3xl" />
      </div>
      <div className="mx-auto grid w-full max-w-7xl gap-14 px-5 pt-16 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-14 lg:pt-24 lg:pb-28">
        <div>
          <p className="m-fade inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs font-medium text-ink-2">
            <span aria-hidden="true" className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-good/60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-good" />
            </span>
            Built for React Native and Expo
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-6 text-5xl leading-[0.98] font-semibold tracking-tight text-ink text-balance sm:text-6xl lg:text-[4.25rem]">
            Every crash, traced back to <span className="m-gradient">the session</span> that caused
            it.
          </h1>
          <p className="m-rise m-delay-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-2 sm:text-xl">
            Crashes with readable stack traces, the requests around them, the session they happened
            in — and the launch times your users feel.
          </p>
          <div className="m-rise m-delay-3 mt-9 flex flex-wrap items-center gap-4">
            <Link href="/signup" className={`${heroButtonClass} m-cta`}>
              Start free
              <span aria-hidden="true">→</span>
            </Link>
            <Link href="/docs/quickstart" className={quietButtonClass}>
              Read the quickstart
            </Link>
          </div>
          <p className="m-fade m-delay-4 mt-5 text-sm text-ink-3">
            Free plan, no card. First issue on your dashboard in minutes.
          </p>
        </div>

        {/* The product window, floating over its glow. */}
        <div className="m-fade m-delay-2 relative lg:justify-self-end">
          <div aria-hidden="true" className="m-glow" />
          <Reveal className="m-float">
            <ProductWindow>
              <div className="flex w-full flex-col gap-5 p-5 sm:p-6">
                <div className="flex flex-col gap-2">
                  <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">
                    Top issues
                  </p>
                  <IssueRows />
                </div>
                <div className="flex flex-col gap-2">
                  <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">
                    Sessions · 24 h
                  </p>
                  <SessionsChart />
                </div>
              </div>
            </ProductWindow>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** A fake product window: chrome on top, any content below. */
function ProductWindow({ children }: { children: React.ReactNode }) {
  return (
    <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-critical/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-good/70" />
        </div>
        <span className="font-wide text-2xs font-semibold tracking-tight text-ink-3">
          Mobile Observability
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-2 py-0.5 text-2xs font-medium text-good">
          <span className="m-pulse size-1.5 rounded-full bg-good" />
          live
        </span>
      </div>
      {children}
    </div>
  );
}

/** Honest product facts, counted up when they scroll into view. */
function FactStrip() {
  const facts = [
    { value: 2, suffix: '', label: 'environment variables to start' },
    { value: 5, suffix: ' min', label: 'to the first issue on the dashboard' },
    { value: 90, suffix: ' days', label: 'of retention on the top plan' },
    { value: 1, suffix: '', label: 'container to run it yourself' },
  ];
  return (
    <section className="border-b border-line bg-panel/40">
      <Reveal className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 py-12 lg:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-1">
              <dd className="font-wide text-3xl font-semibold tracking-tight text-ink tabular sm:text-4xl">
                <CountUp value={fact.value} suffix={fact.suffix} />
              </dd>
              <dt className="text-sm text-ink-3">{fact.label}</dt>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}

/** The four features as alternating rows, each with its own mini product UI. */
function FeatureRows() {
  return (
    <section id="features" className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            kicker="Four pages, one story"
            title="From a crash to its cause"
            body="Telemetry is stored in one shape, so the pages answer each other. An issue opens with the sessions it hit; a session opens with the requests it made."
          />
        </Reveal>
        <div className="mt-14 flex flex-col gap-16 lg:gap-24">
          <FeatureRow
            icon={<IssuesIcon />}
            href="/features/crashes"
            title="Crashes & errors"
            body="Identical crashes group into one issue with its stack resolved against the source maps your CI uploaded. Fix the top item, fix hundreds of sessions."
            points={[
              'Symbolicated traces, regression markers',
              'Breadcrumbs in order, capped on device',
            ]}
            mock={
              <MiniWindow title="Issues · checkout-flow">
                <IssueRows />
              </MiniWindow>
            }
          />
          <FeatureRow
            flip
            icon={<NetworkIcon />}
            href="/features/network"
            title="Network"
            body="Every request with status, method and path — and a clear answer when a fetch fails: an answered 500 is an API problem, a refused connection is a network problem."
            points={['Grouped by your API segments', 'Full URLs and bodies opt-in, on Enterprise']}
            mock={
              <MiniWindow title="Network · checkout-flow">
                <RequestRows />
              </MiniWindow>
            }
          />
          <FeatureRow
            icon={<SessionsIcon />}
            href="/features/sessions"
            title="Sessions & users"
            body="A session starts when the app starts and carries everything: the user and their segments, the screens, the requests, the errors. A user report is one click from the case file."
            points={['Users per segment, filterable', 'Phone numbers masked on device']}
            mock={
              <MiniWindow title="Session · 231880000004">
                <SessionTimeline />
              </MiniWindow>
            }
          />
          <FeatureRow
            flip
            icon={<PerformanceIcon />}
            href="/features/performance"
            title="Performance & releases"
            body="Cold launch from process start to first render, against targets you set. The release view shows adoption, crash-free rate and launch time per version — so you see which release regressed before your users tell you."
            points={[
              'Cold launch p75 with a target line, per screen and per version',
              'Alerts on launch time, checked server-side',
              'Update and bare builds both supported',
            ]}
            mock={
              <MiniWindow title="Releases · checkout-flow">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-night px-2.5 py-1 font-mono text-2xs font-semibold text-ink">
                      v2.5.1
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-2.5 py-1 text-2xs font-medium text-good ring-1 ring-good/30 ring-inset">
                      ✓ Crash-free 99.97%
                    </span>
                  </div>
                  <LaunchChart />
                </div>
              </MiniWindow>
            }
          />
        </div>
      </div>
    </section>
  );
}

function FeatureRow({
  icon,
  title,
  body,
  points,
  href,
  mock,
  flip,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  points: string[];
  href: string;
  mock: React.ReactNode;
  flip?: boolean;
}) {
  return (
    <div
      className={`grid items-center gap-10 lg:grid-cols-2 lg:gap-16 ${flip ? 'lg:[&>*:first-child]:order-2' : ''}`}
    >
      <Reveal>
        <div className="flex flex-col gap-5">
          <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-panel text-ink-2">
            {icon}
          </span>
          <h3 className="font-wide text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {title}
          </h3>
          <p className="text-base leading-relaxed text-ink-2">{body}</p>
          <ul className="flex flex-col gap-1.5">
            {points.map((point) => (
              <IncludedPoint key={point}>{point}</IncludedPoint>
            ))}
          </ul>
          <Link
            href={href}
            className="m-cta flex w-fit items-center gap-1.5 text-sm font-medium text-series hover:underline"
          >
            Explore {title.split(' ')[0]?.toLowerCase()} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Reveal>
      <Reveal className="m-delay-2">
        <div className="m-lift rounded-2xl">{mock}</div>
      </Reveal>
    </div>
  );
}

function MiniWindow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="border-b border-line px-4 py-2.5 text-2xs font-medium text-ink-3">
        {title}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

const STEPS = [
  'npx expo install @mobile-observability/react-native',
  '',
  'Observe.configure({',
  '  apiKey: process.env.EXPO_PUBLIC_MOBS_KEY,',
  '  endpoint: process.env.EXPO_PUBLIC_MOBS_ENDPOINT,',
  '});',
];

function HowItWorks() {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            kicker="How it works"
            title="Two variables, one morning"
            body="The SDK wraps what your app already does — fetch, navigation, error boundaries. Offline envelopes wait for a connection; a runaway breadcrumb list can never flood your quota."
          />
        </Reveal>
        <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
          <ol className="flex flex-col gap-0">
            {[
              {
                title: 'Add the SDK',
                body: 'One package, no native build step — works in Expo Go and bare workflows.',
              },
              {
                title: 'Paste two variables',
                body: 'The dashboard URL and the project ingest key. The key is public by design.',
              },
              {
                title: 'Watch it fill in',
                body: 'Sessions land in seconds; upload source maps from CI and the traces read like code.',
              },
            ].map((step, index) => (
              <Reveal key={step.title} className={`${index > 0 ? 'm-delay-2' : ''}`}>
                <li className="relative flex gap-5 pb-8">
                  {/* The connector draws itself when in view. */}
                  {index < 2 && (
                    <span
                      aria-hidden="true"
                      className="m-line absolute top-12 left-5 h-full w-px origin-top bg-line-strong"
                    />
                  )}
                  <span className="z-10 flex size-10 shrink-0 items-center justify-center rounded-full border border-line-strong bg-panel text-base font-semibold text-ink">
                    {index + 1}
                  </span>
                  <div className="pt-1.5">
                    <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-2">{step.body}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
          <Reveal className="m-delay-2">
            <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-night">
              <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                <span className="size-2.5 rounded-full bg-critical/70" />
                <span className="size-2.5 rounded-full bg-warning/70" />
                <span className="size-2.5 rounded-full bg-good/70" />
                <span className="ml-2 font-mono text-2xs text-ink-3">app/_layout.tsx</span>
              </div>
              <pre className="p-5 font-mono text-xs leading-7 text-ink-2">
                {STEPS.map((line, index) => (
                  <span
                    key={line || 'blank'}
                    className={`m-type block ${index === 0 ? '' : ['m-i-1', 'm-i-2', 'm-i-3', 'm-i-4', 'm-i-5'][index - 1]}`}
                  >
                    {line || ' '}
                  </span>
                ))}
              </pre>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function PricingTeaser() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            kicker="Pricing"
            title="Start free, upgrade when it sticks"
            body="Every plan includes the whole product. Paid plans raise the ceilings and start with a 7-day trial — no feature is held hostage."
            center
          />
        </Reveal>
        <div className="mt-12 grid items-stretch gap-6 md:grid-cols-3">
          {planCards().map((plan, index) => (
            <Reveal key={plan.id} className={['', 'm-delay-2 lg:-my-3', 'm-delay-4'][index]}>
              <PlanCard
                plan={plan}
                featured={plan.id === 'starter'}
                cta={
                  plan.id === 'free'
                    ? { href: '/signup', label: 'Start free', primary: true }
                    : { href: `/signup?plan=${plan.id}`, label: `Start with ${plan.name}` }
                }
              />
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-10 flex justify-center">
          <Link href="/pricing" className={quietButtonClass}>
            Compare the plans
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

function Faq() {
  const faq = [
    {
      q: 'What does the SDK capture?',
      a: 'Crashes and caught errors with stack traces, breadcrumbs and sessions; cold-launch and navigation timings; fetch and XMLHttpRequest traffic; log events you call. Size limits are enforced on device, so nothing can flood your quota.',
    },
    {
      q: 'Can I self-host?',
      a: 'Yes. One Docker image and a Postgres database. Self-hosted instances have no plans or limits — invite-only and unlimited.',
    },
    {
      q: 'What does "your telemetry stays yours" mean?',
      a: 'No third-party processor sits between your app and the dashboard. Envelopes go to your own deployment, live in your own database, and the retention purge deletes them on the schedule you choose.',
    },
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
        <Reveal>
          <SectionHeading kicker="FAQ" title="Questions you probably have" />
        </Reveal>
        <div className="mt-10 flex flex-col border-t border-line">
          {faq.map((entry) => (
            <Reveal key={entry.q}>
              <details className="group border-b border-line">
                <summary className="flex cursor-pointer items-center justify-between gap-4 py-5 text-base font-medium text-ink marker:content-['']">
                  {entry.q}
                  <span
                    aria-hidden="true"
                    className="text-ink-3 transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-ink-2">{entry.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section>
      <CtaBlock
        title="The next crash doesn't have to be a mystery."
        body="Create a project, add the SDK, and watch the first session land — on the free plan, without a card."
      />
    </section>
  );
}
