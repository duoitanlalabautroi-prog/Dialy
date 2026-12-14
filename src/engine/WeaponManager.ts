import type { EconomyManager } from './EconomyManager.ts';
import type { GameConfig, TeamState, WeaponLevel, WeaponSpec } from './types.ts';

export interface FireCalculation {
  allowed: boolean;
  reason?: 'stunned' | 'cooldown' | 'insufficient_balance';
  cost: number;
  damage: number;
  speed: number;
  netRadius: number;
  bulletRadius: number;
  isSuper: boolean;
  isOverdrive: boolean;
  effectiveLevel: WeaponLevel;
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

  public setAimAngleOffset(team: TeamState, angleOffset: number, config: GameConfig): void {
    if (team.stunTimer > 0) return;
    if (!Number.isFinite(angleOffset)) return;
    const maxRad = this.getMaxAngleRad(config);
    team.angleOffset = this.clampOffset(angleOffset, maxRad);
  }

  public stepBarrelAngle(
    team: TeamState,
    rotateDir: -1 | 0 | 1,
    config: GameConfig,
    dt: number,
    skipAutoSweep = false
  ): void {
    if (team.stunTimer > 0) return;
    const maxRad = this.getMaxAngleRad(config);
    const sweepSpeed = Math.max(0.2, config.sweepSpeedRad || 1.45);
    const manualSpeed = 2.15;

    if (team.autoSweep && !skipAutoSweep && rotateDir === 0) {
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

  public cycleWeaponLevel(team: TeamState, delta: 1 | -1): WeaponLevel {
    let next = team.weaponLevel + delta;
    if (next > 6) next = 1;
    if (next < 1) next = 6;
    team.weaponLevel = next as WeaponLevel;
    return team.weaponLevel;
  }

  public setWeaponLevel(team: TeamState, level: number): WeaponLevel {
    const clamped = Math.max(1, Math.min(6, Math.round(level))) as WeaponLevel;
    team.weaponLevel = clamped;
    return clamped;
  }

  public getWeaponSpec(config: GameConfig, level: WeaponLevel): WeaponSpec {
    return config.weapons[level] || config.weapons[1];
  }

  public getShotCost(team: TeamState, config: GameConfig): number {
    const isSuper = team.superWeaponTimer > 0;
    if (isSuper) {
      if (config.superWeaponFreeFire) return 0;
      return Math.max(0, config.superWeaponCost);
    }
    if (team.powerOverdriveTimer > 0) {
      return this.getWeaponSpec(config, 1).cost;
    }
    return this.getWeaponSpec(config, team.weaponLevel).cost;
  }

  public tryFire(team: TeamState, config: GameConfig, economy: EconomyManager): FireCalculation {
    const worldAngle =
      team.edge === 'top' ? team.baseAngle - team.angleOffset : team.baseAngle + team.angleOffset;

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
        isOverdrive: false,
        effectiveLevel: team.weaponLevel,
        worldAngle,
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
        isOverdrive: false,
        effectiveLevel: team.weaponLevel,
        worldAngle,
        muzzleX: team.x,
        muzzleY: team.y,
      };
    }

    const isSuper = team.superWeaponTimer > 0;
    const isOverdrive = team.powerOverdriveTimer > 0;
    const effectiveLevel: WeaponLevel = isOverdrive ? 6 : team.weaponLevel;
    const spec = this.getWeaponSpec(config, effectiveLevel);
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
        isOverdrive,
        effectiveLevel,
        worldAngle,
        muzzleX: team.x,
        muzzleY: team.y,
      };
    }

    let cd = isSuper ? Math.max(0.14, spec.cooldown * 0.65) : spec.cooldown;
    if (team.rapidFireTimer > 0) {
      cd = Math.max(0.08, cd * 0.42);
    }
    team.cooldown = cd;
    team.recoil = 1;

    const muzzleDist = 74 + effectiveLevel * 5;
    const muzzleX = team.x + Math.cos(worldAngle) * muzzleDist;
    const muzzleY = team.y + Math.sin(worldAngle) * muzzleDist;

    return {
      allowed: true,
      cost,
      damage: isSuper ? Math.max(spec.damage, config.superWeaponDamage) : spec.damage,
      speed: isSuper ? Math.max(spec.speed, 1140) : spec.speed,
      netRadius: isSuper ? Math.max(spec.netRadius, 155) : spec.netRadius,
      bulletRadius: isSuper ? 22 : spec.bulletRadius,
      isSuper,
      isOverdrive,
      effectiveLevel,
      worldAngle,
      muzzleX,
      muzzleY,
    };
  }
}
