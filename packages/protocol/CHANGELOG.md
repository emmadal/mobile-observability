# Changelog

All notable changes to `@mobile-observability/protocol`. Each section is also
published as the GitHub release for its `protocol-v<version>` tag.

## 0.5.0

### Added

- `INTERNAL_EVENTS`: the names of the internal `event` items both SDKs send
  and the dashboard reads: `$ui.rage_tap`, `$net.offline`, `$net.online`,
  `$app.background`, `$app.foreground` and `$device.health`.
- `RAGE_TAP`: the shared rage-tap rule (3 taps within 1 s inside a 32-point
  radius), so the React Native and Flutter SDKs detect the same thing.

### Compatibility

- Constants only: no schema change, the schema version stays `1`.

## 0.4.0

### Added

- Request items accept two optional fields:
  - `url`: the full URL as called (real path and query string, user info and
    fragment dropped, credential-like query values redacted by the SDK), up to
    `LIMITS.maxUrlLength` (2048) characters. `host` and the templated `path`
    stay the grouping keys.
  - `contentType`: the response `Content-Type`, up to 128 characters.
- `responseBody` may now carry the body of any response the app opted in for
  (not only errors), and `LIMITS.maxResponseBodyLength` is 4096 characters.

### Compatibility

- Additive only: 0.3 envelopes still validate, and the schema version stays
  `1`. Older servers strip the new fields and cut bodies at 2048 characters.

## 0.3.0

### Added

- The envelope `user` accepts two optional fields next to `id`:
  - `phone`: the phone number (MSISDN) the app chose to attach, up to 32
    characters.
  - `segment`: an app-defined group of users (`kyc`, `merchant`...), up to 64
    characters.
- Request items accept two optional fields:
  - `errorMessage`: the platform's or the JS error's own message when no
    response arrived ("The request timed out."), up to 512 characters.
  - `responseBody`: the start of an error response body (status >= 400), up
    to `LIMITS.maxResponseBodyLength` (2048) characters.
- `userContextSchema` and the `UserContext` / `UserContextInput` types.

### Compatibility

- Additive only: 0.2 envelopes still validate, and the schema version stays
  `1`. Older servers strip the new fields.

## 0.2.0

### Added

- Request items accept three optional fields:
  - `timeToFirstByteMs`: time to the first response byte.
  - `traceId`: W3C trace id the SDK propagated in the `traceparent` header.
  - `networkType`: connection type reported by the device (`wifi`,
    `cellular`...).

### Compatibility

- Additive only: 0.1.0 envelopes still validate, and the schema version stays
  `1`.

## 0.1.0

Initial release: the envelope schema shared by the SDK and the ingest server
(errors, sessions, metrics, requests and events), its validation with
`parseEnvelope`, and the protocol constants and limits.
