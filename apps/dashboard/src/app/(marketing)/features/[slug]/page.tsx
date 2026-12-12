import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ArrowRightIcon,
  IssuesIcon,
  JourneyIcon,
  NetworkIcon,
  PerformanceIcon,
  SessionsIcon,
  SignalIcon,
  TapIcon,
} from '@/components/icons';
import {
  CtaBlock,
  heroButtonClass,
  IncludedPoint,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { FEATURES, type FeatureContent, featureForSlug } from '@/components/marketing/features';
import { Spotlight } from '@/components/marketing/motion';
import {
  ConnectivityRows,
  FrustrationRows,
  IssueRows,
  JourneyFunnel,
  LaunchChart,
  RequestRows,
  SessionTimeline,
} from '@/components/marketing/product-window';
import { Reveal } from '@/components/marketing/reveal';

const SLUGS = FEATURES.map((feature) => feature.slug);

/** Feature page by slug: /features/{crashes,network,sessions,performance,journeys,…}. */
export function generateStaticParams() {
  return SLUGS.map((slug) => ({ slug }));
}

const ICONS = {
  crashes: <IssuesIcon />,
  network: <NetworkIcon />,
  sessions: <SessionsIcon />,
  performance: <PerformanceIcon />,
  journeys: <JourneyIcon />,
  frustration: <TapIcon />,
  connectivity: <SignalIcon />,
} as const;

/** The product mock each page leads with, and the window title above it. */
const MOCKS: Record<FeatureContent['slug'], { title: string; body: ReactNode }> = {
  crashes: { title: 'checkout-flow / Issues', body: <IssueRows /> },
  network: { title: 'checkout-flow / Network', body: <RequestRows /> },
  sessions: { title: 'Session 8f2c41a0, iPhone 15', body: <SessionTimeline /> },
  performance: { title: 'checkout-flow / Releases', body: <LaunchChart /> },
  journeys: { title: 'checkout-flow / Journeys / Payment', body: <JourneyFunnel /> },
  frustration: { title: 'checkout-flow / Users / Users to call back', body: <FrustrationRows /> },
  connectivity: { title: 'checkout-flow / Connectivity', body: <ConnectivityRows /> },
};

export async function generateMetadata(props: PageProps<'/features/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const feature = featureForSlug(slug);
  if (!feature) return {};
  return { title: feature.title, description: feature.description };
}

export default async function FeaturePage(props: PageProps<'/features/[slug]'>) {
  const { slug } = await props.params;
  const feature = featureForSlug(slug);
  if (!feature) notFound();
  const others = FEATURES.filter((other) => other.slug !== feature.slug);

  return (
    <>
      <Hero feature={feature} />
      <WhatYouGet feature={feature} />
      <Story feature={feature} />
      <Others others={others} />
      <section>
        <CtaBlock
          title="See it on your own app"
          body="The free plan watches one project, with crashes, errors and launch times included. Your first issue is on the dashboard in minutes."
        />
      </section>
    </>
  );
}

function Hero({ feature }: { feature: FeatureContent }) {
  const mock = MOCKS[feature.slug];
  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="m-grid-bg absolute inset-0" />
        <div className="m-drift-a absolute -top-32 left-1/4 h-80 w-[34rem] rounded-full bg-series/12 blur-3xl" />
      </div>
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-14 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-24">
        <div>
          <p className="m-fade inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-series uppercase">
            <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-panel text-ink-2">
              {ICONS[feature.slug]}
            </span>
            {feature.name}
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-6 text-4xl leading-[1.02] font-semibold tracking-tight text-ink text-balance sm:text-5xl lg:text-[3.5rem]">
            {feature.headline}
          </h1>
          <p className="m-rise m-delay-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            {feature.body}
          </p>
          <div className="m-rise m-delay-3 mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/signup" className={`${heroButtonClass} m-cta`}>
              Start free
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href="/docs/quickstart" className={quietButtonClass}>
              Read the quickstart
            </Link>
          </div>
        </div>
        <Reveal className="m-delay-2 relative">
          <div aria-hidden="true" className="m-glow" />
          <div className="m-float">
            <div className="m-beam m-shadow rounded-2xl">
              <div className="overflow-hidden rounded-2xl border border-line bg-panel">
                <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                  <span className="flex gap-1.5">
                    <span className="size-2.5 rounded-full bg-critical/70" />
                    <span className="size-2.5 rounded-full bg-warning/70" />
                    <span className="size-2.5 rounded-full bg-good/70" />
                  </span>
                  <span className="truncate font-mono text-2xs text-ink-3">{mock.title}</span>
                </div>
                <div className="p-5 sm:p-6">{mock.body}</div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function WhatYouGet({ feature }: { feature: FeatureContent }) {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            kicker="What you get"
            title={`The ${feature.name.toLowerCase()} page, in detail`}
          />
        </Reveal>
        <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {feature.points.map((point, index) => (
            <li
              key={point}
              className={`m-scroll ${['', 'm-delay-1', 'm-delay-2', 'm-delay-3', 'm-delay-4'][index]}`}
            >
              <div className="m-lift flex h-full flex-col gap-4 rounded-2xl border border-line bg-panel p-6">
                <span className="font-mono text-2xs font-semibold text-series">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="text-sm leading-relaxed text-ink-2">{point}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Story({ feature }: { feature: FeatureContent }) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading kicker="A working session" title="What this looks like on a Tuesday" />
        </Reveal>
        <Reveal className="m-delay-2 mt-10">
          <div className="m-beam rounded-3xl">
            <figure className="m-cta-panel flex flex-col gap-6 rounded-3xl border border-line p-8 sm:p-10">
              <p className="text-base leading-relaxed text-ink-2">{feature.story.situation}</p>
              <blockquote className="font-wide border-l-2 border-series pl-5 text-xl leading-snug font-medium tracking-tight text-ink sm:text-2xl">
                {feature.story.outcome}
              </blockquote>
              <figcaption className="flex items-center gap-2 text-2xs text-ink-3">
                <span className="size-1.5 rounded-full bg-good" />
                Answered on the {feature.page} page, from data the SDK collected on its own.
              </figcaption>
            </figure>
          </div>
        </Reveal>
        <ul className="mt-10 grid gap-2 sm:grid-cols-2">
          <IncludedPoint>Same project, same session id, every page</IncludedPoint>
          <IncludedPoint>Nothing to instrument beyond Observe.configure</IncludedPoint>
        </ul>
      </div>
    </section>
  );
}

function Others({ others }: { others: FeatureContent[] }) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading kicker="Keep reading" title="The other pages" />
        </Reveal>
        <Spotlight className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {others.map((other, index) => (
            <Reveal key={other.slug} className={['', 'm-delay-2', 'm-delay-4'][index % 3]}>
              <Link
                href={`/features/${other.slug}`}
                className="m-spot m-cta group flex h-full flex-col gap-3 rounded-2xl border border-line bg-panel p-6"
              >
                <span className="flex size-10 items-center justify-center rounded-xl border border-line bg-night text-ink-2 transition-colors group-hover:text-series">
                  {ICONS[other.slug]}
                </span>
                <span className="text-base font-semibold text-ink">{other.name}</span>
                <span className="line-clamp-3 flex-1 text-sm text-ink-3">{other.description}</span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-series">
                  Read more
                  <ArrowRightIcon className="size-3.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </Spotlight>
      </div>
    </section>
  );
}
