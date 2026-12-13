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
    customTimeSec?: number
  ): QuizSession {
    const timeLimit = customTimeSec || question.timeLimitSec || config.quiz.primaryTimeSec;
    const reward = customReward ?? config.quiz.correctReward;
    question.status = 'selected';
    this.activeQuiz = {
      id: 'quiz_' + this.seq++,
      triggerTeamId,
      activeTeamId: triggerTeamId,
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
  ): { outcome: 'CORRECT' | 'ENTER_STEAL' | 'FAILED_ALL' | 'IGNORED'; teamId?: TeamId; reward?: number } {
    const s = this.activeQuiz;
    if (!s || (s.phase !== 'QUIZ_ACTIVE' && s.phase !== 'STEAL_ANSWER')) {
      return { outcome: 'IGNORED' };
    }
    if (s.activeTeamId !== teamId) return { outcome: 'IGNORED' };
    if (optionIndex < 0 || optionIndex > 3) return { outcome: 'IGNORED' };
    if (s.eliminatedOptions.indexOf(optionIndex) !== -1) return { outcome: 'IGNORED' };

    s.selectedOption = optionIndex;
    const isCorrect = optionIndex === s.question.correctIndex;
    const answeringTeam = teams[teamId];

    if (isCorrect) {
      return this.markCorrect(answeringTeam, config, economy);
    }

    s.eliminatedOptions.push(optionIndex);
    return this.handleWrongAttempt(config);
  }

  public submitShortAnswer(
    teamId: TeamId,
    answerText: string,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): { outcome: 'SUBMITTED' | 'CORRECT' | 'ENTER_STEAL' | 'FAILED_ALL' | 'IGNORED' } {
    const s = this.activeQuiz;
    if (!s || (s.phase !== 'QUIZ_ACTIVE' && s.phase !== 'STEAL_ANSWER')) {
      return { outcome: 'IGNORED' };
    }
    if (s.activeTeamId !== teamId) return { outcome: 'IGNORED' };

    const clean = answerText.trim();
    if (!clean) return { outcome: 'IGNORED' };
    s.submittedShortText = clean;

    if (!config.quiz.selfGradeMode && s.question.shortAnswer) {
      const expected = s.question.shortAnswer.trim().toLowerCase();
      if (clean.toLowerCase() === expected) {
        return this.markCorrect(teams[teamId], config, economy);
      }
      return this.handleWrongAttempt(config);
    }

    // In Admin judge/self-grade mode, pause timer awaiting Admin confirmation
    s.paused = true;
    return { outcome: 'SUBMITTED' };
  }

  public adminJudge(
    isCorrect: boolean,
    teams: TeamState[],
    config: GameConfig,
    economy: EconomyManager
  ): { outcome: 'CORRECT' | 'ENTER_STEAL' | 'FAILED_ALL' | 'IGNORED'; teamId?: TeamId } {
    const s = this.activeQuiz;
    if (!s || s.activeTeamId === null || s.phase === 'RESOLVED') return { outcome: 'IGNORED' };
    if (isCorrect) {
      return this.markCorrect(teams[s.activeTeamId], config, economy);
    }
    return this.handleWrongAttempt(config);
  }

  public claimSteal(teamId: TeamId, config: GameConfig): boolean {
    const s = this.activeQuiz;
    if (!s || s.phase !== 'STEAL_PHASE') return false;
    if (teamId === s.triggerTeamId) return false;
    if (teamId < 0 || teamId > 3) return false;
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

    s.timer -= dt;
    if (s.timer > 0) return { event: 'NONE' };

    s.timer = 0;
    if (s.phase === 'QUIZ_ACTIVE') {
      s.phase = 'STEAL_PHASE';
      s.timer = config.quiz.stealClaimTimeSec;
      s.activeTeamId = null;
      return { event: 'ENTER_STEAL' };
    }

    if (s.phase === 'STEAL_ANSWER' && s.activeTeamId !== null && config.quiz.stealNoAnswerPenalty > 0) {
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
    const added = economy.creditBalance(answeringTeam, s.reward);
    answeringTeam.correctAnswers += 1;
    answeringTeam.superWeaponTimer = config.superWeaponDurationSec;
    s.phase = 'RESOLVED';
    s.paused = false;
    s.winnerTeamId = answeringTeam.id;
    s.isCorrect = true;
    return { outcome: 'CORRECT', teamId: answeringTeam.id, reward: added };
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
