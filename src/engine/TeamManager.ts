import { TEAM_PALETTES } from './types.ts';
import type { GameConfig, TeamId, TeamState } from './types.ts';

export class TeamManager {
  public teams: [TeamState, TeamState, TeamState, TeamState];

  constructor(config: GameConfig) {
    this.teams = this.createInitialTeams(config);
  }

  public createInitialTeams(config: GameConfig): [TeamState, TeamState, TeamState, TeamState] {
    const buildTeam = (id: TeamId): TeamState => {
      const pal = TEAM_PALETTES[id];
      return {
        id,
        name: config.teamNames[id] || pal.name,
        colorPrimary: pal.primary,
        colorSecondary: pal.secondary,
        colorGlow: pal.glow,
        edge: pal.edge,
        x: pal.x,
        y: pal.y,
        baseAngle: pal.baseAngle,
        angleOffset: 0,
        sweepDir: (id % 2 === 0 ? 1 : -1) as 1 | -1,
        autoSweep: Boolean(config.teamAutoSweep[id]),
        balance: config.startingBalance,
        weaponLevel: 1 as const,
        cooldown: 0,
        recoil: 0,
        superWeaponTimer: 0,
        stunTimer: 0,
        protectionTimer: 0,
        rapidFireTimer: 0,
        powerOverdriveTimer: 0,
        quizPriorityBuff: false,
        attackCooldownTimer: 0,
        bombs: 0,
        fishCaught: 0,
        bossesKilled: 0,
        correctAnswers: 0,
        attacksSent: 0,
        attacksReceived: 0,
        assistDamage: 0,
        achievedMilestones: [],
        connected: false,
        lastSeenAt: 0,
      };
    };
    return [buildTeam(0), buildTeam(1), buildTeam(2), buildTeam(3)];
  }

  public resetForNewMatch(config: GameConfig): void {
    const prevConnected = this.teams.map((t) => ({ connected: t.connected, lastSeenAt: t.lastSeenAt }));
    this.teams = this.createInitialTeams(config);
    for (let i = 0; i < 4; i++) {
      this.teams[i].connected = prevConnected[i].connected;
      this.teams[i].lastSeenAt = prevConnected[i].lastSeenAt;
    }
  }

  public getTeam(teamId: TeamId): TeamState {
    return this.teams[teamId];
  }

  public setConnected(teamId: TeamId, connected: boolean): void {
    const t = this.teams[teamId];
    if (!t) return;
    t.connected = connected;
    if (connected) t.lastSeenAt = Date.now();
  }

  public syncFromConfig(config: GameConfig): void {
    for (let i = 0; i < 4; i++) {
      const t = this.teams[i];
      t.name = config.teamNames[i] || t.name;
      t.autoSweep = Boolean(config.teamAutoSweep[i]);
    }
  }

  public tickTimers(dt: number): void {
    for (let i = 0; i < 4; i++) {
      const t = this.teams[i];
      if (t.cooldown > 0) t.cooldown = Math.max(0, t.cooldown - dt);
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 7.5);
      if (t.superWeaponTimer > 0) t.superWeaponTimer = Math.max(0, t.superWeaponTimer - dt);
      if (t.stunTimer > 0) t.stunTimer = Math.max(0, t.stunTimer - dt);
      if (t.protectionTimer > 0) t.protectionTimer = Math.max(0, t.protectionTimer - dt);
      if (t.rapidFireTimer > 0) t.rapidFireTimer = Math.max(0, t.rapidFireTimer - dt);
      if (t.powerOverdriveTimer > 0) t.powerOverdriveTimer = Math.max(0, t.powerOverdriveTimer - dt);
      if (t.attackCooldownTimer > 0) t.attackCooldownTimer = Math.max(0, t.attackCooldownTimer - dt);
    }
  }
}
