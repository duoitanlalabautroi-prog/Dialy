import { CREATURE_BASE_RADIUS, createDefaultCreatures } from './CreatureCatalog.ts';
import { ARENA } from './types.ts';
import type {
  BulletEntity,
  CreatureDefinition,
  FishEntity,
  FishEventsState,
  FishStormState,
  FishTier,
  GameConfig,
  InkCloudEntity,
} from './types.ts';

export type FishResetMode = 'quick' | 'wave' | 'full';

export class FishManager {
  public fishes: FishEntity[] = [];
  public inkClouds: InkCloudEntity[] = [];
  public spawnCooldown = 0.5;
  public bossTimer = 30;
  public bossWarningTimer = 0;
  public bossBannerText = '';
  public storm: FishStormState = {
    active: false,
    remainingSec: 0,
    cooldownSec: 45,
  };
  public events: FishEventsState = {
    circleSwarm: { active: false, remainingSec: 0 },
    bossWave: { active: false, remainingSec: 0 },
    toxicEvent: { active: false, remainingSec: 0 },
  };
  private nextFishId = 1;
  private nextInkId = 1;
  private nextSchoolId = 1;
  private creatureCooldowns = new Map<string, number>();

  public resetMatchTimers(config: GameConfig, seedOcean = false): void {
    this.fishes = [];
    this.inkClouds = [];
    this.creatureCooldowns.clear();
    this.spawnCooldown = 0.4;
    this.bossTimer = config.bossIntervalSec;
    this.bossWarningTimer = 0;
    this.bossBannerText = '';
    this.storm = {
      active: false,
      remainingSec: 0,
      cooldownSec: config.fishStorm.cooldownBetweenSec,
    };
    this.events = {
      circleSwarm: { active: false, remainingSec: 0 },
      bossWave: { active: false, remainingSec: 0 },
      toxicEvent: { active: false, remainingSec: 0 },
    };
    if (seedOcean) {
      this.seedInitialOcean(config);
    }
  }

  public getCreatures(config: GameConfig): CreatureDefinition[] {
    if (Array.isArray(config.creatures) && config.creatures.length > 0) {
      return config.creatures;
    }
    return createDefaultCreatures();
  }

  public seedInitialOcean(config: GameConfig): void {
    this.fishes = [];
    const candidates = this.getCreatures(config).filter((c) => c.enabled && !c.isBoss && !c.isMythical && c.tier <= 3);
    const pool = candidates.length > 0 ? candidates : createDefaultCreatures().filter((c) => !c.isBoss);
    const targetInitial = 11;
    let guard = 0;
    while (this.fishes.length < targetInitial && guard < 18) {
      guard++;
      const def = pool[Math.floor(Math.random() * pool.length)];
      const fromLeft = guard % 2 === 0;
      const baseX = ARENA.WIDTH * (0.14 + Math.random() * 0.72);
      const baseY = ARENA.PLAY_TOP + 54 + Math.random() * (ARENA.PLAY_BOTTOM - ARENA.PLAY_TOP - 108);
      const count = def.behaviors.includes('group_swim')
        ? Math.min(3, Math.max(2, def.schoolMin))
        : 1;
      const schoolId = count > 1 ? this.nextSchoolId++ : null;
      const dir = fromLeft ? 1 : -1;
      for (let i = 0; i < count && this.fishes.length < targetInitial + 2; i++) {
        const radius = (CREATURE_BASE_RADIUS[def.visualKind] || 24) * def.sizeScale;
        const ox = -dir * i * (radius * 2.1);
        const oy = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (radius * 1.15);
        this.fishes.push(
          this.createFishFromDef(
            def,
            config,
            baseX + ox,
            Math.max(ARENA.PLAY_TOP + 38, Math.min(ARENA.PLAY_BOTTOM - 38, baseY + oy)),
            dir,
            i * 0.45,
            schoolId,
            false
          )
        );
      }
    }
  }

  public startFishStorm(config: GameConfig, customDurationSec?: number): void {
    this.storm.active = true;
    this.storm.remainingSec =
      customDurationSec && customDurationSec > 0 ? customDurationSec : config.fishStorm.durationSec;
    this.spawnCooldown = 0.05;
    for (let i = 0; i < 4; i++) {
      this.spawnWave(config, false, true);
    }
  }

  public stopFishStorm(config: GameConfig): void {
    this.storm.active = false;
    this.storm.remainingSec = 0;
    this.storm.cooldownSec = config.fishStorm.cooldownBetweenSec;
  }

