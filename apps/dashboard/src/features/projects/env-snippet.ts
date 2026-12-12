/**
 * The values a React Native/Expo app needs, shared with the SDK and `mobs`
 * READMEs. Each project has one React Native key and one Flutter key; a key is
 * rejected by the other framework. The endpoint and key are EXPO_PUBLIC_
 * (inlined into the app bundle); the upload token is a secret for the CLI and
 * must never be.
 */
export const MOBS_ENV = {
  endpoint: 'EXPO_PUBLIC_MOBS_ENDPOINT',
  ingestKey: 'EXPO_PUBLIC_MOBS_KEY',
  uploadToken: 'MOBS_UPLOAD_TOKEN',
} as const;

/**
 * Flutter reads its configuration from compile-time dart-defines instead of
 * `.env`. Use the project's Flutter key here, never the React Native key: the
 * server rejects a key used by the other SDK. The upload token stays a CLI
 * secret and is never a dart-define.
 */
export const FLUTTER_ENV = {
  endpoint: 'MOBS_ENDPOINT',
  ingestKey: 'MOBS_KEY',
} as const;

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

export function envLine(name: keyof typeof MOBS_ENV, value: string): string {
  return `${MOBS_ENV[name]}=${value}`;
}

/** The React Native/Expo app's `.env`: the dashboard URL and its framework key. */
export function appEnv(origin: string, ingestKey: string): string {
  return [envLine('endpoint', normalizeOrigin(origin)), envLine('ingestKey', ingestKey)].join('\n');
}

/** The Flutter command that passes the dashboard URL and the Flutter key as dart-defines. */
export function flutterDefines(origin: string, ingestKey: string): string {
  return [
    'flutter run \\',
    `  --dart-define=${FLUTTER_ENV.endpoint}=${normalizeOrigin(origin)} \\`,
    `  --dart-define=${FLUTTER_ENV.ingestKey}=${ingestKey}`,
  ].join('\n');
}
