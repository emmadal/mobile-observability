import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  IssuesIcon,
  JourneyIcon,
  NetworkIcon,
  PerformanceIcon,
  SessionsIcon,
  SignalIcon,
  TapIcon,
} from '@/components/icons';
import { Bento } from '@/components/marketing/bento';
import {
  CtaBlock,
  heroButtonClass,
  IncludedPoint,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { DataFlow } from '@/components/marketing/data-flow';
import { AnimatedHeadline } from '@/components/marketing/headline';
import { HeroToasts, HeroWindow } from '@/components/marketing/hero-window';
import { Spotlight, Tilt } from '@/components/marketing/motion';
import { PlanCard } from '@/components/marketing/plan-card';
import { PlatformTabs } from '@/components/marketing/platform-tabs';
import { PLATFORMS } from '@/components/marketing/platforms';
import { planCards } from '@/components/marketing/pricing-data';
import {
  ConnectivityRows,
  FrustrationRows,
  IssueRows,
  JourneyFunnel,
  LaunchChart,
  RequestRows,
  SessionTimeline,
} from '@/components/marketing/product-window';
import { CountUp, Reveal } from '@/components/marketing/reveal';
import { StackMarquee } from '@/components/marketing/stack-marquee';
import { StoryScroller } from '@/components/marketing/story-scroller';

export const metadata = {
  title: {
    absolute:
      'Mobile Observability: crash reporting and performance for React Native, Expo and Flutter',
  },
  description:
    'Trace every crash back to the session that caused it, see why users drop out of your key flows, and find the users who suffered. For Expo, React Native and Flutter apps.',
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <StackMarquee />
      <FactStrip />
      <Story />
      <Answers />
      <Capabilities />
      <DataFlow />
      <Platforms />
      <HowItWorks />
      <PricingTeaser />
      <Faq />
      <section>
        <CtaBlock
          title="The next crash doesn't have to be a mystery."
          body="Create a project, add the SDK and watch the first session arrive. The free plan needs no card."
        />
      </section>
    </>
  );
}

/* ---------------------------------- hero ---------------------------------- */

function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      {/* Backdrop: a dot grid fading from the top, and a drifting aurora. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="m-grid-bg absolute inset-0" />
        <div className="m-drift-a absolute -top-40 left-[4%] h-[28rem] w-[40rem] rounded-full bg-series/15 blur-3xl" />
        <div className="m-drift-b absolute top-16 right-[2%] h-96 w-[34rem] rounded-full bg-(--m-violet)/12 blur-3xl" />
        <div className="m-drift-a absolute -bottom-40 left-1/3 h-72 w-[28rem] rounded-full bg-good/8 blur-3xl" />
      </div>

      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-16 px-5 pt-12 pb-24 sm:px-8 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:items-center lg:gap-12 lg:pt-24 lg:pb-32">
        <div className="flex flex-col items-start">
          <Link
            href="/features/journeys"
            className="m-fade m-beam m-beam-pill m-cta group inline-flex max-w-full items-center gap-2.5 rounded-full border border-line bg-panel/70 py-1 pr-3.5 pl-1 text-xs font-medium text-ink-2 backdrop-blur transition-colors hover:text-ink"
          >
            <span className="rounded-full bg-series/15 px-2.5 py-0.5 text-2xs font-semibold text-series">
              New
            </span>
            <span className="truncate">Journeys: why users give up, step by step</span>
            <ArrowRightIcon className="size-3.5 shrink-0" />
          </Link>

          <AnimatedHeadline
            className="font-wide mt-7 text-[2.6rem] leading-[1] font-semibold tracking-tight text-ink text-balance sm:text-6xl lg:text-[4.4rem]"
            parts={[
              { text: 'Every crash, traced back to' },
              { text: 'the session', accent: true },
              { text: 'that caused it.' },
            ]}
          />

          <p className="m-rise m-delay-7 mt-6 max-w-xl text-lg leading-relaxed text-ink-2 sm:text-xl">
            Crashes with readable stack traces, the requests around them, the session they happened
            in and the launch times your users feel. Built for React Native, Expo and Flutter.
          </p>

          <div className="m-rise m-delay-8 mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Link href="/signup" className={`${heroButtonClass} m-cta`}>
              Start free
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href="/docs/quickstart" className={quietButtonClass}>
              Read the quickstart
            </Link>
          </div>

          <ul className="m-fade m-delay-8 mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-3">
            {['Free plan, no card', 'Expo, React Native & Flutter', 'iOS and Android'].map(
              (item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <CheckIcon className="size-4 text-good" />
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>

        {/* The product window: glow below, beam around, tilting toward the pointer. */}
        <div className="m-fade m-delay-3 relative w-full lg:justify-self-end">
          <div aria-hidden="true" className="m-glow" />
          <Tilt className="relative">
            <div className="m-float">
              <div className="m-beam m-shadow rounded-2xl">
                <HeroWindow />
              </div>
            </div>
            <HeroToasts />
          </Tilt>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- fact strip ------------------------------- */

