import type { TeamState } from './types.ts';

/**
 * EconomyManager — Unified Ammo & Score System
 * AMMUNITION === SCORE (`team.balance`).
 * Final score equals remaining `team.balance`.
 */
export class EconomyManager {
  public canAfford(team: TeamState, cost: number): boolean {
    if (cost <= 0) return true;
    return team.balance >= cost;
  }

  public spendForShot(team: TeamState, cost: number): boolean {
    if (cost <= 0) return true;
    if (team.balance < cost) return false;
    team.balance = Math.max(0, team.balance - cost);
    return true;
  }

  public creditBalance(team: TeamState, amount: number): number {
    if (amount <= 0) return 0;
    const add = Math.round(amount);
    team.balance += add;
    return add;
  }

  public deductBalance(team: TeamState, amount: number): number {
    if (amount <= 0) return 0;
    const prev = team.balance;
    team.balance = Math.max(0, team.balance - Math.round(amount));
    return prev - team.balance;
  }

  public setBalance(team: TeamState, nextBalance: number): void {
    team.balance = Math.max(0, Math.round(nextBalance));
  }

  public getFinalScore(team: TeamState): number {
    return team.balance;
  }
}
