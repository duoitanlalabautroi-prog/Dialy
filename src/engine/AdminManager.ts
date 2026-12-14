import { createDefaultCreatures, validateCreatureInput } from './CreatureCatalog.ts';
import type {
  CreatureDefinition,
  EventLogEntry,
  FishTier,
  GameConfig,
  MilestoneConfigItem,
  QuestionDifficulty,
  QuestionStatus,
  QuizQuestion,
  WeaponLevel,
} from './types.ts';

export const WEAPON_LEVELS: WeaponLevel[] = [1, 2, 3, 4, 5, 6];

export function createDefaultConfig(roomId = 'LOP10A'): GameConfig {
  return {
    roomId,
    activeTeamCount: 3,
    startingBalance: 300,
    matchDurationSec: 180,
    gameSpeed: 1.0,
    maxFishes: 26,
    spawnIntervalSec: 1.15,
    bossIntervalSec: 30,
    bossHp: 1150,
    bossReward: 400,
    bossSizeScale: 1.15,
    superWeaponDamage: 560,
    superWeaponCost: 12,
    superWeaponFreeFire: false,
    superWeaponDurationSec: 8,
    sweepSpeedRad: 1.45,
    sweepAngleDeg: 66,
    teamNames: ['Đội Đỏ', 'Đội Xanh Dương', 'Đội Vàng', 'Đội Xanh Lá'],
    teamAutoSweep: [false, false, false, false],
    weapons: {
      1: { level: 1, cost: 1, damage: 12, speed: 820, cooldown: 0.22, netRadius: 48, bulletRadius: 7 },
      2: { level: 2, cost: 3, damage: 38, speed: 870, cooldown: 0.25, netRadius: 64, bulletRadius: 9 },
      3: { level: 3, cost: 6, damage: 90, speed: 920, cooldown: 0.30, netRadius: 82, bulletRadius: 11 },
      4: { level: 4, cost: 12, damage: 190, speed: 980, cooldown: 0.36, netRadius: 102, bulletRadius: 14 },
      5: { level: 5, cost: 20, damage: 340, speed: 1050, cooldown: 0.42, netRadius: 124, bulletRadius: 17 },
      6: { level: 6, cost: 32, damage: 560, speed: 1120, cooldown: 0.48, netRadius: 148, bulletRadius: 20 },
    },
    fishTiers: {
      1: {
        tier: 1,
        label: 'Tier 1 — Nhỏ',
        hpMin: 18,
        hpMax: 30,
        sizeScale: 1.2,
        reward: 8,
        speedMin: 96,
        speedMax: 148,
        spawnWeight: 38,
        speciesPool: ['clown', 'neon'],
      },
      2: {
        tier: 2,
        label: 'Tier 2 — Trung bình',
        hpMin: 60,
        hpMax: 95,
        sizeScale: 1.22,
        reward: 22,
        speedMin: 72,
        speedMax: 108,
        spawnWeight: 30,
        speciesPool: ['reef', 'puffer'],
      },
      3: {
        tier: 3,
        label: 'Tier 3 — Lớn',
        hpMin: 155,
        hpMax: 235,
        sizeScale: 1.28,
        reward: 50,
        speedMin: 52,
        speedMax: 84,
        spawnWeight: 20,
        speciesPool: ['turtle', 'ray'],
      },
      4: {
        tier: 4,
        label: 'Tier 4 — Rất lớn',
        hpMin: 360,
        hpMax: 520,
        sizeScale: 1.36,
        reward: 110,
        speedMin: 42,
        speedMax: 66,
        spawnWeight: 12,
        speciesPool: ['angler'],
      },
      5: {
        tier: 5,
        label: 'Tier 5 — Boss',
        hpMin: 950,
        hpMax: 1400,
        sizeScale: 1.2,
        reward: 400,
        speedMin: 46,
        speedMax: 62,
        spawnWeight: 0,
        speciesPool: ['boss'],
      },
    },
    creatures: createDefaultCreatures(),
    milestones: [
      { value: 200, enabled: true, reward: 150, timeLimitSec: 15 },
      { value: 450, enabled: true, reward: 150, timeLimitSec: 15 },
      { value: 750, enabled: true, reward: 150, timeLimitSec: 15 },
      { value: 1100, enabled: true, reward: 150, timeLimitSec: 15 },
      { value: 1500, enabled: true, reward: 150, timeLimitSec: 15 },
    ],
    combat: {
      attackCost: 10,
      attackCooldownSec: 30,
      stunChance: 0.5,
      stunDurationSec: 3,
      drainMin: 3,
      drainMax: 6,
      maxBombs: 3,
      bombDropChance: 0.14,
      bombStunDurationSec: 3.5,
      bombDrainMin: 8,
      bombDrainMax: 15,
      protectionDurationSec: 6,
    },
    quiz: {
      primaryTimeSec: 15,
      stealClaimTimeSec: 5,
      stealAnswerTimeSec: 10,
      correctReward: 150,
      superWeaponDurationSec: 8,
      stealNoAnswerPenalty: 10,
      autoPresentOnMilestone: false,
      selfGradeMode: false,
      allTeamsRaceMode: true,
      wrongPenaltyMode: 'deduct',
      wrongPenaltyPoints: 20,
      wrongStunDurationSec: 4,
      priorityHeadStartSec: 3,
    },
    fishStorm: {
      durationSec: 18,
      spawnRateMultiplier: 3.2,
      maxFishCount: 52,
      autoEnabled: false,
      cooldownBetweenSec: 60,
      tierWeights: { 1: 42, 2: 32, 3: 18, 4: 8, 5: 0 },
    },
  };
}