/** Honest product facts, counted up when they scroll into view. */
function FactStrip() {
  const facts = [
    { value: 2, suffix: '', label: 'environment variables to start' },
    { value: 5, suffix: ' min', label: 'to the first issue on the dashboard' },
    { value: 90, suffix: ' days', label: 'of retention on the top plan' },
    { value: 7, suffix: ' days', label: 'free trial on every paid plan' },
  ];
  return (
    <section className="border-b border-line bg-panel/40">
      <Reveal className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 lg:grid-cols-4 lg:divide-x lg:divide-line">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-col-reverse gap-1 lg:px-8 lg:first:pl-0">
              <dt className="text-sm text-ink-3">{fact.label}</dt>
              <dd className="font-wide m-gradient text-4xl font-semibold tracking-tight tabular sm:text-5xl">
                <CountUp value={fact.value} suffix={fact.suffix} />
              </dd>
            </div>
          ))}
        </dl>
      </Reveal>
    </section>
  );
}

/* ---------------------------------- story --------------------------------- */

function StoryText({
  icon,
  kicker,
  title,
  body,
  points,
  href,
  linkLabel,
}: {
  icon: ReactNode;
  kicker: string;
  title: string;
  body: string;
  points: string[];
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-center gap-3 text-xs font-semibold tracking-[0.18em] text-ink-3 uppercase">
        <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-panel text-ink-2">
          {icon}
        </span>
        {kicker}
      </p>
      <h3 className="font-wide text-2xl font-semibold tracking-tight text-ink sm:text-[2rem] sm:leading-tight">
        {title}
      </h3>
      <p className="max-w-lg text-base leading-relaxed text-ink-2">{body}</p>
      <ul className="flex flex-col gap-1.5">
        {points.map((point) => (
          <IncludedPoint key={point}>{point}</IncludedPoint>
        ))}
      </ul>
      <Link
        href={href}
        className="m-cta flex w-fit items-center gap-1.5 text-sm font-medium text-series hover:underline"
      >
        {linkLabel}
        <ArrowRightIcon className="size-3.5" />
      </Link>
    </div>
  );
}

