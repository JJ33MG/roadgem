// Finished books kept in memory for a short while, so a second download is instant. Keyed by a hash of the trip's
// facts and the options; nothing is written to disk and everything is gone after the time limit or a restart.
export class BookCache {
  private items = new Map<string, { at: number; value: Buffer }>();
  constructor(private max = 30, private ttlMs = 60 * 60_000, private now: () => number = Date.now) {}

  get(key: string): Buffer | undefined {
    const hit = this.items.get(key);
    if (!hit) return undefined;
    if (this.now() - hit.at > this.ttlMs) {
      this.items.delete(key);
      return undefined;
    }
    // Most recently used last.
    this.items.delete(key);
    this.items.set(key, hit);
    return hit.value;
  }

  set(key: string, value: Buffer) {
    this.items.delete(key);
    this.items.set(key, { at: this.now(), value });
    while (this.items.size > this.max) this.items.delete(this.items.keys().next().value as string);
  }
}
