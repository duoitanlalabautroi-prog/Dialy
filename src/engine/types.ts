export type TeamId = 0 | 1 | 2 | 3;

export type MatchPhase = 'lobby' | 'playing' | 'paused' | 'quiz' | 'gameover';

export type QuizPhase = 'QUIZ_ACTIVE' | 'STEAL_PHASE' | 'STEAL_ANSWER' | 'RESOLVED';

export type QuestionType = 'mc' | 'short';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'unused' | 'selected' | 'used';

export type FishTier = 1 | 2 | 3 | 4 | 5;
export type FishSpeciesKey =
  | 'clown'
  | 'neon'
  | 'reef'
  | 'puffer'
  | 'turtle'
  | 'ray'
  | 'angler'
  | 'boss'
  | 'tropical_fish'
  | 'clownfish'
  | 'dash_fish'
  | 'butterfly_fish'
  | 'flying_fish'
  | 'electric_eel'
  | 'octopus'
  | 'stingray'
  | 'armored_turtle'
  | 'great_white_shark'
  | 'giant_whale'
  | 'mermaid'
  | 'leviathan'
  | 'giant_shark'
  | 'giant_jellyfish'
  | 'ancient_turtle';

export type CreatureCategory =
  | 'common'
  | 'agile'
  | 'evasive'
  | 'armored'
  | 'rare'
  | 'giant'
  | 'mythical';

export type BehaviorPreset =
  | 'normal_swim'
  | 'slow_then_dash'
  | 'zigzag'
  | 'evasive'
  | 'burst_swim'
  | 'group_swim'
  | 'defensive'
  | 'giant_boss';

export type CreatureAIState =
  | 'swim'
  | 'prep_dash'
  | 'dashing'
  | 'recover'
  | 'burst'
  | 'defending'
  | 'vulnerable'
  | 'evading';

export type WeaponLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type BossPerkType =
  | 'none'
  | 'bubble_shield'
  | 'rapid_fire'
  | 'power_overdrive'
  | 'quiz_priority';

export type QuizWrongPenaltyMode = 'deduct' | 'stun' | 'both';

export type SpecialAbilityType =
  | 'none'
  | 'ink_cloud'
  | 'electric_field'
  | 'bubble_shield'
  | 'weak_point';

export interface DashBehaviorConfig {
  dashSpeed: number;
  prepSec: number;
  dashSec: number;
  cooldownSec: number;
  frequency: number;
  canTurnDuringDash: boolean;
}

export interface EvadeBehaviorConfig {
  maxEvades: number;
  cooldownSec: number;
  detectRadius: number;
  speedMultiplier: number;
}

export interface DefenseBehaviorConfig {
  damageReduction: number;
  durationSec: number;
  cooldownSec: number;
  hasWeakPhase: boolean;
  weakMultiplier: number;
  weakDurationSec: number;
}

export interface CreatureDefinition {
  id: string;
  name: string;
  visualKind: FishSpeciesKey;
  category: CreatureCategory;
  tier: FishTier;
  enabled: boolean;
  isBoss: boolean;
  isMythical: boolean;
  hpMin: number;
  hpMax: number;
  reward: number;
  sizeScale: number;
  speedBase: number;
  speedMax: number;
  acceleration: number;
  turnFrequency: number;
  behaviors: BehaviorPreset[];
  dashConfig: DashBehaviorConfig;
  evadeConfig: EvadeBehaviorConfig;
  defenseConfig: DefenseBehaviorConfig;
  spawnWeight: number;
  spawnCooldownSec: number;
  schoolMin: number;
  schoolMax: number;
  specialAbility: SpecialAbilityType;
  perk?: BossPerkType;
}

export interface InkCloudEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export type ClientRole = 'team0' | 'team1' | 'team2' | 'team3' | 'projector' | 'admin';

export interface WeaponSpec {
  level: WeaponLevel;
  cost: number;
  damage: number;
  speed: number;
  cooldown: number;
  netRadius: number;
  bulletRadius: number;
}

export interface FishTierConfig {
  tier: FishTier;
  label: string;
  hpMin: number;
  hpMax: number;
  sizeScale: number;
  reward: number;
  speedMin: number;
  speedMax: number;
  spawnWeight: number;
  speciesPool: FishSpeciesKey[];
}

export interface MilestoneConfigItem {
  value: number;
  enabled: boolean;
  reward: number;
  timeLimitSec: number;
}

