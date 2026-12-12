import Link from 'next/link';
import { CtaBlock, IncludedPoint } from '@/components/marketing/bits';
import { PlatformTabs } from '@/components/marketing/platform-tabs';

import { FLUTTER_ENV, MOBS_ENV } from '@/features/projects/env-snippet';

export const metadata = {
  title: 'Quickstart',
  description:
    'Add Mobile Observability to a React Native, Expo or Flutter app: create a project, install the SDK, see the first session and ship readable stack traces.',
};

const EXPO_INSTALL = `npx expo install @mobile-observability/react-native`;

const EXPO_ENV = `# .env: copy both lines from the React Native / Expo key in Settings
${MOBS_ENV.endpoint}=https://your-dashboard.example.com
${MOBS_ENV.ingestKey}=your-react-native-key`;

const EXPO_CONFIG = `// app/_layout.tsx
import { Observe, ObserveRoot } from '@mobile-observability/react-native';

Observe.configure({
  apiKey: process.env.${MOBS_ENV.ingestKey},
  endpoint: process.env.${MOBS_ENV.endpoint},
  integrations: { 'expo-router': true },
});

export default ObserveRoot.wrap(RootLayout);`;

// The upload token comes from the CI secret store, never from a file or a command line.
const EXPO_UPLOAD = `# GitHub Actions: after each EAS update
- run: eas update --json > update.json
- run: npx --yes @mobile-observability/cli sourcemaps upload-eas --dist dist --eas-json update.json
  env:
    ${MOBS_ENV.endpoint}: https://your-dashboard.example.com
    ${MOBS_ENV.uploadToken}: \${{ secrets.${MOBS_ENV.uploadToken} }}`;

const RN_INSTALL = `npx install-expo-modules@latest   # once: adds Expo modules autolinking
npm install @mobile-observability/react-native
cd ios && pod install`;

const RN_ENV = `// src/observability.ts: or read them from your own config module
export const MOBS_ENDPOINT = 'https://your-dashboard.example.com';
export const MOBS_KEY = 'your-react-native-key';`;

const RN_CONFIG = `// App.tsx
import { Observe, ObserveRoot } from '@mobile-observability/react-native';
import { ObserveNavigationContainer } from '@mobile-observability/react-native/integrations/react-navigation';
import { MOBS_ENDPOINT, MOBS_KEY } from './src/observability';

Observe.configure({ apiKey: MOBS_KEY, endpoint: MOBS_ENDPOINT });

function App() {
  // Replaces NavigationContainer: every screen is timed by name.
  return <ObserveNavigationContainer>{/* your navigators */}</ObserveNavigationContainer>;
}

export default ObserveRoot.wrap(App);`;

const RN_UPLOAD = `npx react-native bundle --platform android --dev false \\
  --entry-file index.js --bundle-output index.android.bundle \\
  --sourcemap-output index.android.map

npx --yes @mobile-observability/cli sourcemaps upload --platform android \\
  --file index.android.map --app-version 1.4.2 --build 42`;

const FLUTTER_INSTALL = `flutter pub add mobile_observability`;

const FLUTTER_RUN = `flutter run \\
  --dart-define=${FLUTTER_ENV.endpoint}=https://your-dashboard.example.com \\
  --dart-define=${FLUTTER_ENV.ingestKey}=your-flutter-key`;

