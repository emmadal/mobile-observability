import { type NextRequest, NextResponse } from 'next/server';
import { isPublicSiteEnabled } from '@/lib/flags';

/**
 * Session gate + Content-Security-Policy, following the Next.js guides
 * (authentication: optimistic proxy checks; CSP: per-request nonces).
 *
 * The proxy only checks that a Better Auth session cookie is present — it
 * never verifies the cookie, because proxy runs outside the render pipeline
 * and must not depend on shared modules or the database. Every protected page
 * re-verifies the session server-side through `getCurrentUser()` in
 * src/lib/auth/session.ts.
 */
const SESSION_COOKIE = 'better-auth.session_token';

/** Where a signed-in visitor belongs (the dashboard overview). */
const DASHBOARD_HOME = '/overview';

/**
 * The public site's paths (spec AC-1). They are served to everyone once the
 * public sign-up flag is on; with it off, the instance stays what it was:
 * `/` redirects to the dashboard (or login), and no marketing exists.
 */
function isMarketingPath(pathname: string): boolean {
  const lastSegment = pathname.split('/').pop() ?? '';
  return (
    pathname === '/' ||
    pathname === '/pricing' ||
    pathname.startsWith('/features/') ||
    pathname === '/platforms' ||
    pathname.startsWith('/platforms/') ||
    pathname === '/docs/quickstart' ||
    pathname.startsWith('/legal/') ||
    // Generated preview images of the marketing pages (next/og).
    lastSegment.startsWith('opengraph-image')
  );
}

function hasSessionCookie(request: NextRequest): boolean {
  return (
    request.cookies.has(SESSION_COOKIE) ||
    request.cookies.has(`__Secure-${SESSION_COOKIE}`) ||
    request.cookies.has(`__Host-${SESSION_COOKIE}`)
  );
}

/**
 * A fresh nonce per request. Next.js reads it from the request's CSP header
 * and applies it to its own scripts and inline styles while rendering, which
 * is why pages render dynamically (no prerendered shell could carry it).
 */
/**
 * form-action also allows the Google and GitHub sign-in pages: without
 * JavaScript, the provider redirect follows a native form submission.
 */
function buildCsp(): { header: string; nonce: string } {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  // In development the Next.js dev tools (error overlay, build indicator)
  // inject <style> elements into a shadow root without a nonce. With a nonce
  // in style-src the browser blocks them and the overlay cannot render, so
  // dev uses 'unsafe-inline' (ignored by browsers whenever a nonce is listed,
  // hence no nonce there), as the Next.js CSP guide does. Production keeps
  // the nonce.
  const styleSrc = isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`;
  const header = `
    default-src 'self';
    script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''};
    style-src 'self' ${styleSrc};
    img-src 'self' blob: data:;
    font-src 'self';
    object-src 'none';
    base-uri 'self';
    form-action 'self' https://accounts.google.com https://github.com;
    frame-ancestors 'none';
  `
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { header, nonce };
}

function nextWithCsp(request: NextRequest, csp: string, nonce: string): NextResponse {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  // Next.js takes the nonce from the request-side CSP header.
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

function redirectWithCsp(location: URL, csp: string): NextResponse {
  const response = NextResponse.redirect(location);
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const { header: csp, nonce } = buildCsp();
  const hasSession = hasSessionCookie(request);
  const publicSite = isPublicSiteEnabled();

  // Auth pages stay reachable while anonymous; signed-in visitors are sent to
  // the dashboard. The session itself is re-verified by the pages.
  // Password reset works signed in or not (the link carries the proof).
  if (pathname === '/forgot-password' || pathname === '/reset-password') {
    return nextWithCsp(request, csp, nonce);
  }

  // /two-factor is the second sign-in step: no session exists yet, only the
  // signed challenge cookie the page itself checks.
  if (pathname === '/login' || pathname === '/signup' || pathname === '/two-factor') {
    if (hasSession) return redirectWithCsp(new URL(DASHBOARD_HOME, request.url), csp);
    return nextWithCsp(request, csp, nonce);
  }

  // The marketing site is public to anonymous and signed-in visitors alike
  // (a signed-in visitor on / sees the landing page with "Open dashboard").
  // With PUBLIC_SITE_ENABLED off, the paths fall through to the redirect
  // below, so a self-hosted instance behaves exactly as before.
  if (publicSite && isMarketingPath(pathname)) {
    return nextWithCsp(request, csp, nonce);
  }

  if (!hasSession) {
    const login = new URL('/login', request.url);
    // Carry the intended destination so login can send the user back after
    // signing in. The server action sanitizes it before redirecting.
    if (pathname !== '/') login.searchParams.set('next', `${pathname}${search}`);
    return redirectWithCsp(login, csp);
  }

  // Signed in on a marketing path while the public site is off: the dashboard
  // home it is (there is no page at /).
  if (isMarketingPath(pathname)) {
    return redirectWithCsp(new URL(DASHBOARD_HOME, request.url), csp);
  }

  return nextWithCsp(request, csp, nonce);
}

export const config = {
  matcher: [
    {
      // Everything except Better Auth endpoints, the key-authed ingest API,
      // the signature-authed Stripe webhook, the secret-authed cron routes and
      // static assets. /_next/data is still proxied despite the exclusion
      // (documented behaviour), so protected data routes stay covered.
      source:
        '/((?!api/auth|api/v1|api/cron|api/stripe|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
      // Skip link prefetches: they carry no credentials-bearing navigation and
      // protected pages re-verify the session themselves.
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
