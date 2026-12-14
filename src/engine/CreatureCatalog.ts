import type {
  BehaviorPreset,
  BossPerkType,
  CreatureCategory,
  CreatureDefinition,
  FishSpeciesKey,
  FishTier,
} from './types.ts';

export const CREATURE_BASE_RADIUS: Record<FishSpeciesKey, number> = {
  clown: 24,
  neon: 21,
  reef: 31,
  puffer: 38,
  turtle: 43,
  ray: 48,
  angler: 54,
  boss: 86,
  tropical_fish: 22,
  clownfish: 26,
  dash_fish: 32,
  butterfly_fish: 31,
  flying_fish: 33,
  electric_eel: 41,
  octopus: 43,
  stingray: 48,
  armored_turtle: 50,
  great_white_shark: 60,
  giant_whale: 90,
  mermaid: 56,
  leviathan: 96,
  giant_shark: 82,
  giant_jellyfish: 78,
  ancient_turtle: 80,
};

export const BOSS_PERK_LABELS: Record<BossPerkType, string> = {
  none: 'Không có quyền lợi thêm',
  bubble_shield: 'Bong bóng bảo vệ (15s)',
  rapid_fire: 'Tăng cường tốc độ bắn (10s)',
  power_overdrive: 'Đạn max cấp, hao tối thiểu (5s)',
  quiz_priority: 'Ưu tiên Quiz & ×2 điểm',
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
    hpMin: 24,
    hpMax: 38,
    reward: 10,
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
    perk: 'none',
    ...overrides,
  };
}

export function createDefaultCreatures(): CreatureDefinition[] {
  return [
    // TIER 1 — COMMON (tăng máu & kích thước, giảm điểm)
    baseCreature({
      id: 'tropical_fish',
      name: 'Cá Nhiệt Đới',
      visualKind: 'tropical_fish',
      category: 'common',
      tier: 1,
      hpMin: 18,
      hpMax: 28,
      reward: 7,
      sizeScale: 1.15,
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
      hpMin: 24,
      hpMax: 36,
      reward: 9,
      sizeScale: 1.15,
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
      hpMin: 60,
      hpMax: 90,
      reward: 22,
      sizeScale: 1.15,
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
      hpMin: 52,
      hpMax: 78,
      reward: 19,
      sizeScale: 1.15,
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
      hpMin: 68,
      hpMax: 98,
      reward: 26,
      sizeScale: 1.15,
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
      hpMin: 165,
      hpMax: 230,
      reward: 48,
      sizeScale: 1.18,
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
      hpMin: 180,
      hpMax: 250,
      reward: 54,
      sizeScale: 1.18,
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
      hpMin: 175,
      hpMax: 240,
      reward: 50,
      sizeScale: 1.18,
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
      hpMin: 360,
      hpMax: 490,
      reward: 95,
      sizeScale: 1.2,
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
      hpMin: 420,
      hpMax: 560,
      reward: 115,
      sizeScale: 1.24,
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
      perk: 'rapid_fire',
    }),

    // RARE MYTHICAL NON-BOSS — MERMAID (Nàng Tiên Cá: Tranh quyền trả lời & x2 điểm Quiz)
    baseCreature({
      id: 'mermaid',
      name: 'Nàng Tiên Cá Huyền Thoại',
      visualKind: 'mermaid',
      category: 'mythical',
      tier: 4,
      isMythical: true,
      hpMin: 520,
      hpMax: 680,
      reward: 240,
      sizeScale: 1.26,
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
      perk: 'quiz_priority',
    }),

    // TIER 5 — GIANT & MYTHICAL BOSSES (với quyền lợi đặc biệt)
    baseCreature({
      id: 'leviathan',
      name: 'Leviathan — Quái Thú Đại Dương',
      visualKind: 'leviathan',
      category: 'mythical',
      tier: 5,
      isBoss: true,
      isMythical: true,
      hpMin: 1150,
      hpMax: 1450,
      reward: 450,
      sizeScale: 1.22,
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
      perk: 'power_overdrive',
    }),
    baseCreature({
      id: 'giant_whale',
      name: 'Cá Voi Khổng Lồ',
      visualKind: 'giant_whale',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 1020,
      hpMax: 1280,
      reward: 390,
      sizeScale: 1.2,
      speedBase: 40,
      speedMax: 85,
      turnFrequency: 0.35,
      behaviors: ['giant_boss', 'normal_swim'],
      spawnWeight: 25,
      perk: 'power_overdrive',
    }),
    baseCreature({
      id: 'giant_shark',
      name: 'Cá Mập Khổng Lồ',
      visualKind: 'giant_shark',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 960,
      hpMax: 1180,
      reward: 370,
      sizeScale: 1.18,
      speedBase: 58,
      speedMax: 175,
      turnFrequency: 0.65,
      behaviors: ['giant_boss', 'burst_swim'],
      spawnWeight: 20,
      perk: 'rapid_fire',
    }),
    baseCreature({
      id: 'giant_jellyfish',
      name: 'Sứa Khổng Lồ',
      visualKind: 'giant_jellyfish',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 880,
      hpMax: 1100,
      reward: 360,
      sizeScale: 1.18,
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
      perk: 'rapid_fire',
    }),
    baseCreature({
      id: 'ancient_turtle',
      name: 'Thần Rùa Cổ Đại',
      visualKind: 'ancient_turtle',
      category: 'giant',
      tier: 5,
      isBoss: true,
      hpMin: 1100,
      hpMax: 1360,
      reward: 420,
      sizeScale: 1.2,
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
      perk: 'bubble_shield',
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

  const validPerks: BossPerkType[] = [
    'none',
    'bubble_shield',
    'rapid_fire',
    'power_overdrive',
    'quiz_priority',
  ];
  const perk: BossPerkType = validPerks.includes(raw.perk as BossPerkType)
    ? (raw.perk as BossPerkType)
    : 'none';

  const hpMin = Math.max(5, Math.min(12000, Math.round(Number(raw.hpMin ?? 25))));
  const hpMax = Math.max(hpMin, Math.min(15000, Math.round(Number(raw.hpMax ?? hpMin))));
  const speedBase = Math.max(15, Math.min(400, Math.round(Number(raw.speedBase ?? 80))));
  const speedMax = Math.max(speedBase, Math.min(600, Math.round(Number(raw.speedMax ?? speedBase * 1.5))));
  const reward = Math.max(1, Math.min(5000, Math.round(Number(raw.reward ?? 15))));
  const sizeScale = Math.max(0.45, Math.min(2.4, Number(raw.sizeScale ?? 1.0)));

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
    perk,
  });
  def.schoolMax = Math.max(def.schoolMin, def.schoolMax);

  return { ok: true, creature: def };
}
