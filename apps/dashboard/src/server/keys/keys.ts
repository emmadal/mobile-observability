import { createHash, randomBytes } from 'node:crypto';

export type KeyKind = 'ingest' | 'upload';
export type KeyFramework = 'react-native' | 'flutter';

const INGEST_PREFIX: Record<KeyFramework, string> = {
  'react-native': 'mobs_pk_rn_',
  flutter: 'mobs_pk_fl_',
};
const PREFIX: Record<KeyKind, string> = { ingest: 'mobs_pk_', upload: 'mobs_sk_' };

export interface GeneratedKey {
  key: string;
  hash: string;
  prefix: string;
}

/** Ingest keys are public (shipped in apps); upload tokens are secrets for CI. */
export function generateKey(kind: KeyKind, framework: KeyFramework = 'react-native'): GeneratedKey {
  const prefix = kind === 'ingest' ? INGEST_PREFIX[framework] : PREFIX[kind];
  const key = `${prefix}${randomBytes(24).toString('base64url')}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, prefix.length + 6) };
}

export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function looksLikeKey(value: string | null | undefined, kind: KeyKind): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX[kind]) && value.length <= 128;
}
