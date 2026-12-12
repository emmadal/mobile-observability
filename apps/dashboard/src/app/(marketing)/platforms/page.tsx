import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons';
import { CtaBlock, SectionHeading } from '@/components/marketing/bits';
import { CapabilityMatrix } from '@/components/marketing/capability-matrix';
import { Spotlight } from '@/components/marketing/motion';
import { PLATFORMS } from '@/components/marketing/platforms';
import { Reveal } from '@/components/marketing/reveal';

export const metadata = {
  title: 'Platforms: Expo, React Native and Flutter',
  description:
    'One dashboard for Expo, bare React Native and Flutter apps: what each SDK records, what it needs, and how to set it up.',
};

export default function PlatformsPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="m-grid-bg absolute inset-0" />
          <div className="m-drift-b absolute -top-32 left-1/4 h-80 w-[32rem] rounded-full bg-series/12 blur-3xl" />
        </div>
        <div className="mx-auto w-full max-w-3xl px-5 py-20 text-center sm:px-8 lg:py-28">
          <p className="m-fade text-2xs font-semibold tracking-widest text-series uppercase">
            Platforms
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-4 text-4xl leading-[1.05] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
            Expo, React Native or Flutter. Same answers.
          </h1>
          <p className="m-rise m-delay-2 mt-6 text-lg leading-relaxed text-ink-2">
            Both SDKs speak one protocol, so one project can collect an Expo app and a Flutter app
            side by side: the same issues, sessions, journeys and connectivity pages, whatever
            framework your team picked.
          </p>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
          <Spotlight className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLATFORMS.map((platform, index) => (
              <Reveal key={platform.slug} className={['', 'm-delay-2', 'm-delay-4'][index]}>
                <Link
                  href={`/platforms/${platform.slug}`}
                  className="m-spot m-cta group flex h-full flex-col gap-4 rounded-2xl border border-line bg-panel p-6"
                >
                  <span className="text-xs font-semibold tracking-[0.2em] text-series uppercase">
                    {platform.name}
                  </span>
                  <span className="text-lg font-semibold text-ink">{platform.headline}</span>
                  <span className="flex-1 text-sm leading-relaxed text-ink-3">
                    {platform.description}
                  </span>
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
          </Spotlight>
        </div>
      </section>

      <section className="border-b border-line bg-panel/30">
        <div className="mx-auto w-full max-w-5xl px-5 py-20 sm:px-8 lg:py-24">
          <Reveal>
            <SectionHeading
              kicker="Side by side"
              title="What each SDK records"
              body="A tick with a note means it works with a condition, spelled out in the cell."
            />
          </Reveal>
          <Reveal className="m-delay-2 mt-10">
            <CapabilityMatrix />
          </Reveal>
        </div>
      </section>

      <section>
        <CtaBlock
          title="Pick your platform, ship in ten minutes"
          body="Create a project, copy the key for your framework, call Observe.configure once. The first session lands on the dashboard within seconds."
        />
      </section>
    </>
  );
}
