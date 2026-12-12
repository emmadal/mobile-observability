import { describe, expect, it } from 'vitest';
import {
  isProjectPlatform,
  PLATFORM_INFO,
  PROJECT_PLATFORMS,
  parseNewProject,
  platformLabel,
  sdkFramework,
} from './platform';

describe('project platforms', () => {
  it('knows Expo, bare React Native and Flutter, in that order', () => {
    expect(PROJECT_PLATFORMS).toEqual(['expo', 'react-native', 'flutter']);
    for (const platform of PROJECT_PLATFORMS) {
      expect(PLATFORM_INFO[platform].label).toBeTruthy();
      expect(PLATFORM_INFO[platform].install).toBeTruthy();
    }
  });

  it('accepts only the known values', () => {
    expect(isProjectPlatform('expo')).toBe(true);
    expect(isProjectPlatform('flutter')).toBe(true);
    expect(isProjectPlatform('ionic')).toBe(false);
    expect(isProjectPlatform(null)).toBe(false);
    expect(isProjectPlatform(42)).toBe(false);
  });

  it('maps each platform to the SDK key it uses', () => {
    expect(sdkFramework('expo')).toBe('react-native');
    expect(sdkFramework('react-native')).toBe('react-native');
    expect(sdkFramework('flutter')).toBe('flutter');
  });

  it('labels projects created before platforms existed', () => {
    expect(platformLabel('flutter')).toBe('Flutter');
    expect(platformLabel(null)).toBe('Any platform');
  });
});

describe('parseNewProject', () => {
  it('trims the name and keeps a known platform', () => {
    expect(parseNewProject({ name: '  Wallet  ', platform: 'flutter' })).toEqual({
      ok: true,
      data: { name: 'Wallet', platform: 'flutter' },
    });
  });

  it('names what is wrong with each field', () => {
    const result = parseNewProject({ name: 'x', platform: 'ionic' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.name).toMatch(/at least 2/);
    expect(result.fieldErrors.platform).toMatch(/Pick/);
  });

  it('refuses a missing platform and an overlong name', () => {
    const result = parseNewProject({ name: 'a'.repeat(81), platform: null });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors.name).toMatch(/at most 80/);
    expect(result.fieldErrors.platform).toBeTruthy();
  });
});
