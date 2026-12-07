// Money and unlock tiers (tiers follow the town level). In Creative everything is free and unlocked.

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
    return this.creative || cost <= 0 || this.money + 1e-6 >= cost;
  }

  /** Add (positive) or spend (negative). Spending fails if there isn't enough. */
  add(delta: number): boolean {
    if (this.creative) return true;
    if (delta < 0 && this.money + delta < -1e-6) return false;
    this.money = Math.round((this.money + delta) * 100) / 100;
    this.onChange();
    return true;
  }

  /** Add or take money even into debt (daily bills, rewards). No effect in Creative. */
  force(delta: number): void {
    if (this.creative) return;
    this.money = Math.round((this.money + delta) * 100) / 100;
    this.onChange();
  }

  unlocked(tier: number): boolean {
    return this.creative || tier <= this.tier;
  }
}