  public startCircleSwarm(config: GameConfig, durationSec = 18): void {
    this.events.circleSwarm = { active: true, remainingSec: Math.max(8, durationSec) };
    const all = this.getCreatures(config);
    let bossPool = all.filter((c) => c.enabled && (c.isBoss || c.tier === 5));
    if (bossPool.length === 0) {
      bossPool = createDefaultCreatures().filter((c) => c.isBoss || c.tier === 5);
    }
    const bossDef = this.pickWeighted(bossPool) || bossPool[0];
    if (bossDef) {
      const fromLeft = Math.random() < 0.5;
      const boss = this.createFishFromDef(
        bossDef,
        config,
        fromLeft ? -90 : ARENA.WIDTH + 90,
        ARENA.HEIGHT / 2,
        fromLeft ? 1 : -1,
        0,
        null,
        false
      );
      boss.orbitMode = true;
      boss.orbitRadius = 92;
      boss.orbitAngle = fromLeft ? Math.PI : 0;
      boss.orbitSpeed = 1.85;
      this.fishes.push(boss);
    }

    let smallPool = all.filter((c) => c.enabled && !c.isBoss && !c.isMythical && c.tier <= 2);
    if (smallPool.length === 0) {
      smallPool = createDefaultCreatures().filter((c) => !c.isBoss && c.tier <= 2);
    }
    const totalSmall = 12;
    for (let i = 0; i < totalSmall; i++) {
      const def = smallPool[i % smallPool.length];
      const side = i % 4;
      let startX = ARENA.WIDTH / 2;
      let startY = ARENA.HEIGHT / 2;
      let dir: 1 | -1 = 1;
      if (side === 0) {
        startX = -50;
        startY = ARENA.PLAY_TOP + 80 + ((i * 73) % (ARENA.PLAY_BOTTOM - ARENA.PLAY_TOP - 160));
        dir = 1;
      } else if (side === 1) {
        startX = ARENA.WIDTH + 50;
        startY = ARENA.PLAY_TOP + 80 + ((i * 97) % (ARENA.PLAY_BOTTOM - ARENA.PLAY_TOP - 160));
        dir = -1;
      } else if (side === 2) {
        startX = 160 + ((i * 190) % (ARENA.WIDTH - 320));
        startY = ARENA.PLAY_TOP - 40;
        dir = startX < ARENA.WIDTH / 2 ? 1 : -1;
      } else {
        startX = 160 + ((i * 210) % (ARENA.WIDTH - 320));
        startY = ARENA.PLAY_BOTTOM + 40;
        dir = startX < ARENA.WIDTH / 2 ? 1 : -1;
      }
      const f = this.createFishFromDef(def, config, startX, startY, dir, i * 0.4, null, true);
      f.orbitMode = true;
      f.orbitAngle = (i / totalSmall) * Math.PI * 2;
      f.orbitRadius = 158 + (i % 3) * 46;
      f.orbitSpeed = (i % 2 === 0 ? 1 : -1) * (2.25 + (i % 3) * 0.25);
      this.fishes.push(f);
    }

    this.bossWarningTimer = 4.2;
    this.bossBannerText = '🌀 SỰ KIỆN CÁ VÒNG TRÒN — BƠI XOÁY TÂM ĐẠI DƯƠNG!';
  }

  public startBossWave(config: GameConfig, durationSec = 20): void {
    this.events.bossWave = { active: true, remainingSec: Math.max(8, durationSec) };
    const all = this.getCreatures(config);
    let bosses = all.filter((c) => c.enabled && (c.isBoss || c.tier === 5));
    if (bosses.length === 0) {
      bosses = createDefaultCreatures().filter((c) => c.isBoss || c.tier === 5);
    }
    const fromLeft = Math.random() < 0.5;
    const dir: 1 | -1 = fromLeft ? 1 : -1;
    const safeTop = ARENA.PLAY_TOP + 95;
    const safeBottom = ARENA.PLAY_BOTTOM - 95;
    const span = Math.max(80, safeBottom - safeTop);

    bosses.forEach((def, idx) => {
      const scale = def.sizeScale * (config.bossSizeScale || 1);
      const radius = (CREATURE_BASE_RADIUS[def.visualKind] || 68) * scale;
      const staggerX = (idx % 2) * 95 + Math.floor(idx / 2) * 125;
      const x = fromLeft ? -radius - 45 - staggerX : ARENA.WIDTH + radius + 45 + staggerX;
      const ratio = bosses.length === 1 ? 0.5 : idx / (bosses.length - 1);
      const y = safeTop + ratio * span;
      const boss = this.createFishFromDef(def, config, x, y, dir, idx * 0.6, null, false);
      this.fishes.push(boss);
    });

    this.bossWarningTimer = 4.2;
    this.bossBannerText = '🌊 LÀN SÓNG BOSS KHỔNG LỒ ĐANG TRÀN VÀO TỪ MỘT PHÍA!';
  }

