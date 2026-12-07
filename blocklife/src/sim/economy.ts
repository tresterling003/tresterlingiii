// Money and unlock tiers. In Creative everything is free and unlocked.
import { TIER_COST, TIER_NAMES } from '../build/items';

export class Economy {
  money: number;
  /** Highest unlocked tier (0 = Starter). */
  tier = 0;
  creative: boolean;
  onChange: () => void = () => {};

  constructor(money: number, creative: boolean) {
    this.money = money;
    this.creative = creative;
  }

  canAfford(cost: number): boolean {
    return this.creative || this.money + 1e-6 >= cost;
  }

  /** Add (positive) or spend (negative). Spending fails if there isn't enough. */
  add(delta: number): boolean {
    if (this.creative) return true;
    if (delta < 0 && this.money + delta < -1e-6) return false;
    this.money = Math.max(0, Math.round((this.money + delta) * 100) / 100);
    this.onChange();
    return true;
  }

  unlocked(tier: number): boolean {
    return this.creative || tier <= this.tier;
  }

  get nextTier(): { tier: number; name: string; cost: number } | null {
    if (this.creative || this.tier >= TIER_COST.length - 1) return null;
    const t = this.tier + 1;
    return { tier: t, name: TIER_NAMES[t], cost: TIER_COST[t] };
  }

  unlockNext(): boolean {
    const n = this.nextTier;
    if (!n || !this.add(-n.cost)) return false;
    this.tier = n.tier;
    this.onChange();
    return true;
  }
}
