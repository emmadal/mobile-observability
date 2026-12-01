import Link from 'next/link';
import { CtaBlock, IncludedPoint } from '@/components/marketing/bits';

import { MOBS_ENV } from '@/features/projects/env-snippet';

export const metadata = {
  title: 'Quickstart',
  description:
    'Add Mobile Observability to a React Native or Expo app: create a project, install the SDK, see the first session and upload source maps from CI.',
};

const STEP1 = `npx expo install @mobile-observability/react-native`;

const STEP2 = `# .env: copy both lines from Settings, on your project's card
${MOBS_ENV.endpoint}=https://your-dashboard.example.com
${MOBS_ENV.ingestKey}=your-project-key`;

const STEP3 = `// app/_layout.tsx
import { Observe, ObserveRoot } from '@mobile-observability/react-native';

Observe.configure({
  apiKey: process.env.${MOBS_ENV.ingestKey},
  endpoint: process.env.${MOBS_ENV.endpoint},
  integrations: { 'expo-router': true },
});

export default ObserveRoot.wrap(RootLayout);`;

// The upload token comes from the CI secret store, never from a file or a command line.
const STEP4 = `# GitHub Actions: after each EAS update
- run: eas update --json > update.json
- run: npx --yes @mobile-observability/cli sourcemaps upload-eas --dist dist --eas-json update.json
  env:
    ${MOBS_ENV.endpoint}: https://your-dashboard.example.com
    ${MOBS_ENV.uploadToken}: \${{ secrets.${MOBS_ENV.uploadToken} }}`;

export default function QuickstartPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="m-grid-bg absolute inset-0" />
          <div className="m-drift-b absolute -top-32 left-1/4 h-80 w-[32rem] rounded-full bg-series/12 blur-3xl" />
        </div>
        <div className="mx-auto w-full max-w-3xl px-5 py-20 text-center sm:px-8 lg:py-28">
          <p className="m-fade text-2xs font-semibold tracking-widest text-series uppercase">
            Quickstart
          </p>
          <h1 className="font-wide m-rise m-delay-1 mt-4 text-4xl leading-[1.05] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
            From empty project to first session in ten minutes.
          </h1>
          <p className="m-rise m-delay-2 mt-6 text-lg leading-relaxed text-ink-2">
            Four steps: create a project, add two environment variables, call{' '}
            <code className="font-mono text-ink">Observe.configure</code> once, and let CI upload
            source maps.
          </p>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
          <ol className="flex flex-col gap-10">
            <Step number={1} id="create-project" title="Create a project">
              <p>
                Sign up, open{' '}
                <Link href="/settings" className="text-series hover:underline">
                  Settings
                </Link>{' '}
                and name your app. You get a project key for the app and an upload token for your
                build pipeline.
              </p>
            </Step>
            <Step number={2} id="environment" title="Add the environment variables">
              <p>
                Your dashboard address and your project key go into the app&apos;s{' '}
                <code className="font-mono text-ink">.env</code>. Both are meant to ship inside the
                app, so they are safe to commit.
              </p>
              <Pre>{STEP2}</Pre>
            </Step>
            <Step number={3} id="configure" title="Install and configure the SDK">
              <p>
                The SDK wraps fetch, navigation and error boundaries by itself. Events recorded
                offline wait for a connection, and size limits on the device keep your quota safe.
                Rebuild the app once after installing, because native crash capture and launch
                timings need it. Expo Go already reports JS errors, requests and screens.
              </p>
              <Pre>{STEP1}</Pre>
              <Pre>{STEP3}</Pre>
            </Step>
            <Step number={4} id="source-maps" title="Upload source maps from your builds">
              <p>
                Readable stack traces need source maps. Upload them after each build or EAS update,
                and keep the upload token in your CI secrets. It never goes into the app.
              </p>
              <Pre>{STEP4}</Pre>
            </Step>
            <Step number={5} title="Watch the dashboard fill up">
              <p>
                Launch the app. The overview shows the session within seconds; the first error opens
                with its stack, breadcrumbs and requests.
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                <IncludedPoint>
                  Alerts: pick a metric and a threshold; firing alerts lead the overview.
                </IncludedPoint>
                <IncludedPoint>
                  Retention: choose per project how long data is kept. Older data is deleted
                  automatically.
                </IncludedPoint>
              </ul>
            </Step>
          </ol>
        </div>
      </section>

      <section className="border-t-0 border-line">
        <CtaBlock
          secondary={{ href: '/pricing', label: 'See the plans' }}
          title="That's the whole setup."
          body="Create a project, paste two variables, and your app starts telling you the truth."
        />
      </section>
    </>
  );
}

function Step({
  number,
  id,
  title,
  children,
}: {
  number: number;
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li
      id={id}
      className="m-scroll relative scroll-mt-24 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4"
    >
      <span
        aria-hidden="true"
        className="absolute top-10 bottom-[-2.5rem] left-[1.2rem] w-px bg-linear-to-b from-line-strong to-transparent"
      />
      <span
        aria-hidden="true"
        className="relative flex size-10 items-center justify-center rounded-full border border-line-strong bg-panel text-sm font-semibold text-ink"
      >
        {number}
      </span>
      <div>
        <h2 className="pt-1.5 text-xl font-semibold text-ink">{title}</h2>
        <div className="mt-3 flex flex-col gap-3 text-base leading-relaxed text-ink-2">
          {children}
        </div>
      </div>
    </li>
  );
}

function Pre({ children }: { children: string }) {
  return (
    <pre className="m-shadow overflow-x-auto rounded-xl border border-line bg-night px-4 py-3.5 font-mono text-xs leading-relaxed text-ink-2">
      {children}
    </pre>
  );
}
