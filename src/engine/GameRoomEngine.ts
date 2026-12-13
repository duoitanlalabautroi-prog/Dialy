import { AdminManager, createDefaultConfig } from './AdminManager.ts';
import { CollisionManager } from './CollisionManager.ts';
import { CombatManager } from './CombatManager.ts';
import { EconomyManager } from './EconomyManager.ts';
import { FishManager } from './FishManager.ts';
import type { FishResetMode } from './FishManager.ts';
import { MatchManager } from './MatchManager.ts';
import { MilestoneManager } from './MilestoneManager.ts';
import { ProjectileManager } from './ProjectileManager.ts';
import { QuizManager } from './QuizManager.ts';
import { TeamManager } from './TeamManager.ts';
import type {
  GameConfig,
  QuizQuestion,
  RoomSnapshot,
  TeamId,
} from './types.ts';
import { WeaponManager } from './WeaponManager.ts';

export interface RoomBroadcastEvent {
  type: string;
  payload: unknown;
}

export class GameRoomEngine {
  public readonly roomId: string;
  public config: GameConfig;
  public readonly teamManager: TeamManager;
  public readonly economyManager: EconomyManager;
  public readonly weaponManager: WeaponManager;
  public readonly projectileManager: ProjectileManager;
  public readonly fishManager: FishManager;
  public readonly collisionManager: CollisionManager;
  public readonly milestoneManager: MilestoneManager;
  public readonly quizManager: QuizManager;
  public readonly combatManager: CombatManager;
  public readonly matchManager: MatchManager;
  public readonly adminManager: AdminManager;

  public questionBank: QuizQuestion[] = [];
  private aimInputs: Record<TeamId, -1 | 0 | 1> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  private fireHeld: Record<TeamId, boolean> = { 0: false, 1: false, 2: false, 3: false };
  private pendingEvents: RoomBroadcastEvent[] = [];
  public hasConnectedAdmin = false;

  constructor(
    roomId: string,
    initialConfig?: GameConfig,
    initialQuestions?: QuizQuestion[]
  ) {
    this.roomId = roomId;
    this.config = initialConfig || createDefaultConfig(roomId);
    this.questionBank = initialQuestions || [];

    this.teamManager = new TeamManager(this.config);
    this.economyManager = new EconomyManager();
    this.weaponManager = new WeaponManager();
    this.projectileManager = new ProjectileManager();
    this.fishManager = new FishManager();
    this.collisionManager = new CollisionManager();
    this.milestoneManager = new MilestoneManager();
    this.quizManager = new QuizManager();
    this.combatManager = new CombatManager();
    this.matchManager = new MatchManager(this.config);
    this.adminManager = new AdminManager();

    this.fishManager.resetMatchTimers(this.config, false);
    this.adminManager.log('match', `Phòng ${roomId} đã được khởi tạo.`);
  }

  public emitEvent(type: string, payload: unknown): void {
    this.pendingEvents.push({ type, payload });
  }

