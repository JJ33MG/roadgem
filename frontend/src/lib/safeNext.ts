/** The page to open after signing in (?next=), only when it is a page of this site; otherwise null. Read the way a
 * browser reads it: "/\other.example" and a tab between two slashes are other sites too (29 Dec). */
export function safeNext(next: string | null): string | null {
  if (!next?.startsWith('/')) return null;
  try {
    const own = 'https://own.invalid';
    const url = new URL(next, own);
    const path = url.pathname + url.search + url.hash;
    return url.origin === own && !path.startsWith('//') ? path : null;
  } catch {
    return null;
  }
}
