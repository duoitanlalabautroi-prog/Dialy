import type { IncomingMessage } from 'node:http';
import type { WebSocket, WebSocketServer } from 'ws';
import type { AuthManager } from '../server/AuthManager.ts';
import { normalizeGameConfig, validateQuestionInput } from './AdminManager.ts';
import { validateCreatureInput } from './CreatureCatalog.ts';
import type { FishResetMode } from './FishManager.ts';
import { GameRoomEngine } from './GameRoomEngine.ts';
import type { ClientRole, GameConfig, QuizQuestion, TeamId } from './types.ts';

interface ClientSession {
  ws: WebSocket;
  roomId: string;
  username: string;
  role: ClientRole;
  teamId: TeamId | null;
  tokenVersion: number;
  lastMsgTs: number;
  msgBurst: number;
  isAlive: boolean;
}

export interface PersistenceHooks {
  loadConfig: () => GameConfig | null;
  saveConfig: (config: GameConfig) => void;
  loadQuestions: () => QuizQuestion[];
  saveQuestions: (questions: QuizQuestion[]) => void;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export class NetworkManager {
  private rooms = new Map<string, GameRoomEngine>();
  private clients = new Map<WebSocket, ClientSession>();
  private persistence: PersistenceHooks;
  private authManager: AuthManager | null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(persistence: PersistenceHooks, authManager?: AuthManager) {
    this.persistence = persistence;
    this.authManager = authManager || null;
  }

  public dispose(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.clients.forEach((_sess, ws) => {
      try {
        ws.close();
      } catch {}
    });
    this.clients.clear();
  }

  public getOrCreateRoom(roomId: string): GameRoomEngine {
    const cleanId =
      (roomId || 'LOP10A').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'LOP10A';
    let room = this.rooms.get(cleanId);
    if (!room) {
      const savedConfig = this.persistence.loadConfig();
      const cfg = savedConfig ? normalizeGameConfig(savedConfig, cleanId) : undefined;
      const questions = this.persistence.loadQuestions();
      room = new GameRoomEngine(cleanId, cfg, questions);
      this.rooms.set(cleanId, room);
    }
    return room;
  }

  public getConnectionStats(): Record<string, { count: number }> {
    const stats: Record<string, { count: number }> = {};
    this.clients.forEach((session) => {
      if (session.ws.readyState !== session.ws.OPEN) return;
      if (!stats[session.username]) stats[session.username] = { count: 0 };
      stats[session.username].count += 1;
    });
    return stats;
  }

  public disconnectByUsername(username: string, reason: string): number {
    let closed = 0;
    this.clients.forEach((session, ws) => {
      if (session.username === username) {
        this.send(ws, { type: 'auth:revoked', payload: { message: reason } });
        try {
          ws.close(4003, reason);
        } catch {}
        closed++;
      }
    });
    return closed;
  }

  public notifyAdminsAccountsUpdated(): void {
    if (!this.authManager) return;
    const accounts = this.authManager.listPublicAccounts(this.getConnectionStats());
    const payload = {
      type: 'admin:accounts_updated',
      payload: {
        accounts,
        singleDevicePerTeam: this.authManager.getSingleDevicePerTeam(),
      },
    };
    const serialized = JSON.stringify(payload);
    this.clients.forEach((session) => {
      if (session.role === 'admin' && session.ws.readyState === session.ws.OPEN) {
        session.ws.send(serialized);
      }
    });
  }

  public attachWebSocketServer(wss: WebSocketServer): void {
    wss.on('connection', (ws: WebSocket, req?: IncomingMessage) => {
      const cookies = parseCookies(req?.headers?.cookie);
      const cookieToken = cookies.fqb_session || '';
      let isAlive = true;

      const authTimeout = setTimeout(() => {
        if (!this.clients.has(ws) && this.authManager) {
          this.send(ws, {
            type: 'auth:error',
            payload: { code: 401, message: 'Hết thời gian xác thực kết nối WebSocket.' },
          });
          try {
            ws.close(4001, 'Auth timeout');
          } catch {}
        }
      }, 6000);

      ws.on('pong', () => {
        isAlive = true;
        const sess = this.clients.get(ws);
        if (sess) sess.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          const msg = JSON.parse(text);
          if (msg?.type === 'join') {
            clearTimeout(authTimeout);
          }
          this.handleMessage(ws, msg, cookieToken);
        } catch {
          this.send(ws, { type: 'error', payload: { message: 'Gói tin không hợp lệ.' } });
        }
      });

      ws.on('close', () => {
        clearTimeout(authTimeout);
        const session = this.clients.get(ws);
        if (!session) return;
        this.clients.delete(ws);
        const room = this.rooms.get(session.roomId);
        if (room) {
          if (session.teamId !== null) {
            const stillHasSocket = Array.from(this.clients.values()).some(
              (c) => c.roomId === session.roomId && c.teamId === session.teamId
            );
            if (!stillHasSocket) {
              room.teamManager.setConnected(session.teamId, false);
              room.adminManager.log(
                'network',
                `${room.teamManager.getTeam(session.teamId).name} mất kết nối (Offline).`
              );
              this.broadcastRoom(room.roomId, {
                type: 'team:connection',
                payload: { teamId: session.teamId, connected: false },
              });
            }
          }
          if (session.role === 'admin') {
            room.hasConnectedAdmin = Array.from(this.clients.values()).some(
              (c) => c.roomId === session.roomId && c.role === 'admin'
            );
          }
        }
        this.notifyAdminsAccountsUpdated();
      });

      // Track initial liveness before join completes
      (ws as WebSocket & { _fqbAlive?: boolean })._fqbAlive = isAlive;
    });

    // 15s WebSocket heartbeat so Cloud Run / proxy never drops idle lobby sockets
    this.heartbeatTimer = setInterval(() => {
      wss.clients.forEach((ws) => {
        const sess = this.clients.get(ws);
        if (sess) {
          if (!sess.isAlive) {
            try {
              ws.terminate();
            } catch {}
            return;
          }
          sess.isAlive = false;
        }
        if (ws.readyState === ws.OPEN) {
          try {
            ws.ping();
          } catch {}
        }
      });
    }, 15000);

    // Authoritative 20Hz simulation & delta tick
    let lastTs = Date.now();
    this.tickTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      this.rooms.forEach((room) => {
        room.step(dt);
        const events = room.drainEvents();
        for (const ev of events) {
          this.broadcastRoom(room.roomId, ev);
        }

        if (room.matchManager.phase === 'playing' || room.matchManager.phase === 'quiz') {
          this.broadcastRoom(room.roomId, {
            type: 'tick:delta',
            payload: {
              phase: room.matchManager.phase,
              matchTimeRemaining: room.matchManager.matchTimeRemaining,
              bossTimer: room.fishManager.bossTimer,
              bossWarningTimer: room.fishManager.bossWarningTimer,
              bossBannerText: room.fishManager.bossBannerText,
              fishStorm: room.fishManager.storm,
              fishEvents: {
                circleSwarm: { ...room.fishManager.events.circleSwarm },
                bossWave: { ...room.fishManager.events.bossWave },
                toxicEvent: { ...room.fishManager.events.toxicEvent },
              },
              inkClouds: room.fishManager.inkClouds,
              fishes: room.fishManager.fishes.map((f) => ({
                id: f.id,
                creatureId: f.creatureId,
                tier: f.tier,
                category: f.category,
                species: f.species,
                name: f.name,
                isBoss: f.isBoss,
                isMythical: f.isMythical,
                x: Math.round(f.x * 10) / 10,
                y: Math.round(f.y * 10) / 10,
                vx: Math.round(f.vx * 10) / 10,
                vy: Math.round(f.vy * 10) / 10,
                radius: f.radius,
                hp: f.hp,
                maxHp: f.maxHp,
                reward: f.reward,
                phase: Math.round(f.phase * 100) / 100,
                hitFlash: f.hitFlash,
                dead: f.dead,
                koTimer: f.koTimer,
                aiState: f.aiState,
                aiTimer: Math.round(f.aiTimer * 10) / 10,
                damageMultiplier: f.damageMultiplier,
                specialAbility: f.specialAbility,
                perk: f.perk,
                isToxic: f.isToxic,
                toxicPenalty: f.toxicPenalty,
              })),
              bullets: room.projectileManager.bullets.map((b) => ({
                id: b.id,
                teamId: b.teamId,
                x: Math.round(b.x * 10) / 10,
                y: Math.round(b.y * 10) / 10,
                vx: b.vx,
                vy: b.vy,
                angle: b.angle,
                radius: b.radius,
                isSuper: b.isSuper,
                isOverdrive: Boolean(b.isOverdrive),
                level: b.level,
              })),
              bombsInFlight: room.combatManager.bombsInFlight,
              teams: room.teamManager.teams.map((t) => ({
                id: t.id,
                name: t.name,
                balance: t.balance,
                weaponLevel: t.weaponLevel,
                angleOffset: Math.round(t.angleOffset * 1000) / 1000,
                autoSweep: t.autoSweep,
                recoil: t.recoil,
                superWeaponTimer: Math.round(t.superWeaponTimer * 10) / 10,
                stunTimer: Math.round(t.stunTimer * 10) / 10,
                protectionTimer: Math.round(t.protectionTimer * 10) / 10,
                rapidFireTimer: Math.round(t.rapidFireTimer * 10) / 10,
                powerOverdriveTimer: Math.round(t.powerOverdriveTimer * 10) / 10,
                quizPriorityBuff: t.quizPriorityBuff,
                attackCooldownTimer: Math.round(t.attackCooldownTimer * 10) / 10,
                bombs: t.bombs,
                fishCaught: t.fishCaught,
                bossesKilled: t.bossesKilled,
                correctAnswers: t.correctAnswers,
                attacksSent: t.attacksSent,
                attacksReceived: t.attacksReceived,
                achievedMilestones: t.achievedMilestones,
                connected: t.connected,
              })),
              milestoneQueue: room.milestoneManager.queue,
              activeQuiz: room.quizManager.activeQuiz,
              serverTime: now,
            },
          });
        }
      });
    }, 50);
  }

  private handleMessage(ws: WebSocket, msg: any, cookieToken = ''): void {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      const roomId = String(msg.roomId || 'LOP10A');
      const room = this.getOrCreateRoom(roomId);

      let username = 'guest';
      let role: ClientRole = 'projector';
      let teamId: TeamId | null = null;
      let tokenVersion = 1;

      if (this.authManager) {
        const candidateToken =
          typeof msg.token === 'string' && msg.token.trim()
            ? msg.token.trim()
            : cookieToken;
        const verified = this.authManager.verifyToken(candidateToken);
        if (!verified.ok) {
          this.send(ws, {
            type: 'auth:error',
            payload: { code: verified.status, message: verified.error },
          });
          try {
            ws.close(verified.status === 403 ? 4003 : 4001, verified.error);
          } catch {}
          return;
        }

        // Authoritative role & teamId exclusively from verified token
        username = verified.payload.sub;
        role = verified.payload.role;
        teamId = verified.payload.teamId;
        tokenVersion = verified.payload.tv;

        const activeCount = room.config.activeTeamCount ?? 4;
        if (teamId !== null && teamId >= activeCount) {
          const reason = `Phòng hiện đang ở chế độ ${activeCount} đội nên đội này tạm thời không tham gia.`;
          this.send(ws, {
            type: 'auth:error',
            payload: { code: 403, message: reason },
          });
          try {
            ws.close(4003, reason);
          } catch {}
          return;
        }

        if (teamId !== null && this.authManager.getSingleDevicePerTeam()) {
          const duplicate = Array.from(this.clients.values()).find(
            (c) =>
              c.roomId === room.roomId &&
              c.teamId === teamId &&
              c.ws !== ws &&
              c.ws.readyState === c.ws.OPEN
          );
          if (duplicate) {
            const reason = `${room.teamManager.getTeam(teamId).name} đang được điều khiển trên một thiết bị khác. Hãy đăng xuất thiết bị cũ hoặc nhờ Quản trò ngắt kết nối.`;
            this.send(ws, {
              type: 'auth:error',
              payload: { code: 409, message: reason },
            });
            try {
              ws.close(4009, 'Team already active on another device');
            } catch {}
            return;
          }
        }
      } else {
        role = String(msg.role || 'projector') as ClientRole;
        if (role === 'team0') teamId = 0;
        else if (role === 'team1') teamId = 1;
        else if (role === 'team2') teamId = 2;
        else if (role === 'team3') teamId = 3;
      }

      this.clients.set(ws, {
        ws,
        roomId: room.roomId,
        username,
        role,
        teamId,
        tokenVersion,
        lastMsgTs: Date.now(),
        msgBurst: 0,
        isAlive: true,
      });

      if (teamId !== null) {
        room.teamManager.setConnected(teamId, true);
        room.adminManager.log('network', `${room.teamManager.getTeam(teamId).name} đã kết nối.`);
        this.broadcastRoom(room.roomId, {
          type: 'team:connection',
          payload: { teamId, connected: true },
        });
      }
      if (role === 'admin') {
        room.hasConnectedAdmin = true;
      }

      this.send(ws, {
        type: 'init:snapshot',
        payload: {
          role,
          teamId,
          username,
          snapshot: room.getSnapshot(),
          questionBank: role === 'admin' ? room.questionBank : [],
        },
      });
      this.notifyAdminsAccountsUpdated();
      return;
    }

    const session = this.clients.get(ws);
    if (!session) {
      this.send(ws, {
        type: 'auth:error',
        payload: { code: 401, message: 'Chưa xác thực WebSocket.' },
      });
      return;
    }

    // Re-check account lock/revocation on active sessions
    if (this.authManager && session.role !== 'projector') {
      const rec = this.authManager.getAccount(session.username);
      if (!rec || rec.locked || rec.tokenVersion !== session.tokenVersion) {
        const msgText = rec?.locked
          ? 'Tài khoản của bạn đã bị Quản trò khóa.'
          : 'Phiên đăng nhập đã bị thu hồi.';
        this.send(ws, { type: 'auth:revoked', payload: { message: msgText } });
        try {
          ws.close(4003, msgText);
        } catch {}
        return;
      }
    }

    // Simple per-client rate limiter (max 90 messages/sec)
    const now = Date.now();
    if (now - session.lastMsgTs < 1000) {
      session.msgBurst++;
      if (session.msgBurst > 90) return;
    } else {
      session.lastMsgTs = now;
      session.msgBurst = 1;
    }

    const room = this.rooms.get(session.roomId);
    if (!room) return;
    const p = msg.payload || {};

    // Team-only commands (strictly enforced against session.teamId)
    if (session.teamId !== null) {
      const tid = session.teamId;
      switch (msg.type) {
        case 'team:input': {
          const rot = p.rotateDir === -1 ? -1 : p.rotateDir === 1 ? 1 : 0;
          const aim = typeof p.angleOffset === 'number' && Number.isFinite(p.angleOffset) ? p.angleOffset : undefined;
          room.setTeamInput(tid, rot, Boolean(p.firing), aim);
          return;
        }
        case 'team:aim': {
          if (typeof p.angleOffset === 'number' && Number.isFinite(p.angleOffset)) {
            room.setTeamAim(tid, p.angleOffset);
          }
          return;
        }
        case 'team:shoot': {
          room.tryShootTeam(tid);
          return;
        }
        case 'team:level': {
          const delta = p.delta === -1 ? -1 : 1;
          room.switchWeaponLevel(tid, delta, typeof p.level === 'number' ? p.level : undefined);
          return;
        }
        case 'team:attack': {
          const targetId = Number(p.toTeamId) as TeamId;
          const res = room.handleDirectAttack(tid, targetId);
          if (!res.ok) {
            this.send(ws, { type: 'action:rejected', payload: { message: res.reason } });
          }
          return;
        }
        case 'team:bomb': {
          const targetId = Number(p.toTeamId) as TeamId;
          const res = room.handleLaunchBomb(tid, targetId);
          if (!res.ok) {
            this.send(ws, { type: 'action:rejected', payload: { message: res.reason } });
          }
          return;
        }
        case 'quiz:steal': {
          room.handleQuizClaimSteal(tid);
          return;
        }
        case 'quiz:answer': {
          room.handleQuizAnswer(tid, p.optionIndex, p.shortText);
          return;
        }
      }
    }

    // Projector shared quiz steal shortcut if used on projector display
    if (session.role === 'projector' && msg.type === 'quiz:steal') {
      const tid = Number(p.teamId) as TeamId;
      const activeCount = room.config.activeTeamCount ?? 4;
      if (tid >= 0 && tid < activeCount) room.handleQuizClaimSteal(tid);
      return;
    }

    // Admin commands
    if (session.role === 'admin') {
      switch (msg.type) {
        case 'admin:match_start':
          room.startNewMatch();
          return;
        case 'admin:match_pause':
          room.matchManager.pause();
          room.adminManager.log('admin', 'Admin tạm dừng trận đấu.');
          this.broadcastRoom(room.roomId, {
            type: 'match:phase',
            payload: { phase: room.matchManager.phase },
          });
          return;
        case 'admin:match_resume':
          room.matchManager.resume();
          room.adminManager.log('admin', 'Admin tiếp tục trận đấu.');
          this.broadcastRoom(room.roomId, {
            type: 'match:phase',
            payload: { phase: room.matchManager.phase },
          });
          return;
        case 'admin:match_end':
          room.matchManager.finishMatch('Quản trò đã kết thúc trận đấu!');
          room.adminManager.log('admin', 'Admin chủ động kết thúc trận đấu.');
          this.broadcastRoom(room.roomId, {
            type: 'match:ended',
            payload: {
              reason: room.matchManager.endReason,
              ranked: room.matchManager.rankTeamsForPodium(
                room.teamManager.teams,
                room.config.activeTeamCount ?? 4
              ),
            },
          });
          return;
        case 'admin:update_config': {
          room.config = room.adminManager.mergeConfigPatch(room.config, p.config || {});
          room.teamManager.syncFromConfig(room.config);
          if (room.matchManager.phase === 'lobby') {
            room.matchManager.setRemainingTime(room.config.matchDurationSec);
          }
          const activeCount = room.config.activeTeamCount ?? 4;
          this.clients.forEach((sess, clientWs) => {
            if (sess.roomId === room.roomId && sess.teamId !== null && sess.teamId >= activeCount) {
              const msgText = `Phòng đã chuyển sang chế độ ${activeCount} đội.`;
              this.send(clientWs, { type: 'auth:error', payload: { code: 403, message: msgText } });
              try {
                clientWs.close(4003, msgText);
              } catch {}
            }
          });
          this.persistence.saveConfig(room.config);
          room.adminManager.log('admin', 'Đã cập nhật & đồng bộ cấu hình hệ thống.');
          this.broadcastRoom(room.roomId, {
            type: 'config:updated',
            payload: {
              config: room.config,
              teams: room.teamManager.teams,
              matchTimeRemaining: room.matchManager.matchTimeRemaining,
            },
          });
          return;
        }
        case 'admin:set_match_time': {
          if (typeof p.durationSec === 'number' && Number.isFinite(p.durationSec)) {
            room.config = room.adminManager.mergeConfigPatch(room.config, {
              matchDurationSec: p.durationSec,
            });
            this.persistence.saveConfig(room.config);
            if (room.matchManager.phase === 'lobby' || Boolean(p.applyNow)) {
              room.matchManager.setRemainingTime(room.config.matchDurationSec);
            }
            room.adminManager.log(
              'admin',
              `Admin cập nhật giới hạn thời gian thi đấu: ${room.config.matchDurationSec}s.`
            );
            this.broadcastRoom(room.roomId, {
              type: 'config:updated',
              payload: {
                config: room.config,
                teams: room.teamManager.teams,
                matchTimeRemaining: room.matchManager.matchTimeRemaining,
              },
            });
          } else if (typeof p.deltaSec === 'number' && Number.isFinite(p.deltaSec)) {
            room.matchManager.adjustRemainingTime(p.deltaSec);
            const sign = p.deltaSec >= 0 ? `+${Math.round(p.deltaSec)}s` : `${Math.round(p.deltaSec)}s`;
            room.adminManager.log(
              'admin',
              `Admin điều chỉnh thời gian còn lại (${sign}) -> ${Math.ceil(room.matchManager.matchTimeRemaining)}s.`
            );
            this.broadcastRoom(room.roomId, {
              type: 'match:time_adjusted',
              payload: {
                matchTimeRemaining: room.matchManager.matchTimeRemaining,
                matchDurationSec: room.config.matchDurationSec,
              },
            });
          } else if (typeof p.remainingSec === 'number' && Number.isFinite(p.remainingSec)) {
            room.matchManager.setRemainingTime(p.remainingSec);
            room.adminManager.log(
              'admin',
              `Admin đặt thời gian còn lại -> ${Math.ceil(room.matchManager.matchTimeRemaining)}s.`
            );
            this.broadcastRoom(room.roomId, {
              type: 'match:time_adjusted',
              payload: {
                matchTimeRemaining: room.matchManager.matchTimeRemaining,
                matchDurationSec: room.config.matchDurationSec,
              },
            });
          }
          return;
        }
        case 'admin:set_team_balance': {
          const tid = Number(p.teamId) as TeamId;
          const team = room.teamManager.getTeam(tid);
          if (team) {
            room.economyManager.setBalance(team, Number(p.balance || 0));
            room.adminManager.log('admin', `Chỉnh balance ${team.name} -> ${team.balance}.`);
            this.broadcastRoom(room.roomId, {
              type: 'team:balance_adjusted',
              payload: { teamId: tid, balance: team.balance },
            });
          }
          return;
        }
        case 'admin:set_team_bombs': {
          const tid = Number(p.teamId) as TeamId;
          const team = room.teamManager.getTeam(tid);
          if (team) {
            team.bombs = Math.max(
              0,
              Math.min(room.config.combat.maxBombs, Math.round(Number(p.bombs || 0)))
            );
            room.adminManager.log('admin', `Chỉnh bom ${team.name} -> ${team.bombs}.`);
          }
          return;
        }
        case 'admin:spawn_boss': {
          const boss = room.fishManager.spawnBoss(
            room.config,
            typeof p.creatureId === 'string' ? p.creatureId : undefined
          );
          room.adminManager.log('admin', `Admin triệu hồi Boss: ${boss.name}!`);
          this.broadcastRoom(room.roomId, {
            type: 'boss:spawned',
            payload: {
              warningSec: room.fishManager.bossWarningTimer,
              bannerText: room.fishManager.bossBannerText,
            },
          });
          this.broadcastRoom(room.roomId, {
            type: 'fish:reset',
            payload: {
              mode: 'spawn',
              fishes: room.fishManager.fishes,
              inkClouds: room.fishManager.inkClouds,
            },
          });
          return;
        }
        case 'admin:creature_spawn': {
          if (room.matchManager.phase === 'lobby') {
            this.send(ws, {
              type: 'action:rejected',
              payload: { message: 'Hãy bấm BẮT ĐẦU TRẬN ĐẤU trước khi thả sinh vật!' },
            });
            return;
          }
          const cid = String(p.creatureId || '');
          const spawned = room.fishManager.spawnCreatureById(room.config, cid);
          if (spawned.length > 0) {
            const first = spawned[0];
            room.adminManager.log('admin', `Admin thả ${spawned.length}x ${first.name}.`);
            if (first.isBoss) {
              this.broadcastRoom(room.roomId, {
                type: 'boss:spawned',
                payload: {
                  warningSec: room.fishManager.bossWarningTimer,
                  bannerText: room.fishManager.bossBannerText,
                },
              });
            } else if (first.isMythical) {
              this.broadcastRoom(room.roomId, {
                type: 'mermaid:spawned',
                payload: {
                  warningSec: room.fishManager.bossWarningTimer,
                  bannerText: room.fishManager.bossBannerText,
                },
              });
            }
            this.broadcastRoom(room.roomId, {
              type: 'fish:reset',
              payload: {
                mode: 'spawn',
                fishes: room.fishManager.fishes,
                inkClouds: room.fishManager.inkClouds,
              },
            });
          }
          return;
        }
        case 'admin:creature_despawn': {
          const removed = room.fishManager.despawnCreatures({
            fishId: typeof p.fishId === 'number' ? p.fishId : undefined,
            creatureId: typeof p.creatureId === 'string' ? p.creatureId : undefined,
            bossesOnly: Boolean(p.bossesOnly),
          });
          room.adminManager.log('admin', `Admin đã xóa ${removed} sinh vật khỏi bản đồ.`);
          this.broadcastRoom(room.roomId, {
            type: 'fish:reset',
            payload: {
              mode: 'despawn',
              fishes: room.fishManager.fishes,
              inkClouds: room.fishManager.inkClouds,
            },
          });
          return;
        }
        case 'admin:creature_save': {
          const existingIds = new Set(room.config.creatures.map((c) => c.id));
          const editId = p.editingId ? String(p.editingId) : undefined;
          const res = validateCreatureInput(p.creature || {}, existingIds, editId);
          if (!res.ok) {
            this.send(ws, { type: 'action:rejected', payload: { message: res.error } });
            return;
          }
          if (editId) {
            room.config.creatures = room.config.creatures.map((c) =>
              c.id === editId ? res.creature : c
            );
          } else {
            room.config.creatures = [...room.config.creatures, res.creature];
          }
          this.persistence.saveConfig(room.config);
          room.adminManager.log('admin', `Đã lưu sinh vật: ${res.creature.name}.`);
          this.broadcastRoom(room.roomId, {
            type: 'config:updated',
            payload: { config: room.config, teams: room.teamManager.teams },
          });
          return;
        }
        case 'admin:creature_toggle': {
          const cid = String(p.creatureId || '');
          room.config.creatures = room.config.creatures.map((c) =>
            c.id === cid ? { ...c, enabled: !c.enabled } : c
          );
          this.persistence.saveConfig(room.config);
          this.broadcastRoom(room.roomId, {
            type: 'config:updated',
            payload: { config: room.config, teams: room.teamManager.teams },
          });
          return;
        }
        case 'admin:creature_delete': {
          const cid = String(p.creatureId || '');
          if (room.config.creatures.length <= 2) {
            this.send(ws, {
              type: 'action:rejected',
              payload: { message: 'Cần giữ lại ít nhất 2 loài sinh vật trong hệ sinh thái.' },
            });
            return;
          }
          room.config.creatures = room.config.creatures.filter((c) => c.id !== cid);
          this.persistence.saveConfig(room.config);
          room.adminManager.log('admin', `Đã xóa sinh vật (${cid}).`);
          this.broadcastRoom(room.roomId, {
            type: 'config:updated',
            payload: { config: room.config, teams: room.teamManager.teams },
          });
          return;
        }
        case 'admin:storm_start':
          room.triggerFishStorm(typeof p.durationSec === 'number' ? p.durationSec : undefined);
          return;
        case 'admin:storm_stop':
          room.stopFishStorm();
          return;
        case 'admin:event_circle_swarm':
          room.triggerCircleSwarm(typeof p.durationSec === 'number' ? p.durationSec : 18);
          return;
        case 'admin:event_boss_wave':
          room.triggerBossWave(typeof p.durationSec === 'number' ? p.durationSec : 20);
          return;
        case 'admin:event_toxic_fish':
          room.triggerToxicEvent(
            typeof p.durationSec === 'number' ? p.durationSec : 18,
            typeof p.penalty === 'number' ? p.penalty : 25
          );
          return;
        case 'admin:event_stop_all':
          room.stopAllFishEvents();
          return;
        case 'admin:fish_reset': {
          const mode = (['quick', 'wave', 'full'].includes(p.mode)
            ? p.mode
            : 'quick') as FishResetMode;
          room.resetFishes(mode);
          return;
        }
        case 'admin:quiz_present': {
          const tid = Number(p.teamId ?? 0) as TeamId;
          room.presentQuestion(
            p.questionId,
            tid,
            Number(p.milestoneValue || 0),
            typeof p.reward === 'number' ? p.reward : undefined,
            typeof p.timeLimitSec === 'number' ? p.timeLimitSec : undefined,
            p.milestoneReqId,
            typeof p.allTeamsMode === 'boolean' ? p.allTeamsMode : undefined
          );
          return;
        }
        case 'admin:quiz_dismiss_milestone':
          if (p.milestoneReqId) {
            room.milestoneManager.removeRequest(String(p.milestoneReqId));
            this.broadcastRoom(room.roomId, {
              type: 'milestone:queue_updated',
              payload: { milestoneQueue: room.milestoneManager.queue },
            });
          }
          return;
        case 'admin:quiz_pause':
          room.quizManager.togglePause();
          this.broadcastRoom(room.roomId, {
            type: 'quiz:updated',
            payload: { activeQuiz: room.quizManager.activeQuiz },
          });
          return;
        case 'admin:quiz_transfer':
          if (room.quizManager.transferTurn(Number(p.teamId) as TeamId)) {
            this.broadcastRoom(room.roomId, {
              type: 'quiz:updated',
              payload: { activeQuiz: room.quizManager.activeQuiz },
            });
          }
          return;
        case 'admin:quiz_judge':
          room.adminJudgeQuiz(Boolean(p.isCorrect));
          return;
        case 'admin:quiz_force_end':
          room.closeQuizAndContinue();
          return;
        case 'admin:quiz_continue':
          room.closeQuizAndContinue();
          return;
        case 'admin:question_save': {
          const existingIds = new Set(room.questionBank.map((q) => q.id));
          const editId = p.editingId ? String(p.editingId) : undefined;
          const res = validateQuestionInput(p.question || {}, existingIds, editId);
          if (!res.ok) {
            this.send(ws, { type: 'action:rejected', payload: { message: res.error } });
            return;
          }
          if (editId) {
            room.questionBank = room.questionBank.map((q) =>
              q.id === editId ? res.question : q
            );
          } else {
            room.questionBank.push(res.question);
          }
          this.persistence.saveQuestions(room.questionBank);
          this.broadcastRoom(room.roomId, {
            type: 'questions:updated',
            payload: { questionBank: room.questionBank },
          });
          return;
        }
        case 'admin:question_delete': {
          const qId = String(p.id || '');
          room.questionBank = room.questionBank.filter((q) => q.id !== qId);
          this.persistence.saveQuestions(room.questionBank);
          this.broadcastRoom(room.roomId, {
            type: 'questions:updated',
            payload: { questionBank: room.questionBank },
          });
          return;
        }
        case 'admin:question_import': {
          const items = Array.isArray(p.questions) ? p.questions : [];
          const existingIds = new Set(room.questionBank.map((q) => q.id));
          let added = 0;
          const errors: string[] = [];
          for (const item of items) {
            const res = validateQuestionInput(item, existingIds);
            if (res.ok) {
              existingIds.add(res.question.id);
              room.questionBank.push(res.question);
              added++;
            } else {
              errors.push(res.error);
            }
          }
          this.persistence.saveQuestions(room.questionBank);
          this.broadcastRoom(room.roomId, {
            type: 'questions:updated',
            payload: { questionBank: room.questionBank, importSummary: { added, errors } },
          });
          return;
        }
      }
    }

    // Reject unauthorized admin commands explicitly
    if (msg.type.startsWith('admin:') && session.role !== 'admin') {
      this.send(ws, {
        type: 'action:rejected',
        payload: { code: 403, message: 'Bạn không có quyền Quản trò (Admin).' },
      });
    }
  }

  private send(ws: WebSocket, msg: unknown): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcastRoom(roomId: string, msg: unknown): void {
    const serialized = JSON.stringify(msg);
    this.clients.forEach((session) => {
      if (session.roomId === roomId && session.ws.readyState === session.ws.OPEN) {
        session.ws.send(serialized);
      }
    });
  }
}
