import { RAGE_TAP } from '@mobile-observability/protocol';

export interface RageTap {
  /** Taps inside the window when the burst was reported. */
  taps: number;
  /** Position of the first tap still in the window, in points. */
  x: number;
  y: number;
  /** Time from that first tap to the one that triggered the report. */
  durationMs: number;
}

export interface RageTapOptions {
  minTaps?: number;
  windowMs?: number;
  radius?: number;
  onRageTap: (tap: RageTap) => void;
}

interface Tap {
  x: number;
  y: number;
  at: number;
}

/**
 * Detects rage taps: at least `minTaps` taps within `windowMs`, each within
 * `radius` points of the burst's first tap. A burst is reported once, when it
 * crosses the threshold; later taps of the same burst are absorbed until the
 * user pauses longer than `windowMs` or taps elsewhere. Pure: time comes from
 * the caller, so it is deterministic in tests.
 */
export class RageTapDetector {
  private readonly minTaps: number;
  private readonly windowMs: number;
  private readonly radius: number;
  private burst: Tap[] = [];
  private reported = false;

  constructor(private readonly options: RageTapOptions) {
    this.minTaps = Math.max(2, Math.floor(options.minTaps ?? RAGE_TAP.minTaps));
    this.windowMs = options.windowMs ?? RAGE_TAP.windowMs;
    this.radius = options.radius ?? RAGE_TAP.radius;
  }

  tap(x: number, y: number, at: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(at)) return;
    const anchor = this.burst[0];
    const last = this.burst[this.burst.length - 1];
    const sameBurst =
      anchor !== undefined &&
      last !== undefined &&
      at - last.at <= this.windowMs &&
      Math.hypot(x - anchor.x, y - anchor.y) <= this.radius;
    if (!sameBurst) {
      this.burst = [{ x, y, at }];
      this.reported = false;
      return;
    }
    this.burst.push({ x, y, at });
    // Sliding window: a slow, steady tapper still triggers once taps bunch up.
    while (this.burst.length > 1 && at - (this.burst[0] as Tap).at > this.windowMs) {
      this.burst.shift();
    }
    if (this.reported || this.burst.length < this.minTaps) return;
    this.reported = true;
    const first = this.burst[0] as Tap;
    this.options.onRageTap({
      taps: this.burst.length,
      x: Math.round(first.x),
      y: Math.round(first.y),
      durationMs: Math.round(at - first.at),
    });
  }

  reset(): void {
    this.burst = [];
    this.reported = false;
  }
}
