import Link from 'next/link';
import { IssuesIcon, NetworkIcon, PerformanceIcon, SessionsIcon } from '@/components/icons';
import {
  CtaBlock,
  heroButtonClass,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { IncludedPoint, ProductMock } from '@/components/marketing/product-mock';
import { formatLimit, PLANS } from '@/lib/billing/plans';

export const metadata = {
  title: {
    absolute: 'Mobile Observability — crashes, errors and startup performance for React Native',
  },
  description:
    'Know every crash back to the session that caused it. Errors, launch times, network and releases for React Native and Expo apps — self-hosted or on our cloud.',
};

const FEATURES = [
  {
    href: '/features/crashes',
    icon: <IssuesIcon />,
    title: 'Crashes & errors',
    body: 'Grouped issues with symbolicated stack traces, breadcrumbs and the session that hit them. Source maps upload from CI in one command.',
  },
  {
    href: '/features/network',
    icon: <NetworkIcon />,
    title: 'Network',
    body: 'Every request with status, method and path — and when a fetch failed, whether the API answered badly or the network dropped.',
  },
  {
    href: '/features/sessions',
    icon: <SessionsIcon />,
    title: 'Sessions & users',
    body: 'Follow one session end to end: the screen it started on, the requests it made and the crash it ended with.',
  },
  {
    href: '/features/performance',
    icon: <PerformanceIcon />,
    title: 'Performance & releases',
    body: 'Cold launch, p75, against targets you set. See which release regressed before your users tell you.',
  },
] as const;

const FAQ = [
  {
    q: 'What does the SDK capture?',
    a: 'Crashes and caught errors with stack traces, breadcrumbs and sessions; cold-launch and navigation timings; fetch and XMLHttpRequest traffic; log events. Size limits are enforced on device, so a runaway breadcrumb list can never flood your quota.',
  },
  {
    q: 'Can I self-host?',
    a: 'Yes. One Docker image and a Postgres database. Self-hosted instances have no plans or limits — set the billing flags off and everything is unlimited, invite-only.',
  },
  {
    q: 'What does "your telemetry stays yours" mean?',
    a: 'No third-party processor sits between your app and the dashboard. Envelopes go to your own deployment, are stored in your own database, and the retention purge deletes them on the schedule you choose.',
  },
  {
    q: 'How is this different from a hosted error tracker?',
    a: 'Sessions, users and network traces sit next to the crashes, so the question "what happened in this session?" has one answer. And the whole thing fits in one container you can read.',
  },
];

export default function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <SdkSnippet />
      <HowItWorks />
      <Privacy />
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
      <div className="mx-auto grid w-full max-w-7xl gap-16 px-5 py-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:py-28">
        <div>
          <p className="m-fade text-xs font-semibold tracking-[0.2em] text-series uppercase">
            For React Native and Expo
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-5 text-5xl leading-[0.98] font-semibold tracking-tight text-ink text-balance sm:text-6xl lg:text-7xl">
            Every crash, traced back to the session that caused it.
          </h1>
          <p className="m-rise m-delay-2 mt-7 max-w-xl text-lg leading-relaxed text-ink-2 sm:text-xl">
            Mobile Observability watches your app from the inside: crashes with readable stack
            traces, the requests around them, the session they happened in, and the launch times
            your users feel.
          </p>
          <div className="m-rise m-delay-3 mt-10 flex flex-wrap items-center gap-4">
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
        <div className="m-fade m-delay-2 lg:justify-self-end">
          <div className="m-float">
            <ProductMock />
          </div>
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading
          kicker="Four pages, one story"
          title="From a crash to its cause"
          body="Telemetry is stored in one shape, so the pages answer each other. An issue opens with the sessions it hit; a session opens with the requests it made."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((feature, index) => (
            <Link
              key={feature.href}
              href={feature.href}
              className={`m-scroll m-lift group flex flex-col gap-4 rounded-2xl border border-line bg-panel p-7`}
            >
              <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-raised/50 text-ink-2 transition-colors group-hover:text-series">
                {feature.icon}
              </span>
              <span>
                <span className="block text-lg font-semibold text-ink">{feature.title}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-ink-2">
                  {feature.body}
                </span>
              </span>
              <span className="m-cta mt-auto flex items-center gap-1.5 text-sm font-medium text-series group-hover:underline">
                Learn more <span aria-hidden="true">→</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

const SNIPPET = `npx expo install @mobile-observability/react-native

// app/_layout.tsx
import Observe from '@mobile-observability/react-native';

Observe.configure({
  apiKey: process.env.EXPO_PUBLIC_MOBS_KEY,
  endpoint: process.env.EXPO_PUBLIC_MOBS_ENDPOINT,
});`;

function SdkSnippet() {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-24">
        <div>
          <SectionHeading
            kicker="Two lines"
            title="Instrumented before your coffee cools"
            body="The SDK wraps what your app already does — fetch, navigation, error boundaries — so configure it once and the dashboard fills itself."
          />
          <ul className="mt-6 flex flex-col gap-2">
            <IncludedPoint>
              No native build step; works in Expo Go and bare workflows.
            </IncludedPoint>
            <IncludedPoint>Offline buffering: envelopes wait for a connection.</IncludedPoint>
            <IncludedPoint>
              Source maps upload in CI with <code className="font-mono text-ink">npx mobs</code>.
            </IncludedPoint>
          </ul>
        </div>
        <pre className="m-fade overflow-x-auto rounded-[10px] border border-line bg-night p-5 font-mono text-xs leading-relaxed text-ink-2">
          {SNIPPET}
        </pre>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: 'Your app sends envelopes',
      body: 'The SDK batches crashes, timings and requests into signed envelopes and ships them to your ingest endpoint.',
    },
    {
      title: 'The platform groups them',
      body: 'Errors become issues with symbols resolved from your source maps; requests and timings join the session they belong to.',
    },
    {
      title: 'You see it in seconds',
      body: 'The overview answers "is anything on fire?" and every other page answers "why?". Alerts ping you when a metric crosses its line.',
    },
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading
          kicker="How it works"
          title="Ship it, watch it, fix it"
          body="One SDK, one ingest endpoint, one dashboard. Nothing else to run."
        />
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className={`m-scroll flex flex-col gap-3`}>
              <span className="flex size-10 items-center justify-center rounded-full border border-line-strong bg-panel text-base font-semibold text-ink">
                {index + 1}
              </span>
              <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
              <p className="text-sm leading-relaxed text-ink-2">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Privacy() {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading
          kicker="Privacy by design"
          title="Redaction at the source"
          body="Phones, tokens and request bodies are redacted on device, before an envelope ever leaves the app. Full URLs and bodies are opt-in, per plan, and you can pause collection per project at any time."
        />
        <ul className="mt-6 grid gap-2 sm:grid-cols-2">
          <IncludedPoint>
            Phone numbers masked by default; the raw value never leaves the device.
          </IncludedPoint>
          <IncludedPoint>Request bodies captured only when you turn them on.</IncludedPoint>
          <IncludedPoint>
            Data lives in your database, deleted on your retention schedule.
          </IncludedPoint>
          <IncludedPoint>
            The ingest key is public by design; the upload token is not.
          </IncludedPoint>
        </ul>
      </div>
    </section>
  );
}

function PricingTeaser() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <SectionHeading
          kicker="Pricing"
          title="Start free, upgrade when it sticks"
          body="Every plan includes the whole product. Paid plans raise the ceilings and start with a 7-day trial — no feature is held hostage."
        />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {Object.values(PLANS).map((plan, index) => (
            <div
              key={plan.id}
              className={`m-scroll m-lift flex flex-col gap-4 rounded-2xl border border-line bg-panel p-7`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold text-ink">{plan.name}</h3>
                <p className="font-wide text-2xl font-semibold text-ink">
                  ${plan.priceUsd}
                  <span className="text-xs font-normal text-ink-3">/mo</span>
                </p>
              </div>
              <p className="text-sm text-ink-2">{plan.tagline}</p>
              <ul className="mt-2 flex flex-col gap-2 border-t border-line pt-4 text-sm text-ink-2">
                <li>
                  {formatLimit(plan.limits.projects)} project{plan.limits.projects === 1 ? '' : 's'}
                </li>
                <li>{formatLimit(plan.limits.monthlyItems, { compact: true })} items / month</li>
                <li>{formatLimit(plan.limits.retentionDays)} days retention</li>
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-8">
          <Link href="/pricing" className={quietButtonClass}>
            Compare the plans
          </Link>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
        <SectionHeading kicker="FAQ" title="Questions you probably have" />
        <div className="mt-10 flex flex-col gap-0 border-t border-line">
          {FAQ.map((entry) => (
            <details key={entry.q} className="group border-b border-line">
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