  public drainEvents(): RoomBroadcastEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const list = this.pendingEvents.slice();
    this.pendingEvents = [];
    return list;
  }

  public startNewMatch(): void {
    this.teamManager.resetForNewMatch(this.config);
    this.projectileManager.clear();
    this.milestoneManager.reset();
    this.quizManager.forceEnd();
    this.combatManager.reset();
    this.fishManager.resetMatchTimers(this.config, true);
    this.matchManager.startMatch(this.config);
    this.questionBank.forEach((q) => {
      if (q.status === 'selected') q.status = 'unused';
    });
    this.aimInputs = { 0: 0, 1: 0, 2: 0, 3: 0 };
    this.fireHeld = { 0: false, 1: false, 2: false, 3: false };
    this.adminManager.log('match', 'Trận đấu mới đã bắt đầu (300 balance mỗi đội).');
    this.emitEvent('match:started', { snapshot: this.getSnapshot() });
  }

  public setTeamInput(teamId: TeamId, rotateDir: -1 | 0 | 1, firing: boolean): void {
    this.aimInputs[teamId] = rotateDir;
    const wasHeld = this.fireHeld[teamId];
    this.fireHeld[teamId] = firing;
    if (firing && !wasHeld) {
      this.tryShootTeam(teamId);
    }
  }

  public tryShootTeam(teamId: TeamId): boolean {
    if (this.matchManager.phase !== 'playing') return false;
    const team = this.teamManager.getTeam(teamId);
    const fire = this.weaponManager.tryFire(team, this.config, this.economyManager);
    if (!fire.allowed) {
      if (fire.reason === 'insufficient_balance') {
        this.emitEvent('team:shot_rejected', { teamId, reason: 'Không đủ đạn/điểm!' });
      }
      return false;
    }
    const bullet = this.projectileManager.spawnFromFire(teamId, team.weaponLevel, fire);
    if (bullet) {
      this.emitEvent('bullet:fired', {
        bullet,
        teamBalance: team.balance,
        weaponLevel: team.weaponLevel,
      });
    }
    return true;
  }

  public switchWeaponLevel(teamId: TeamId, delta: 1 | -1, explicitLevel?: number): void {
    const team = this.teamManager.getTeam(teamId);
    if (explicitLevel !== undefined) {
      this.weaponManager.setWeaponLevel(team, explicitLevel);
    } else {
      this.weaponManager.cycleWeaponLevel(team, delta);
    }
    this.emitEvent('team:weapon_changed', { teamId, weaponLevel: team.weaponLevel });
  }

  public handleDirectAttack(fromTeamId: TeamId, toTeamId: TeamId) {
    if (this.matchManager.phase !== 'playing') {
      return { ok: false, reason: 'Trận đấu đang tạm dừng.' };
    }
    const activeCount = this.config.activeTeamCount ?? 4;
    if (toTeamId >= activeCount) {
      return { ok: false, reason: 'Đội mục tiêu không tham gia trận đấu này.' };
    }
    const attacker = this.teamManager.getTeam(fromTeamId);
    const target = this.teamManager.getTeam(toTeamId);
    const res = this.combatManager.executeDirectAttack(attacker, target, this.config, this.economyManager);
    if (res.ok) {
      const msg =
        res.effectType === 'stun'
          ? `${attacker.name} phóng xung choáng ${target.name} (${res.stunDurationSec}s)!`
          : `${attacker.name} tấn công trừ ${res.drainedAmount} điểm của ${target.name}!`;
      this.adminManager.log('combat', msg);
      this.emitEvent('combat:attack_result', { ...res, message: msg });
    }
    return res;
  }

  public handleLaunchBomb(fromTeamId: TeamId, toTeamId: TeamId) {
    if (this.matchManager.phase !== 'playing') {
      return { ok: false, reason: 'Trận đấu đang tạm dừng.' };
    }
    const activeCount = this.config.activeTeamCount ?? 4;
    if (toTeamId >= activeCount) {
      return { ok: false, reason: 'Đội mục tiêu không tham gia trận đấu này.' };
    }
    const attacker = this.teamManager.getTeam(fromTeamId);
    const target = this.teamManager.getTeam(toTeamId);
    const res = this.combatManager.launchBomb(attacker, target, this.config);
    if (res.ok) {
      const msg = `${attacker.name} phóng bom sang ${target.name}!`;
      this.adminManager.log('combat', msg);
      this.emitEvent('combat:bomb_launched', { ...res, message: msg });
    }
    return res;
  }

  public presentQuestion(
    questionId: string | undefined,
    teamId: TeamId,
    milestoneValue = 0,
    customReward?: number,
    customTimeSec?: number,
    milestoneReqId?: string
  ): boolean {
    if (this.quizManager.activeQuiz) return false;
    let question = questionId
      ? this.questionBank.find((q) => q.id === questionId)
      : this.questionBank.find((q) => q.status === 'unused');
    if (!question && this.questionBank.length > 0) {
      question = this.questionBank[0];
    }
    if (!question) return false;

    if (milestoneReqId) {
      this.milestoneManager.removeRequest(milestoneReqId);
    }

    const session = this.quizManager.startQuestion(
      teamId,
      milestoneValue,
      question,
      this.config,
      customReward,
      customTimeSec
    );
    this.matchManager.enterQuiz();
    const team = this.teamManager.getTeam(teamId);
    this.adminManager.log('quiz', `Mở câu hỏi cho ${team.name} (Mốc ${milestoneValue || 'Admin'}).`);
    this.emitEvent('quiz:started', { activeQuiz: session });
    return true;
  }

  public handleQuizClaimSteal(teamId: TeamId): boolean {
    if (!this.quizManager.activeQuiz) return false;
    const ok = this.quizManager.claimSteal(teamId, this.config);
    if (ok) {
      const team = this.teamManager.getTeam(teamId);
      this.adminManager.log('quiz', `${team.name} giành quyền trả lời!`);
      this.emitEvent('quiz:updated', { activeQuiz: this.quizManager.activeQuiz });
    }
    return ok;
  }

  public handleQuizAnswer(teamId: TeamId, optionIndex?: number, shortText?: string): void {
    const q = this.quizManager.activeQuiz;
    if (!q) return;

    if (q.question.type === 'short' && typeof shortText === 'string') {
      const res = this.quizManager.submitShortAnswer(
        teamId,
        shortText,
        this.teamManager.teams,
        this.config,
        this.economyManager
      );
      if (res.outcome !== 'IGNORED') {
        if (res.outcome === 'CORRECT') this.markCurrentQuestionUsed();
        this.emitEvent('quiz:updated', {
          activeQuiz: this.quizManager.activeQuiz,
          outcome: res.outcome,
        });
      }
      return;
    }

    if (typeof optionIndex === 'number') {
      const prevBalances = this.teamManager.teams.map((t) => t.balance);
      const res = this.quizManager.submitMultipleChoiceAnswer(
        teamId,
        optionIndex,
        this.teamManager.teams,
        this.config,
        this.economyManager
      );
      if (res.outcome !== 'IGNORED') {
        if (res.outcome === 'CORRECT') {
          this.markCurrentQuestionUsed();
          const winner = this.teamManager.getTeam(res.teamId!);
          this.adminManager.log(
            'quiz',
            `${winner.name} trả lời ĐÚNG (+${res.reward} balance & Super Weapon).`
          );
          this.checkMilestonesAfterGain(winner.id, prevBalances[winner.id]);
        } else if (res.outcome === 'ENTER_STEAL') {
          this.adminManager.log('quiz', 'Trả lời sai — chuyển sang STEAL PHASE!');
        } else if (res.outcome === 'FAILED_ALL') {
          this.markCurrentQuestionUsed();
          this.adminManager.log('quiz', 'Không đội nào trả lời đúng câu hỏi.');
        }
        this.emitEvent('quiz:updated', {
          activeQuiz: this.quizManager.activeQuiz,
          outcome: res.outcome,
        });
      }
    }
  }

  public adminJudgeQuiz(isCorrect: boolean): void {
    const q = this.quizManager.activeQuiz;
    if (!q) return;
    const prevBalances = this.teamManager.teams.map((t) => t.balance);
    const res = this.quizManager.adminJudge(
      isCorrect,
      this.teamManager.teams,
      this.config,
      this.economyManager
    );
    if (res.outcome !== 'IGNORED') {
      if (res.outcome === 'CORRECT' && res.teamId !== undefined) {
        this.markCurrentQuestionUsed();
        this.checkMilestonesAfterGain(res.teamId, prevBalances[res.teamId]);
      } else if (res.outcome === 'FAILED_ALL') {
        this.markCurrentQuestionUsed();
      }
      this.emitEvent('quiz:updated', { activeQuiz: this.quizManager.activeQuiz, outcome: res.outcome });
    }
  }

  public closeQuizAndContinue(): void {
    if (!this.quizManager.activeQuiz) return;
    this.markCurrentQuestionUsed();
    this.quizManager.forceEnd();
    this.matchManager.exitQuizToPlaying();
    this.emitEvent('quiz:closed', { phase: this.matchManager.phase });
  }

  public triggerFishStorm(durationSec?: number): void {
    this.fishManager.startFishStorm(this.config, durationSec);
    this.adminManager.log('storm', `FISH STORM kích hoạt (${this.fishManager.storm.remainingSec}s)!`);
    this.emitEvent('storm:started', { fishStorm: this.fishManager.storm });
  }

  public stopFishStorm(): void {
    this.fishManager.stopFishStorm(this.config);
    this.adminManager.log('storm', 'FISH STORM đã kết thúc.');
    this.emitEvent('storm:stopped', { fishStorm: this.fishManager.storm });
  }

  public resetFishes(mode: FishResetMode): number {
    this.projectileManager.clear();
    const count = this.fishManager.resetFishes(mode, this.config);
    this.adminManager.log('admin', `Đã tái tạo đàn cá (${mode.toUpperCase()} — ${count} cá mới).`);
    this.emitEvent('fish:reset', { mode, fishes: this.fishManager.fishes });
    return count;
  }

  public step(rawDt: number): void {
    const dt = Math.min(0.1, Math.max(0.001, rawDt)) * (this.config.gameSpeed || 1);

    // Quiz timer runs in quiz phase
    if (this.matchManager.phase === 'quiz' && this.quizManager.activeQuiz) {
      const qRes = this.quizManager.tick(
        rawDt,
        this.teamManager.teams,
        this.config,
        this.economyManager
      );
      if (qRes.event !== 'NONE') {
        if (qRes.event === 'RESOLVED_TIMEOUT') {
          this.markCurrentQuestionUsed();
        }
        this.emitEvent('quiz:updated', {
          activeQuiz: this.quizManager.activeQuiz,
          outcome: qRes.event,
        });
      }
      return;
    }

    if (this.matchManager.phase !== 'playing') return;

    // Match clock
    if (this.matchManager.stepClock(dt)) {
      this.adminManager.log('match', 'Hết giờ! Trận đấu kết thúc.');
      this.emitEvent('match:ended', {
        reason: this.matchManager.endReason,
        ranked: this.matchManager.rankTeamsForPodium(
          this.teamManager.teams,
          this.config.activeTeamCount ?? 4
        ),
      });
      return;
    }

    // Team timers, barrel aim, held fire
    this.teamManager.tickTimers(dt);
    const activeCount = this.config.activeTeamCount ?? 4;
    for (let i = 0; i < activeCount; i++) {
      const tid = i as TeamId;
      const team = this.teamManager.getTeam(tid);
      this.weaponManager.stepBarrelAngle(team, this.aimInputs[tid], this.config, dt);
      if (this.fireHeld[tid]) {
        this.tryShootTeam(tid);
      }
    }

    // Bombs in flight
    const bombExplosions = this.combatManager.stepBombs(
      dt,
      this.teamManager.teams,
      this.config,
      this.economyManager
    );
    bombExplosions.forEach((ex) => {
      const fromName = this.teamManager.getTeam(ex.fromTeamId).name;
      const toName = this.teamManager.getTeam(ex.toTeamId).name;
      const msg = `BOM NỔ! ${toName} bị ${fromName} trừ ${ex.drained} điểm & choáng ${ex.stunSec}s!`;
      this.adminManager.log('combat', msg);
      this.emitEvent('combat:bomb_exploded', { ...ex, message: msg });
    });

    // Fish simulation, Boss, Storm
    const fishCycle = this.fishManager.step(dt, this.config, this.projectileManager.bullets);
    if (fishCycle.bossSpawned) {
      const msg = this.fishManager.bossBannerText || 'BOSS ĐẠI DƯƠNG ĐÃ XUẤT HIỆN!';
      this.adminManager.log('match', msg);
      this.emitEvent('boss:spawned', {
        warningSec: this.fishManager.bossWarningTimer,
        bannerText: this.fishManager.bossBannerText,
      });
    }
    if (fishCycle.mermaidSpawned) {
      this.adminManager.log('match', 'LEGENDARY MERMAID HAS APPEARED!');
      this.emitEvent('mermaid:spawned', {
        warningSec: this.fishManager.bossWarningTimer,
        bannerText: this.fishManager.bossBannerText,
      });
    }
    if (fishCycle.stormStarted) {
      this.adminManager.log('storm', 'FISH STORM tự động kích hoạt!');
      this.emitEvent('storm:started', { fishStorm: this.fishManager.storm });
    }
    if (fishCycle.stormEnded) {
      this.adminManager.log('storm', 'FISH STORM kết thúc.');
      this.emitEvent('storm:stopped', { fishStorm: this.fishManager.storm });
    }

    // Projectiles & collisions
    this.projectileManager.step(dt);
    const prevBalances = this.teamManager.teams.map((t) => t.balance);
    const impacts = this.collisionManager.resolveBulletCollisions(
      this.projectileManager.bullets,
      this.fishManager.fishes,
      this.teamManager.teams,
      this.config,
      this.economyManager
    );

    if (impacts.length > 0) {
      this.emitEvent('combat:impacts', { impacts });
      for (const imp of impacts) {
        for (const kill of imp.kills) {
          if (kill.isBoss || kill.isMythical) {
            const kTeam = this.teamManager.getTeam(kill.killerTeamId);
            const label = kill.isBoss ? 'BOSS' : 'SINH VẬT HUYỀN THOẠI';
            this.adminManager.log('match', `${kTeam.name} hạ gục ${label} (+${kill.reward} điểm)!`);
          }
          this.checkMilestonesAfterGain(kill.killerTeamId, prevBalances[kill.killerTeamId]);
        }
      }
    }
  }

  private checkMilestonesAfterGain(teamId: TeamId, previousBalance: number): void {
    const team = this.teamManager.getTeam(teamId);
    const req = this.milestoneManager.checkTeamMilestoneOnGain(team, previousBalance, this.config);
    if (!req) return;

    this.adminManager.log('quiz', `${team.name} đạt mốc ${req.milestoneValue} điểm!`);
    this.emitEvent('milestone:reached', { request: req });

    const shouldAutoPresent = this.config.quiz.autoPresentOnMilestone || !this.hasConnectedAdmin;
    if (shouldAutoPresent && !this.quizManager.activeQuiz && this.matchManager.phase === 'playing') {
      this.presentQuestion(undefined, req.teamId, req.milestoneValue, req.reward, req.timeLimitSec, req.id);
    }
  }

  private markCurrentQuestionUsed(): void {
    if (!this.quizManager.activeQuiz) return;
    const qId = this.quizManager.activeQuiz.question.id;
    const found = this.questionBank.find((item) => item.id === qId);
    if (found) found.status = 'used';
  }

  public getSnapshot(): RoomSnapshot {
    return {
      roomId: this.roomId,
      phase: this.matchManager.phase,
      matchTimeRemaining: this.matchManager.matchTimeRemaining,
      bossTimer: this.fishManager.bossTimer,
      bossWarningTimer: this.fishManager.bossWarningTimer,
      bossBannerText: this.fishManager.bossBannerText,
      fishStorm: { ...this.fishManager.storm },
      config: this.config,
      teams: this.teamManager.teams,
      fishes: this.fishManager.fishes,
      inkClouds: this.fishManager.inkClouds,
      bullets: this.projectileManager.bullets,
      milestoneQueue: this.milestoneManager.queue,
      activeQuiz: this.quizManager.activeQuiz,
      bombsInFlight: this.combatManager.bombsInFlight,
      eventLog: this.adminManager.eventLog,
      serverTime: Date.now(),
    };
  }
}
