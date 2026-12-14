import type { EconomyManager } from './EconomyManager.ts';
import type { GameConfig, QuizQuestion, QuizSession, TeamId, TeamState } from './types.ts';

export class QuizManager {
  public activeQuiz: QuizSession | null = null;
  private seq = 1;

  public startQuestion(
    triggerTeamId: TeamId,
    milestoneValue: number,
    question: QuizQuestion,
    config: GameConfig,
    customReward?: number,
    customTimeSec?: number,
    options?: { allTeamsMode?: boolean; teams?: TeamState[] }
  ): QuizSession {
    const timeLimit = customTimeSec || question.timeLimitSec || config.quiz.primaryTimeSec;
    const reward = customReward ?? config.quiz.correctReward;
    const allTeamsMode =
      options?.allTeamsMode !== undefined
        ? options.allTeamsMode
        : Boolean(config.quiz.allTeamsRaceMode);

    let priorityTeamId: TeamId | null = null;
    if (options?.teams) {
      const activeCount = config.activeTeamCount ?? 4;
      const triggerTeam = options.teams[triggerTeamId];
      if (triggerTeam && triggerTeam.id < activeCount && triggerTeam.quizPriorityBuff) {
        priorityTeamId = triggerTeam.id;
        triggerTeam.quizPriorityBuff = false;
      } else {
        for (let i = 0; i < Math.min(activeCount, options.teams.length); i++) {
          if (options.teams[i].quizPriorityBuff) {
            priorityTeamId = options.teams[i].id;
            options.teams[i].quizPriorityBuff = false;
            break;
          }
        }
      }
    }

    const priorityLockTimer =
      allTeamsMode && priorityTeamId !== null
        ? Math.max(0, config.quiz.priorityHeadStartSec ?? 3)
        : 0;

    question.status = 'selected';
    this.activeQuiz = {
      id: 'quiz_' + this.seq++,
      triggerTeamId,
      activeTeamId: allTeamsMode ? null : triggerTeamId,
      milestoneValue,
      reward,
      question: JSON.parse(JSON.stringify(question)) as QuizQuestion,
      phase: 'QUIZ_ACTIVE',
      timer: timeLimit,
      paused: false,
      eliminatedOptions: [],
      winnerTeamId: null,
      isCorrect: false,
      selectedOption: null,
      allTeamsMode,
      wrongTeams: [],
      priorityTeamId,
      priorityLockTimer,
    };
    return this.activeQuiz;
  }

  public togglePause(paused?: boolean): boolean {
    if (!this.activeQuiz || this.activeQuiz.phase === 'RESOLVED') return false;
    this.activeQuiz.paused = paused !== undefined ? paused : !this.activeQuiz.paused;
    return this.activeQuiz.paused;
  }

  public transferTurn(teamId: TeamId): boolean {
    if (!this.activeQuiz || this.activeQuiz.phase === 'RESOLVED') return false;
    if (teamId < 0 || teamId > 3) return false;
    this.activeQuiz.activeTeamId = teamId;
    if (this.activeQuiz.phase === 'STEAL_PHASE') {
      this.activeQuiz.phase = 'STEAL_ANSWER';
    }
    return true;
  }

  public adjustTimer(seconds: number): void {
    if (!this.activeQuiz || this.activeQuiz.phase === 'RESOLVED') return;
    this.activeQuiz.timer = Math.max(0, seconds);
  }

  public submitMultipleChoiceAnswer(
    teamId: TeamId,
    optionIndex: number,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): {
    outcome: 'CORRECT' | 'ENTER_STEAL' | 'WRONG_CONTINUE' | 'FAILED_ALL' | 'IGNORED';
    teamId?: TeamId;
    reward?: number;
    penaltySummary?: string;
  } {
    const s = this.activeQuiz;
    if (!s || (s.phase !== 'QUIZ_ACTIVE' && s.phase !== 'STEAL_ANSWER')) {
      return { outcome: 'IGNORED' };
    }
    const activeCount = config.activeTeamCount ?? 4;
    if (teamId < 0 || teamId >= activeCount) return { outcome: 'IGNORED' };

    if (s.allTeamsMode) {
      if (s.wrongTeams.includes(teamId)) return { outcome: 'IGNORED' };
      if (s.priorityLockTimer > 0 && s.priorityTeamId !== teamId) return { outcome: 'IGNORED' };
    } else if (s.activeTeamId !== teamId) {
      return { outcome: 'IGNORED' };
    }

    if (optionIndex < 0 || optionIndex > 3) return { outcome: 'IGNORED' };
    if (s.eliminatedOptions.indexOf(optionIndex) !== -1) return { outcome: 'IGNORED' };

    s.selectedOption = optionIndex;
    const isCorrect = optionIndex === s.question.correctIndex;
    const answeringTeam = teams[teamId];

    if (isCorrect) {
      return this.markCorrect(answeringTeam, config, economy);
    }

    s.eliminatedOptions.push(optionIndex);
    if (s.allTeamsMode) {
      return this.handleAllTeamsWrongAttempt(teamId, teams, config, economy);
    }
    return this.handleWrongAttempt(config);
  }