export interface FishStormConfig {
  durationSec: number;
  spawnRateMultiplier: number;
  maxFishCount: number;
  autoEnabled: boolean;
  cooldownBetweenSec: number;
  tierWeights: Record<FishTier, number>;
}

export interface CombatConfig {
  attackCost: number;
  attackCooldownSec: number;
  stunChance: number;
  stunDurationSec: number;
  drainMin: number;
  drainMax: number;
  maxBombs: number;
  bombDropChance: number;
  bombStunDurationSec: number;
  bombDrainMin: number;
  bombDrainMax: number;
  protectionDurationSec: number;
}

export interface QuizConfig {
  primaryTimeSec: number;
  stealClaimTimeSec: number;
  stealAnswerTimeSec: number;
  correctReward: number;
  superWeaponDurationSec: number;
  stealNoAnswerPenalty: number;
  autoPresentOnMilestone: boolean;
  selfGradeMode: boolean;
  allTeamsRaceMode: boolean;
  wrongPenaltyMode: QuizWrongPenaltyMode;
  wrongPenaltyPoints: number;
  wrongStunDurationSec: number;
  priorityHeadStartSec: number;
}

export interface GameConfig {
  roomId: string;
  activeTeamCount: 3 | 4;
  startingBalance: number;
  matchDurationSec: number;
  gameSpeed: number;
  maxFishes: number;
  spawnIntervalSec: number;
  bossIntervalSec: number;
  bossHp: number;
  bossReward: number;
  bossSizeScale: number;
  superWeaponDamage: number;
  superWeaponCost: number;
  superWeaponFreeFire: boolean;
  superWeaponDurationSec: number;
  sweepSpeedRad: number;
  sweepAngleDeg: number;
  teamNames: [string, string, string, string];
  teamAutoSweep: [boolean, boolean, boolean, boolean];
  weapons: Record<WeaponLevel, WeaponSpec>;
  fishTiers: Record<FishTier, FishTierConfig>;
  creatures: CreatureDefinition[];
  milestones: MilestoneConfigItem[];
  combat: CombatConfig;
  quiz: QuizConfig;
  fishStorm: FishStormConfig;
}

export interface TeamState {
  id: TeamId;
  name: string;
  colorPrimary: string;
  colorSecondary: string;
  colorGlow: string;
  edge: 'top' | 'bottom';
  x: number;
  y: number;
  baseAngle: number;
  angleOffset: number;
  sweepDir: 1 | -1;
  autoSweep: boolean;
  /** Unified primary resource: AMMUNITION === SCORE */
  balance: number;
  weaponLevel: WeaponLevel;
  cooldown: number;
  recoil: number;
  superWeaponTimer: number;
  stunTimer: number;
  protectionTimer: number;
  rapidFireTimer: number;
  powerOverdriveTimer: number;
  quizPriorityBuff: boolean;
  attackCooldownTimer: number;
  bombs: number;
  fishCaught: number;
  bossesKilled: number;
  correctAnswers: number;
  attacksSent: number;
  attacksReceived: number;
  assistDamage: number;
  achievedMilestones: number[];
  connected: boolean;
  lastSeenAt: number;
}

export interface FishEntity {
  id: number;
  creatureId: string;
  tier: FishTier;
  category: CreatureCategory;
  species: FishSpeciesKey;
  name: string;
  isBoss: boolean;
  isMythical: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turnRate: number;
  speedBase: number;
  speedMax: number;
  acceleration: number;
  radius: number;
  hp: number;
  maxHp: number;
  reward: number;
  phase: number;
  wobbleAmp: number;
  wobbleFreq: number;
  hitFlash: number;
  dead: boolean;
  koTimer: number;
  killedBy: TeamId | null;
  assistDamageByTeam: Record<number, number>;
  // AI State Machine fields synced for telegraphs & visuals
  aiState: CreatureAIState;
  aiTimer: number;
  behaviors: BehaviorPreset[];
  dashCooldown: number;
  burstCooldown: number;
  defendCooldown: number;
  evadeCooldown: number;
  evadesLeft: number;
  inkCooldown: number;
  damageMultiplier: number;
  schoolId: number | null;
  specialAbility: SpecialAbilityType;
  perk: BossPerkType;
  isToxic: boolean;
  toxicPenalty: number;
  orbitMode: boolean;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
}