  public startToxicEvent(config: GameConfig, durationSec = 18, penalty = 25): void {
    this.events.toxicEvent = { active: true, remainingSec: Math.max(8, durationSec) };
    const safeCandidates = this.fishes.filter((f) => !f.dead && !f.isBoss && !f.isMythical && f.tier < 5);
    if (safeCandidates.length < 6) {
      for (let i = 0; i < 3; i++) {
        this.spawnWave(config, false, false);
      }
    }
    const pool = this.fishes.filter((f) => !f.dead && !f.isBoss && !f.isMythical && f.tier < 5);
    const targetCount = Math.max(4, Math.ceil(pool.length * 0.4));
    let infected = 0;
    for (let i = 0; i < pool.length && infected < targetCount; i++) {
      if (i % 2 === 0 || infected < 4) {
        pool[i].isToxic = true;
        pool[i].toxicPenalty = penalty;
        infected++;
      }
    }
    this.bossWarningTimer = 4.2;
    this.bossBannerText = `☠️ CẢNH BÁO CÁ ĐỘC — TRÁNH BẮN TRÚNG (-${penalty} ĐIỂM)!`;
  }

  public stopAllEvents(): void {
    this.events.circleSwarm = { active: false, remainingSec: 0 };
    this.events.bossWave = { active: false, remainingSec: 0 };
    this.events.toxicEvent = { active: false, remainingSec: 0 };
    for (const f of this.fishes) {
      f.orbitMode = false;
      f.isToxic = false;
    }
  }

  public resetFishes(mode: FishResetMode, config: GameConfig): number {
    this.fishes = [];
    this.inkClouds = [];
    if (mode === 'quick') {
      for (let i = 0; i < 4; i++) {
        this.spawnWave(config, false, false);
      }
    } else if (mode === 'wave') {
      for (let i = 0; i < 7; i++) {
        this.spawnWave(config, false, true);
      }
    } else if (mode === 'full') {
      this.spawnCooldown = 0.2;
      this.bossTimer = config.bossIntervalSec;
      this.bossWarningTimer = 0;
      this.bossBannerText = '';
      this.storm = {
        active: false,
        remainingSec: 0,
        cooldownSec: config.fishStorm.cooldownBetweenSec,
      };
      this.stopAllEvents();
      this.seedInitialOcean(config);
      for (let i = 0; i < 3; i++) {
        this.spawnWave(config, false, false);
      }
    }
    return this.fishes.length;
  }

  public spawnBoss(config: GameConfig, specificCreatureId?: string): FishEntity {
    const all = this.getCreatures(config);
    let pool = all.filter((c) => c.enabled && (c.isBoss || c.tier === 5));
    if (pool.length === 0) {
      pool = createDefaultCreatures().filter((c) => c.isBoss || c.tier === 5);
    }
    let def = specificCreatureId ? all.find((c) => c.id === specificCreatureId) : undefined;
    if (!def) {
      def = this.pickWeighted(pool) || pool[0];
    }

    const fromLeft = Math.random() < 0.5;
    const scale = def.sizeScale * (config.bossSizeScale || 1);
    const radius = (CREATURE_BASE_RADIUS[def.visualKind] || 68) * scale;
    const x = fromLeft ? -radius - 46 : ARENA.WIDTH + radius + 46;
    const y = (ARENA.PLAY_TOP + ARENA.PLAY_BOTTOM) / 2 + (Math.random() - 0.5) * 180;
    const dir = fromLeft ? 1 : -1;

    const boss = this.createFishFromDef(def, config, x, y, dir, 0, null, false);
    this.fishes.push(boss);
    this.bossWarningTimer = 3.8;
    this.bossBannerText =
      def.id === 'leviathan'
        ? '⚠️ LEVIATHAN — QUÁI THÚ ĐẠI DƯƠNG ĐÃ XUẤT HIỆN!'
        : `⚠️ ${def.name.toUpperCase()} ĐÃ XUẤT HIỆN!`;
    return boss;
  }

  public spawnCreatureById(
    config: GameConfig,
    creatureId: string,
    customPos?: { x: number; y: number }
  ): FishEntity[] {
    const all = this.getCreatures(config);
    const def = all.find((c) => c.id === creatureId);
    if (!def) return [];

    if (def.isBoss || def.tier === 5) {
      const b = this.spawnBoss(config, def.id);
      if (customPos) {
        b.x = customPos.x;
        b.y = customPos.y;
      }
      return [b];
    }

    const fromLeft = Math.random() < 0.5;
    const dir = fromLeft ? 1 : -1;
    const radius = (CREATURE_BASE_RADIUS[def.visualKind] || 24) * def.sizeScale;
    const safeTop = ARENA.PLAY_TOP + 48;
    const safeBottom = ARENA.PLAY_BOTTOM - 48;
    const baseX = customPos ? customPos.x : fromLeft ? -radius - 30 : ARENA.WIDTH + radius + 30;
    const baseY = customPos ? customPos.y : safeTop + (0.15 + Math.random() * 0.7) * (safeBottom - safeTop);
    const count = def.behaviors.includes('group_swim')
      ? Math.max(def.schoolMin, Math.min(def.schoolMax, def.schoolMin + Math.floor(Math.random() * 2)))
      : 1;
    const schoolId = count > 1 ? this.nextSchoolId++ : null;
    const spawned: FishEntity[] = [];

    for (let i = 0; i < count; i++) {
      const ox = customPos ? -dir * i * (radius * 1.9) : -dir * i * (radius * 2.15);
      const oy = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (radius * 1.2);
      const f = this.createFishFromDef(
        def,
        config,
        baseX + ox,
        Math.max(safeTop, Math.min(safeBottom, baseY + oy)),
        dir,
        i * 0.4,
        schoolId,
        false
      );
      this.fishes.push(f);
      spawned.push(f);
    }

    if (def.isMythical || def.id === 'mermaid') {
      this.bossWarningTimer = 3.8;
      this.bossBannerText = 'LEGENDARY MERMAID HAS APPEARED!';
    }

    return spawned;
  }

