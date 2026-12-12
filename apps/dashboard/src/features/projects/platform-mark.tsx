import { PLATFORM_INFO, type ProjectPlatform } from './platform';

/**
 * A platform's monogram tile. Names and our own glyphs only, no third-party
 * logos (same rule as the marketing site).
 */
const MARKS: Record<ProjectPlatform | 'any', { glyph: string; tone: string }> = {
  expo: { glyph: 'Ex', tone: 'border-ink/25 bg-ink/10 text-ink' },
  'react-native': { glyph: 'RN', tone: 'border-series/35 bg-series/12 text-series' },
  flutter: { glyph: 'Fl', tone: 'border-good/35 bg-good/12 text-good' },
  any: { glyph: '··', tone: 'border-line-strong bg-raised text-ink-3' },
};

export function PlatformMark({
  platform,
  size = 'md',
}: {
  platform: ProjectPlatform | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const mark = MARKS[platform ?? 'any'];
  const sizes = {
    sm: 'size-7 rounded-md text-2xs',
    md: 'size-9 rounded-lg text-xs',
    lg: 'size-11 rounded-xl text-sm',
  };
  return (
    <span
      role="img"
      aria-label={platform ? PLATFORM_INFO[platform].label : 'Any platform'}
      className={`font-wide flex shrink-0 items-center justify-center border font-semibold tracking-tight ${sizes[size]} ${mark.tone}`}
    >
      {mark.glyph}
    </span>
  );
}
