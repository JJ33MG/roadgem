// Google's web services answer HTTP 200 with status REQUEST_DENIED when a key lacks a permission, and the code
// then sees "no results". This logs Google's own reason once per kind, so a key problem shows in the logs.
import axios from 'axios';

const QUIET = new Set(['OK', 'ZERO_RESULTS', 'NOT_FOUND']);

export function googleProblem(url: string | undefined, data: unknown): string | null {
  const m = url?.match(/maps\.googleapis\.com\/maps\/api\/([a-z_]+(?:\/[a-z_]+)?)/);
  const d = (data ?? {}) as { status?: string; error_message?: string };
  if (!m || !d.status || QUIET.has(d.status)) return null;
  return `[google] ${m[1]} ${d.status}${d.error_message ? `: ${d.error_message}` : ''}`;
}

/** A refused call to the new Places or Routes service, as one log line; null for other hosts. */
export function googleFailure(url: string | undefined, status: number | undefined, data: unknown): string | null {
  const m = url?.match(/(?:places|routes)\.googleapis\.com\/(?:v1\/|directions\/v2:)?([^?]+)/);
  if (!m) return null;
  const e = ((data ?? {}) as { error?: { status?: string; message?: string } }).error ?? {};
  const what = m[1].startsWith('places/') ? 'place details/photo' : m[1];
  return `[google] ${what} ${status ?? 'no answer'}${e.status ? ` ${e.status}` : ''}${e.message ? `: ${e.message}` : ''}`;
}

const seen = new Map<string, number>();
const logOnce = (line: string | null) => {
  if (!line) return;
  if (Date.now() - (seen.get(line) ?? 0) < 10 * 60_000) return;
  seen.set(line, Date.now());
  console.warn(line);
};

/** The billed kind of a Google call, without ids or keys; null for other hosts. */
export function googleKind(url: string | undefined): string | null {
  if (!url) return null;
  const old = url.match(/maps\.googleapis\.com\/maps\/api\/([a-z_]+(?:\/[a-z_]+)?)/);
  if (old) return old[1];
  const m = url.match(/(?:places|routes)\.googleapis\.com\/([^?]+)/);
  if (!m) return null;
  if (/\/photos\//.test(m[1])) return 'placePhoto';
  return m[1].match(/:(\w+)$/)?.[1] ?? 'placeDetails';
}

// How many calls a busy day takes (30 Dec): Google bills per call, and a daily limit in the Cloud console may not stop
// the planner on an ad day. Every ten minutes one log line and the numbers to the database (googleUsage.ts, 2 Jan);
// when the server stops only the log line.
const counts = new Map<string, number>();
export function countGoogle(url: string | undefined): void {
  const k = googleKind(url);
  if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
}
export function takeCounts(): [string, number][] {
  const list = [...counts].sort(([a], [b]) => a.localeCompare(b));
  counts.clear();
  return list;
}
export const countLine = (list: [string, number][]) => `[google-count] ${list.map(([k, n]) => `${k}=${n}`).join(' ')}`;

/** Logs what was counted and hands it to `store`; numbers that could not be stored are counted again next time. */
export async function flushCounts(store: (list: [string, number][]) => Promise<void>): Promise<void> {
  const list = takeCounts();
  if (!list.length) return;
  console.log(countLine(list));
  await store(list).catch((err) => {
    console.error('[google-count] not stored:', err instanceof Error ? err.message : err);
    for (const [k, n] of list) counts.set(k, (counts.get(k) ?? 0) + n);
  });
}

export function watchGoogle(store: (list: [string, number][]) => Promise<void>): void {
  setInterval(() => void flushCounts(store), 10 * 60_000).unref();
  process.once('exit', () => { const l = takeCounts(); if (l.length) console.log(countLine(l)); });
  axios.interceptors.request.use((c) => { countGoogle(c.url); return c; });
  axios.interceptors.response.use(
    (res) => {
      logOnce(googleProblem(res.config?.url, res.data));
      return res;
    },
    (err) => {
      logOnce(googleFailure(err?.config?.url, err?.response?.status, err?.response?.data));
      return Promise.reject(err);
    },
  );
}
