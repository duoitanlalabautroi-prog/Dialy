import type {
  BehaviorPreset,
  CreatureCategory,
  CreatureDefinition,
  FishSpeciesKey,
  FishTier,
} from './types.ts';

export const CREATURE_BASE_RADIUS: Record<FishSpeciesKey, number> = {
  clown: 19,
  neon: 16,
  reef: 24,
  puffer: 30,
  turtle: 34,
  ray: 38,
  angler: 42,
  boss: 68,
  tropical_fish: 17,
  clownfish: 20,
  dash_fish: 25,
  butterfly_fish: 24,
  flying_fish: 26,
  electric_eel: 32,
  octopus: 34,
  stingray: 38,
  armored_turtle: 40,
  great_white_shark: 48,
  giant_whale: 72,
  mermaid: 44,
  leviathan: 78,
  giant_shark: 66,
  giant_jellyfish: 62,
  ancient_turtle: 64,
};

export const BEHAVIOR_PRESET_LABELS: Record<BehaviorPreset, string> = {
  normal_swim: 'Normal Swim (Bơi ổn định)',
  slow_then_dash: 'Slow Then Dash (Chậm rồi tăng tốc)',
  zigzag: 'Zigzag (Bơi ziczac)',
  evasive: 'Evasive (Né đạn thông minh)',
  burst_swim: 'Burst Swim (Tăng tốc theo đợt)',
  group_swim: 'Group Swim (Bơi theo đàn)',
  defensive: 'Defensive (Phòng thủ giảm sát thương)',
  giant_boss: 'Giant Boss (Chuyển động Boss khổng lồ)',
};

export const CREATURE_CATEGORY_LABELS: Record<CreatureCategory, string> = {
  common: 'Common Fish',
  agile: 'Agile Fish',
  evasive: 'Evasive Fish',
  armored: 'Armored Fish',
  rare: 'Rare Creature',
  giant: 'Giant Creature',
  mythical: 'Mythical Creature',
};

function baseCreature(
  overrides: Partial<CreatureDefinition> & Pick<CreatureDefinition, 'id' | 'name' | 'visualKind' | 'category' | 'tier'>
): CreatureDefinition {
  return {
    enabled: true,
    isBoss: false,
    isMythical: false,
    hpMin: 15,
    hpMax: 25,
    reward: 25,
    sizeScale: 1.0,
    speedBase: 90,
    speedMax: 160,
    acceleration: 220,
    turnFrequency: 1.0,
    behaviors: ['normal_swim'],
    dashConfig: {
      dashSpeed: 290,
      prepSec: 0.75,
      dashSec: 0.65,
      cooldownSec: 3.4,
      frequency: 0.85,
      canTurnDuringDash: false,
    },
    evadeConfig: {
      maxEvades: 2,
      cooldownSec: 3.2,
      detectRadius: 115,
      speedMultiplier: 1.85,
    },
    defenseConfig: {
      damageReduction: 0.55,
      durationSec: 2.6,
      cooldownSec: 6.5,
      hasWeakPhase: false,
      weakMultiplier: 1.5,
      weakDurationSec: 3.2,
    },
    spawnWeight: 20,
    spawnCooldownSec: 0,
    schoolMin: 1,
    schoolMax: 1,
    specialAbility: 'none',
    ...overrides,
  };
}