function Story() {
  return (
    <section id="features" className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:pt-28 lg:pb-12">
        <Reveal>
          <SectionHeading
            kicker="Four pages, one story"
            title="From a crash to its cause"
            body="Telemetry is stored in one shape, so the pages answer each other. An issue opens with the sessions it hit; a session opens with the requests it made."
          />
        </Reveal>
        <div className="mt-16 lg:mt-4">
          <StoryScroller
            steps={[
              {
                key: 'crashes',
                label: 'Issue',
                windowTitle: 'checkout-flow / Issues',
                text: (
                  <StoryText
                    icon={<IssuesIcon />}
                    kicker="Crashes & errors"
                    title="Hundreds of crashes, three things to fix"
                    body="Identical crashes group into one issue with its stack resolved against the source maps your CI uploaded, or the file and line Dart reported. Fix the top item, fix hundreds of sessions."
                    points={[
                      'Symbolicated traces, regression markers',
                      'Breadcrumbs in order, capped on device',
                    ]}
                    href="/features/crashes"
                    linkLabel="Explore crashes"
                  />
                ),
                mock: <IssueRows />,
              },
              {
                key: 'sessions',
                label: 'Session',
                windowTitle: 'Session 8f2c41a0, iPhone 15',
                text: (
                  <StoryText
                    icon={<SessionsIcon />}
                    kicker="Sessions & users"
                    title="The case file behind every report"
                    body="A session starts when the app starts and carries everything: the user and their segment, the screens, the requests and the errors, in the order they happened."
                    points={[
                      'Users per segment, filterable',
                      'No phone number unless you send one',
                    ]}
                    href="/features/sessions"
                    linkLabel="Explore sessions"
                  />
                ),
                mock: <SessionTimeline />,
              },
              {
                key: 'network',
                label: 'Request',
                windowTitle: 'checkout-flow / Network',
                text: (
                  <StoryText
                    icon={<NetworkIcon />}
                    kicker="Network"
                    title="The API failed, or the network did"
                    body="Every request with its status, method and path, and a clear answer when a fetch fails: an answered 500 is an API problem, a refused connection is a network problem."
                    points={[
                      'Per user segment, p50 and p95 latency',
                      'Full URLs and bodies opt-in, on Enterprise',
                    ]}
                    href="/features/network"
                    linkLabel="Explore network"
                  />
                ),
                mock: <RequestRows />,
              },
              {
                key: 'performance',
                label: 'Release',
                windowTitle: 'checkout-flow / Releases',
                text: (
                  <StoryText
                    icon={<PerformanceIcon />}
                    kicker="Performance & releases"
                    title="See the release that regressed"
                    body="Cold launch from process start to first render, against targets you set. The release view shows adoption, crash-free rate and launch time per version."
                    points={['Cold launch p75 with a target line', 'Navigation timings per screen']}
                    href="/features/performance"
                    linkLabel="Explore performance"
                  />
                ),
                mock: (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-line bg-night px-2.5 py-1 font-mono text-2xs font-semibold text-ink">
                        v2.5.1
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-2.5 py-1 text-2xs font-medium text-good ring-1 ring-good/30 ring-inset">
                        <CheckIcon className="size-3" />
                        Crash-free 99.97%
                      </span>
                    </div>
                    <LaunchChart />
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>
    </section>
  );
}

/* --------------------------------- answers -------------------------------- */

/**
 * The three questions a crash reporter leaves open, each with its page and a
 * miniature of the answer.
 */
function Answers() {
  const items = [
    {
      href: '/features/journeys',
      icon: <JourneyIcon />,
      kicker: 'Journeys',
      question: 'Why did they give up on checkout?',
      body: 'Funnels say where users leave. Journeys say why: the crash, failed request, freeze or rage tap that came right before, and what bugs cost in completions.',
      mock: <JourneyFunnel />,
    },
    {
      href: '/features/frustration',
      icon: <TapIcon />,
      kicker: 'Rage taps & experience score',
      question: 'Who had a bad day in the app?',
      body: 'Crash-free rate misses the user who tapped a dead button eight times. The experience score counts them, per segment, and lists who support should call back.',
      mock: <FrustrationRows />,
    },
    {
      href: '/features/connectivity',
      icon: <SignalIcon />,
      kicker: 'Connectivity & data cost',
      question: 'What does the network do to them?',
      body: 'Time offline per session, mobile data per session, failures by country and connection type, and the endpoints that eat your users’ data plans.',
      mock: <ConnectivityRows />,
    },
  ];
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="Beyond crash reporting"
            title="Three questions a crash report can’t answer"
            body="Most lost users never crash. They wait on a failing request, rage-tap a frozen button or lose the network in a tunnel, then leave. The SDK records those signals on device, and the dashboard ties them to what users were trying to do."
          />
        </Reveal>
        <Spotlight className="mt-14 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {items.map((item, index) => (
            <Reveal key={item.href} className={['', 'm-delay-2', 'm-delay-4'][index]}>
              <Link
                href={item.href}
                className="m-spot m-cta group flex h-full flex-col gap-4 rounded-2xl border border-line bg-panel p-6"
              >
                <span className="flex items-center gap-3 text-xs font-semibold tracking-[0.15em] text-series uppercase">
                  <span className="flex size-9 items-center justify-center rounded-xl border border-line bg-night text-ink-2 transition-colors group-hover:text-series">
                    {item.icon}
                  </span>
                  {item.kicker}
                </span>
                <span className="font-wide text-xl font-semibold tracking-tight text-ink">
                  {item.question}
                </span>
                <span className="text-sm leading-relaxed text-ink-3">{item.body}</span>
                <span className="mt-auto rounded-xl border border-line bg-night/60 p-4">
                  {item.mock}
                </span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-series">
                  See how it works
                  <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </Spotlight>
      </div>
    </section>
  );
}

/* -------------------------------- platforms ------------------------------- */

function Platforms() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="Platforms"
            title="Expo, React Native or Flutter: one dashboard"
            body={
              <>
                Both SDKs speak one protocol and record the same signals, including rage taps and
                connectivity. See{' '}
                <Link href="/platforms" className="text-series hover:underline">
                  what each one records
                </Link>
                .
              </>
            }
          />
        </Reveal>
        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLATFORMS.map((platform, index) => (
            <Reveal key={platform.slug} className={['', 'm-delay-2', 'm-delay-4'][index]}>
              <Link
                href={`/platforms/${platform.slug}`}
                className="m-cta group flex h-full flex-col gap-3 rounded-2xl border border-line bg-panel p-6"
              >
                <span className="text-xs font-semibold tracking-[0.2em] text-series uppercase">
                  {platform.name}
                </span>
                <span className="text-base font-semibold text-ink">{platform.headline}</span>
                <ul className="flex flex-1 flex-col gap-1.5">
                  {platform.requirements.slice(0, 2).map((requirement) => (
                    <IncludedPoint key={requirement}>{requirement}</IncludedPoint>
                  ))}
                </ul>
                <code className="truncate rounded-lg border border-line bg-night px-3 py-2 font-mono text-2xs text-ink-2">
                  {platform.install}
                </code>
                <span className="flex items-center gap-1.5 text-sm font-medium text-series">
                  {platform.name} setup
                  <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------ capabilities ------------------------------ */

function Capabilities() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="Built for mobile"
            title="Everything the first bad release needs"
            body="Phones go offline, bundles are minified and users type secrets into forms. The SDK and the dashboard were built around that from day one."
          />
        </Reveal>
        <div className="mt-14">
          <Bento />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- how it works ------------------------------ */

type Token = [text: string, tone?: 'key' | 'str' | 'fn' | 'dim'];

const TONES = {
  key: 'text-(--m-violet)',
  str: 'text-good',
  fn: 'text-series',
  dim: 'text-ink-3',
} as const;

const EXPO_CODE: Token[][] = [
  [['npx expo install ', 'fn'], ['@mobile-observability/react-native']],
  [],
  [
    ['import', 'key'],
    [' { Observe, ObserveRoot } '],
    ['from', 'key'],
    [" '@mobile-observability/react-native'", 'str'],
    [';'],
  ],
  [],
  [['Observe', 'fn'], ['.configure({']],
  [['  apiKey: '], ['process.env.EXPO_PUBLIC_MOBS_KEY', 'dim'], [',']],
  [['  endpoint: '], ['process.env.EXPO_PUBLIC_MOBS_ENDPOINT', 'dim'], [',']],
  [['  integrations: { '], ["'expo-router'", 'str'], [': '], ['true', 'key'], [' },']],
  [['});']],
  [],
  [['export default', 'key'], [' ObserveRoot.'], ['wrap', 'fn'], ['(RootLayout);']],
];

const RN_CODE: Token[][] = [
  [['npx ', 'fn'], ['install-expo-modules@latest']],
  [['npm install ', 'fn'], ['@mobile-observability/react-native']],
  [],
  [
    ['import', 'key'],
    [' { Observe, ObserveRoot } '],
    ['from', 'key'],
    [" '@mobile-observability/react-native'", 'str'],
    [';'],
  ],
  [['import', 'key'], [' { ObserveNavigationContainer } '], ['from', 'key']],
  [["  '@mobile-observability/react-native/integrations/react-navigation'", 'str'], [';']],
  [],
  [['Observe', 'fn'], ['.configure({ apiKey, endpoint });']],
  [],
  [['// <ObserveNavigationContainer> replaces NavigationContainer', 'dim']],
  [['export default', 'key'], [' ObserveRoot.'], ['wrap', 'fn'], ['(App);']],
];

const FLUTTER_CODE: Token[][] = [
  [['flutter pub add ', 'fn'], ['mobile_observability']],
  [],
  [['import', 'key'], [" 'package:flutter/material.dart';"]],
  [['import', 'key'], [" 'package:mobile_observability/mobile_observability.dart';"]],
  [],
  [['void', 'key'], [' main() {']],
  [['  Observe', 'fn'], ['.configure(']],
  [['    const ObserveConfig(']],
  [['      apiKey: '], ["String.fromEnvironment('MOBS_KEY')", 'str'], [',']],
  [['      endpoint: '], ["String.fromEnvironment('MOBS_ENDPOINT')", 'str'], [',']],
  [['    ),']],
  [['  );']],
  [['  Observe', 'fn'], ['.setup();']],
  [['  runApp('], ['const MyApp()'], [');']],
  [['}']],
];

function CodeWindow({ file, code }: { file: string; code: Token[][] }) {
  return (
    <div className="m-beam rounded-2xl">
      <div className="m-shadow overflow-hidden rounded-2xl border border-line bg-night">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-critical/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-good/70" />
          <span className="ml-2 font-mono text-2xs text-ink-3">{file}</span>
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-xs leading-7 text-ink-2">
          <code>
            {code.map((line, index) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: static code listing; blank lines repeat.
                key={index}
                className={`m-type block ${index === 0 ? '' : `m-i-${Math.min(index, 7)}`}`}
              >
                {line.length === 0
                  ? ' '
                  : line.map(([text, tone], part) => (
                      <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: static tokens of one line.
                        key={part}
                        className={tone ? TONES[tone] : undefined}
                      >
                        {text}
                      </span>
                    ))}
              </span>
            ))}
          </code>
        </pre>
        <div className="m-row m-i-7 flex items-center gap-2 border-t border-line px-5 py-3 text-2xs text-ink-2">
          <span className="m-pulse size-1.5 rounded-full bg-good" />
          First session received
          <span className="ml-auto font-mono text-ink-3">checkout-flow, iOS</span>
        </div>
      </div>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: 'Add the SDK',
      body: 'One package for Expo, bare React Native or Flutter. Rebuild the app once for native crash capture and launch timings.',
    },
    {
      title: 'Paste two values',
      body: 'Your dashboard address and the key for your platform, shown in Settings. `.env` on React Native/Expo (EXPO_PUBLIC_MOBS_KEY), `--dart-define` on Flutter (MOBS_KEY).',
    },
    {
      title: 'Watch it fill in',
      body: 'Sessions land in seconds. React Native traces read like code once CI uploads source maps; Dart traces carry their file and line.',
    },
  ];
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="How it works"
            title="Two values, one morning"
            body="The SDK wraps what your app already does: network, navigation and error handling. Events recorded offline wait for a connection, and size limits on the device keep your quota safe."
          />
        </Reveal>
        <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
          <ol className="flex flex-col">
            {steps.map((step, index) => (
              <Reveal key={step.title} className={['', 'm-delay-2', 'm-delay-4'][index]}>
                <li className="relative flex gap-5 pb-9">
                  {/* The connector draws itself when in view. */}
                  {index < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="m-line absolute top-12 left-5 h-[calc(100%-3rem)] w-px origin-top bg-linear-to-b from-series/60 to-line-strong"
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
          <Reveal className="m-delay-2 min-w-0">
            <PlatformTabs
              label="Setup code per platform"
              tabs={[
                {
                  id: 'expo',
                  label: 'Expo',
                  content: <CodeWindow file="app/_layout.tsx" code={EXPO_CODE} />,
                },
                {
                  id: 'react-native',
                  label: 'React Native',
                  content: <CodeWindow file="App.tsx" code={RN_CODE} />,
                },
                {
                  id: 'flutter',
                  label: 'Flutter',
                  content: <CodeWindow file="lib/main.dart" code={FLUTTER_CODE} />,
                },
              ]}
            />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------- pricing -------------------------------- */

function PricingTeaser() {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="Pricing"
            title="Start free, upgrade when it sticks"
            body="Crashes, errors, launch times and the experience score are free. Paid plans add sessions, network, connectivity, journeys, events and releases, raise the ceilings, and start with a 7-day trial."
            center
          />
        </Reveal>
        <div className="mt-14 grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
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

/* ----------------------------------- FAQ ---------------------------------- */

const FAQ = [
  {
    q: 'What does the SDK capture?',
    a: 'Crashes and caught errors with stack traces, breadcrumbs and sessions, freezes, cold launch and navigation timings, network requests, rage taps, offline periods and the log events you call. Size limits are enforced on the device, so nothing can flood your quota.',
  },
  {
    q: 'What does it tell me that a crash reporter does not?',
    a: 'Why users give up on a flow (journeys name the crash, failed request, freeze, rage tap or offline period right before each drop-off), which users had a bad experience without crashing (the experience score and the call-back list), and what the network does to them (time offline and mobile data per session, by country and connection type).',
  },
  {
    q: 'Do Flutter and React Native apps get the same features?',
    a: 'Yes. Both SDKs send the same protocol, so journeys, rage taps, the experience score and connectivity work the same way. The differences are in setup: Flutter records requests through a tracked client or an interceptor, and React Native needs source maps for readable traces. The platforms page lists them.',
  },
  {
    q: 'Which app versions are supported?',
    a: 'Expo SDK 56 or later, or React Native 0.83 or later on the New Architecture, on iOS 16.4+ and Android. Flutter 3.44+ with Dart 3.12+ on iOS 13+ and Android API 23+. Bare React Native apps add Expo modules once.',
  },
  {
    q: 'Does it work in Expo Go?',
    a: 'Partly. In Expo Go the SDK reports JS errors, requests, screens and sessions. Native crash capture and launch timings need a development or production build.',
  },
  {
    q: 'How do stack traces become readable?',
    a: 'React Native builds upload source maps after each build or update with our command-line tool, and the dashboard shows every frame as the line of source code it came from. Dart traces already carry their file and line, so Flutter needs no upload; obfuscated builds keep their symbols separately.',
  },
  {
    q: 'How long is my data kept?',
    a: '7 days on Free, 30 days on Starter and 90 days on Enterprise. You can shorten it per project, and older data is deleted automatically.',
  },
  {
    q: "What happens when I reach my plan's limit?",
    a: 'Collection pauses until the next period. Nothing is deleted and nothing is billed extra. You can upgrade at any time to raise the limit.',
  },
  {
    q: 'Can I cancel at any time?',
    a: 'Yes. Your plan stays active until the end of the billing period, then your workspace moves to the free plan.',
  },
];

function Faq() {
  return (
    <section className="border-b border-line">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="FAQ"
            title="Questions you probably have"
            body={
              <>
                Something missing? The{' '}
                <Link href="/docs/quickstart" className="text-series hover:underline">
                  quickstart
                </Link>{' '}
                walks through the whole setup.
              </>
            }
          />
        </Reveal>
        <div className="flex flex-col border-t border-line">
          {FAQ.map((entry) => (
            <Reveal key={entry.q}>
              <details className="m-faq group border-b border-line">
                <summary className="flex cursor-pointer items-center justify-between gap-4 rounded-md py-5 text-base font-medium text-ink marker:content-[''] hover:text-series">
                  {entry.q}
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line text-ink-3 transition-transform duration-300 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="max-w-2xl pb-5 text-sm leading-relaxed text-ink-2">{entry.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