  public submitShortAnswer(
    teamId: TeamId,
    answerText: string,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): {
    outcome: 'SUBMITTED' | 'CORRECT' | 'ENTER_STEAL' | 'WRONG_CONTINUE' | 'FAILED_ALL' | 'IGNORED';
    teamId?: TeamId;
    reward?: number;
    penaltySummary?: string;
  } {
    const s = this.activeQuiz;
    if (!s || (s.phase !== 'QUIZ_ACTIVE' && s.phase !== 'STEAL_ANSWER')) {
      return { outcome: 'IGNORED' };
    }
    const activeCount = config.activeTeamCount ?? 4;
    if (teamId < 0 || teamId >= activeCount) return { outcome: 'IGNORED' };

    if (s.allTeamsMode) {
      if (s.wrongTeams.includes(teamId)) return { outcome: 'IGNORED' };
      if (s.priorityLockTimer > 0 && s.priorityTeamId !== teamId) return { outcome: 'IGNORED' };
      if (s.paused && s.activeTeamId !== null && s.activeTeamId !== teamId) {
        return { outcome: 'IGNORED' };
      }
    } else if (s.activeTeamId !== teamId) {
      return { outcome: 'IGNORED' };
    }

    const clean = answerText.trim();
    if (!clean) return { outcome: 'IGNORED' };
    s.submittedShortText = clean;

    if (!config.quiz.selfGradeMode && s.question.shortAnswer) {
      const expected = s.question.shortAnswer.trim().toLowerCase();
      if (clean.toLowerCase() === expected) {
        return this.markCorrect(teams[teamId], config, economy);
      }
      if (s.allTeamsMode) {
        return this.handleAllTeamsWrongAttempt(teamId, teams, config, economy);
      }
      return this.handleWrongAttempt(config);
    }

    // In Admin judge/self-grade mode, lock submitting team & pause timer awaiting Admin confirmation
    s.activeTeamId = teamId;
    s.paused = true;
    return { outcome: 'SUBMITTED' };
  }

  public adminJudge(
    isCorrect: boolean,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): {
    outcome: 'CORRECT' | 'ENTER_STEAL' | 'WRONG_CONTINUE' | 'FAILED_ALL' | 'IGNORED';
    teamId?: TeamId;
    reward?: number;
    penaltySummary?: string;
  } {
    const s = this.activeQuiz;
    if (!s || s.activeTeamId === null || s.phase === 'RESOLVED') return { outcome: 'IGNORED' };
    if (isCorrect) {
      return this.markCorrect(teams[s.activeTeamId], config, economy);
    }
    if (s.allTeamsMode) {
      const penalizedTeamId = s.activeTeamId;
      s.activeTeamId = null;
      s.paused = false;
      return this.handleAllTeamsWrongAttempt(penalizedTeamId, teams, config, economy);
    }
    return this.handleWrongAttempt(config);
  }

  public claimSteal(teamId: TeamId, config: GameConfig): boolean {
    const s = this.activeQuiz;
    if (!s || s.allTeamsMode || s.phase !== 'STEAL_PHASE') return false;
    if (teamId === s.triggerTeamId) return false;
    const activeCount = config.activeTeamCount ?? 4;
    if (teamId < 0 || teamId >= activeCount) return false;
    s.activeTeamId = teamId;
    s.phase = 'STEAL_ANSWER';
    s.timer = config.quiz.stealAnswerTimeSec;
    s.paused = false;
    return true;
  }

