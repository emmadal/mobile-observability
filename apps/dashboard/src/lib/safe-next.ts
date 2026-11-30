const BASE = 'http://same-origin.invalid';

/** Control characters, space, DEL and backslash. */
function hasUnsafeCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x20 || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

/**
 * A post-login destination from user input, kept on this origin. The value is
 * parsed as a URL (so `/\t/evil.com`, `//evil.com` or `/\\evil.com`, which
 * browsers normalize into other hosts, are caught) and only its path, query
 * and hash are returned. Anything else falls back to `fallback`.
 */
export function safeNextPath(raw: unknown, fallback = '/'): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return fallback;
  // Control characters and whitespace: browsers strip some of them, which can
  // turn a path into a protocol-relative URL.
  if (hasUnsafeCharacter(raw) || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  // Dot segments can normalize into a protocol-relative path (`/.//evil.com`
  // becomes `//evil.com`): check the result, not only the input.
  if (url.pathname.startsWith('//') || url.pathname.includes('\\')) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
