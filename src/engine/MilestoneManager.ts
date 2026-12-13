import type { GameConfig, MilestoneConfigItem, MilestoneTriggerRequest, TeamState } from './types.ts';

export class MilestoneManager {
  public queue: MilestoneTriggerRequest[] = [];
  private seq = 1;

  public reset(): void {
    this.queue = [];
  }

  public getEnabledSorted(config: GameConfig): MilestoneConfigItem[] {
    return (config.milestones || [])
      .filter((m) => m.enabled && m.value > 0)
      .slice()
      .sort((a, b) => a.value - b.value);
  }

  public getNextMilestoneForTeam(team: TeamState, config: GameConfig): MilestoneConfigItem | null {
    const enabled = this.getEnabledSorted(config);
    for (let i = 0; i < enabled.length; i++) {
      if (team.achievedMilestones.indexOf(enabled[i].value) === -1) {
        return enabled[i];
      }
    }
    return null;
  }

  /**
   * Check whether `team` reached an unactivated milestone after gaining balance.
   * Only checks on positive balance gain (`newBalance > previousBalance`),
   * ensuring starting at 300 and spending down does not accidentally misfire.
   */
  public checkTeamMilestoneOnGain(
    team: TeamState,
    previousBalance: number,
    config: GameConfig
  ): MilestoneTriggerRequest | null {
    if (team.balance <= previousBalance) return null;
    const enabled = this.getEnabledSorted(config);
    for (let i = 0; i < enabled.length; i++) {
      const m = enabled[i];
      if (team.achievedMilestones.indexOf(m.value) !== -1) continue;
      if (previousBalance < m.value && team.balance >= m.value) {
        team.achievedMilestones.push(m.value);
        const req: MilestoneTriggerRequest = {
          id: 'ms_' + this.seq++,
          teamId: team.id,
          teamName: team.name,
          milestoneValue: m.value,
          reward: m.reward || config.quiz.correctReward,
          timeLimitSec: m.timeLimitSec || config.quiz.primaryTimeSec,
          createdAt: Date.now(),
        };
        this.queue.push(req);
        return req;
      }
    }
    return null;
  }

  public shiftNextRequest(): MilestoneTriggerRequest | null {
    return this.queue.shift() || null;
  }

  public removeRequest(id: string): boolean {
    const idx = this.queue.findIndex((q) => q.id === id);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }
}
