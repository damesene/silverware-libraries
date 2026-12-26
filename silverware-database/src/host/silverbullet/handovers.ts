// A place that wrote its block, by its page and the text it wrote: the place SilverBullet draws for that text takes over
// what it had open (a filter being typed, ⋯ at Group: core/placeui.ts), once, while it is recent. One never taken (no
// block drawn for that text: written over again, its page closed) is let go once it is no longer recent, as another is
// told or the binding tidies, so none is kept in memory with its place

/** `height`: how tall the place was as it wrote (px), held by the one drawn for it until it has drawn */
export type Handover<From> = { readonly from: From; readonly until: number; readonly height: number };

export class Handovers<From> {
  private readonly told = new Map<string, Handover<From>>();

  constructor(
    private readonly lasting: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** `from` hands over to the place drawn for `key`, until `lasting` from now; those no longer recent let go */
  tell(key: string, from: From, height = 0): void {
    this.prune();
    this.told.set(key, { from, until: this.now() + this.lasting, height });
  }

  /** The handover told for `key`, recent or not (left told) */
  get(key: string): Handover<From> | undefined {
    return this.told.get(key);
  }

  /** The handover told for `key` taken (no longer told): undefined where none, or where it is no longer recent */
  take(key: string): Handover<From> | undefined {
    const told = this.told.get(key);
    this.told.delete(key);
    return told && told.until > this.now() ? told : undefined;
  }

  /** The handover for `key` let go, where it is still `from`'s */
  forget(key: string, from: From): void {
    if (this.told.get(key)?.from === from) this.told.delete(key);
  }

  /** Those no longer recent let go */
  prune(): void {
    const now = this.now();
    for (const [key, told] of this.told) if (told.until <= now) this.told.delete(key);
  }

  /** How many are told (tests) */
  get size(): number {
    return this.told.size;
  }
}