export function normalizeGameConfig(raw: Partial<GameConfig> | null | undefined, roomId = 'LOP10A'): GameConfig {
  const defaults = createDefaultConfig(roomId);
  if (!raw || typeof raw !== 'object') return defaults;
  const admin = new AdminManager();
  const merged = admin.mergeConfigPatch(defaults, raw);
  merged.roomId = roomId;
  return merged;
}

export function createDefaultQuestions(): QuizQuestion[] {
  return [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Loài cá nào có chiếc cần phát sáng trước đầu để dụ con mồi dưới đáy biển sâu?',
      options: ['Cá hề (Clownfish)', 'Cá đèn lồng (Anglerfish)', 'Cá ngừ đại dương', 'Cá đuối gai độc'],
      correctIndex: 1,
      explanation: 'Cá đèn lồng sống ở vùng nước sâu và sử dụng chiếc cần phát sáng sinh học để thu hút con mồi.',
      topic: 'Sinh học biển',
      difficulty: 'easy',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q2',
      type: 'mc',
      prompt: 'Trong hệ Mặt Trời, hành tinh nào có kích thước lớn nhất?',
      options: ['Sao Thổ', 'Trái Đất', 'Sao Mộc', 'Sao Hải Vương'],
      correctIndex: 2,
      explanation: 'Sao Mộc (Jupiter) là hành tinh khí khổng lồ lớn nhất trong hệ Mặt Trời.',
      topic: 'Khoa học tự nhiên',
      difficulty: 'easy',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q3',
      type: 'mc',
      prompt: 'Khí nào chiếm tỷ lệ lớn nhất trong bầu khí quyển Trái Đất?',
      options: ['Oxy (O₂)', 'Nitơ (N₂)', 'Carbon dioxide (CO₂)', 'Argon (Ar)'],
      correctIndex: 1,
      explanation: 'Nitơ chiếm khoảng 78% thể tích không khí, còn Oxy chiếm khoảng 21%.',
      topic: 'Hóa học',
      difficulty: 'medium',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q4',
      type: 'mc',
      prompt: 'Rạn san hô lớn nhất thế giới (Great Barrier Reef) nằm ở quốc gia nào?',
      options: ['Indonesia', 'Philippines', 'Australia', 'Nhật Bản'],
      correctIndex: 2,
      explanation: 'Great Barrier Reef nằm ngoài khơi bờ biển Queensland, phía đông bắc nước Úc.',
      topic: 'Địa lý',
      difficulty: 'easy',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q5',
      type: 'mc',
      prompt: 'Động vật nào sau đây là động vật có vú sống dưới đại dương chứ KHÔNG phải cá?',
      options: ['Cá mập trắng', 'Cá heo', 'Cá hồi', 'Cá ngựa'],
      correctIndex: 1,
      explanation: 'Cá heo hô hấp bằng phổi, sinh con và nuôi con bằng sữa mẹ nên thuộc lớp Thú.',
      topic: 'Sinh học biển',
      difficulty: 'medium',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q6',
      type: 'short',
      prompt: 'Hiện tượng nước biển dâng lên và hạ xuống theo chu kỳ do lực hút Mặt Trăng gọi là gì?',
      options: ['', '', '', ''],
      correctIndex: 0,
      shortAnswer: 'Thủy triều',
      explanation: 'Lực hấp dẫn của Mặt Trăng và Mặt Trời tạo nên chu kỳ thủy triều mỗi ngày.',
      topic: 'Địa lý',
      difficulty: 'medium',
      timeLimitSec: 15,
      status: 'unused',
    },
    {
      id: 'q7',
      type: 'mc',
      prompt: 'Nguyên tố hóa học nào là thành phần chính tạo nên vỏ sò và bộ khung san hô?',
      options: ['Natri clorua (NaCl)', 'Canxi cacbonat (CaCO₃)', 'Sắt oxit (Fe₂O₃)', 'Silic dioxit (SiO₂)'],
      correctIndex: 1,
      explanation: 'San hô và động vật thân mềm kết tủa CaCO₃ từ nước biển để tạo bộ khung đá vôi.',
      topic: 'Hóa học',
      difficulty: 'hard',
      timeLimitSec: 15,
      status: 'unused',
    },
  ];
}

