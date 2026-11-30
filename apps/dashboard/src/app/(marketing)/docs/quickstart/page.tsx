import Link from 'next/link';
import { CtaBlock, SectionHeading } from '@/components/marketing/bits';
import { IncludedPoint } from '@/components/marketing/product-mock';
import { MOBS_ENV } from '@/features/projects/env-snippet';

export const metadata = {
  title: 'Quickstart',
  description:
    'Add Mobile Observability to a React Native or Expo app: create a project, install the SDK, see the first session and upload source maps from CI.',
};

const STEP1 = `npx expo install @mobile-observability/react-native`;

const STEP2 = `# .env — the dashboard URL and the project's ingest key
${MOBS_ENV.endpoint}=https://your-dashboard.example.com
${MOBS_ENV.ingestKey}=mobs_ing_…`;

const STEP3 = `// app/_layout.tsx
import Observe from '@mobile-observability/react-native';

Observe.configure({
  apiKey: process.env.${MOBS_ENV.ingestKey},
  endpoint: process.env.${MOBS_ENV.endpoint},
});`;

const STEP4 = `# CI — after each build or EAS update
${MOBS_ENV.uploadToken}=mobs_upl_… npx mobs sourcemaps upload-eas \\
  --dist dist --eas-json update.json`;

export default function QuickstartPage() {
  return (
    <>
      <section className="border-b border-line">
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
            <Step number={1} title="Create a project">
              <p>
                Sign up, open{' '}
                <Link href="/settings" className="text-series hover:underline">
                  Settings → Projects
                </Link>
                , and name your app. You get a public ingest key for the app and a secret upload
                token for CI.
              </p>
            </Step>
            <Step number={2} title="Add the environment variables">
              <p>
                The dashboard URL (the SDK appends{' '}
                <code className="font-mono text-ink">/api/v1/…</code>) and the project&apos;s ingest
                key go into the app&apos;s <code className="font-mono text-ink">.env</code>. Both
                are safe to inline — the ingest key is public by design.
              </p>
              <Pre>{STEP2}</Pre>
            </Step>
            <Step number={3} title="Configure the SDK once">
              <p>
                The SDK wraps fetch, navigation and error boundaries by itself. Offline envelopes
                wait for a connection; nothing floods your quota when a device sits on a plane.
              </p>
              <Pre>{STEP1}</Pre>
              <Pre>{STEP3}</Pre>
            </Step>
            <Step number={4} title="Upload source maps in CI">
              <p>
                Readable stack traces need source maps. Run the CLI after each build or EAS update;
                the upload token never goes into the app bundle.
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
                  Alerts: name a metric, set a threshold, get an email when it crosses.
                </IncludedPoint>
                <IncludedPoint>
                  Retention: pick per project how long telemetry lives; the purge runs daily.
                </IncludedPoint>
              </ul>
            </Step>
          </ol>
        </div>
      </section>

      <section className="border-t-0 border-line">
        <CtaBlock
          title="That's the whole setup."
          body="Create a project, paste two variables, and your app starts telling you the truth."
        />
      </section>
    </>
  );
}

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4">
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-full border border-line-strong text-xs font-semibold text-ink-2"
      >
        {number}
      </span>
      <div>
        <h2 className="text-xl font-semibold text-ink">{title}</h2>
        <div className="mt-3 flex flex-col gap-3 text-base leading-relaxed text-ink-2">
          {children}
        </div>
      </div>
    </li>
  );
}

function Pre({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-md border border-line bg-night px-4 py-3 font-mono text-xs leading-relaxed text-ink-2">
      {children}
    </pre>
  );
}
