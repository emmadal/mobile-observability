import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { IssuesIcon, NetworkIcon, PerformanceIcon, SessionsIcon } from '@/components/icons';
import { CtaBlock, heroButtonClass, SectionHeading } from '@/components/marketing/bits';
import { FEATURES, type FeatureContent, featureForSlug } from '@/components/marketing/features';
import { IncludedPoint } from '@/components/marketing/product-mock';

const SLUGS = FEATURES.map((feature) => feature.slug);

/** Feature page by slug: /features/{crashes,network,sessions,performance}. */
export function generateStaticParams() {
  return SLUGS.map((slug) => ({ slug }));
}

const ICONS = {
  crashes: <IssuesIcon />,
  network: <NetworkIcon />,
  sessions: <SessionsIcon />,
  performance: <PerformanceIcon />,
} as const;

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
      <Others current={feature.slug} others={others} />
      <section className="border-t border-line">
        <CtaBlock
          title="See it on your own app"
          body="The free plan watches one project with the whole product. First issue on your dashboard in minutes."
        />
      </section>
    </>
  );
}

function Hero({ feature }: { feature: FeatureContent }) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 text-center sm:px-8 lg:py-28">
        <span className="m-fade mx-auto flex size-12 items-center justify-center rounded-[10px] border border-line bg-panel text-ink-2">
          {ICONS[feature.slug]}
        </span>
        <p className="m-fade mt-6 text-2xs font-semibold tracking-widest text-series uppercase">
          {feature.name}
        </p>
        <h1 className="font-wide m-rise m-delay-1 mt-4 text-4xl leading-[1.02] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
          {feature.headline}
        </h1>
        <p className="m-rise m-delay-2 mt-6 text-lg leading-relaxed text-ink-2">{feature.body}</p>
        <div className="m-rise m-delay-3 mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/signup" className={heroButtonClass}>
            Start free
          </Link>
          <Link href="/docs/quickstart" className="text-sm font-medium text-ink-2 hover:text-ink">
            or read the quickstart →
          </Link>
        </div>
      </div>
    </section>
  );
}

function WhatYouGet({ feature }: { feature: FeatureContent }) {
  return (
    <section className="border-b border-line bg-panel/30">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
        <SectionHeading
          kicker="What you get"
          title={`The ${feature.name.toLowerCase()} page, in detail`}
        />
        <div className="mt-8 flex flex-col gap-3 border-t border-line pt-6">
          {feature.points.map((point, index) => (
            <div
              key={point}
              className={`m-scroll ${['m-delay-1', 'm-delay-2', 'm-delay-3', 'm-delay-4', 'm-delay-5'][index]}`}
            >
              <IncludedPoint>{point}</IncludedPoint>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Story({ feature }: { feature: FeatureContent }) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
        <SectionHeading kicker="A working session" title="What this looks like on a Tuesday" />
        <div className="m-fade mt-8 flex flex-col gap-5 rounded-2xl border border-line bg-panel p-8">
          <p className="text-sm text-ink-2">{feature.story.situation}</p>
          <p className="border-l-2 border-series pl-5 text-base text-ink">
            {feature.story.outcome}
          </p>
          <p className="text-2xs text-ink-3">
            Answered on the {feature.page} page, from data the SDK collected on its own.
          </p>
        </div>
      </div>
    </section>
  );
}

function Others({
  current,
  others,
}: {
  current: FeatureContent['slug'];
  others: FeatureContent[];
}) {
  return (
    <section className="border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
        <SectionHeading kicker="Keep reading" title="The other pages" />
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {others.map((other) => (
            <Link
              key={other.slug}
              href={`/features/${other.slug}`}
              className={`m-lift flex flex-col gap-2 rounded-[10px] border border-line bg-panel p-4 ${
                other.slug === current ? 'border-series' : ''
              }`}
            >
              <span className="flex size-8 items-center justify-center rounded-md border border-line text-ink-2">
                {ICONS[other.slug]}
              </span>
              <span className="text-sm font-semibold text-ink">{other.name}</span>
              <span className="line-clamp-3 text-2xs text-ink-3">{other.description}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