export function isSafeImageUrl(url?: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateQuestionInput(
  raw: Partial<QuizQuestion>,
  existingIds: Set<string>,
  editingId?: string
): { ok: true; question: QuizQuestion } | { ok: false; error: string } {
  const id = (raw.id || '').trim() || 'q_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  if (!editingId && existingIds.has(id)) {
    return { ok: false, error: `ID câu hỏi "${id}" bị trùng.` };
  }
  const prompt = (raw.prompt || '').trim();
  if (!prompt) return { ok: false, error: 'Nội dung câu hỏi không được để trống.' };

  const type = raw.type === 'short' ? 'short' : 'mc';
  const imageUrl = (raw.imageUrl || '').trim();
  if (imageUrl && !isSafeImageUrl(imageUrl)) {
    return { ok: false, error: 'URL hình ảnh chỉ hỗ trợ http://, https:// hoặc đường dẫn nội bộ /.' };
  }

  let options: [string, string, string, string] = ['', '', '', ''];
  let correctIndex = 0;
  let shortAnswer = '';

  if (type === 'mc') {
    const src = Array.isArray(raw.options) ? raw.options : [];
    options = [
      String(src[0] || '').trim(),
      String(src[1] || '').trim(),
      String(src[2] || '').trim(),
      String(src[3] || '').trim(),
    ];
    if (options.some((o) => !o)) {
      return { ok: false, error: 'Câu hỏi trắc nghiệm cần đầy đủ 4 đáp án A, B, C, D.' };
    }
    const ci = Number(raw.correctIndex);
    if (!Number.isInteger(ci) || ci < 0 || ci > 3) {
      return { ok: false, error: 'Đáp án đúng phải nằm trong A–D (0–3).' };
    }
    correctIndex = ci;
  } else {
    shortAnswer = String(raw.shortAnswer || '').trim();
    if (!shortAnswer) {
      return { ok: false, error: 'Câu hỏi trả lời ngắn cần có đáp án chuẩn để tham chiếu/chấm điểm.' };
    }
  }

  const diff: QuestionDifficulty =
    raw.difficulty === 'hard' || raw.difficulty === 'medium' ? raw.difficulty : 'easy';
  const status: QuestionStatus =
    raw.status === 'used' || raw.status === 'selected' ? raw.status : 'unused';
  const timeLimitSec = Math.max(5, Math.min(120, Number(raw.timeLimitSec) || 15));

  return {
    ok: true,
    question: {
      id,
      type,
      prompt,
      imageUrl: imageUrl || undefined,
      options,
      correctIndex,
      shortAnswer: shortAnswer || undefined,
      explanation: (raw.explanation || '').trim() || undefined,
      topic: (raw.topic || '').trim() || 'Chung',
      difficulty: diff,
      timeLimitSec,
      status,
    },
  };
}