export function createDefaultCreatures(): CreatureDefinition[] {
  return [
    // TIER 1 — COMMON
    baseCreature({
      id: 'tropical_fish',
      name: 'Cá Nhiệt Đới',
      visualKind: 'tropical_fish',
      category: 'common',
      tier: 1,
      hpMin: 10,
      hpMax: 16,
      reward: 18,
      speedBase: 98,
      speedMax: 145,
      turnFrequency: 0.7,
      behaviors: ['normal_swim', 'group_swim'],
      spawnWeight: 36,
      schoolMin: 4,
      schoolMax: 6,
    }),
    baseCreature({
      id: 'clownfish',
      name: 'Cá Hề',
      visualKind: 'clownfish',
      category: 'common',
      tier: 1,
      hpMin: 14,
      hpMax: 22,
      reward: 24,
      speedBase: 92,
      speedMax: 140,
      turnFrequency: 1.25,
      behaviors: ['normal_swim', 'zigzag'],
      spawnWeight: 32,
      schoolMin: 2,
      schoolMax: 4,
    }),

    // TIER 2 — AGILE
    baseCreature({
      id: 'dash_fish',
      name: 'Cá Tăng Tốc (Dash Fish)',
      visualKind: 'dash_fish',
      category: 'agile',
      tier: 2,
      hpMin: 35,
      hpMax: 55,
      reward: 58,
      speedBase: 64,
      speedMax: 330,
      acceleration: 380,
      turnFrequency: 0.85,
      behaviors: ['slow_then_dash'],
      dashConfig: {
        dashSpeed: 315,
        prepSec: 0.75,
        dashSec: 0.65,
        cooldownSec: 2.8,
        frequency: 1.0,
        canTurnDuringDash: false,
      },
      spawnWeight: 24,
      schoolMin: 1,
      schoolMax: 2,
    }),
    baseCreature({
      id: 'butterfly_fish',
      name: 'Cá Bướm',
      visualKind: 'butterfly_fish',
      category: 'agile',
      tier: 2,
      hpMin: 30,
      hpMax: 48,
      reward: 52,
      speedBase: 104,
      speedMax: 165,
      turnFrequency: 2.6,
      behaviors: ['zigzag', 'group_swim'],
      spawnWeight: 22,
      schoolMin: 2,
      schoolMax: 3,
    }),
    baseCreature({
      id: 'flying_fish',
      name: 'Cá Chuồn',
      visualKind: 'flying_fish',
      category: 'agile',
      tier: 2,
      hpMin: 40,
      hpMax: 60,
      reward: 65,
      speedBase: 76,
      speedMax: 265,
      acceleration: 320,
      turnFrequency: 1.1,
      behaviors: ['burst_swim', 'evasive'],
      evadeConfig: {
        maxEvades: 2,
        cooldownSec: 3.4,
        detectRadius: 105,
        speedMultiplier: 1.75,
      },
      spawnWeight: 20,
      schoolMin: 1,
      schoolMax: 2,
    }),

    // TIER 3 — EVASIVE
    baseCreature({
      id: 'electric_eel',
      name: 'Lươn Điện',
      visualKind: 'electric_eel',
      category: 'evasive',
      tier: 3,
      hpMin: 105,
      hpMax: 145,
      reward: 115,
      speedBase: 88,
      speedMax: 175,
      turnFrequency: 2.1,
      behaviors: ['zigzag', 'defensive'],
      defenseConfig: {
        damageReduction: 0.5,
        durationSec: 2.4,
        cooldownSec: 6.2,
        hasWeakPhase: false,
        weakMultiplier: 1.3,
        weakDurationSec: 2.5,
      },
      spawnWeight: 14,
      specialAbility: 'electric_field',
    }),
    baseCreature({
      id: 'octopus',
      name: 'Bạch Tuộc',
      visualKind: 'octopus',
      category: 'evasive',
      tier: 3,
      hpMin: 115,
      hpMax: 160,
      reward: 125,
      speedBase: 66,
      speedMax: 150,
      turnFrequency: 1.4,
      behaviors: ['evasive', 'normal_swim'],
      evadeConfig: {
        maxEvades: 2,
        cooldownSec: 3.8,
        detectRadius: 120,
        speedMultiplier: 1.8,
      },
      spawnWeight: 13,
      specialAbility: 'ink_cloud',
    }),
    baseCreature({
      id: 'stingray',
      name: 'Cá Đuối',
      visualKind: 'stingray',
      category: 'evasive',
      tier: 3,
      hpMin: 110,
      hpMax: 155,
      reward: 118,
      speedBase: 72,
      speedMax: 215,
      turnFrequency: 1.1,
      behaviors: ['burst_swim', 'zigzag'],
      spawnWeight: 14,
    }),

    // TIER 4 — ARMORED & GIANT
    baseCreature({
      id: 'armored_turtle',
      name: 'Rùa Biển Bọc Giáp',
      visualKind: 'armored_turtle',
      category: 'armored',
      tier: 4,
      hpMin: 240,
      hpMax: 330,
      reward: 210,
      speedBase: 48,
      speedMax: 85,
      turnFrequency: 0.55,
      behaviors: ['defensive', 'normal_swim'],
      defenseConfig: {
        damageReduction: 0.65,
        durationSec: 3.0,
        cooldownSec: 6.5,
        hasWeakPhase: true,
        weakMultiplier: 1.35,
        weakDurationSec: 3.0,
      },
      spawnWeight: 10,
      specialAbility: 'weak_point',
    }),
    baseCreature({
      id: 'great_white_shark',
      name: 'Cá Mập Trắng',
      visualKind: 'great_white_shark',
      category: 'armored',
      tier: 4,
      hpMin: 280,
      hpMax: 380,
      reward: 250,
      sizeScale: 1.12,
      speedBase: 76,
      speedMax: 280,
      acceleration: 340,
      turnFrequency: 0.85,
      behaviors: ['burst_swim', 'slow_then_dash'],
      dashConfig: {
        dashSpeed: 260,
        prepSec: 0.8,
        dashSec: 0.75,
        cooldownSec: 4.2,
        frequency: 0.9,
        canTurnDuringDash: true,
      },
      spawnWeight: 9,
    }),

    // RARE MYTHICAL NON-BOSS
    baseCreature({
      id: 'mermaid',
      name: 'Nàng Tiên Cá Huyền Thoại',
      visualKind: 'mermaid',
      category: 'mythical',
      tier: 4,
      isMythical: true,
      hpMin: 340,
      hpMax: 440,
      reward: 360,
      sizeScale: 1.15,
      speedBase: 74,
      speedMax: 195,
      turnFrequency: 1.2,
      behaviors: ['evasive', 'defensive', 'burst_swim'],
      evadeConfig: {
        maxEvades: 2,
        cooldownSec: 4.0,
        detectRadius: 125,
        speedMultiplier: 1.75,
      },
      defenseConfig: {
        damageReduction: 0.55,
        durationSec: 2.5,
        cooldownSec: 7.5,
        hasWeakPhase: false,
        weakMultiplier: 1.4,
        weakDurationSec: 3.0,
      },
      spawnWeight: 3,
      spawnCooldownSec: 24,
      specialAbility: 'bubble_shield',
    }),

    // TIER 5 — GIANT & MYTHICAL BOSSES
    baseCreature({
      id: 'leviathan',
      name: 'Leviathan — Quái Thú Đại Dương',
      visualKind: 'leviathan',
      category: 'mythical',
      tier: 5,
      isBoss: true,
      isMythical: true,
      hpMin: 760,
      hpMax: 920,
      reward: 480,
      sizeScale: 1.1,
      speedBase: 48,
      speedMax: 125,
      turnFrequency: 0.45,
      behaviors: ['giant_boss', 'defensive', 'burst_swim'],
      defenseConfig: {
        damageReduction: 0.5,
        durationSec: 3.0,
        cooldownSec: 9.0,
        hasWeakPhase: true,
        weakMultiplier: 1.65,
        weakDurationSec: 3.6,
      },
      spawnWeight: 35,
      specialAbility: 'weak_point',
    }),
    baseCreature({
      id: 'giant_whale',
      name: 'Cá Voi Khổng Lồ',
      visualKind: 'giant_whale',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 680,
      hpMax: 840,
      reward: 420,
      sizeScale: 1.08,
      speedBase: 40,
      speedMax: 85,
      turnFrequency: 0.35,
      behaviors: ['giant_boss', 'normal_swim'],
      spawnWeight: 25,
    }),
    baseCreature({
      id: 'giant_shark',
      name: 'Cá Mập Khổng Lồ',
      visualKind: 'giant_shark',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 640,
      hpMax: 780,
      reward: 400,
      sizeScale: 1.05,
      speedBase: 58,
      speedMax: 175,
      turnFrequency: 0.65,
      behaviors: ['giant_boss', 'burst_swim'],
      spawnWeight: 20,
    }),
    baseCreature({
      id: 'giant_jellyfish',
      name: 'Sứa Khổng Lồ',
      visualKind: 'giant_jellyfish',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 580,
      hpMax: 720,
      reward: 390,
      sizeScale: 1.05,
      speedBase: 42,
      speedMax: 95,
      turnFrequency: 0.9,
      behaviors: ['giant_boss', 'defensive'],
      defenseConfig: {
        damageReduction: 0.55,
        durationSec: 2.6,
        cooldownSec: 7.5,
        hasWeakPhase: true,
        weakMultiplier: 1.5,
        weakDurationSec: 3.2,
      },
      spawnWeight: 12,
      specialAbility: 'electric_field',
    }),
    baseCreature({
      id: 'ancient_turtle',
      name: 'Thần Rùa Cổ Đại',
      visualKind: 'ancient_turtle',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 720,
      hpMax: 880,
      reward: 440,
      sizeScale: 1.08,
      speedBase: 38,
      speedMax: 72,
      turnFrequency: 0.4,
      behaviors: ['giant_boss', 'defensive'],
      defenseConfig: {
        damageReduction: 0.65,
        durationSec: 3.2,
        cooldownSec: 8.5,
        hasWeakPhase: true,
        weakMultiplier: 1.7,
        weakDurationSec: 3.4,
      },
      spawnWeight: 12,
      specialAbility: 'weak_point',
    }),
  ];
}

