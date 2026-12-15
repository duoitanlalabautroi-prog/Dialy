import type { ClientRole, GameConfig, QuizQuestion, RoomSnapshot, TeamId } from '../../engine/types.ts';
import { getWsUrl } from './apiConfig.ts';

export type ServerMessageHandler = (type: string, payload: any) => void;

export class GameClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private shouldReconnect = true;
  private lastInputSendTs = 0;
  private lastAimSendTs = 0;
  private wsToken = '';

  public roomId = 'LOP10A';
  public role: ClientRole = 'projector';
  public teamId: TeamId | null = null;
  public username = '';
  public connected = false;
  public lastError: string | null = null;
  public snapshot: RoomSnapshot | null = null;
  public questionBank: QuizQuestion[] = [];
  public lastTickClientTs = 0;

  private listeners: Set<ServerMessageHandler> = new Set();

  public onMessage(fn: ServerMessageHandler): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public setToken(token: string): void {
    this.wsToken = token;
  }

  public connect(roomId: string, role: ClientRole, wsToken?: string): void {
    this.roomId = roomId.toUpperCase();
    this.role = role;
    if (typeof wsToken === 'string') {
      this.wsToken = wsToken;
    }
    this.shouldReconnect = true;
    this.lastError = null;
    this.openSocket();
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.lastError = null;
    this.snapshot = null;
    this.teamId = null;
    this.questionBank = [];
    this.wsToken = '';
  }

  public send(type: string, payload: unknown = {}): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type, payload }));
  }

  public sendTeamInput(
    rotateDir: -1 | 0 | 1,
    firing: boolean,
    force = false,
    angleOffset?: number
  ): void {
    const now = performance.now();
    if (!force && now - this.lastInputSendTs < 40) return;
    this.lastInputSendTs = now;
    if (typeof angleOffset === 'number' && Number.isFinite(angleOffset)) {
      this.lastAimSendTs = now;
      this.send('team:input', { rotateDir, firing, angleOffset });
    } else {
      this.send('team:input', { rotateDir, firing });
    }
  }

  public sendTeamAim(angleOffset: number, force = false): void {
    if (!Number.isFinite(angleOffset)) return;
    const now = performance.now();
    if (!force && now - this.lastAimSendTs < 32) return;
    this.lastAimSendTs = now;
    this.send('team:aim', { angleOffset });
  }

  private openSocket(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
    }
    try {
      const url = getWsUrl();
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.lastError = null;
        this.sendJoin();
        this.emit('ws:connected', { connected: true, error: null });
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          this.applyServerMessage(msg.type, msg.payload);
          this.emit(msg.type, msg.payload);
        } catch {}
      });

      ws.addEventListener('error', () => {
        this.lastError = 'Không thể kết nối WebSocket tới máy chủ phòng đấu.';
        this.emit('ws:connected', { connected: false, error: this.lastError });
      });

      ws.addEventListener('close', (ev) => {
        this.connected = false;
        // Stop automatic reconnect on explicit auth/lock/duplicate-device close codes (4001-4009)
        if (ev.code >= 4000 && ev.code <= 4099) {
          this.shouldReconnect = false;
        }
        this.emit('ws:connected', { connected: false, error: this.lastError });
        if (this.shouldReconnect && this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.openSocket();
          }, 1200);
        }
      });
    } catch {
      this.connected = false;
      this.lastError = 'Trình duyệt không thể khởi tạo kết nối WebSocket.';
      this.emit('ws:connected', { connected: false, error: this.lastError });
    }
  }

  private sendJoin(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'join',
        roomId: this.roomId,
        token: this.wsToken,
      })
    );
  }

  private applyServerMessage(type: string, payload: any): void {
    if (type === 'auth:error' || type === 'auth:revoked') {
      this.shouldReconnect = false;
      this.lastError = payload?.message || 'Xác thực kết nối thất bại.';
      return;
    }

    if (type === 'init:snapshot') {
      this.role = payload.role;
      this.teamId = payload.teamId;
      this.username = payload.username || '';
      this.snapshot = payload.snapshot;
      this.lastTickClientTs = performance.now();
      if (Array.isArray(payload.questionBank)) {
        this.questionBank = payload.questionBank;
      }
      return;
    }

    if (!this.snapshot) return;

    if (type === 'match:started' && payload.snapshot) {
      this.snapshot = payload.snapshot;
      this.lastTickClientTs = performance.now();
      return;
    }

    if (type === 'tick:delta') {
      this.lastTickClientTs = performance.now();
      this.snapshot.phase = payload.phase;
      this.snapshot.matchTimeRemaining = payload.matchTimeRemaining;
      this.snapshot.bossTimer = payload.bossTimer;
      this.snapshot.bossWarningTimer = payload.bossWarningTimer;
      this.snapshot.bossBannerText = payload.bossBannerText || '';
      this.snapshot.fishStorm = payload.fishStorm;
      if (payload.fishEvents) {
        this.snapshot.fishEvents = payload.fishEvents;
      }
      this.snapshot.inkClouds = Array.isArray(payload.inkClouds) ? payload.inkClouds : [];
      this.snapshot.fishes = payload.fishes;
      this.snapshot.bullets = payload.bullets;
      this.snapshot.bombsInFlight = payload.bombsInFlight;
      this.snapshot.milestoneQueue = payload.milestoneQueue;
      this.snapshot.activeQuiz = payload.activeQuiz;
      this.snapshot.serverTime = payload.serverTime;

      if (Array.isArray(payload.teams)) {
        payload.teams.forEach((td: any, idx: number) => {
          if (this.snapshot && this.snapshot.teams[idx]) {
            Object.assign(this.snapshot.teams[idx], td);
          }
        });
      }
      return;
    }

    if (type === 'config:updated') {
      this.snapshot.config = payload.config as GameConfig;
      if (Array.isArray(payload.teams)) {
        this.snapshot.teams = payload.teams;
      }
      if (typeof payload.matchTimeRemaining === 'number') {
        this.snapshot.matchTimeRemaining = payload.matchTimeRemaining;
      }
    } else if (type === 'match:time_adjusted') {
      if (typeof payload.matchTimeRemaining === 'number') {
        this.snapshot.matchTimeRemaining = payload.matchTimeRemaining;
      }
      if (typeof payload.matchDurationSec === 'number') {
        this.snapshot.config.matchDurationSec = payload.matchDurationSec;
      }
    } else if (type === 'questions:updated') {
      this.questionBank = payload.questionBank;
    } else if (type === 'team:connection' && this.snapshot.teams[payload.teamId]) {
      this.snapshot.teams[payload.teamId].connected = payload.connected;
    } else if (type === 'team:weapon_changed' && this.snapshot.teams[payload.teamId]) {
      this.snapshot.teams[payload.teamId].weaponLevel = payload.weaponLevel;
    } else if (type === 'team:balance_adjusted' && this.snapshot.teams[payload.teamId]) {
      this.snapshot.teams[payload.teamId].balance = payload.balance;
    } else if (type === 'match:phase') {
      this.snapshot.phase = payload.phase;
    } else if (type === 'match:ended') {
      this.snapshot.phase = 'gameover';
    } else if (type === 'quiz:started' || type === 'quiz:updated') {
      this.snapshot.activeQuiz = payload.activeQuiz;
      if (type === 'quiz:started') this.snapshot.phase = 'quiz';
    } else if (type === 'quiz:closed') {
      this.snapshot.activeQuiz = null;
      this.snapshot.phase = payload.phase;
    } else if (type === 'storm:started' || type === 'storm:stopped') {
      this.snapshot.fishStorm = payload.fishStorm;
    } else if (type === 'fish:events_updated') {
      if (payload.fishEvents) this.snapshot.fishEvents = payload.fishEvents;
      if (typeof payload.warningSec === 'number') this.snapshot.bossWarningTimer = payload.warningSec;
      if (typeof payload.bannerText === 'string') this.snapshot.bossBannerText = payload.bannerText;
      if (Array.isArray(payload.fishes)) this.snapshot.fishes = payload.fishes;
    } else if (type === 'boss:spawned' || type === 'mermaid:spawned') {
      this.snapshot.bossWarningTimer = payload.warningSec ?? 3.8;
      this.snapshot.bossBannerText = payload.bannerText || '';
    } else if (type === 'fish:reset') {
      this.snapshot.fishes = payload.fishes;
      if (Array.isArray(payload.inkClouds)) this.snapshot.inkClouds = payload.inkClouds;
      this.snapshot.bullets = [];
    } else if (type === 'milestone:queue_updated') {
      this.snapshot.milestoneQueue = payload.milestoneQueue;
    }
  }

  private emit(type: string, payload: any): void {
    this.listeners.forEach((fn) => fn(type, payload));
  }
}
