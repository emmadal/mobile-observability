/**
 * "Fits the stack you already ship": an endless, pausable marquee of the
 * app platforms the SDK supports (SDK README: Expo SDK ≥ 56, React Native
 * ≥ 0.83 on the New Architecture, iOS 16.4+). Only the customer's side of
 * the stack is named, never what the service itself runs on.
 * Names only — no third-party logos. The second copy of the row exists for
 * the seamless loop and is hidden from assistive tech (and dropped entirely
 * under reduced motion, where the row wraps and stands still).
 */
const ITEMS = [
  'Expo SDK 56+',
  'React Native 0.83+',
  'New Architecture',
  'Expo Router',
  'React Navigation',
  'EAS Build & Update',
  'iOS 16.4+',
  'Android',
  'TypeScript',
  'Source maps from CI',
  'GitHub Actions',
];

function Row({ duplicate = false }: { duplicate?: boolean }) {
  return (
    <ul
      aria-hidden={duplicate ? true : undefined}
      className={`flex shrink-0 items-center ${duplicate ? 'm-marquee-dup' : ''}`}
    >
      {ITEMS.map((item) => (
        <li key={item} className="pr-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-4 py-2 text-sm font-medium whitespace-nowrap text-ink-2">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-series" />
            {item}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StackMarquee() {
  return (
    <section aria-labelledby="stack-heading" className="border-b border-line py-10 sm:py-12">
      <h2
        id="stack-heading"
        className="mb-6 px-5 text-center text-xs font-semibold tracking-[0.2em] text-ink-3 uppercase"
      >
        Fits the stack you already ship
      </h2>
      <div className="m-marquee">
        <div className="m-marquee-track">
          <Row />
          <Row duplicate />
        </div>
      </div>
    </section>
  );
}