export function validateCreatureInput(
  raw: Partial<CreatureDefinition>,
  existingIds: Set<string>,
  editingId?: string
): { ok: true; creature: CreatureDefinition } | { ok: false; error: string } {
  const cleanId = String(raw.id || editingId || `creature_${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 48);
  if (!cleanId) {
    return { ok: false, error: 'ID sinh vật không hợp lệ.' };
  }
  if (!editingId && existingIds.has(cleanId)) {
    return { ok: false, error: `ID sinh vật "${cleanId}" đã tồn tại.` };
  }
  const name = String(raw.name || '').trim().slice(0, 60);
  if (!name) {
    return { ok: false, error: 'Tên sinh vật không được để trống.' };
  }

  const tierRaw = Number(raw.tier ?? 1);
  const tier: FishTier = tierRaw >= 1 && tierRaw <= 5 ? (Math.round(tierRaw) as FishTier) : 1;
  const visualKind = (raw.visualKind && raw.visualKind in CREATURE_BASE_RADIUS
    ? raw.visualKind
    : 'tropical_fish') as FishSpeciesKey;
  const validCats: CreatureCategory[] = ['common', 'agile', 'evasive', 'armored', 'rare', 'giant', 'mythical'];
  const category = validCats.includes(raw.category as CreatureCategory)
    ? (raw.category as CreatureCategory)
    : 'common';
  const validBehaviors: BehaviorPreset[] = [
    'normal_swim',
    'slow_then_dash',
    'zigzag',
    'evasive',
    'burst_swim',
    'group_swim',
    'defensive',
    'giant_boss',
  ];
  const behaviors = Array.isArray(raw.behaviors)
    ? raw.behaviors.filter((b): b is BehaviorPreset => validBehaviors.includes(b))
    : ['normal_swim' as BehaviorPreset];
  if (behaviors.length === 0) behaviors.push('normal_swim');

  const hpMin = Math.max(5, Math.min(10000, Math.round(Number(raw.hpMin ?? 20))));
  const hpMax = Math.max(hpMin, Math.min(12000, Math.round(Number(raw.hpMax ?? hpMin))));
  const speedBase = Math.max(15, Math.min(400, Math.round(Number(raw.speedBase ?? 80))));
  const speedMax = Math.max(speedBase, Math.min(600, Math.round(Number(raw.speedMax ?? speedBase * 1.5))));
  const reward = Math.max(1, Math.min(5000, Math.round(Number(raw.reward ?? 30))));
  const sizeScale = Math.max(0.45, Math.min(2.2, Number(raw.sizeScale ?? 1.0)));

  const def = baseCreature({
    id: cleanId,
    name,
    visualKind,
    category,
    tier,
    enabled: raw.enabled !== false,
    isBoss: Boolean(raw.isBoss || tier === 5),
    isMythical: Boolean(raw.isMythical || category === 'mythical'),
    hpMin,
    hpMax,
    reward,
    sizeScale,
    speedBase,
    speedMax,
    acceleration: Math.max(40, Math.min(900, Number(raw.acceleration ?? 220))),
    turnFrequency: Math.max(0.1, Math.min(6, Number(raw.turnFrequency ?? 1.0))),
    behaviors,
    dashConfig: {
      dashSpeed: Math.max(80, Math.min(650, Number(raw.dashConfig?.dashSpeed ?? 290))),
      prepSec: Math.max(0.2, Math.min(3, Number(raw.dashConfig?.prepSec ?? 0.75))),
      dashSec: Math.max(0.2, Math.min(2.5, Number(raw.dashConfig?.dashSec ?? 0.65))),
      cooldownSec: Math.max(0.8, Math.min(20, Number(raw.dashConfig?.cooldownSec ?? 3.2))),
      frequency: Math.max(0.1, Math.min(3, Number(raw.dashConfig?.frequency ?? 0.9))),
      canTurnDuringDash: Boolean(raw.dashConfig?.canTurnDuringDash),
    },
    evadeConfig: {
      maxEvades: Math.max(0, Math.min(6, Math.round(Number(raw.evadeConfig?.maxEvades ?? 2)))),
      cooldownSec: Math.max(1.0, Math.min(20, Number(raw.evadeConfig?.cooldownSec ?? 3.4))),
      detectRadius: Math.max(40, Math.min(240, Number(raw.evadeConfig?.detectRadius ?? 115))),
      speedMultiplier: Math.max(1.1, Math.min(3.2, Number(raw.evadeConfig?.speedMultiplier ?? 1.8))),
    },
    defenseConfig: {
      damageReduction: Math.max(0.1, Math.min(0.85, Number(raw.defenseConfig?.damageReduction ?? 0.55))),
      durationSec: Math.max(0.5, Math.min(10, Number(raw.defenseConfig?.durationSec ?? 2.6))),
      cooldownSec: Math.max(2, Math.min(30, Number(raw.defenseConfig?.cooldownSec ?? 6.5))),
      hasWeakPhase: Boolean(raw.defenseConfig?.hasWeakPhase),
      weakMultiplier: Math.max(1.0, Math.min(3.0, Number(raw.defenseConfig?.weakMultiplier ?? 1.5))),
      weakDurationSec: Math.max(1.0, Math.min(10, Number(raw.defenseConfig?.weakDurationSec ?? 3.0))),
    },
    spawnWeight: Math.max(0, Math.min(200, Math.round(Number(raw.spawnWeight ?? 15)))),
    spawnCooldownSec: Math.max(0, Math.min(180, Number(raw.spawnCooldownSec ?? 0))),
    schoolMin: Math.max(1, Math.min(8, Math.round(Number(raw.schoolMin ?? 1)))),
    schoolMax: Math.max(1, Math.min(10, Math.round(Number(raw.schoolMax ?? 1)))),
    specialAbility: raw.specialAbility || 'none',
  });
  def.schoolMax = Math.max(def.schoolMin, def.schoolMax);

  return { ok: true, creature: def };
}
