/**
 * The platform a project is for, picked when it is created. It decides which
 * key and setup the dashboard shows first; both SDK keys still exist, so a
 * project can take an Expo app and a Flutter app side by side. Projects made
 * before the choice existed have no platform ("Any platform").
 *
 * Pure module: safe to import from client and server components.
 */

export const PROJECT_PLATFORMS = ['expo', 'react-native', 'flutter'] as const;

export type ProjectPlatform = (typeof PROJECT_PLATFORMS)[number];

/** The SDK framework whose key a platform's app sends with. */
export type SdkFramework = 'react-native' | 'flutter';

export interface PlatformInfo {
  label: string;
  /** One line under the label in pickers. */
  tagline: string;
  requirement: string;
  install: string;
  /** Public setup guide on the marketing site. */
  guide: string;
  framework: SdkFramework;
}

export const PLATFORM_INFO: Record<ProjectPlatform, PlatformInfo> = {
  expo: {
    label: 'Expo',
    tagline: 'Expo Router, EAS Build and EAS Update',
    requirement: 'Expo SDK 56+',
    install: 'npx expo install @mobile-observability/react-native',
    guide: '/platforms/expo',
    framework: 'react-native',
  },
  'react-native': {
    label: 'React Native',
    tagline: 'Bare app with React Navigation',
    requirement: 'React Native 0.83+, New Architecture',
    install: 'npm install @mobile-observability/react-native',
    guide: '/platforms/react-native',
    framework: 'react-native',
  },
  flutter: {
    label: 'Flutter',
    tagline: 'Dart, with native iOS and Android crashes',
    requirement: 'Flutter 3.44+, Dart 3.12+',
    install: 'flutter pub add mobile_observability',
    guide: '/platforms/flutter',
    framework: 'flutter',
  },
};

export function isProjectPlatform(value: unknown): value is ProjectPlatform {
  return typeof value === 'string' && (PROJECT_PLATFORMS as readonly string[]).includes(value);
}

export function sdkFramework(platform: ProjectPlatform): SdkFramework {
  return PLATFORM_INFO[platform].framework;
}

export function platformLabel(platform: ProjectPlatform | null): string {
  return platform ? PLATFORM_INFO[platform].label : 'Any platform';
}

export const PROJECT_NAME_MIN = 2;
export const PROJECT_NAME_MAX = 80;

export type NewProjectResult =
  | { ok: true; data: { name: string; platform: ProjectPlatform } }
  | { ok: false; fieldErrors: { name?: string; platform?: string } };

/** Validates the create-project form: a 2–80 character name and a known platform. */
export function parseNewProject(input: { name: unknown; platform: unknown }): NewProjectResult {
  const fieldErrors: { name?: string; platform?: string } = {};
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < PROJECT_NAME_MIN) {
    fieldErrors.name = `Project name must be at least ${PROJECT_NAME_MIN} characters.`;
  } else if (name.length > PROJECT_NAME_MAX) {
    fieldErrors.name = `Project name must be at most ${PROJECT_NAME_MAX} characters.`;
  }
  if (!isProjectPlatform(input.platform)) {
    fieldErrors.platform = 'Pick the platform your app is built with.';
  }
  if (fieldErrors.name || fieldErrors.platform || !isProjectPlatform(input.platform)) {
    return { ok: false, fieldErrors };
  }
  return { ok: true, data: { name, platform: input.platform } };
}