  public tick(
    dt: number,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): { event: 'NONE' | 'ENTER_STEAL' | 'RESOLVED_TIMEOUT' } {
    const s = this.activeQuiz;
    if (!s || s.paused || s.phase === 'RESOLVED') return { event: 'NONE' };

    if (s.priorityLockTimer > 0) {
      s.priorityLockTimer = Math.max(0, s.priorityLockTimer - dt);
    }

    s.timer -= dt;
    if (s.timer > 0) return { event: 'NONE' };

    s.timer = 0;
    if (s.phase === 'QUIZ_ACTIVE' && !s.allTeamsMode) {
      s.phase = 'STEAL_PHASE';
      s.timer = config.quiz.stealClaimTimeSec;
      s.activeTeamId = null;
      return { event: 'ENTER_STEAL' };
    }

    if (
      !s.allTeamsMode &&
      s.phase === 'STEAL_ANSWER' &&
      s.activeTeamId !== null &&
      config.quiz.stealNoAnswerPenalty > 0
    ) {
      economy.deductBalance(teams[s.activeTeamId], config.quiz.stealNoAnswerPenalty);
    }

    s.phase = 'RESOLVED';
    s.winnerTeamId = null;
    s.isCorrect = false;
    return { event: 'RESOLVED_TIMEOUT' };
  }

  public forceEnd(): void {
    if (!this.activeQuiz) return;
    this.activeQuiz.phase = 'RESOLVED';
    this.activeQuiz = null;
  }

  private markCorrect(
    answeringTeam: TeamState,
    config: GameConfig,
    economy: EconomyManager
  ): { outcome: 'CORRECT'; teamId: TeamId; reward: number } {
    const s = this.activeQuiz!;
    const effectiveReward = s.priorityTeamId === answeringTeam.id ? s.reward * 2 : s.reward;
    s.reward = effectiveReward;
    const added = economy.creditBalance(answeringTeam, effectiveReward);
    answeringTeam.correctAnswers += 1;
    answeringTeam.superWeaponTimer = config.superWeaponDurationSec;
    s.phase = 'RESOLVED';
    s.paused = false;
    s.priorityLockTimer = 0;
    s.winnerTeamId = answeringTeam.id;
    s.isCorrect = true;
    return { outcome: 'CORRECT', teamId: answeringTeam.id, reward: added };
  }

  private handleAllTeamsWrongAttempt(
    teamId: TeamId,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): { outcome: 'WRONG_CONTINUE' | 'FAILED_ALL'; penaltySummary: string } {
    const s = this.activeQuiz!;
    if (!s.wrongTeams.includes(teamId)) {
      s.wrongTeams.push(teamId);
    }
    if (s.priorityTeamId === teamId) {
      s.priorityLockTimer = 0;
    }

    const team = teams[teamId];
    const mode = config.quiz.wrongPenaltyMode || 'deduct';
    const parts: string[] = [];

    if ((mode === 'deduct' || mode === 'both') && (config.quiz.wrongPenaltyPoints ?? 0) > 0 && team) {
      const deducted = economy.deductBalance(team, config.quiz.wrongPenaltyPoints);
      parts.push(`-${deducted} điểm`);
    }
    if ((mode === 'stun' || mode === 'both') && (config.quiz.wrongStunDurationSec ?? 0) > 0 && team) {
      const stunSec = config.quiz.wrongStunDurationSec;
      team.stunTimer = Math.max(team.stunTimer, stunSec);
      parts.push(`choáng ${stunSec}s`);
    }

    const summary = `${team?.name || `Đội ${teamId + 1}`} trả lời sai${
      parts.length > 0 ? ` (${parts.join(' & ')})` : ''
    }`;
    s.penaltySummary = summary;

    const activeCount = config.activeTeamCount ?? 4;
    if (s.wrongTeams.length >= activeCount) {
      s.phase = 'RESOLVED';
      s.paused = false;
      s.winnerTeamId = null;
      s.isCorrect = false;
      return { outcome: 'FAILED_ALL', penaltySummary: summary };
    }

    return { outcome: 'WRONG_CONTINUE', penaltySummary: summary };
  }

  private handleWrongAttempt(config: GameConfig): { outcome: 'ENTER_STEAL' | 'FAILED_ALL' } {
    const s = this.activeQuiz!;
    if (s.phase === 'QUIZ_ACTIVE') {
      s.phase = 'STEAL_PHASE';
      s.timer = config.quiz.stealClaimTimeSec;
      s.activeTeamId = null;
      s.paused = false;
      return { outcome: 'ENTER_STEAL' };
    }
    s.phase = 'RESOLVED';
    s.paused = false;
    s.winnerTeamId = null;
    s.isCorrect = false;
    return { outcome: 'FAILED_ALL' };
  }
}
