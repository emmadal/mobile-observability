import { ImageResponse } from 'next/og';

/** One OG image for the whole marketing site (AC-5), drawn at request time. */
export const alt =
  'Mobile Observability: crash reporting and performance for React Native, Expo and Flutter apps';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: 'linear-gradient(135deg, #121a2b 0%, #182238 100%)',
        color: '#e8edf6',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 28,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
        }}
      >
        {/* The product mark: a handset with a heartbeat trace. */}
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative SVG inside a generated OG image */}
        <svg width="72" height="72" viewBox="0 0 28 28" fill="none">
          <rect x="7" y="1" width="14" height="26" rx="3" stroke="#e8edf6" strokeWidth="1.6" />
          <path
            d="M9 14h3l2-5 2 10 2-5h3"
            stroke="#3987e5"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div style={{ display: 'flex', fontSize: 44, fontWeight: 700 }}>Mobile Observability</div>
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: 26,
          color: '#aab5cc',
          padding: '0 120px',
          textAlign: 'center',
        }}
      >
        Every crash, traced back to the session that caused it. For React Native, Expo and Flutter
        apps.
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: 20,
          color: '#8a96b0',
        }}
      >
        Crashes, sessions, network and releases in one place
      </div>
    </div>,
    { ...size },
  );
}
