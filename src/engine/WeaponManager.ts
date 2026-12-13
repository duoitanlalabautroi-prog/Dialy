import type { EconomyManager } from './EconomyManager.ts';
import type { GameConfig, TeamState, WeaponSpec } from './types.ts';

export interface FireCalculation {
  allowed: boolean;
  reason?: 'stunned' | 'cooldown' | 'insufficient_balance';
  cost: number;
  damage: number;
  speed: number;
  netRadius: number;
  bulletRadius: number;
  isSuper: boolean;
  worldAngle: number;
  muzzleX: number;
  muzzleY: number;
}

export class WeaponManager {
  public getMaxAngleRad(config: GameConfig): number {
    const deg = Math.max(20, Math.min(82, config.sweepAngleDeg || 66));
    return (deg * Math.PI) / 180;
  }

  public clampOffset(angleOffset: number, maxRad: number): number {
    return Math.max(-maxRad, Math.min(maxRad, angleOffset));
  }

  public stepBarrelAngle(
    team: TeamState,
    rotateDir: -1 | 0 | 1,
    config: GameConfig,
    dt: number
  ): void {
    if (team.stunTimer > 0) return;
    const maxRad = this.getMaxAngleRad(config);
    const sweepSpeed = Math.max(0.2, config.sweepSpeedRad || 1.45);
    const manualSpeed = 2.15;

    if (team.autoSweep) {
      let next = team.angleOffset + team.sweepDir * sweepSpeed * dt;
      if (next >= maxRad) {
        next = maxRad;
        team.sweepDir = -1;
      } else if (next <= -maxRad) {
        next = -maxRad;
        team.sweepDir = 1;
      }
      team.angleOffset = next;
    } else if (rotateDir !== 0) {
      team.angleOffset = this.clampOffset(team.angleOffset + rotateDir * manualSpeed * dt, maxRad);
    }
  }

  public cycleWeaponLevel(team: TeamState, delta: 1 | -1): 1 | 2 | 3 | 4 {
    let next = team.weaponLevel + delta;
    if (next > 4) next = 1;
    if (next < 1) next = 4;
    team.weaponLevel = next as 1 | 2 | 3 | 4;
    return team.weaponLevel;
  }

  public setWeaponLevel(team: TeamState, level: number): 1 | 2 | 3 | 4 {
    const clamped = Math.max(1, Math.min(4, Math.round(level))) as 1 | 2 | 3 | 4;
    team.weaponLevel = clamped;
    return clamped;
  }

  public getWeaponSpec(config: GameConfig, level: 1 | 2 | 3 | 4): WeaponSpec {
    return config.weapons[level] || config.weapons[1];
  }

  public getShotCost(team: TeamState, config: GameConfig): number {
    const isSuper = team.superWeaponTimer > 0;
    if (isSuper) {
      if (config.superWeaponFreeFire) return 0;
      return Math.max(0, config.superWeaponCost);
    }
    return this.getWeaponSpec(config, team.weaponLevel).cost;
  }

  public tryFire(team: TeamState, config: GameConfig, economy: EconomyManager): FireCalculation {
    if (team.stunTimer > 0) {
      return {
        allowed: false,
        reason: 'stunned',
        cost: 0,
        damage: 0,
        speed: 0,
        netRadius: 0,
        bulletRadius: 0,
        isSuper: false,
        worldAngle: team.baseAngle + team.angleOffset,
        muzzleX: team.x,
        muzzleY: team.y,
      };
    }

    if (team.cooldown > 0) {
      return {
        allowed: false,
        reason: 'cooldown',
        cost: 0,
        damage: 0,
        speed: 0,
        netRadius: 0,
        bulletRadius: 0,
        isSuper: false,
        worldAngle: team.baseAngle + team.angleOffset,
        muzzleX: team.x,
        muzzleY: team.y,
      };
    }

    const isSuper = team.superWeaponTimer > 0;
    const spec = this.getWeaponSpec(config, team.weaponLevel);
    const cost = this.getShotCost(team, config);

    if (!economy.spendForShot(team, cost)) {
      return {
        allowed: false,
        reason: 'insufficient_balance',
        cost,
        damage: 0,
        speed: 0,
        netRadius: 0,
        bulletRadius: 0,
        isSuper,
        worldAngle: team.baseAngle + team.angleOffset,
        muzzleX: team.x,
        muzzleY: team.y,
      };
    }

    team.cooldown = isSuper ? Math.max(0.14, spec.cooldown * 0.65) : spec.cooldown;
    team.recoil = 1;

    // Top cannons point down (+PI/2) and mirror angleOffset cleanly so right key sweeps right on screen;
    // Actually: for downward cannon (+PI/2), +angleOffset rotates clockwise (left on screen), -angleOffset rotates counter-clockwise (right).
    // Standardize so `angleOffset > 0` ALWAYS tilts barrel toward +X (right on screen):
    // Bottom (-PI/2): -PI/2 + angleOffset => sin/cos tilts right (+X) when angleOffset > 0!
    // Top (+PI/2): +PI/2 - angleOffset => cos(PI/2 - a) = +sin(a) (+X) when angleOffset > 0!
    const worldAngle =
      team.edge === 'top' ? team.baseAngle - team.angleOffset : team.baseAngle + team.angleOffset;
    const muzzleDist = 74 + team.weaponLevel * 6;
    const muzzleX = team.x + Math.cos(worldAngle) * muzzleDist;
    const muzzleY = team.y + Math.sin(worldAngle) * muzzleDist;

    return {
      allowed: true,
      cost,
      damage: isSuper ? Math.max(spec.damage, config.superWeaponDamage) : spec.damage,
      speed: isSuper ? Math.max(spec.speed, 1080) : spec.speed,
      netRadius: isSuper ? Math.max(spec.netRadius, 145) : spec.netRadius,
      bulletRadius: isSuper ? 18 : spec.bulletRadius,
      isSuper,
      worldAngle,
      muzzleX,
      muzzleY,
    };
  }
}
