// Own traffic (22 Dec): our own scripts (video captures with Playwright, checks) use the live site and plan real trips.
// They open it once with ?rg_internal=1; this browser then remembers the mark (localStorage) and the API client sends
// x-rg-internal: 1, the visit beacon `internal: true`, so the server keeps those trips and visits apart from real
// visitors' numbers. ?rg_internal=0 clears it. Nothing else changes: the site looks and works exactly the same.

export const INTERNAL_KEY = 'roamgem_internal';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function safeStorage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** True when this browser carries our own mark. */
export function isInternal(store: Store | null = safeStorage()): boolean {
  try {
    return store?.getItem(INTERNAL_KEY) === '1';
  } catch {
    return false;
  }
}

/** Notes ?rg_internal=1 (set) or ?rg_internal=0 (clear) on this page view; returns whether the browser is marked. */
export function noteInternalFlag(href: string, store: Store | null = safeStorage()): boolean {
  try {
    const flag = new URL(href).searchParams.get('rg_internal');
    if (flag === '1') store?.setItem(INTERNAL_KEY, '1');
    else if (flag === '0') store?.removeItem(INTERNAL_KEY);
  } catch {
    // A bad address or blocked storage: no mark.
  }
  return isInternal(store);
}
