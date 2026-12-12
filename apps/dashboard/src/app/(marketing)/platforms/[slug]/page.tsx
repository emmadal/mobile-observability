import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRightIcon } from '@/components/icons';
import {
  CtaBlock,
  heroButtonClass,
  IncludedPoint,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { CapabilityMatrix } from '@/components/marketing/capability-matrix';
import { PLATFORMS, type PlatformContent, platformForSlug } from '@/components/marketing/platforms';
import { Reveal } from '@/components/marketing/reveal';

/** One page per SDK flavour: /platforms/{expo,react-native,flutter}. */
export function generateStaticParams() {
  return PLATFORMS.map((platform) => ({ slug: platform.slug }));
}

export async function generateMetadata(props: PageProps<'/platforms/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params;
  const platform = platformForSlug(slug);
  if (!platform) return {};
  return { title: platform.title, description: platform.description };
}

export default async function PlatformPage(props: PageProps<'/platforms/[slug]'>) {
  const { slug } = await props.params;
  const platform = platformForSlug(slug);
  if (!platform) notFound();
  const others = PLATFORMS.filter((other) => other.slug !== platform.slug);

  return (
    <>
      <Hero platform={platform} />
      <Setup platform={platform} />
      <section className="border-b border-line bg-panel/30">
        <div className="mx-auto w-full max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <SectionHeading kicker="Before you ship" title="Good to know" />
          </Reveal>
          <ul className="mt-10 grid gap-3 sm:grid-cols-2">
            {platform.notes.map((note) => (
              <IncludedPoint key={note}>{note}</IncludedPoint>
            ))}
          </ul>
        </div>
      </section>
      <section className="border-b border-line">
        <div className="mx-auto w-full max-w-4xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <SectionHeading
              kicker="Coverage"
              title={`What the SDK records on ${platform.name}`}
              body={
                <>
                  Compare with the other platforms on the{' '}
                  <Link href="/platforms" className="text-series hover:underline">
                    platforms page
                  </Link>
                  .
                </>
              }
            />
          </Reveal>
          <Reveal className="m-delay-2 mt-10">
            <CapabilityMatrix only={platform.slug} />
          </Reveal>
        </div>
      </section>
      <section className="border-b border-line">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-5 py-16 sm:px-8 md:grid-cols-2">
          {others.map((other) => (
            <Link
              key={other.slug}
              href={`/platforms/${other.slug}`}
              className="m-cta group flex flex-col gap-2 rounded-2xl border border-line bg-panel p-6"
            >
              <span className="text-xs font-semibold tracking-[0.2em] text-series uppercase">
                {other.name}
              </span>
              <span className="text-base font-semibold text-ink">{other.headline}</span>
              <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-series">
                {other.name} setup
                <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section>
        <CtaBlock
          title={`Watch your ${platform.name} app from today`}
          body="The free plan covers one project with crashes, errors, launch times and the experience score. No card needed."
        />
      </section>
    </>
  );
}

function Hero({ platform }: { platform: PlatformContent }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-line">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="m-grid-bg absolute inset-0" />
        <div className="m-drift-a absolute -top-32 left-1/4 h-80 w-[34rem] rounded-full bg-series/12 blur-3xl" />
      </div>
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:py-24">
        <div>
          <p className="m-fade text-xs font-semibold tracking-[0.2em] text-series uppercase">
            <Link href="/platforms" className="hover:underline">
              Platforms
            </Link>{' '}
            / {platform.name}
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-6 text-4xl leading-[1.02] font-semibold tracking-tight text-ink text-balance sm:text-5xl lg:text-[3.5rem]">
            {platform.headline}
          </h1>
          <p className="m-rise m-delay-2 mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
            {platform.body}
          </p>
          <div className="m-rise m-delay-3 mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/signup" className={`${heroButtonClass} m-cta`}>
              Start free
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href="#setup" className={quietButtonClass}>
              See the setup
            </Link>
          </div>
        </div>
        <Reveal className="m-delay-2">
          <div className="m-beam m-shadow rounded-2xl">
            <div className="overflow-hidden rounded-2xl border border-line bg-panel">
              <div className="border-b border-line px-5 py-3 font-mono text-2xs text-ink-3">
                Install
              </div>
              <pre className="overflow-x-auto bg-night px-5 py-4 font-mono text-xs text-ink">
                {platform.install}
              </pre>
              <div className="border-t border-line px-5 py-4">
                <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">
                  Requirements
                </p>
                <ul className="mt-3 flex flex-col gap-2">
                  {platform.requirements.map((requirement) => (
                    <IncludedPoint key={requirement}>{requirement}</IncludedPoint>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Setup({ platform }: { platform: PlatformContent }) {
  return (
    <section id="setup" className="scroll-mt-20 border-b border-line">
      <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            kicker="Setup"
            title={`${platform.name} in ${platform.steps.length} steps`}
          />
        </Reveal>
        <ol className="mt-12 flex flex-col gap-10">
          {platform.steps.map((step, index) => (
            <li
              key={step.title}
              className="m-scroll relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4"
            >
              <span
                aria-hidden="true"
                className="relative flex size-10 items-center justify-center rounded-full border border-line-strong bg-panel text-sm font-semibold text-ink"
              >
                {index + 1}
              </span>
              <div>
                <h3 className="pt-1.5 text-xl font-semibold text-ink">{step.title}</h3>
                <p className="mt-3 text-base leading-relaxed text-ink-2">{step.body}</p>
                {step.code && (
                  <pre className="m-shadow mt-4 overflow-x-auto rounded-xl border border-line bg-night px-4 py-3.5 font-mono text-xs leading-relaxed text-ink-2">
                    {step.code}
                  </pre>
                )}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-12 text-sm text-ink-3">
          Full option list in the{' '}
          <Link href="/docs/quickstart" className="text-series hover:underline">
            quickstart
          </Link>{' '}
          and the SDK README.
        </p>
      </div>
    </section>
  );
}
