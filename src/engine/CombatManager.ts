import type { EconomyManager } from './EconomyManager.ts';
import type { BombFlight, GameConfig, TeamId, TeamState } from './types.ts';

export interface CombatEffectResult {
  ok: boolean;
  reason?: string;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  effectType?: 'stun' | 'drain' | 'bomb_launched';
  stunDurationSec?: number;
  drainedAmount?: number;
  bombId?: number;
}

export class CombatManager {
  public bombsInFlight: BombFlight[] = [];
  private nextBombId = 1;

  public reset(): void {
    this.bombsInFlight = [];
  }

  public executeDirectAttack(
    attacker: TeamState,
    target: TeamState,
    config: GameConfig,
    economy: EconomyManager
  ): CombatEffectResult {
    if (!attacker || !target || attacker.id === target.id) {
      return { ok: false, reason: 'Mục tiêu không hợp lệ.', fromTeamId: attacker?.id ?? 0, toTeamId: target?.id ?? 0 };
    }
    if (attacker.stunTimer > 0) {
      return { ok: false, reason: 'Đội bạn đang bị choáng!', fromTeamId: attacker.id, toTeamId: target.id };
    }
    if (attacker.attackCooldownTimer > 0) {
      return {
        ok: false,
        reason: `Đang hồi chiêu (${Math.ceil(attacker.attackCooldownTimer)}s).`,
        fromTeamId: attacker.id,
        toTeamId: target.id,
      };
    }
    if (target.protectionTimer > 0) {
      return {
        ok: false,
        reason: `${target.name} đang có khiên bảo vệ (${Math.ceil(target.protectionTimer)}s).`,
        fromTeamId: attacker.id,
        toTeamId: target.id,
      };
    }
    if (!economy.spendForShot(attacker, config.combat.attackCost)) {
      return {
        ok: false,
        reason: `Cần ${config.combat.attackCost} đạn/điểm để tấn công.`,
        fromTeamId: attacker.id,
        toTeamId: target.id,
      };
    }

    attacker.attackCooldownTimer = config.combat.attackCooldownSec;
    attacker.attacksSent += 1;
    target.attacksReceived += 1;
    target.protectionTimer = config.combat.protectionDurationSec;

    const roll = Math.random();
    if (roll < config.combat.stunChance) {
      target.stunTimer = Math.max(target.stunTimer, config.combat.stunDurationSec);
      return {
        ok: true,
        fromTeamId: attacker.id,
        toTeamId: target.id,
        effectType: 'stun',
        stunDurationSec: config.combat.stunDurationSec,
      };
    }

    const minD = Math.min(config.combat.drainMin, config.combat.drainMax);
    const maxD = Math.max(config.combat.drainMin, config.combat.drainMax);
    const drain = minD + Math.floor(Math.random() * (maxD - minD + 1));
    const actualDrain = economy.deductBalance(target, drain);

    return {
      ok: true,
      fromTeamId: attacker.id,
      toTeamId: target.id,
      effectType: 'drain',
      drainedAmount: actualDrain,
    };
  }

  public launchBomb(
    attacker: TeamState,
    target: TeamState,
    config: GameConfig
  ): CombatEffectResult {
    if (!attacker || !target || attacker.id === target.id) {
      return { ok: false, reason: 'Mục tiêu bom không hợp lệ.', fromTeamId: attacker?.id ?? 0, toTeamId: target?.id ?? 0 };
    }
    if (attacker.stunTimer > 0) {
      return { ok: false, reason: 'Đội bạn đang bị choáng!', fromTeamId: attacker.id, toTeamId: target.id };
    }
    if (attacker.bombs <= 0) {
      return { ok: false, reason: 'Đội bạn chưa có bom nào.', fromTeamId: attacker.id, toTeamId: target.id };
    }
    if (target.protectionTimer > 0) {
      return {
        ok: false,
        reason: `${target.name} đang được bảo vệ (${Math.ceil(target.protectionTimer)}s).`,
        fromTeamId: attacker.id,
        toTeamId: target.id,
      };
    }

    attacker.bombs -= 1;
    attacker.attacksSent += 1;
    target.attacksReceived += 1;
    target.protectionTimer = config.combat.protectionDurationSec;

    const bomb: BombFlight = {
      id: this.nextBombId++,
      fromTeamId: attacker.id,
      toTeamId: target.id,
      startX: attacker.x,
      startY: attacker.y,
      targetX: target.x,
      targetY: target.y,
      progress: 0,
      duration: 0.85,
    };
    this.bombsInFlight.push(bomb);

    return {
      ok: true,
      fromTeamId: attacker.id,
      toTeamId: target.id,
      effectType: 'bomb_launched',
      bombId: bomb.id,
    };
  }

  public stepBombs(
    dt: number,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): Array<{ fromTeamId: TeamId; toTeamId: TeamId; x: number; y: number; stunSec: number; drained: number }> {
    const explosions: Array<{
      fromTeamId: TeamId;
      toTeamId: TeamId;
      x: number;
      y: number;
      stunSec: number;
      drained: number;
    }> = [];

    for (let i = this.bombsInFlight.length - 1; i >= 0; i--) {
      const b = this.bombsInFlight[i];
      b.progress += dt / b.duration;
      if (b.progress >= 1) {
        const target = teams[b.toTeamId];
        const minD = Math.min(config.combat.bombDrainMin, config.combat.bombDrainMax);
        const maxD = Math.max(config.combat.bombDrainMin, config.combat.bombDrainMax);
        const rawDrain = minD + Math.floor(Math.random() * (maxD - minD + 1));
        const drained = economy.deductBalance(target, rawDrain);
        const stunSec = config.combat.bombStunDurationSec;
        target.stunTimer = Math.max(target.stunTimer, stunSec);

        explosions.push({
          fromTeamId: b.fromTeamId,
          toTeamId: b.toTeamId,
          x: b.targetX,
          y: b.targetY,
          stunSec,
          drained,
        });
        this.bombsInFlight.splice(i, 1);
      }
    }

    return explosions;
  }
}
