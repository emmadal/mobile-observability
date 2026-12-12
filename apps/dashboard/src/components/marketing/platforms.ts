/**
 * The platform pages (/platforms/{expo,react-native,flutter}). Content only;
 * the template lives in src/app/(marketing)/platforms/[slug]/page.tsx. Every
 * claim here comes from the SDK READMEs (packages/react-native,
 * packages/flutter, packages/cli): keep them in step when an SDK changes.
 */
import { FLUTTER_ENV, MOBS_ENV } from '@/features/projects/env-snippet';

export type PlatformSlug = 'expo' | 'react-native' | 'flutter';

export interface CodeStep {
  title: string;
  body: string;
  code?: string;
}

export interface PlatformContent {
  slug: PlatformSlug;
  name: string;
  /** Page title and the line shown on cards. */
  title: string;
  description: string;
  headline: string;
  body: string;
  /** The package to install, shown in the hero. */
  install: string;
  requirements: string[];
  /** Install, configure, navigation, network, stack traces: in order. */
  steps: CodeStep[];
  /** What to know before shipping, stated plainly. */
  notes: string[];
}

const EXPO_CONFIG = `// app/_layout.tsx
import { Observe, ObserveErrorBoundary, ObserveRoot } from '@mobile-observability/react-native';

Observe.configure({
  apiKey: process.env.${MOBS_ENV.ingestKey},
  endpoint: process.env.${MOBS_ENV.endpoint},
  integrations: { 'expo-router': true },
});

function RootLayout() {
  return (
    <ObserveErrorBoundary fallback={<Fallback />}>
      <Stack />
    </ObserveErrorBoundary>
  );
}

export default ObserveRoot.wrap(RootLayout);`;

const RN_CONFIG = `// App.tsx
import { Observe, ObserveErrorBoundary, ObserveRoot } from '@mobile-observability/react-native';
import { ObserveNavigationContainer } from '@mobile-observability/react-native/integrations/react-navigation';

Observe.configure({
  apiKey: 'mobs_pk_rn_...', // React Native key from Settings
  endpoint: 'https://observability.example.com',
});

function App() {
  return (
    <ObserveErrorBoundary fallback={<Fallback />}>
      <ObserveNavigationContainer>{/* your navigators */}</ObserveNavigationContainer>
    </ObserveErrorBoundary>
  );
}

export default ObserveRoot.wrap(App);`;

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
}`;

export const PLATFORMS: PlatformContent[] = [
  {
    slug: 'expo',
    name: 'Expo',
    title: 'Expo observability',
    description:
      'Crashes, sessions, network, screen timings, rage taps and offline time for Expo apps, with source maps uploaded straight from EAS Update.',
    headline: 'Built for Expo Router and EAS from the first line.',
    body: 'One package, installed with expo install. Expo Router screens are timed by name, fetch is recorded without wrapping it, and the CLI reads the JSON eas update prints to upload the right source maps for every update group.',
    install: 'npx expo install @mobile-observability/react-native',
    requirements: [
      'Expo SDK 56 or later',
      'iOS 16.4 or later, Android',
      'A development build or EAS build for native crash capture and launch timings',
    ],
    steps: [
      {
        title: 'Add the two values',
        body: 'Expo inlines EXPO_PUBLIC_ variables in your own code at build time. Both values are public: the key can only send telemetry. The upload token stays out of the app.',
        code: `# .env
${MOBS_ENV.endpoint}=https://observability.example.com
${MOBS_ENV.ingestKey}=mobs_pk_rn_...`,
      },
      {
        title: 'Configure once, in the root layout',
        body: 'The Expo Router integration names screens by route, so navigation timings and journeys read like your app directory.',
        code: EXPO_CONFIG,
      },
      {
        title: 'Rebuild once',
        body: 'Native crash capture and launch timings live in a native module: run npx expo run:ios, npx expo run:android or a new EAS build. Expo Go still reports JS errors, requests, screens and sessions.',
      },
      {
        title: 'Upload source maps from EAS Update',
        body: 'Release builds report minified frames. After each update, the CLI reads the update JSON and uploads the map of every platform under the right update id.',
        code: `eas update --json > update.json
npx mobs sourcemaps upload-eas --dist dist --eas-json update.json`,
      },
    ],
    notes: [
      'Network: fetch and XMLHttpRequest are recorded automatically; requests to the Metro dev server are ignored in development.',
      'Rage taps are detected on the root view the SDK already wraps: nothing to add per screen.',
      'Debug builds send nothing unless dispatchInDebug is true, so development noise stays out of your quota.',
      'The public API mirrors expo-observe, so moving over is mostly a change of import.',
    ],
  },
  {
    slug: 'react-native',
    name: 'React Native',
    title: 'React Native observability',
    description:
      'Crashes, JS thread hangs, sessions, network and screen timings for bare React Native apps on the New Architecture, with React Navigation support.',
    headline: 'Bare React Native, same depth as Expo.',
    body: 'The SDK is an Expo module, which bare apps can load after a one-time setup command. Your app keeps its own native projects, bundler and navigation; React Navigation gets a drop-in container that times every screen.',
    install: 'npm install @mobile-observability/react-native',
    requirements: [
      'React Native 0.83 or later on the New Architecture',
      'Expo modules, added once with npx install-expo-modules@latest',
      'iOS 16.4 or later, Android',
    ],
    steps: [
      {
        title: 'Add Expo modules, then the SDK',
        body: 'install-expo-modules adds the autolinking the SDK needs and nothing else: no Expo Router, no managed workflow. Then install the package and run pod install.',
        code: `npx install-expo-modules@latest