export interface BulletEntity {
  id: number;
  teamId: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  netRadius: number;
  isSuper: boolean;
  isOverdrive?: boolean;
  level: WeaponLevel;
}

export interface NetEntity {
  id: number;
  teamId: TeamId;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  isSuper: boolean;
}

export interface BombFlight {
  id: number;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  imageUrl?: string;
  options: [string, string, string, string];
  correctIndex: number;
  shortAnswer?: string;
  explanation?: string;
  topic: string;
  difficulty: QuestionDifficulty;
  timeLimitSec: number;
  status: QuestionStatus;
}

export interface MilestoneTriggerRequest {
  id: string;
  teamId: TeamId;
  teamName: string;
  milestoneValue: number;
  reward: number;
  timeLimitSec: number;
  createdAt: number;
}

export interface QuizSession {
  id: string;
  triggerTeamId: TeamId;
  activeTeamId: TeamId | null;
  milestoneValue: number;
  reward: number;
  question: QuizQuestion;
  phase: QuizPhase;
  timer: number;
  paused: boolean;
  eliminatedOptions: number[];
  submittedShortText?: string;
  winnerTeamId: TeamId | null;
  isCorrect: boolean;
  selectedOption: number | null;
  allTeamsMode: boolean;
  wrongTeams: TeamId[];
  priorityTeamId: TeamId | null;
  priorityLockTimer: number;
  penaltySummary?: string;
}

export interface EventLogEntry {
  id: number;
  ts: number;
  category: 'match' | 'combat' | 'quiz' | 'storm' | 'admin' | 'network';
  message: string;
}

export interface FishStormState {
  active: boolean;
  remainingSec: number;
  cooldownSec: number;
}

export interface FishEventsState {
  circleSwarm: { active: boolean; remainingSec: number };
  bossWave: { active: boolean; remainingSec: number };
  toxicEvent: { active: boolean; remainingSec: number };
}

export interface RoomSnapshot {
  roomId: string;
  phase: MatchPhase;
  matchTimeRemaining: number;
  bossTimer: number;
  bossWarningTimer: number;
  bossBannerText: string;
  fishStorm: FishStormState;
  fishEvents: FishEventsState;
  config: GameConfig;
  teams: TeamState[];
  fishes: FishEntity[];
  inkClouds: InkCloudEntity[];
  bullets: BulletEntity[];
  milestoneQueue: MilestoneTriggerRequest[];
  activeQuiz: QuizSession | null;
  bombsInFlight: BombFlight[];
  eventLog: EventLogEntry[];
  serverTime: number;
}

export interface ArenaConstants {
  WIDTH: number;
  HEIGHT: number;
  PLAY_TOP: number;
  PLAY_BOTTOM: number;
}

export const ARENA: ArenaConstants = {
  WIDTH: 1440,
  HEIGHT: 900,
  PLAY_TOP: 108,
  PLAY_BOTTOM: 792,
};

export const TEAM_PALETTES: Record<
  TeamId,
  { name: string; primary: string; secondary: string; glow: string; net: string; edge: 'top' | 'bottom'; x: number; y: number; baseAngle: number }
> = {
  0: {
    name: 'Đội Đỏ',
    primary: '#ff4757',
    secondary: '#ff9f9f',
    glow: 'rgba(255, 71, 87, 0.68)',
    net: '#ff6b81',
    edge: 'top',
    x: 340,
    y: 120,
    baseAngle: Math.PI / 2,
  },
  1: {
    name: 'Đội Xanh Dương',
    primary: '#2e90ff',
    secondary: '#93c5fd',
    glow: 'rgba(46, 144, 255, 0.68)',
    net: '#38bdf8',
    edge: 'top',
    x: 1100,
    y: 120,
    baseAngle: Math.PI / 2,
  },
  2: {
    name: 'Đội Vàng',
    primary: '#ffc312',
    secondary: '#fef08a',
    glow: 'rgba(255, 195, 18, 0.68)',
    net: '#fde047',
    edge: 'bottom',
    x: 340,
    y: 780,
    baseAngle: -Math.PI / 2,
  },
  3: {
    name: 'Đội Xanh Lá',
    primary: '#22c55e',
    secondary: '#86efac',
    glow: 'rgba(34, 197, 94, 0.68)',
    net: '#4ade80',
    edge: 'bottom',
    x: 1100,
    y: 780,
    baseAngle: -Math.PI / 2,
  },
};