export class AdminManager {
  public eventLog: EventLogEntry[] = [];
  private nextLogId = 1;

  public log(category: EventLogEntry['category'], message: string): EventLogEntry {
    const entry: EventLogEntry = {
      id: this.nextLogId++,
      ts: Date.now(),
      category,
      message,
    };
    this.eventLog.unshift(entry);
    if (this.eventLog.length > 120) {
      this.eventLog.length = 120;
    }
    return entry;
  }

  public mergeConfigPatch(current: GameConfig, patch: Partial<GameConfig>): GameConfig {
    const next: GameConfig = JSON.parse(JSON.stringify(current));

    if (patch.activeTeamCount === 3 || patch.activeTeamCount === 4) {
      next.activeTeamCount = patch.activeTeamCount;
    }
    if (typeof patch.startingBalance === 'number' && patch.startingBalance >= 0) {
      next.startingBalance = Math.round(patch.startingBalance);
    }
    if (typeof patch.matchDurationSec === 'number' && Number.isFinite(patch.matchDurationSec) && patch.matchDurationSec >= 10) {
      next.matchDurationSec = Math.min(7200, Math.round(patch.matchDurationSec));
    }
    if (typeof patch.gameSpeed === 'number') {
      next.gameSpeed = Math.max(0.25, Math.min(2.5, Number(patch.gameSpeed)));
    }
    if (typeof patch.maxFishes === 'number') {
      next.maxFishes = Math.max(5, Math.min(80, Math.round(patch.maxFishes)));
    }
    if (typeof patch.spawnIntervalSec === 'number') {
      next.spawnIntervalSec = Math.max(0.2, Math.min(10, Number(patch.spawnIntervalSec)));
    }
    if (typeof patch.bossIntervalSec === 'number') {
      next.bossIntervalSec = Math.max(10, Math.min(600, Math.round(patch.bossIntervalSec)));
    }
    if (typeof patch.bossHp === 'number') {
      next.bossHp = Math.max(50, Math.round(patch.bossHp));
    }
    if (typeof patch.bossReward === 'number') {
      next.bossReward = Math.max(10, Math.round(patch.bossReward));
    }
    if (typeof patch.bossSizeScale === 'number') {
      next.bossSizeScale = Math.max(0.6, Math.min(2.0, Number(patch.bossSizeScale)));
    }
    if (typeof patch.superWeaponDamage === 'number') {
      next.superWeaponDamage = Math.max(10, Math.round(patch.superWeaponDamage));
    }
    if (typeof patch.superWeaponCost === 'number') {
      next.superWeaponCost = Math.max(0, Math.round(patch.superWeaponCost));
    }
    if (typeof patch.superWeaponFreeFire === 'boolean') {
      next.superWeaponFreeFire = patch.superWeaponFreeFire;
    }
    if (typeof patch.superWeaponDurationSec === 'number') {
      next.superWeaponDurationSec = Math.max(2, Math.min(30, Number(patch.superWeaponDurationSec)));
    }
    if (typeof patch.sweepSpeedRad === 'number') {
      next.sweepSpeedRad = Math.max(0.2, Math.min(4.5, Number(patch.sweepSpeedRad)));
    }
    if (typeof patch.sweepAngleDeg === 'number') {
      next.sweepAngleDeg = Math.max(20, Math.min(80, Number(patch.sweepAngleDeg)));
    }
    if (Array.isArray(patch.teamNames) && patch.teamNames.length === 4) {
      next.teamNames = patch.teamNames.map((n, i) => String(n || current.teamNames[i]).trim() || current.teamNames[i]) as [
        string,
        string,
        string,
        string,
      ];
    }
    if (Array.isArray(patch.teamAutoSweep) && patch.teamAutoSweep.length === 4) {
      next.teamAutoSweep = patch.teamAutoSweep.map(Boolean) as [boolean, boolean, boolean, boolean];
    }
    if (patch.weapons) {
      WEAPON_LEVELS.forEach((lvl) => {
        const w = patch.weapons![lvl];
        if (!w) return;
        next.weapons[lvl] = {
          level: lvl,
          cost: Math.max(1, Math.round(Number(w.cost ?? next.weapons[lvl].cost))),
          damage: Math.max(1, Math.round(Number(w.damage ?? next.weapons[lvl].damage))),
          speed: Math.max(200, Math.round(Number(w.speed ?? next.weapons[lvl].speed))),
          cooldown: Math.max(0.08, Math.min(2.5, Number(w.cooldown ?? next.weapons[lvl].cooldown))),
          netRadius: Math.max(24, Math.round(Number(w.netRadius ?? next.weapons[lvl].netRadius))),
          bulletRadius: Math.max(4, Math.round(Number(w.bulletRadius ?? next.weapons[lvl].bulletRadius))),
        };
      });
    }
    if (patch.fishTiers) {
      ([1, 2, 3, 4, 5] as FishTier[]).forEach((t) => {
        const ft = patch.fishTiers![t];
        if (!ft) return;
        const hpMin = Math.max(5, Math.round(Number(ft.hpMin ?? next.fishTiers[t].hpMin)));
        const hpMax = Math.max(hpMin, Math.round(Number(ft.hpMax ?? next.fishTiers[t].hpMax)));
        next.fishTiers[t] = {
          ...next.fishTiers[t],
          hpMin,
          hpMax,
          sizeScale: Math.max(0.5, Math.min(2.4, Number(ft.sizeScale ?? next.fishTiers[t].sizeScale))),
          reward: Math.max(1, Math.round(Number(ft.reward ?? next.fishTiers[t].reward))),
          speedMin: Math.max(15, Math.round(Number(ft.speedMin ?? next.fishTiers[t].speedMin))),
          speedMax: Math.max(20, Math.round(Number(ft.speedMax ?? next.fishTiers[t].speedMax))),
          spawnWeight: Math.max(0, Math.round(Number(ft.spawnWeight ?? next.fishTiers[t].spawnWeight))),
        };
      });
    }
    if (Array.isArray(patch.milestones)) {
      next.milestones = patch.milestones
        .map((m: MilestoneConfigItem) => ({
          value: Math.max(1, Math.round(Number(m.value))),
          enabled: Boolean(m.enabled),
          reward: Math.max(0, Math.round(Number(m.reward ?? next.quiz.correctReward))),
          timeLimitSec: Math.max(5, Math.round(Number(m.timeLimitSec ?? next.quiz.primaryTimeSec))),
        }))
        .sort((a, b) => a.value - b.value);
    }
    if (patch.combat) {
      next.combat = { ...next.combat, ...patch.combat };
      next.combat.attackCost = Math.max(0, Math.round(next.combat.attackCost));
      next.combat.attackCooldownSec = Math.max(1, Math.round(next.combat.attackCooldownSec));
      next.combat.stunChance = Math.max(0, Math.min(1, Number(next.combat.stunChance)));
      next.combat.stunDurationSec = Math.max(0.5, Math.min(15, Number(next.combat.stunDurationSec)));
      next.combat.maxBombs = Math.max(0, Math.min(10, Math.round(next.combat.maxBombs)));
      next.combat.protectionDurationSec = Math.max(0, Math.min(30, Number(next.combat.protectionDurationSec)));
    }
    if (patch.quiz) {
      next.quiz = { ...next.quiz, ...patch.quiz };
      next.quiz.primaryTimeSec = Math.max(5, Math.min(120, Math.round(next.quiz.primaryTimeSec)));
      next.quiz.stealClaimTimeSec = Math.max(2, Math.min(30, Math.round(next.quiz.stealClaimTimeSec)));
      next.quiz.stealAnswerTimeSec = Math.max(3, Math.min(60, Math.round(next.quiz.stealAnswerTimeSec)));
      next.quiz.correctReward = Math.max(0, Math.round(next.quiz.correctReward));
      next.quiz.allTeamsRaceMode = next.quiz.allTeamsRaceMode !== false;
      next.quiz.wrongPenaltyMode =
        next.quiz.wrongPenaltyMode === 'stun' || next.quiz.wrongPenaltyMode === 'both'
          ? next.quiz.wrongPenaltyMode
          : 'deduct';
      next.quiz.wrongPenaltyPoints = Math.max(0, Math.min(500, Math.round(Number(next.quiz.wrongPenaltyPoints ?? 20))));
      next.quiz.wrongStunDurationSec = Math.max(1, Math.min(20, Number(next.quiz.wrongStunDurationSec ?? 4)));
      next.quiz.priorityHeadStartSec = Math.max(1, Math.min(10, Number(next.quiz.priorityHeadStartSec ?? 3)));
    }
    if (patch.fishStorm) {
      next.fishStorm = {
        ...next.fishStorm,
        ...patch.fishStorm,
        tierWeights: {
          ...next.fishStorm.tierWeights,
          ...(patch.fishStorm.tierWeights || {}),
        },
      };
      next.fishStorm.durationSec = Math.max(5, Math.min(120, Math.round(next.fishStorm.durationSec)));
      next.fishStorm.spawnRateMultiplier = Math.max(1, Math.min(8, Number(next.fishStorm.spawnRateMultiplier)));
      next.fishStorm.maxFishCount = Math.max(10, Math.min(100, Math.round(next.fishStorm.maxFishCount)));
    }
    if (Array.isArray(patch.creatures) && patch.creatures.length > 0) {
      const seen = new Set<string>();
      const validList: CreatureDefinition[] = [];
      for (const raw of patch.creatures) {
        const res = validateCreatureInput(raw, seen);
        if (res.ok) {
          seen.add(res.creature.id);
          validList.push(res.creature);
        }
      }
      if (validList.length > 0) {
        next.creatures = validList;
      }
    }

    return next;
  }

  public parseCsvQuestions(csvText: string): Array<Partial<QuizQuestion>> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];
    const results: Array<Partial<QuizQuestion>> = [];
    // Expected CSV columns: id,type,prompt,optA,optB,optC,optD,correctIndex,shortAnswer,topic,difficulty,timeLimitSec,explanation
    const startIdx = lines[0].toLowerCase().includes('prompt') ? 1 : 0;
    for (let i = startIdx; i < lines.length; i++) {
      const cols = this.splitCsvLine(lines[i]);
      if (cols.length < 3) continue;
      results.push({
        id: cols[0] || undefined,
        type: cols[1] === 'short' ? 'short' : 'mc',
        prompt: cols[2] || '',
        options: [cols[3] || '', cols[4] || '', cols[5] || '', cols[6] || ''],
        correctIndex: Number(cols[7] || 0),
        shortAnswer: cols[8] || '',
        topic: cols[9] || 'Chung',
        difficulty: (cols[10] as QuestionDifficulty) || 'easy',
        timeLimitSec: Number(cols[11] || 15),
        explanation: cols[12] || '',
      });
    }
    return results;
  }

  private splitCsvLine(line: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }
}