npm install @mobile-observability/react-native
cd ios && pod install`,
      },
      {
        title: 'Configure at the root',
        body: 'Pass the endpoint and the React Native key however your app reads configuration. Replace NavigationContainer with the drop-in container for screen timings.',
        code: RN_CONFIG,
      },
      {
        title: 'Upload source maps',
        body: 'Bundle with Metro (or take the map from your native build) and upload it with the app version and build number that will report the crash.',
        code: `npx react-native bundle --platform android --dev false \\
  --entry-file index.js --bundle-output index.android.bundle \\
  --sourcemap-output index.android.map

npx mobs sourcemaps upload --platform android --file index.android.map \\
  --app-version 1.4.2 --build 42`,
      },
    ],
    notes: [
      'Crashes cover uncaught JS errors, unhandled promise rejections, native crashes (signals, NSException, JVM exceptions), JS thread hangs over two seconds and out-of-memory reports.',
      'iOS: if your Xcode bundle phase sets SOURCEMAP_FILE, point --file at that map instead of bundling again.',
      'Network: fetch and XMLHttpRequest are recorded automatically, with credential-like keys redacted on device.',
      'The upload token is a CI secret for the mobs CLI; it never goes into the app.',
    ],
  },
  {
    slug: 'flutter',
    name: 'Flutter',
    title: 'Flutter observability',
    description:
      'Dart and native crashes, ANRs, sessions, network, screen timings, rage taps and offline time for Flutter apps on iOS and Android.',
    headline: 'Flutter, with native crashes included.',
    body: 'A Flutter plugin with a native side: signal and NSException handlers plus MetricKit on iOS, ApplicationExitInfo and an uncaught-exception handler on Android. Dart errors carry their file and line, so there is no symbol upload unless you obfuscate.',
    install: 'flutter pub add mobile_observability',
    requirements: [
      'Flutter 3.44 or later, Dart 3.12 or later',
      'iOS 13 or later, Android API 23 or later',
      "The project's Flutter key: a React Native key is rejected by this SDK",
    ],
    steps: [
      {
        title: 'Pass the two values as dart-defines',
        body: 'Use the same flags for every build, including CI. The upload token is never a dart-define.',
        code: `flutter run \\
  --dart-define=${FLUTTER_ENV.endpoint}=https://observability.example.com \\
  --dart-define=${FLUTTER_ENV.ingestKey}=mobs_pk_fl_...`,
      },
      {
        title: 'Configure at the top of main()',
        body: 'Observe.setup() installs the error handlers, lifecycle hooks, first-frame timing and the rage-tap detector.',
        code: FLUTTER_CONFIG,
      },
      {
        title: 'Time screens and record requests',
        body: 'Add the navigator observer for screen timings and journeys. dart:io cannot be patched globally, so send requests through the tracked client, or feed a dio or package:http interceptor to Observe.recordRequest.',
        code: `MaterialApp(
  navigatorObservers: [Observe.navigatorObserver],
  // ...
);

final client = Observe.httpClient(); // a dart:io HttpClient that reports`,
      },
    ],
    notes: [
      'Built with --obfuscate? Also pass --split-debug-info=<dir> and keep that directory: it is the only way back to readable names.',
      'Web and desktop: the Dart side still reports errors, sessions and requests, without native crash capture or launch timings.',
      'Pending native crash reports are handed to Dart on the next launch and deleted only once the SDK has them on disk.',
      'The protocol, transport and collectors are plain Dart and mirror the TypeScript SDK file by file, so both send the same data.',
    ],
  },
];

export function platformForSlug(slug: string): PlatformContent | null {
  return PLATFORMS.find((platform) => platform.slug === slug) ?? null;
}

export type Support = 'yes' | 'partial' | 'no';

export interface CapabilityRow {
  capability: string;
  expo: { support: Support; note?: string };
  'react-native': { support: Support; note?: string };
  flutter: { support: Support; note?: string };
}

/** What each SDK records, per platform. "partial" always carries a note. */
export const CAPABILITIES: CapabilityRow[] = [
  {
    capability: 'JS / Dart errors and unhandled rejections',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
  {
    capability: 'Native crashes (iOS signals, NSException, JVM)',
    expo: { support: 'partial', note: 'Development or EAS build; not in Expo Go' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes', note: 'Plus MetricKit on iOS, ApplicationExitInfo on Android' },
  },
  {
    capability: 'Freezes: JS thread hangs and ANRs',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes', note: 'Frozen frames and Android ANRs' },
  },
  {
    capability: 'Readable stack traces',
    expo: { support: 'yes', note: 'Source maps from EAS Update' },
    'react-native': { support: 'yes', note: 'Source maps from Metro or Xcode' },
    flutter: { support: 'yes', note: 'No upload; keep symbols if obfuscated' },
  },
  {
    capability: 'Cold launch and time to first render',
    expo: { support: 'partial', note: 'Native launch timing needs a build' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
  {
    capability: 'Screen timings',
    expo: { support: 'yes', note: 'Expo Router' },
    'react-native': { support: 'yes', note: 'React Navigation' },
    flutter: { support: 'yes', note: 'Navigator observer' },
  },
  {
    capability: 'Network requests',
    expo: { support: 'yes', note: 'fetch and XHR, automatic' },
    'react-native': { support: 'yes', note: 'fetch and XHR, automatic' },
    flutter: { support: 'partial', note: 'Tracked client or an interceptor' },
  },
  {
    capability: 'Journeys with drop-off causes',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
  {
    capability: 'Rage taps',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
  {
    capability: 'Offline time and data per session',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
  {
    capability: 'Offline queue with on-device size limits',
    expo: { support: 'yes' },
    'react-native': { support: 'yes' },
    flutter: { support: 'yes' },
  },
];
