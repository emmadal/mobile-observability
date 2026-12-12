# @mobile-observability/react-native

Crash reporting, error grouping, sessions, startup and screen performance, and network monitoring for Expo and React Native apps. Everything is sent to the [mobile-observability](https://github.com/emmadal/mobile-observability) dashboard that you host yourself: no vendor, no data leaving your infrastructure.

The public API mirrors `expo-observe`, so switching is mostly a change of import.

## Requirements

- Expo SDK ≥ 56, or React Native ≥ 0.83 with the New Architecture
- iOS 16.4 or later, Android
- A running dashboard and the project's `.env` block (dashboard: Settings, project card), which holds `EXPO_PUBLIC_MOBS_ENDPOINT` and `EXPO_PUBLIC_MOBS_KEY`

Bare React Native apps need Expo modules once: `npx install-expo-modules@latest`.

## Install

```sh
npx expo install @mobile-observability/react-native
```

Then rebuild the native app (`npx expo run:ios`, `npx expo run:android`, or a new EAS build): native crash capture and launch timings live in a native module. In Expo Go the SDK still reports JS errors, requests, screens and sessions, and warns once that the native module is missing.

Installing the SDK adds only the SDK, its wire-protocol package and a gzip library to your app. The dashboard and its database run on your server, never in the app.

## Configure

The app needs two values; source-map uploads add a third, used only by the [`mobs` CLI](../cli/README.md). Use the React Native/Expo key from the project card: a Flutter key is rejected by this SDK.

```sh
# .env: shipped inside the app bundle anyway, safe to commit
EXPO_PUBLIC_MOBS_ENDPOINT=https://observability.example.com   # your dashboard URL
EXPO_PUBLIC_MOBS_KEY=mobs_pk_rn_...                           # public React Native key; Settings shows both lines

# .env.local: git-ignored, never EXPO_PUBLIC_
MOBS_UPLOAD_TOKEN=mobs_sk_...                                 # secret upload token, CLI only
```

```tsx
// app/_layout.tsx
import { Observe, ObserveErrorBoundary, ObserveRoot } from '@mobile-observability/react-native';

// Expo inlines EXPO_PUBLIC_* only in your own code (not in node_modules), so pass them here.
Observe.configure({
  apiKey: process.env.EXPO_PUBLIC_MOBS_KEY,
  endpoint: process.env.EXPO_PUBLIC_MOBS_ENDPOINT,
  integrations: { 'expo-router': true },
});

function RootLayout() {
  return (
    <ObserveErrorBoundary fallback={<Fallback />}>
      <Stack />
    </ObserveErrorBoundary>
  );
}

// ObserveRoot.wrap takes a component, not an element.
export default ObserveRoot.wrap(RootLayout);
```

Call `Observe.configure()` at module scope: once the root has mounted it throws. The same options can live in `app.json` under `expo.extra.observability`.

Useful options: `sampleRate` (0 to 1, decided once per installation), `environment`, `beforeSend` (edit or drop an error), `ignoreUrls`, `sessionTimeoutMs`, `dispatchInDebug` (debug builds send nothing unless `true`), `enabled`. Collection toggles: `errorHandlingEnabled`, `networkTrackingEnabled`, `networkResponseBodies` (`'off'` by default, `'errors'` or `'all'`) and `networkFullUrls` (default `false`, see [Network requests](#network-requests)), `hangTrackingEnabled` (with `hangThresholdMs`, default 2000), `rageTapTrackingEnabled` (default `true`) and `resourceSampleIntervalMs` (default 300000, `0` disables).

## What it records

- **Crashes and errors**: uncaught JS errors, unhandled promise rejections, native crashes (signals, `NSException`, JVM exceptions), ANR-like **JS thread hangs** over two seconds, and out-of-memory reports. A crash report is sent on the next launch.
- **Sessions**: lifecycle-tracked sessions with ok, errored, abnormal and crashed status.
- **Performance**: cold and warm launch, bundle load, time to first render and time to interactive, plus slow/frozen frame counters and device state (battery, thermal, low power mode) sampled every five minutes as `$device.health` events.
- **Network**: `XMLHttpRequest` and the native `fetch` (expo/fetch), with status, timing, sizes, **time to first byte** and the **connection type** (wifi, cellular…). Query strings are stripped and paths are templated (`/items/:id`). Every request gets a fresh **W3C trace id** injected as a `traceparent` header, so mobile requests join their backend traces. A request that got no response keeps its failure kind (network error, timeout, aborted) and the platform's message; an error response can keep its body (opt-in).
- **Events**: `Observe.logEvent(name, { attributes, body, severity, displayName })`.
- **Offline**: connectivity transitions are recorded as `$net.offline` / `$net.online` events, and envelopes queue while offline. The dashboard's Connectivity page turns them into time offline per session.
- **Frustration**: three or more taps within one second on one spot send a `$ui.rage_tap` event with the screen and the tap count, plus a breadcrumb. `ObserveRoot` listens in the capture phase and never claims the touch.

## Identify users

Call `Observe.setUser` once the user is known (sign-in, or a persisted login restored), and with `null` on sign-out:

```ts
Observe.setUser({
  id: `kyc:${agent.id}`, // your own stable id
  phone: agent.msisdn, // optional: shown on sessions and users
  segment: 'kyc', // optional: groups users on the Users page
});
```

The open session is linked to the user right away, then every later session, error, event and request. On the dashboard, **Sessions** shows each session's phone number and segment, and **Users** counts users per segment (kyc, kya, merchant…) with a filter. Without `segment`, an id shaped `segment:rest` (`kyc:42`) gives its segment. `phone` is personal data: send it only when your privacy notice covers it.

## Network requests

Every `fetch` (including Expo's native `expo/fetch`) and `XMLHttpRequest` call is recorded with method, host, templated path, status, duration, sizes and the response content type. The dashboard's **Network** page lists them per user segment, each labelled `msisdn:segment` (from `Observe.setUser`), and tells a network failure from an API answer:

- **No response** (offline, DNS or TLS failure, dropped connection, timeout, abort): status `0`, the failure kind and the platform's own message, such as `Unable to resolve host "api.example.com"` or `The request timed out.`.
- **API answer**: the status code, plus two opt-ins that show what really happened:
  - `networkResponseBodies: 'all'` keeps the first 4 KB of every response body, so an API that answers `200` with `{ "status": false, "message": "..." }` is visible (the dashboard flags it as _Body reports failure_). `'errors'` keeps only bodies of status ≥ 400.
  - `networkFullUrls: true` keeps the URL as called: real path and query string instead of `/items/:id`.

```ts
Observe.configure({
  apiKey: process.env.EXPO_PUBLIC_MOBS_KEY,
  endpoint: process.env.EXPO_PUBLIC_MOBS_ENDPOINT,
  networkResponseBodies: 'all',
  networkFullUrls: true,
});
```

Request bodies and headers are never read. In bodies, JSON keys that look like credentials (`password`, `token`, `pin`, `otp`, `apiKey`…) are redacted at every level before leaving the device, and so are the values of such keys in query strings; the rest is sent as is, so only enable these for APIs whose answers hold nothing you cannot store. `fetch` bodies are read from a clone, so the app gets its response without waiting; event streams and responses announced over 1 MB are never read. In development builds, requests to the Metro dev server (symbolication, logs, HMR) are ignored.

## Screens and navigation

**Expo Router**: set `integrations: { 'expo-router': true }` as above. Pass `{ filteredParams: ['token'] }` instead of `true` to keep some route params out of reports.

**React Navigation**: replace `NavigationContainer` with the drop-in container:

```tsx
import { ObserveNavigationContainer } from '@mobile-observability/react-native/integrations/react-navigation';

<ObserveNavigationContainer>{/* your navigators */}</ObserveNavigationContainer>;
```

**Time to interactive**: call `useObserve().markInteractive()` when a screen is usable, or render `<ObserveInteractiveMarker />`. The first call records the app's time to interactive; calls inside a screen also record that screen's.

## API

| Call                                                                  | What it does                                      |
| --------------------------------------------------------------------- | ------------------------------------------------- |
| `Observe.configure(config)`                                           | Sets the endpoint, key and options (module scope) |
| `Observe.reportError(error, { tags })`                                | Reports a handled error, returns its event id     |
| `Observe.logEvent(name, options)`                                     | Records a custom event                            |
| `Observe.setUser({ id, phone?, segment? })` / `Observe.setUser(null)` | Identifies the signed-in user, or clears it       |
| `Observe.markInteractive()`                                           | App-level time to interactive, outside screens    |
| `Observe.dispatchEvents()`                                            | Sends everything queued now                       |
| `ObserveRoot.wrap(Component)`                                         | Records time to first render                      |
| `<ObserveErrorBoundary fallback onError>`                             | Reports render errors and shows a fallback        |

## Readable stack traces

Release builds report minified frames. Upload your source maps with the CLI and the dashboard shows the original `file:line`:

```sh
npm install --save-dev @mobile-observability/cli
npx mobs sourcemaps upload-eas --dist dist --eas-json update.json
```

See [`@mobile-observability/cli`](https://www.npmjs.com/package/@mobile-observability/cli) for EAS Update and bare React Native workflows.

## Privacy

The SDK never reads request bodies or headers, and never sends the device's IP address or location. By default URLs are reduced to host and path templates and response bodies are not read; full URLs (`networkFullUrls`) and response bodies (`networkResponseBodies`) are opt-in, and a phone number is sent only when the app passes it to `Observe.setUser`. Keys that look like credentials or payment data (`password`, `token`, `pin`, `card`…) are redacted on device, in log-event attributes, response bodies and query strings, before anything leaves the app. The dashboard itself may record the request IP and CDN geo headers of the ingest call.

## License

[MIT](https://github.com/emmadal/mobile-observability/blob/main/LICENSE)
