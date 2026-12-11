import { afterEach, describe, expect, it, vi } from 'vitest';
import { isBillingEnabled, isPublicSignupEnabled, isPublicSiteEnabled } from './flags';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('flags', () => {
  it('are all off by default (self-hosted behaviour unchanged)', () => {
    expect(isPublicSiteEnabled()).toBe(false);
    expect(isPublicSignupEnabled()).toBe(false);
    expect(isBillingEnabled()).toBe(false);
  });

  it('public sign-up implies the public site', () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
    expect(isPublicSiteEnabled()).toBe(true);
    expect(isPublicSignupEnabled()).toBe(true);
  });

  it('the site can be shown while sign-up stays invite-only', () => {
    vi.stubEnv('PUBLIC_SITE_ENABLED', 'true');
    expect(isPublicSiteEnabled()).toBe(true);
    expect(isPublicSignupEnabled()).toBe(false);
  });
});