  public despawnCreatures(filter?: {
    fishId?: number;
    creatureId?: string;
    bossesOnly?: boolean;
  }): number {
    const before = this.fishes.length;
    if (!filter || (!filter.fishId && !filter.creatureId && !filter.bossesOnly)) {
      this.fishes = [];
      this.inkClouds = [];
      this.bossWarningTimer = 0;
      this.bossBannerText = '';
      return before;
    }
    this.fishes = this.fishes.filter((f) => {
      if (filter.fishId !== undefined && f.id === filter.fishId) return false;
      if (filter.creatureId !== undefined && f.creatureId === filter.creatureId) return false;
      if (filter.bossesOnly && (f.isBoss || f.tier === 5)) return false;
      return true;
    });
    return before - this.fishes.length;
  }

  public spawnWave(
    config: GameConfig,
    forceBoss: boolean,
    isStormWave: boolean
  ): { spawnedMermaid: boolean } {
    if (forceBoss) {
      this.spawnBoss(config);
      return { spawnedMermaid: false };
    }

    const enabled = this.getCreatures(config).filter(
      (c) =>
        c.enabled &&
        !c.isBoss &&
        c.tier < 5 &&
        c.spawnWeight > 0 &&
        (this.creatureCooldowns.get(c.id) || 0) <= 0
    );
    if (enabled.length === 0) return { spawnedMermaid: false };

    const tier = this.pickRandomTier(config, isStormWave || this.storm.active, enabled);
    let tierPool = enabled.filter((c) => c.tier === tier);
    if (tierPool.length === 0) tierPool = enabled;

    const def = this.pickWeighted(tierPool) || tierPool[0];
    if (def.spawnCooldownSec > 0) {
      this.creatureCooldowns.set(def.id, def.spawnCooldownSec);
    }

    const spawnedMermaid = def.isMythical || def.id === 'mermaid';
    if (spawnedMermaid) {
      this.bossWarningTimer = 3.8;
      this.bossBannerText = 'LEGENDARY MERMAID HAS APPEARED!';
    }

    const fromLeft = Math.random() < 0.5;
    const safeTop = ARENA.PLAY_TOP + 40;
    const safeBottom = ARENA.PLAY_BOTTOM - 40;
    const baseY = safeTop + (0.12 + Math.random() * 0.76) * (safeBottom - safeTop);
    const baseRadius = (CREATURE_BASE_RADIUS[def.visualKind] || 24) * def.sizeScale;
    const baseX = fromLeft ? -baseRadius - 32 : ARENA.WIDTH + baseRadius + 32;
    const dir = fromLeft ? 1 : -1;

    let schoolCount = 1;
    if (def.behaviors.includes('group_swim') || def.schoolMax > 1) {
      const minC = Math.max(1, def.schoolMin);
      const maxC = Math.max(minC, def.schoolMax);
      schoolCount = minC + Math.floor(Math.random() * (maxC - minC + 1));
      if (isStormWave && schoolCount > 1) {
        schoolCount = Math.min(6, schoolCount + 1);
      }
    }
    const schoolId = schoolCount > 1 ? this.nextSchoolId++ : null;

    for (let i = 0; i < schoolCount; i++) {
      const offsetX = -dir * i * (baseRadius * 2.15);
      const offsetY = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * (baseRadius * 1.25);
      this.fishes.push(
        this.createFishFromDef(
          def,
          config,
          baseX + offsetX,
          Math.max(safeTop, Math.min(safeBottom, baseY + offsetY)),
          dir,
          i * 0.45,
          schoolId,
          isStormWave
        )
      );
    }

    return { spawnedMermaid };
  }

