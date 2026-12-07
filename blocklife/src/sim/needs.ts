// Your own needs: Energy, Hunger, Fun, Hygiene. They drain over 14–20 real minutes; furniture
// refills them. Low needs slow you down and halve what you earn at a desk.

export const NEED_NAMES = ['energy', 'hunger', 'fun', 'hygiene'] as const;
export type NeedName = (typeof NEED_NAMES)[number];

/** Seconds for a full bar to empty. */
const EMPTY_SECS = [16 * 60, 14 * 60, 18 * 60, 20 * 60];

export class PlayerNeeds {
  v = [100, 100, 100, 100];

  reset(v?: number[]): void {
    this.v = v ? [...v] : [100, 100, 100, 100];
  }

  update(dt: number): void {
    for (let i = 0; i < 4; i++) this.v[i] = Math.max(0, this.v[i] - (100 / EMPTY_SECS[i]) * dt);
  }

  apply(ch: Partial<Record<NeedName, number>>): void {
    NEED_NAMES.forEach((n, i) => {
      const d = ch[n];
      if (d) this.v[i] = Math.max(0, Math.min(100, this.v[i] + d));
    });
  }

  get lowest(): { name: NeedName; value: number } {
    let i = 0;
    for (let k = 1; k < 4; k++) if (this.v[k] < this.v[i]) i = k;
    return { name: NEED_NAMES[i], value: this.v[i] };
  }

  get speedMul(): number {
    return this.lowest.value < 20 ? 0.75 : 1;
  }

  get payMul(): number {
    return this.v[0] < 20 || this.v[1] < 20 ? 0.5 : 1;
  }
}
