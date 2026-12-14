import { ARENA } from './types.ts';
import type { BulletEntity, TeamId, WeaponLevel } from './types.ts';
import type { FireCalculation } from './WeaponManager.ts';

export class ProjectileManager {
  public bullets: BulletEntity[] = [];
  private nextBulletId = 1;
  private maxProjectiles = 160;

  public clear(): void {
    this.bullets = [];
  }

  public spawnFromFire(
    teamId: TeamId,
    weaponLevel: WeaponLevel,
    fire: FireCalculation
  ): BulletEntity | null {
    if (!fire.allowed) return null;
    if (this.bullets.length >= this.maxProjectiles) {
      this.bullets.shift();
    }
    const bullet: BulletEntity = {
      id: this.nextBulletId++,
      teamId,
      x: fire.muzzleX,
      y: fire.muzzleY,
      vx: Math.cos(fire.worldAngle) * fire.speed,
      vy: Math.sin(fire.worldAngle) * fire.speed,
      angle: fire.worldAngle,
      radius: fire.bulletRadius,
      damage: fire.damage,
      netRadius: fire.netRadius,
      isSuper: fire.isSuper,
      isOverdrive: fire.isOverdrive,
      level: fire.effectiveLevel || weaponLevel,
    };
    this.bullets.push(bullet);
    return bullet;
  }

  public step(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (
        b.x < -50 ||
        b.x > ARENA.WIDTH + 50 ||
        b.y < -50 ||
        b.y > ARENA.HEIGHT + 50
      ) {
        this.bullets.splice(i, 1);
      }
    }
  }

  public removeAt(index: number): void {
    if (index >= 0 && index < this.bullets.length) {
      this.bullets.splice(index, 1);
    }
  }
}
