import type { EconomyManager } from './EconomyManager.ts';
import type { BossPerkType, BulletEntity, FishEntity, GameConfig, TeamId, TeamState } from './types.ts';
import { TEAM_PALETTES } from './types.ts';

export interface FishKillEvent {
  fishId: number;
  species: string;
  tier: number;
  x: number;
  y: number;
  killerTeamId: TeamId;
  reward: number;
  droppedBomb: boolean;
  isBoss: boolean;
  isMythical: boolean;
  perkGranted?: BossPerkType;
}

export interface ToxicHitEvent {
  fishId: number;
  x: number;
  y: number;
  teamId: TeamId;
  penalty: number;
}

export interface NetImpactEvent {
  teamId: TeamId;
  x: number;
  y: number;
  netRadius: number;
  color: string;
  isSuper: boolean;
  kills: FishKillEvent[];
  toxicHits: ToxicHitEvent[];
}

export function circleIntersects(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number
): boolean {
  const dx = x1 - x2;
  const dy = y1 - y2;
  const rr = r1 + r2;
  return dx * dx + dy * dy <= rr * rr;
}

export class CollisionManager {
  public applyFishHit(fish: FishEntity, damage: number, teamId: TeamId): { killed: boolean; hit: boolean } {
    if (!fish || fish.dead) {
      return { killed: false, hit: false };
    }
    const mult = typeof fish.damageMultiplier === 'number' ? fish.damageMultiplier : 1;
    const applied = Math.max(1, Math.round(damage * mult));
    fish.hp -= applied;
    fish.hitFlash = 0.14;
    fish.assistDamageByTeam[teamId] = (fish.assistDamageByTeam[teamId] || 0) + applied;

    if (fish.hp <= 0) {
      fish.hp = 0;
      fish.dead = true;
      fish.killedBy = teamId;
      return { killed: true, hit: true };
    }
    return { killed: false, hit: true };
  }

  public applyPerkToTeam(team: TeamState, perk: BossPerkType): BossPerkType {
    if (!perk || perk === 'none') return 'none';
    if (perk === 'bubble_shield') {
      team.protectionTimer = Math.max(team.protectionTimer, 15);
    } else if (perk === 'rapid_fire') {
      team.rapidFireTimer = Math.max(team.rapidFireTimer, 10);
    } else if (perk === 'power_overdrive') {
      team.powerOverdriveTimer = Math.max(team.powerOverdriveTimer, 5);
    } else if (perk === 'quiz_priority') {
      team.quizPriorityBuff = true;
    }
    return perk;
  }

  public resolveBulletCollisions(
    bullets: BulletEntity[],
    fishes: FishEntity[],
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): NetImpactEvent[] {
    const impacts: NetImpactEvent[] = [];

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let hitFish: FishEntity | null = null;

      for (let j = 0; j < fishes.length; j++) {
        const f = fishes[j];
        if (f.dead) continue;
        if (circleIntersects(b.x, b.y, b.radius, f.x, f.y, f.radius * 0.95)) {
          hitFish = f;
          break;
        }
      }

      if (!hitFish) continue;

      const kills: FishKillEvent[] = [];
      const toxicHits: ToxicHitEvent[] = [];
      const splashRadius = b.netRadius * 0.72;

      for (let j = 0; j < fishes.length; j++) {
        const f = fishes[j];
        if (f.dead) continue;
        const isPrimary = f === hitFish;
        const inNet = isPrimary || circleIntersects(b.x, b.y, splashRadius, f.x, f.y, f.radius);
        if (!inNet) continue;

        const attacker = teams[b.teamId];
        if (f.isToxic && attacker) {
          const penalty = economy.deductBalance(attacker, f.toxicPenalty || 25);
          toxicHits.push({
            fishId: f.id,
            x: f.x,
            y: f.y,
            teamId: b.teamId,
            penalty,
          });
        }

        const dmg = isPrimary ? b.damage : Math.max(1, Math.floor(b.damage * 0.65));
        const res = this.applyFishHit(f, dmg, b.teamId);

        if (res.killed) {
          const killer = teams[b.teamId];
          const reward = f.isToxic ? 0 : economy.creditBalance(killer, f.reward);
          if (!f.isToxic) {
            killer.fishCaught += 1;
            if (f.isBoss || f.tier === 5) killer.bossesKilled += 1;
          }

          let perkGranted: BossPerkType = 'none';
          if (!f.isToxic && f.perk && f.perk !== 'none') {
            perkGranted = this.applyPerkToTeam(killer, f.perk);
          }

          // Record assist damage stats for non-killing contributors (never double-reward balance)
          for (const key of Object.keys(f.assistDamageByTeam)) {
            const tid = Number(key) as TeamId;
            if (tid !== b.teamId && teams[tid]) {
              teams[tid].assistDamage += f.assistDamageByTeam[tid] || 0;
            }
          }

          let droppedBomb = false;
          if (!f.isToxic) {
            const dropChance = f.tier >= 3 ? config.combat.bombDropChance * 2 : config.combat.bombDropChance;
            if (killer.bombs < config.combat.maxBombs && Math.random() < dropChance) {
              killer.bombs += 1;
              droppedBomb = true;
            }
          }

          kills.push({
            fishId: f.id,
            species: f.species,
            tier: f.tier,
            x: f.x,
            y: f.y,
            killerTeamId: b.teamId,
            reward,
            droppedBomb,
            isBoss: Boolean(f.isBoss || f.tier === 5),
            isMythical: Boolean(f.isMythical),
            perkGranted,
          });
        }
      }

      const pal = TEAM_PALETTES[b.teamId];
      impacts.push({
        teamId: b.teamId,
        x: b.x,
        y: b.y,
        netRadius: b.netRadius,
        color: b.isSuper ? '#fde047' : pal.net,
        isSuper: b.isSuper,
        kills,
        toxicHits,
      });

      bullets.splice(i, 1);
    }

    return impacts;
  }
}