const FLUTTER_CONFIG = `// lib/main.dart
import 'package:flutter/material.dart';
import 'package:mobile_observability/mobile_observability.dart';

void main() {
  Observe.configure(
    const ObserveConfig(
      apiKey: String.fromEnvironment('${FLUTTER_ENV.ingestKey}'),
      endpoint: String.fromEnvironment('${FLUTTER_ENV.endpoint}'),
    ),
  );
  Observe.setup(); // error handlers, lifecycle, first-frame timing
  runApp(const MyApp());
}

// In MyApp:
MaterialApp(
  navigatorObservers: [Observe.navigatorObserver],
  // ...
)`;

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
            Five steps: create a project, add two values, call{' '}
            <code className="font-mono text-ink">Observe.configure</code> once, ship readable
            traces, and watch the first session land. Expo, bare React Native and Flutter are all
            covered; each has its own{' '}
            <Link href="/platforms" className="text-series hover:underline">
              platform page
            </Link>
            .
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
                and name your app. You get one public key per platform (React Native / Expo and
                Flutter) plus a secret upload token for your build pipeline. Each key only works
                from its own SDK.
              </p>
            </Step>
            <Step number={2} id="environment" title="Add the two values">
              <p>
                Your dashboard address and the project key for your platform go where your build
                reads its configuration. Both are public: the key can only send telemetry, so they
                are safe to commit. Copy the React Native / Expo key for Expo and the Flutter key
                for Flutter; they are not interchangeable. The upload token is a secret and never
                belongs here.
              </p>
              <PlatformTabs
                label="Environment variables per platform"
                tabs={[
                  {
                    id: 'expo',
                    label: 'Expo',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          Expo inlines <code className="font-mono text-ink">EXPO_PUBLIC_</code>{' '}
                          variables at build time. Put both lines in the app&apos;s{' '}
                          <code className="font-mono text-ink">.env</code>.
                        </p>
                        <Pre>{EXPO_ENV}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'react-native',
                    label: 'React Native',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          A bare app passes both values however it reads configuration: a constants
                          file, your build flavours or a config library. Use the React Native / Expo
                          key.
                        </p>
                        <Pre>{RN_ENV}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'flutter',
                    label: 'Flutter',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          Flutter reads compile-time defines. Pass both with{' '}
                          <code className="font-mono text-ink">--dart-define</code>, and use the
                          same flags for every build, including CI.
                        </p>
                        <Pre>{FLUTTER_RUN}</Pre>
                      </div>
                    ),
                  },
                ]}
              />
            </Step>
            <Step number={3} id="configure" title="Install and configure the SDK">
              <p>
                Install the package, then start it once at launch. Both SDKs speak the same
                protocol, so one project can collect iOS and Android apps from either platform.
              </p>
              <PlatformTabs
                label="SDK setup per platform"
                tabs={[
                  {
                    id: 'expo',
                    label: 'Expo',
                    content: (
                      <div className="flex flex-col gap-3">
                        <Pre>{EXPO_INSTALL}</Pre>
                        <p>
                          The SDK wraps fetch, navigation and error boundaries by itself. Events
                          recorded offline wait for a connection, and size limits on the device keep
                          your quota safe. Rebuild the app once after installing, because native
                          crash capture and launch timings need it. Expo Go already reports JS
                          errors, requests and screens.
                        </p>
                        <Pre>{EXPO_CONFIG}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'react-native',
                    label: 'React Native',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          The SDK is an Expo module: a bare app (React Native 0.83+ on the New
                          Architecture) adds Expo modules autolinking once, without Expo Router or
                          the managed workflow.
                        </p>
                        <Pre>{RN_INSTALL}</Pre>
                        <p>
                          Configure it at the root and swap{' '}
                          <code className="font-mono text-ink">NavigationContainer</code> for the
                          drop-in container, so React Navigation screens are timed and usable in
                          journeys.
                        </p>
                        <Pre>{RN_CONFIG}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'flutter',
                    label: 'Flutter',
                    content: (
                      <div className="flex flex-col gap-3">
                        <Pre>{FLUTTER_INSTALL}</Pre>
                        <p>
                          <code className="font-mono text-ink">Observe.setup()</code> installs the
                          error handlers, lifecycle hooks and first-frame timing. Add{' '}
                          <code className="font-mono text-ink">Observe.navigatorObserver</code> to
                          your <code className="font-mono text-ink">MaterialApp</code> for screen
                          timings, and send requests through{' '}
                          <code className="font-mono text-ink">Observe.httpClient()</code> (or the
                          dio interceptor) so the network page fills in.
                        </p>
                        <Pre>{FLUTTER_CONFIG}</Pre>
                      </div>
                    ),
                  },
                ]}
              />
            </Step>
            <Step number={4} id="source-maps" title="Ship readable stack traces">
              <PlatformTabs
                label="Stack traces per platform"
                tabs={[
                  {
                    id: 'expo',
                    label: 'Expo',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          Readable JavaScript traces need source maps. Upload them after each build
                          or EAS update, and keep the upload token in your CI secrets. It never goes
                          into the app.
                        </p>
                        <Pre>{EXPO_UPLOAD}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'react-native',
                    label: 'React Native',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          Bundle with Metro (or take the map your native build writes) and upload it
                          with the version and build number that will report crashes. On iOS, point{' '}
                          <code className="font-mono text-ink">--file</code> at the map your Xcode
                          bundle phase writes when it sets{' '}
                          <code className="font-mono text-ink">SOURCEMAP_FILE</code>.
                        </p>
                        <Pre>{RN_UPLOAD}</Pre>
                      </div>
                    ),
                  },
                  {
                    id: 'flutter',
                    label: 'Flutter',
                    content: (
                      <div className="flex flex-col gap-3">
                        <p>
                          Dart traces already carry the file and line, so Flutter has no upload
                          step. If you build with{' '}
                          <code className="font-mono text-ink">--obfuscate</code>, keep the symbols
                          from <code className="font-mono text-ink">--split-debug-info</code>: they
                          are the only way back to readable names.
                        </p>
                      </div>
                    ),
                  },
                ]}
              />
            </Step>
            <Step number={5} title="Watch the dashboard fill up">
              <p>
                Launch the app. The overview shows the session within seconds; the first error opens
                with its stack, breadcrumbs and requests.
              </p>
              <ul className="mt-2 flex flex-col gap-2">
                <IncludedPoint>
                  Journeys: describe a key flow as screens and events and see why users drop off.
                </IncludedPoint>
                <IncludedPoint>
                  Rage taps, offline periods and the experience score need no extra code.
                </IncludedPoint>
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
          body="Create a project, paste your platform's two values, and your app starts telling you the truth, in React Native, Expo or Flutter."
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