  public step(
    dt: number,
    config: GameConfig,
    bullets: BulletEntity[] = []
  ): {
    bossSpawned: boolean;
    mermaidSpawned: boolean;
    stormStarted: boolean;
    stormEnded: boolean;
    eventsChanged: boolean;
  } {
    let bossSpawned = false;
    let mermaidSpawned = false;
    let stormStarted = false;
    let stormEnded = false;
    let eventsChanged = false;

    if (this.bossWarningTimer > 0) {
      this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
      if (this.bossWarningTimer === 0) {
        this.bossBannerText = '';
      }
    }

    // Special fish events lifecycle
    if (this.events.circleSwarm.active) {
      this.events.circleSwarm.remainingSec -= dt;
      if (this.events.circleSwarm.remainingSec <= 0) {
        this.events.circleSwarm = { active: false, remainingSec: 0 };
        for (const f of this.fishes) f.orbitMode = false;
        eventsChanged = true;
      }
    }
    if (this.events.bossWave.active) {
      this.events.bossWave.remainingSec -= dt;
      if (this.events.bossWave.remainingSec <= 0) {
        this.events.bossWave = { active: false, remainingSec: 0 };
        eventsChanged = true;
      }
    }
    if (this.events.toxicEvent.active) {
      this.events.toxicEvent.remainingSec -= dt;
      if (this.events.toxicEvent.remainingSec <= 0) {
        this.events.toxicEvent = { active: false, remainingSec: 0 };
        for (const f of this.fishes) f.isToxic = false;
        eventsChanged = true;
      }
    }

    // Creature spawn cooldowns
    for (const [id, cd] of this.creatureCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.creatureCooldowns.delete(id);
      else this.creatureCooldowns.set(id, next);
    }

    // Ink clouds lifecycle (localized inside playfield, capped at 4)
    for (let i = this.inkClouds.length - 1; i >= 0; i--) {
      this.inkClouds[i].life -= dt;
      if (this.inkClouds[i].life <= 0) {
        this.inkClouds.splice(i, 1);
      }
    }

    // Fish Storm lifecycle
    if (this.storm.active) {
      this.storm.remainingSec -= dt;
      if (this.storm.remainingSec <= 0) {
        this.stopFishStorm(config);
        stormEnded = true;
      }
    } else if (config.fishStorm.autoEnabled) {
      this.storm.cooldownSec -= dt;
      if (this.storm.cooldownSec <= 0) {
        this.startFishStorm(config);
        stormStarted = true;
      }
    }

    // Boss cycle
    const bossAlive = this.fishes.some((f) => (f.isBoss || f.tier === 5) && !f.dead);
    if (!bossAlive) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        this.bossTimer = config.bossIntervalSec;
        this.spawnBoss(config);
        bossSpawned = true;
      }
    }

    // Spawn waves with hard upper cap for smooth FPS
    const cap = Math.min(60, this.storm.active ? config.fishStorm.maxFishCount : config.maxFishes);
    const rateMult = this.storm.active ? Math.max(1, config.fishStorm.spawnRateMultiplier) : 1;
    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0 && this.fishes.length < cap) {
      const waveRes = this.spawnWave(config, false, this.storm.active);
      if (waveRes.spawnedMermaid) mermaidSpawned = true;
      this.spawnCooldown = Math.max(0.18, config.spawnIntervalSec / rateMult);
    }

    // Build quick lookup map for creature configs
    const defMap = new Map<string, CreatureDefinition>();
    for (const c of this.getCreatures(config)) {
      defMap.set(c.id, c);
    }

    // Pre-index school center Y/angle for mild flocking
    const schoolCenters = new Map<number, { sumY: number; count: number }>();
    for (const f of this.fishes) {
      if (!f.dead && f.schoolId !== null) {
        const entry = schoolCenters.get(f.schoolId) || { sumY: 0, count: 0 };
        entry.sumY += f.y;
        entry.count++;
        schoolCenters.set(f.schoolId, entry);
      }
    }

    const safeTop = ARENA.PLAY_TOP + 34;
    const safeBottom = ARENA.PLAY_BOTTOM - 34;

    for (let i = this.fishes.length - 1; i >= 0; i--) {
      const f = this.fishes[i];
      f.phase += dt;
      if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);

      if (f.dead) {
        f.koTimer += dt;
        if (f.koTimer >= 0.34) {
          this.fishes.splice(i, 1);
        }
        continue;
      }

      if (f.orbitMode) {
        const cx = ARENA.WIDTH / 2;
        const cy = ARENA.HEIGHT / 2;
        f.orbitAngle += f.orbitSpeed * dt;
        const targetX = cx + Math.cos(f.orbitAngle) * f.orbitRadius;
        const targetY = cy + Math.sin(f.orbitAngle) * f.orbitRadius;
        const dx = targetX - f.x;
        const dy = targetY - f.y;
        const dist = Math.hypot(dx, dy);
        const pull = Math.min(1, dt * 4.5);
        const stepX = dx * pull;
        const stepY = dy * pull;
        if (dist > 0.5) {
          f.vx = stepX / Math.max(0.016, dt);
          f.vy = stepY / Math.max(0.016, dt);
        }
        f.x += stepX;
        f.y += stepY;
        continue;
      }

      const def = defMap.get(f.creatureId);
      if (f.aiTimer > 0) f.aiTimer = Math.max(0, f.aiTimer - dt);
      if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dt);
      if (f.burstCooldown > 0) f.burstCooldown = Math.max(0, f.burstCooldown - dt);
      if (f.defendCooldown > 0) f.defendCooldown = Math.max(0, f.defendCooldown - dt);
      if (f.evadeCooldown > 0) f.evadeCooldown = Math.max(0, f.evadeCooldown - dt);
      if (f.inkCooldown > 0) f.inkCooldown = Math.max(0, f.inkCooldown - dt);

      const hasDash = f.behaviors.includes('slow_then_dash');
      const hasZigzag = f.behaviors.includes('zigzag');
      const hasEvasive = f.behaviors.includes('evasive');
      const hasBurst = f.behaviors.includes('burst_swim');
      const hasDefensive = f.behaviors.includes('defensive');
      const hasGroup = f.behaviors.includes('group_swim');
      const hasBossAI = f.behaviors.includes('giant_boss') || f.isBoss;

      // 1. Defensive / Weak-Point state transitions
      if (hasDefensive && def) {
        const dCfg = def.defenseConfig;
        if (f.aiState === 'defending' && f.aiTimer <= 0) {
          if (dCfg.hasWeakPhase) {
            f.aiState = 'vulnerable';
            f.aiTimer = dCfg.weakDurationSec;
            f.damageMultiplier = dCfg.weakMultiplier;
          } else {
            f.aiState = 'swim';
            f.damageMultiplier = 1;
            f.defendCooldown = dCfg.cooldownSec;
          }
        } else if (f.aiState === 'vulnerable' && f.aiTimer <= 0) {
          f.aiState = 'swim';
          f.damageMultiplier = 1;
          f.defendCooldown = dCfg.cooldownSec;
        } else if (f.aiState === 'swim' && f.defendCooldown <= 0) {
          f.aiState = 'defending';
          f.aiTimer = dCfg.durationSec;
          f.damageMultiplier = Math.max(0.15, 1 - dCfg.damageReduction);
          f.defendCooldown = dCfg.cooldownSec + dCfg.durationSec;
        }
      }

      // 2. Evasive bullet detection (bounded evades + cooldown so never invincible)
      if (
        hasEvasive &&
        def &&
        f.aiState === 'swim' &&
        f.evadesLeft > 0 &&
        f.evadeCooldown <= 0 &&
        bullets.length > 0 &&
        f.x > 60 &&
        f.x < ARENA.WIDTH - 60
      ) {
        const detectR = def.evadeConfig.detectRadius + f.radius;
        const detectR2 = detectR * detectR;
        let threat: BulletEntity | null = null;
        for (let bIdx = 0; bIdx < bullets.length; bIdx++) {
          const b = bullets[bIdx];
          const dx = f.x - b.x;
          const dy = f.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 <= detectR2 && dx * b.vx + dy * b.vy > 0) {
            threat = b;
            break;
          }
        }

        if (threat) {
          f.aiState = 'evading';
          f.aiTimer = 0.42;
          f.evadesLeft -= 1;
          f.evadeCooldown = def.evadeConfig.cooldownSec;

          // Perpendicular escape bias keeping horizontal forward progress
          const curSpeed = Math.max(f.speedBase, Math.hypot(f.vx, f.vy));
          const evadeSpd = Math.min(f.speedMax, curSpeed * def.evadeConfig.speedMultiplier);
          const signX = f.vx >= 0 ? 1 : -1;
          const escapeDirY = f.y >= threat.y ? 1 : -1;
          // Push away from screen top/bottom margins
          const clampedEscapeY =
            f.y < safeTop + 65 ? 1 : f.y > safeBottom - 65 ? -1 : escapeDirY;
          f.vx = signX * evadeSpd * 0.72;
          f.vy = clampedEscapeY * evadeSpd * 0.7;

          if (f.specialAbility === 'ink_cloud' && f.inkCooldown <= 0) {
            this.spawnInkCloud(f.x, f.y);
            f.inkCooldown = 6.5;
          }
        }
      }

      if (f.aiState === 'evading' && f.aiTimer <= 0) {
        f.aiState = 'swim';
      }

      // Octopus periodic small ink puff when hurt
      if (f.specialAbility === 'ink_cloud' && f.hitFlash > 0.1 && f.inkCooldown <= 0) {
        this.spawnInkCloud(f.x, f.y);
        f.inkCooldown = 6.5;
      }

      // 3. Slow Then Dash AI cycle
      if (hasDash && def) {
        const dc = def.dashConfig;
        if (f.aiState === 'swim' && f.dashCooldown <= 0 && f.x > 80 && f.x < ARENA.WIDTH - 80) {
          f.aiState = 'prep_dash';
          f.aiTimer = dc.prepSec;
        } else if (f.aiState === 'prep_dash' && f.aiTimer <= 0) {
          f.aiState = 'dashing';
          f.aiTimer = dc.dashSec;
        } else if (f.aiState === 'dashing' && f.aiTimer <= 0) {
          f.aiState = 'recover';
          f.aiTimer = 0.48;
        } else if (f.aiState === 'recover' && f.aiTimer <= 0) {
          f.aiState = 'swim';
          f.dashCooldown = dc.cooldownSec / Math.max(0.3, dc.frequency);
        }
      }

      // 4. Burst Swim AI cycle
      if (hasBurst && !hasDash && f.aiState === 'swim' && f.burstCooldown <= 0) {
        f.aiState = 'burst';
        f.aiTimer = 1.25;
        f.burstCooldown = 4.6;
      } else if (f.aiState === 'burst' && f.aiTimer <= 0) {
        f.aiState = 'swim';
      }

      // 5. Compute target speed & steering angle
      const curSpd = Math.max(10, Math.hypot(f.vx, f.vy));
      let targetSpeed = f.speedBase;
      if (f.aiState === 'prep_dash') {
        targetSpeed = f.speedBase * 0.25;
      } else if (f.aiState === 'dashing') {
        targetSpeed = def ? def.dashConfig.dashSpeed : Math.min(f.speedMax, f.speedBase * 3.1);
      } else if (f.aiState === 'recover') {
        targetSpeed = f.speedBase * 0.65;
      } else if (f.aiState === 'burst') {
        targetSpeed = Math.min(f.speedMax, f.speedBase * 1.95);
      } else if (f.aiState === 'evading') {
        targetSpeed = Math.min(f.speedMax, f.speedBase * (def?.evadeConfig.speedMultiplier || 1.8));
      } else if (f.aiState === 'defending') {
        targetSpeed = f.speedBase * 0.72;
      } else if (hasDash) {
        targetSpeed = f.speedBase * 0.75;
      }

      const nextSpd = this.moveToward(curSpd, targetSpeed, f.acceleration * dt);
      let angle = Math.atan2(f.vy, f.vx);

      // Turning modulation
      const canSteer = f.aiState !== 'dashing' || Boolean(def?.dashConfig.canTurnDuringDash);
      if (canSteer && f.aiState !== 'evading') {
        let turnDelta = Math.sin(f.phase * 0.85 + f.id) * f.turnRate;
        if (hasZigzag) {
          const zFreq = def ? def.turnFrequency : 2.1;
          turnDelta += Math.sin(f.phase * zFreq * 2.4 + f.id * 1.3) * (0.65 * zFreq);
        }
        if (hasBossAI) {
          turnDelta *= 0.45;
        }
        angle += turnDelta * dt;
      }

      // Keep horizontal progression so fish don't turn around indefinitely in the middle
      const dirSign = f.vx >= 0 ? 1 : -1;
      let nextVx = Math.cos(angle) * nextSpd;
      let nextVy = Math.sin(angle) * nextSpd;

      if (Math.abs(nextVx) < nextSpd * 0.35 && f.aiState !== 'evading') {
        nextVx = dirSign * nextSpd * 0.55;
      }

      // Gentle group cohesion or hit scatter
      if (hasGroup && f.schoolId !== null && f.aiState === 'swim') {
        const grp = schoolCenters.get(f.schoolId);
        if (grp && grp.count > 1) {
          const avgY = grp.sumY / grp.count;
          if (f.hitFlash > 0) {
            nextVy += (f.y >= avgY ? 1 : -1) * 45 * dt;
          } else {
            nextVy += (avgY - f.y) * 0.55 * dt;
          }
        }
      }

      f.vx = nextVx;
      f.vy = nextVy;

      f.x += f.vx * dt;
      f.y += (f.vy + Math.sin(f.phase * f.wobbleFreq) * f.wobbleAmp) * dt;

      const marginTop = f.isBoss ? ARENA.PLAY_TOP + 92 : safeTop;
      const marginBottom = f.isBoss ? ARENA.PLAY_BOTTOM - 92 : safeBottom;
      if (f.y < marginTop) {
        f.y = marginTop;
        if (f.vy < 0) f.vy = Math.abs(f.vy) * 0.8;
      } else if (f.y > marginBottom) {
        f.y = marginBottom;
        if (f.vy > 0) f.vy = -Math.abs(f.vy) * 0.8;
      }

      if (f.x < -380 || f.x > ARENA.WIDTH + 380) {
        this.fishes.splice(i, 1);
      }
    }

    return { bossSpawned, mermaidSpawned, stormStarted, stormEnded, eventsChanged };
  }

  private spawnInkCloud(x: number, y: number): void {
    const clampedX = Math.max(90, Math.min(ARENA.WIDTH - 90, x));
    const clampedY = Math.max(ARENA.PLAY_TOP + 85, Math.min(ARENA.PLAY_BOTTOM - 85, y));
    if (this.inkClouds.length >= 4) {
      this.inkClouds.shift();
    }
    this.inkClouds.push({
      id: this.nextInkId++,
      x: clampedX,
      y: clampedY,
      radius: 68,
      life: 3.1,
      maxLife: 3.1,
    });
  }

  private createFishFromDef(
    def: CreatureDefinition,
    config: GameConfig,
    x: number,
    y: number,
    dir: 1 | -1,
    phaseOffset: number,
    schoolId: number | null,
    isStormWave: boolean
  ): FishEntity {
    const isBoss = def.isBoss || def.tier === 5;
    const scale = def.sizeScale * (isBoss ? config.bossSizeScale || 1 : 1);
    const radius = (CREATURE_BASE_RADIUS[def.visualKind] || 24) * scale;
    const baseSpeed = def.speedBase * (isStormWave ? 1.16 : 1);
    const driftAngle = (Math.random() - 0.5) * 0.24;
    const vx = Math.cos(driftAngle) * baseSpeed * dir;
    const vy = Math.sin(driftAngle) * baseSpeed;

    let hp = Math.round(this.randRange(def.hpMin, def.hpMax));
    let reward = def.reward;
    if (isBoss) {
      const bossFactor = Math.max(0.2, (config.bossHp || 750) / 750);
      hp = Math.max(50, Math.round(hp * bossFactor));
      const rewFactor = Math.max(0.2, (config.bossReward || 400) / 400);
      reward = Math.max(10, Math.round(reward * rewFactor));
    }

    return {
      id: this.nextFishId++,
      creatureId: def.id,
      tier: def.tier,
      category: def.category,
      species: def.visualKind,
      name: def.name,
      isBoss,
      isMythical: def.isMythical,
      x,
      y,
      vx,
      vy,
      turnRate: isBoss ? 0.08 : def.turnFrequency * 0.16,
      speedBase: baseSpeed,
      speedMax: def.speedMax,
      acceleration: def.acceleration,
      radius,
      hp,
      maxHp: hp,
      reward,
      phase: phaseOffset || Math.random() * Math.PI * 2,
      wobbleAmp: isBoss ? 6 : def.category === 'armored' ? 8 : 14,
      wobbleFreq: def.tier <= 2 ? 2.9 : 1.7,
      hitFlash: 0,
      dead: false,
      koTimer: 0,
      killedBy: null,
      assistDamageByTeam: {},
      aiState: 'swim',
      aiTimer: 0,
      behaviors: [...def.behaviors],
      dashCooldown: def.behaviors.includes('slow_then_dash')
        ? this.randRange(0.7, Math.max(1.0, def.dashConfig.cooldownSec * 0.7))
        : 0,
      burstCooldown: def.behaviors.includes('burst_swim') ? this.randRange(1.2, 3.2) : 0,
      defendCooldown: def.behaviors.includes('defensive') ? this.randRange(1.5, 3.8) : 0,
      evadeCooldown: 0.4,
      evadesLeft: def.evadeConfig.maxEvades,
      inkCooldown: 1.5,
      damageMultiplier: 1,
      schoolId,
      specialAbility: def.specialAbility,
      perk: def.perk || 'none',
      isToxic: this.events.toxicEvent.active && !isBoss && !def.isMythical && Math.random() < 0.4,
      toxicPenalty: 25,
      orbitMode: false,
      orbitAngle: 0,
      orbitRadius: 0,
      orbitSpeed: 0,
    };
  }

  private pickRandomTier(
    config: GameConfig,
    isStorm: boolean,
    available: CreatureDefinition[]
  ): FishTier {
    const availTiers = new Set(available.map((c) => c.tier));
    const tiers: FishTier[] = ([1, 2, 3, 4] as FishTier[]).filter((t) => availTiers.has(t));
    if (tiers.length === 0) return 1;
    const weights = tiers.map((t) =>
      Math.max(1, isStorm ? config.fishStorm.tierWeights[t] ?? 0 : config.fishTiers[t].spawnWeight)
    );
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < tiers.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return tiers[i];
    }
    return tiers[0];
  }

  private pickWeighted<T extends { spawnWeight: number }>(pool: T[]): T | null {
    if (pool.length === 0) return null;
    const total = pool.reduce((sum, item) => sum + Math.max(1, item.spawnWeight), 0);
    let roll = Math.random() * total;
    for (const item of pool) {
      roll -= Math.max(1, item.spawnWeight);
      if (roll <= 0) return item;
    }
    return pool[pool.length - 1];
  }

  private moveToward(current: number, target: number, maxDelta: number): number {
    if (Math.abs(target - current) <= maxDelta) return target;
    return current + Math.sign(target - current) * maxDelta;
  }

  private randRange(min: number, max: number): number {
    return min + Math.random() * Math.max(0, max - min);
  }
}
