import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle, LogOut, Shield, Volume2, VolumeX, Zap } from 'lucide-react';
import { BOSS_PERK_LABELS } from '../../engine/CreatureCatalog.ts';
import type {
  BossPerkType,
  ClientRole,
  RoomSnapshot,
  TeamId,
  TeamState,
} from '../../engine/types.ts';
import { ARENA, TEAM_PALETTES } from '../../engine/types.ts';
import { SoundFX } from '../audio/SoundFX.ts';
import type { GameClient } from '../net/GameClient.ts';
import { CannonRenderer } from '../render/CannonRenderer.ts';
import { OceanRenderer } from '../render/OceanRenderer.ts';

interface ArenaViewProps {
  client: GameClient;
  snapshot: RoomSnapshot;
  role: ClientRole;
  myTeamId: TeamId | null;
  accountLabel?: string;
  sound: SoundFX;
  onLogout: () => void;
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  client,
  snapshot,
  role,
  myTeamId,
  accountLabel,
  sound,
  onLogout,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oceanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cannonCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oceanRendererRef = useRef<OceanRenderer | null>(null);
  const cannonRendererRef = useRef<CannonRenderer | null>(null);
  const snapshotRef = useRef<RoomSnapshot>(snapshot);
  snapshotRef.current = snapshot;
  const myTeamIdRef = useRef<TeamId | null>(myTeamId);
  myTeamIdRef.current = myTeamId;
  const localAimRef = useRef<{ teamId: TeamId; angleOffset: number; ts: number } | null>(null);

  const [muted, setMuted] = useState(sound.muted);
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // 10-second auto-dismiss for [?] quick help popover
  useEffect(() => {
    if (!showHelp) return;
    const t = window.setTimeout(() => setShowHelp(false), 10000);
    return () => window.clearTimeout(t);
  }, [showHelp]);

  // Initialize renderers & animation loop
  useEffect(() => {
    const oceanRenderer = new OceanRenderer();
    const cannonRenderer = new CannonRenderer();
    oceanRendererRef.current = oceanRenderer;
    cannonRendererRef.current = cannonRenderer;

    const bgCanvas = bgCanvasRef.current;
    const oceanCanvas = oceanCanvasRef.current;
    const cannonCanvas = cannonCanvasRef.current;
    if (!bgCanvas || !oceanCanvas || !cannonCanvas) return;

    let oceanCtx: CanvasRenderingContext2D | null = null;
    let cannonCtx: CanvasRenderingContext2D | null = null;
    const resize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      oceanRenderer.renderStaticBackdrop(bgCanvas, w, h);
      oceanCanvas.width = w;
      oceanCanvas.height = h;
      cannonCanvas.width = w;
      cannonCanvas.height = h;
      oceanCtx = oceanCanvas.getContext('2d');
      cannonCtx = cannonCanvas.getContext('2d');
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let elapsed = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < 14) return;
      lastDraw = now;
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      last = now;
      elapsed += dt;
      const snap = client.snapshot || snapshotRef.current;
      const isPausedOrQuiz = snap.phase === 'paused' || snap.phase === 'quiz';
      oceanRenderer.stepEffects(
        isPausedOrQuiz ? dt * 0.25 : dt,
        elapsed,
        snap.fishStorm.active,
        snap.phase === 'gameover'
      );

      const tickAgeSec =
        !isPausedOrQuiz && snap.phase === 'playing' && client.lastTickClientTs > 0
          ? (now - client.lastTickClientTs) / 1000
          : 0;

      if (oceanCtx) {
        oceanRenderer.renderScene(
          oceanCtx,
          oceanCanvas.width,
          oceanCanvas.height,
          elapsed,
          snap.fishes,
          snap.bullets,
          snap.bombsInFlight,
          snap.fishStorm.active,
          snap.inkClouds || [],
          snap.fishEvents,
          tickAgeSec
        );
      }

      const activeTid = myTeamIdRef.current;
      const localAim = localAimRef.current;
      const localAimOverride =
        activeTid !== null &&
        snap.phase === 'playing' &&
        localAim &&
        localAim.teamId === activeTid &&
        now - localAim.ts < 350
          ? { teamId: activeTid, angleOffset: localAim.angleOffset }
          : null;

      if (cannonCtx) {
        cannonRenderer.renderCannons(
          cannonCtx,
          cannonCanvas.width,
          cannonCanvas.height,
          snap.teams,
          elapsed,
          activeTid,
          snap.config.activeTeamCount ?? 4,
          localAimOverride
        );
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [client]);

  // Subscribe to visual + audio server events
  useEffect(() => {
    return client.onMessage((type, payload) => {
      const ocean = oceanRendererRef.current;
      const snap = snapshotRef.current;
      if (!ocean) return;

      if (type === 'bullet:fired') {
        const b = payload.bullet;
        if (b && (myTeamIdRef.current === null || b.teamId === myTeamIdRef.current)) {
          sound.playShoot(b.level || 1, Boolean(b.isSuper));
        }
      } else if (type === 'combat:impacts') {
        const impacts = Array.isArray(payload.impacts) ? payload.impacts : [];
        let playedNet = false;
        let playedToxic = false;
        for (const imp of impacts) {
          const pal = TEAM_PALETTES[imp.teamId as TeamId];
          if (pal) {
            ocean.spawnNet(imp.teamId, imp.x, imp.y, imp.netRadius, pal.net, Boolean(imp.isSuper));
          }
          if (!playedNet) {
            sound.playNet();
            playedNet = true;
          }
          const toxicHits = Array.isArray(imp.toxicHits) ? imp.toxicHits : [];
          for (const th of toxicHits) {
            ocean.spawnFloatingText(
              th.x,
              th.y - 22,
              `☠️ -${th.penalty}`,
              th.teamId,
              1.15
            );
            if (!playedToxic) {
              sound.playToxicHit();
              playedToxic = true;
            }
            if (th.teamId === myTeamIdRef.current) {
              showToast(`☠️ Bắn trúng Cá Độc! Bị trừ ${th.penalty} điểm!`);
            }
          }
          const kills = Array.isArray(imp.kills) ? imp.kills : [];
          for (const k of kills) {
            const kTeam = snap.teams[k.killerTeamId];
            if (kTeam && k.reward > 0) {
              ocean.spawnCoins(k.x, k.y, kTeam, k.reward, Boolean(k.isBoss));
              ocean.spawnFloatingText(
                k.x,
                k.y - 16,
                k.isBoss ? `BOSS +${k.reward}!` : `+${k.reward}`,
                k.killerTeamId,
                k.isBoss ? 1.45 : 1.05
              );
            }
            if (k.perkGranted && k.perkGranted !== 'none') {
              const perkShort =
                k.perkGranted === 'bubble_shield'
                  ? '🛡️ KHIÊN 15s!'
                  : k.perkGranted === 'rapid_fire'
                    ? '⚡ TỐC BẮN 10s!'
                    : k.perkGranted === 'power_overdrive'
                      ? '🔥 MAX ĐẠN 5s!'
                      : '👑 ×2 CÂU HỎI!';
              ocean.spawnFloatingText(k.x, k.y - 46, perkShort, k.killerTeamId, 1.3);
              sound.playPerkGranted();
            } else if (k.reward > 0) {
              sound.playCoin(Boolean(k.isBoss || k.isMythical));
            }
          }
        }
      } else if (type === 'team:perk_granted') {
        if (payload.teamId === myTeamIdRef.current) {
          const label =
            payload.label ||
            BOSS_PERK_LABELS[payload.perk as BossPerkType] ||
            'Quyền lợi đặc biệt!';
          showToast(`🎁 Nhận quyền lợi: ${label}`);
          sound.playPerkGranted();
        }
      } else if (type === 'boss:spawned') {
        ocean.shakeTrauma = Math.min(1, ocean.shakeTrauma + 0.45);
        sound.playBossSiren();
      } else if (type === 'mermaid:spawned') {
        sound.playMermaidAppear();
      } else if (type === 'storm:started' || type === 'fish:events_updated') {
        if (type === 'storm:started' || payload.bannerText) {
          sound.playStormAlert();
        }
      } else if (type === 'combat:bomb_launched') {
        sound.playBombLaunch();
      } else if (type === 'combat:bomb_exploded') {
        const target = snap.teams[payload.toTeamId];
        if (target) {
          ocean.spawnExplosion(target.x, target.y, TEAM_PALETTES[target.id].primary);
          ocean.spawnFloatingText(
            target.x,
            target.y + (target.edge === 'top' ? 45 : -45),
            `BOM -${payload.drained}!`,
            payload.fromTeamId,
            1.2
          );
        }
        sound.playBombExplode();
      } else if (type === 'combat:attack_result') {
        const target = snap.teams[payload.toTeamId];
        if (target) {
          const txt =
            payload.effectType === 'stun'
              ? `CHOÁNG ${payload.stunDurationSec}s!`
              : `-${payload.drainedAmount} Đ!`;
          ocean.spawnFloatingText(
            target.x,
            target.y + (target.edge === 'top' ? 40 : -40),
            txt,
            payload.fromTeamId,
            1.15
          );
        }
        sound.playNet();
      } else if (type === 'quiz:started') {
        sound.playQuizPrompt();
      } else if (type === 'quiz:updated') {
        if (payload.outcome === 'CORRECT') sound.playCorrect();
        else if (
          payload.outcome === 'ENTER_STEAL' ||
          payload.outcome === 'FAILED_ALL' ||
          payload.outcome === 'WRONG_CONTINUE'
        ) {
          sound.playWrong();
        }
      } else if (type === 'match:ended') {
        ocean.spawnFireworkBurst();
        sound.playVictory();
      } else if (type === 'action:rejected' || type === 'team:shot_rejected') {
        if (payload.teamId === undefined || payload.teamId === myTeamIdRef.current) {
          showToast(payload.message || payload.reason || 'Hành động không hợp lệ.');
        }
      }
    });
  }, [client, sound]);

  // Keyboard controller strictly locked to myTeamId
  useEffect(() => {
    if (myTeamId === null) return;
    const held = { left: false, right: false, fire: false };

    const syncInput = (force = false) => {
      const dir: -1 | 0 | 1 = held.left && !held.right ? -1 : held.right && !held.left ? 1 : 0;
      client.sendTeamInput(dir, held.fire, force);
    };

    const getPriorityRival = (): TeamId => {
      const snap = snapshotRef.current;
      const teamCount = snap.config.activeTeamCount ?? 4;
      const rivals = snap.teams
        .slice(0, teamCount)
        .filter((t) => t.id !== myTeamId)
        .sort((a, b) => b.balance - a.balance);
      return rivals[0]?.id ?? ((myTeamId === 0 ? 1 : 0) as TeamId);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const snap = snapshotRef.current;
      if (e.code === 'KeyM') {
        sound.muted = !sound.muted;
        setMuted(sound.muted);
        return;
      }

      // Steal shortcut during STEAL_PHASE
      if (
        snap.activeQuiz?.phase === 'STEAL_PHASE' &&
        myTeamId !== snap.activeQuiz.triggerTeamId &&
        (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp')
      ) {
        e.preventDefault();
        client.send('quiz:steal', {});
        return;
      }

      if (snap.phase !== 'playing') return;

      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        e.preventDefault();
        localAimRef.current = null;
        if (!held.left) {
          held.left = true;
          syncInput(true);
        }
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        e.preventDefault();
        localAimRef.current = null;
        if (!held.right) {
          held.right = true;
          syncInput(true);
        }
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
        e.preventDefault();
        if (!held.fire) {
          held.fire = true;
          syncInput(true);
        }
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault();
        client.send('team:level', { delta: 1 });
      } else if (
        e.code === 'Digit1' ||
        e.code === 'Digit2' ||
        e.code === 'Digit3' ||
        e.code === 'Digit4' ||
        e.code === 'Digit5' ||
        e.code === 'Digit6'
      ) {
        const lvl = Number(e.code.replace('Digit', ''));
        client.send('team:level', { level: lvl });
      } else if (e.code === 'KeyQ') {
        client.send('team:attack', { toTeamId: getPriorityRival() });
      } else if (e.code === 'KeyE') {
        client.send('team:bomb', { toTeamId: getPriorityRival() });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        if (held.left) {
          held.left = false;
          syncInput(true);
        }
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        if (held.right) {
          held.right = false;
          syncInput(true);
        }
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
        if (held.fire) {
          held.fire = false;
          syncInput(true);
        }
      }
    };

    const onBlur = () => {
      held.left = false;
      held.right = false;
      held.fire = false;
      syncInput(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      client.sendTeamInput(0, false, true);
    };
  }, [client, myTeamId, sound]);

  // Mouse aiming & left-click shooting strictly locked to myTeamId
  const mouseFireHeldRef = useRef(false);

  const computeMouseAimOffset = (clientX: number, clientY: number): number | null => {
    const tid = myTeamIdRef.current;
    const snap = snapshotRef.current;
    if (tid === null || snap.phase !== 'playing') return null;
    const team = snap.teams[tid];
    if (!team) return null;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const arenaX = (clientX / w) * ARENA.WIDTH;
    const arenaY = (clientY / h) * ARENA.HEIGHT;
    const dx = arenaX - team.x;
    const dy = arenaY - team.y;
    const rawOffset =
      team.edge === 'top'
        ? Math.atan2(dx, Math.max(12, dy))
        : Math.atan2(dx, Math.max(12, -dy));
    const maxRad = (Math.max(20, Math.min(82, snap.config.sweepAngleDeg || 66)) * Math.PI) / 180;
    return Math.max(-maxRad, Math.min(maxRad, rawOffset));
  };

  useEffect(() => {
    if (myTeamId === null) return;
    const stopMouseFire = () => {
      if (mouseFireHeldRef.current) {
        mouseFireHeldRef.current = false;
        client.sendTeamInput(0, false, true);
      }
    };
    window.addEventListener('mouseup', stopMouseFire);
    window.addEventListener('blur', stopMouseFire);
    return () => {
      window.removeEventListener('mouseup', stopMouseFire);
      window.removeEventListener('blur', stopMouseFire);
      stopMouseFire();
    };
  }, [client, myTeamId]);

  useEffect(() => {
    if (snapshot.phase !== 'playing' && mouseFireHeldRef.current) {
      mouseFireHeldRef.current = false;
      client.sendTeamInput(0, false, true);
    }
  }, [client, snapshot.phase]);

  const activeTeamCount = snapshot.config.activeTeamCount ?? 4;
  const activeTeams = useMemo(
    () => snapshot.teams.slice(0, activeTeamCount),
    [snapshot.teams, activeTeamCount]
  );

  const ranksByTeam = useMemo(() => {
    const sorted = activeTeams.slice().sort((a, b) => b.balance - a.balance);
    const map: Record<number, number> = {};
    sorted.forEach((t, idx) => {
      map[t.id] = idx + 1;
    });
    return map;
  }, [activeTeams]);

  const formatClock = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const renderTeamStation = (team: TeamState) => {
    const pal = TEAM_PALETTES[team.id];
    const isOwn = myTeamId === team.id;
    const weapon = snapshot.config.weapons[team.weaponLevel];
    const nextMilestone =
      snapshot.config.milestones.find(
        (m) => m.enabled && !team.achievedMilestones.includes(m.value) && m.value > team.balance
      ) ||
      snapshot.config.milestones.find(
        (m) => m.enabled && !team.achievedMilestones.includes(m.value)
      );
    const pct = nextMilestone ? Math.min(100, Math.round((team.balance / nextMilestone.value) * 100)) : 100;
    const rank = ranksByTeam[team.id] || activeTeamCount;

    return (
      <div
        data-testid={`team-station-${team.id}`}
        className={`arcade-station-well rounded-xl px-2 sm:px-2.5 py-1 flex-1 min-w-0 max-w-[292px] transition ${
          isOwn ? 'ring-2 ring-yellow-300 shadow-[0_0_16px_rgba(253,224,71,0.45)]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-1 mb-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                background: team.connected ? '#4ade80' : '#64748b',
                boxShadow: team.connected ? '0 0 6px #4ade80' : 'none',
              }}
              title={team.connected ? 'Đang kết nối' : 'Chưa kết nối'}
            />
            <span
              className="font-black text-xs md:text-sm truncate"
              style={{ color: pal.secondary }}
            >
              {team.name}
            </span>
            {isOwn && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-400 text-slate-950 font-black shrink-0">
                BẠN
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-[11px] font-black text-amber-200 bg-black/40 px-1.5 py-0.5 rounded">
              #{rank}
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-200 whitespace-nowrap">
              💣 {team.bombs}/{snapshot.config.combat.maxBombs}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5 mb-1">
          <div className="led-box rounded-lg px-2 py-0.5 flex items-baseline gap-1.5 shrink-0">
            <span className="text-[10px] uppercase tracking-wide text-amber-300/80 font-bold whitespace-nowrap">
              Đạn/Điểm
            </span>
            <span
              data-testid={`team-balance-${team.id}`}
              className="led-digits text-base md:text-lg font-black whitespace-nowrap"
            >
              {team.balance}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isOwn && (
              <button
                type="button"
                data-testid={`btn-level-down-${team.id}`}
                onClick={() => client.send('team:level', { delta: -1 })}
                className="w-6 h-6 rounded bg-amber-900/90 border border-amber-400/70 text-amber-100 font-black text-xs cursor-pointer shrink-0"
              >
                -
              </button>
            )}
            <span
              data-testid={`team-level-${team.id}`}
              className="px-2 py-0.5 rounded bg-[#071820] border border-amber-500/60 text-amber-200 font-led text-xs font-black whitespace-nowrap"
            >
              LV{team.weaponLevel} ({weapon.cost})
            </span>
            {isOwn && (
              <button
                type="button"
                data-testid={`btn-level-up-${team.id}`}
                onClick={() => client.send('team:level', { delta: 1 })}
                className="w-6 h-6 rounded bg-amber-900/90 border border-amber-400/70 text-amber-100 font-black text-xs cursor-pointer shrink-0"
              >
                +
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-700">
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${pct}%`, background: pal.primary }}
            />
          </div>
          <span className="text-[10px] font-bold text-slate-300 shrink-0 font-led">
            {nextMilestone ? `Mốc ${nextMilestone.value}` : 'Max mốc'}
          </span>
          {team.superWeaponTimer > 0 && (
            <span className="text-[10px] font-black text-yellow-200 bg-amber-600/80 px-1 rounded">
              ⚡{Math.ceil(team.superWeaponTimer)}s
            </span>
          )}
          {team.powerOverdriveTimer > 0 && (
            <span className="text-[10px] font-black text-orange-100 bg-orange-600/90 px-1 rounded">
              🔥MAX {Math.ceil(team.powerOverdriveTimer)}s
            </span>
          )}
          {team.rapidFireTimer > 0 && (
            <span className="text-[10px] font-black text-cyan-100 bg-cyan-700/90 px-1 rounded">
              ⚡TỐC {Math.ceil(team.rapidFireTimer)}s
            </span>
          )}
          {team.quizPriorityBuff && (
            <span className="text-[10px] font-black text-fuchsia-100 bg-fuchsia-700/90 px-1 rounded">
              👑×2
            </span>
          )}
          {team.stunTimer > 0 && (
            <span className="text-[10px] font-black text-red-100 bg-red-700/90 px-1 rounded">
              CHOÁNG
            </span>
          )}
          {team.protectionTimer > 0 && (
            <span className="text-[10px] font-black text-sky-100 bg-sky-700/80 px-1 rounded">
              🛡️{Math.ceil(team.protectionTimer)}s
            </span>
          )}
        </div>
      </div>
    );
  };

  const myTeam = myTeamId !== null ? snapshot.teams[myTeamId] : null;
  const rivals = myTeam ? activeTeams.filter((t) => t.id !== myTeam.id) : [];

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden select-none ${
        myTeamId !== null && snapshot.phase === 'playing' ? 'cursor-crosshair' : ''
      }`}
      onMouseMove={(e) => {
        const tid = myTeamIdRef.current;
        if (tid === null || snapshotRef.current.phase !== 'playing') return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('[role="dialog"]')) return;
        const offset = computeMouseAimOffset(e.clientX, e.clientY);
        if (offset !== null) {
          localAimRef.current = { teamId: tid, angleOffset: offset, ts: performance.now() };
          client.sendTeamAim(offset);
        }
      }}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        const tid = myTeamIdRef.current;
        if (tid === null || snapshotRef.current.phase !== 'playing') return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, input, select, textarea, a, [role="dialog"], header, footer')) return;
        const offset = computeMouseAimOffset(e.clientX, e.clientY);
        if (offset !== null) {
          localAimRef.current = { teamId: tid, angleOffset: offset, ts: performance.now() };
        }
        mouseFireHeldRef.current = true;
        client.sendTeamInput(0, true, true, offset ?? undefined);
      }}
    >
      {/* 3-Layer Preserved Ocean + Cannon Canvases */}
      <canvas ref={bgCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-0" />
      <canvas ref={oceanCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[1]" />
      <canvas ref={cannonCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[2]" />

      {/* Top Metallic Gold Arcade Bezel (Team 0 Top-Left, Center HUD, Team 1 Top-Right) */}
      <header className="arcade-bezel-top fixed top-0 left-0 right-0 z-20 px-2 py-1.5 flex items-center justify-between gap-2">
        {renderTeamStation(snapshot.teams[0])}

        {/* Top Center Compact Cluster */}
        <div className="flex flex-col items-center gap-1 min-w-0">
          <div className="flex flex-wrap items-center justify-center gap-1.5 md:gap-2">
            <div className="led-box rounded-lg px-2.5 py-0.5 flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-sky-300">GIỜ</span>
              <span data-testid="hud-match-clock" className="led-digits text-sm md:text-base font-black">
                {formatClock(snapshot.matchTimeRemaining)}
              </span>
            </div>

            <div className="led-box rounded-lg px-2 py-0.5 flex items-center gap-1">
              <span className="text-[10px] font-bold text-amber-300">BOSS</span>
              <span className="font-led text-xs md:text-sm font-black text-yellow-200">
                {Math.max(0, Math.ceil(snapshot.bossTimer))}s
              </span>
            </div>

            <span className="px-2 py-0.5 rounded bg-slate-900/90 border border-amber-500/50 text-[11px] font-extrabold text-amber-200">
              {snapshot.roomId}
            </span>

            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="w-7 h-7 rounded-lg bg-slate-900/90 border border-amber-400/60 flex items-center justify-center text-amber-200 cursor-pointer"
              title="Hướng dẫn phím"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sound.muted = !sound.muted;
                setMuted(sound.muted);
              }}
              className="w-7 h-7 rounded-lg bg-slate-900/90 border border-amber-400/60 flex items-center justify-center text-amber-200 cursor-pointer"
              title="Bật/tắt âm thanh (M)"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <span className="hidden sm:inline px-2 py-0.5 rounded bg-slate-900/90 border border-cyan-500/50 text-[11px] font-bold text-cyan-200">
              {accountLabel || role.toUpperCase()}
            </span>

            <button
              data-testid="btn-player-logout"
              type="button"
              onClick={onLogout}
              className="px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-500 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer hover:border-rose-400"
              title="Đăng xuất"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Đăng xuất</span>
            </button>
          </div>
        </div>

        {renderTeamStation(snapshot.teams[1])}
      </header>

      {/* Bottom Metallic Gold Arcade Bezel (Team 2 Bottom-Left, Combat/Action Strip, Team 3 Bottom-Right) */}
      <footer className="arcade-bezel-bottom fixed bottom-0 left-0 right-0 z-20 px-2 py-1.5 flex items-center justify-between gap-2">
        {renderTeamStation(snapshot.teams[2])}

        {/* Center Own-Team Combat & Quick Controls OR Projector Notice */}
        <div className="flex flex-col items-center justify-center gap-1 px-1">
          {myTeam ? (
            <>
              <div className="flex flex-wrap items-center justify-center gap-1">
                {rivals.map((rv) => (
                  <button
                    key={`atk-${rv.id}`}
                    type="button"
                    data-testid={`btn-attack-${rv.id}`}
                    disabled={
                      snapshot.phase !== 'playing' ||
                      myTeam.attackCooldownTimer > 0 ||
                      myTeam.balance < snapshot.config.combat.attackCost
                    }
                    onClick={() => client.send('team:attack', { toTeamId: rv.id })}
                    className="px-2 py-1 rounded-lg border text-[11px] font-extrabold text-white bg-red-950/90 border-red-400/70 disabled:opacity-45 cursor-pointer flex items-center gap-1"
                    title={`Tấn công ${rv.name} (-${snapshot.config.combat.attackCost} đạn)`}
                  >
                    <Zap className="w-3 h-3 text-amber-300" />
                    <span>{rv.name.replace('Đội ', '')}</span>
                  </button>
                ))}
                {myTeam.bombs > 0 &&
                  rivals.map((rv) => (
                    <button
                      key={`bomb-${rv.id}`}
                      type="button"
                      data-testid={`btn-bomb-${rv.id}`}
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() => client.send('team:bomb', { toTeamId: rv.id })}
                      className="px-2 py-1 rounded-lg border text-[11px] font-extrabold text-amber-100 bg-amber-900/90 border-amber-300 disabled:opacity-45 cursor-pointer"
                    >
                      💣→{rv.name.replace('Đội ', '')}
                    </button>
                  ))}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-amber-100 font-bold">
                <button
                  type="button"
                  onPointerDown={() => client.sendTeamInput(-1, false, true)}
                  onPointerUp={() => client.sendTeamInput(0, false, true)}
                  onPointerCancel={() => client.sendTeamInput(0, false, true)}
                  onPointerLeave={() => client.sendTeamInput(0, false, true)}
                  className="px-2.5 py-1 rounded bg-black/50 border border-amber-400/40 cursor-pointer touch-none"
                >
                  ◀ A
                </button>
                <button
                  type="button"
                  data-testid="btn-fire-own"
                  onClick={() => client.send('team:shoot', {})}
                  className="btn-gold-arcade px-3 py-1 rounded text-[11px] cursor-pointer"
                >
                  BẮN (W/Space)
                </button>
                <button
                  type="button"
                  onPointerDown={() => client.sendTeamInput(1, false, true)}
                  onPointerUp={() => client.sendTeamInput(0, false, true)}
                  onPointerCancel={() => client.sendTeamInput(0, false, true)}
                  onPointerLeave={() => client.sendTeamInput(0, false, true)}
                  className="px-2.5 py-1 rounded bg-black/50 border border-amber-400/40 cursor-pointer touch-none"
                >
                  D ▶
                </button>
                <span className="hidden lg:inline text-amber-200/90">
                  {myTeam.attackCooldownTimer > 0
                    ? `CD: ${Math.ceil(myTeam.attackCooldownTimer)}s`
                    : `Công (-${snapshot.config.combat.attackCost}) [Q] · Bom [E]`}
                </span>
              </div>
            </>
          ) : (
            <div className="text-center px-3 py-1 rounded-xl bg-black/45 border border-amber-400/50">
              <div className="text-xs font-black text-amber-200">
                CHẾ ĐỘ MÀN HÌNH TRÌNH CHIẾU ({role.toUpperCase()})
              </div>
              <div className="text-[11px] text-sky-200">
                {activeTeamCount} đội điều khiển pháo riêng trên thiết bị của từng đội
              </div>
            </div>
          )}
        </div>

        {activeTeamCount === 4 ? (
          renderTeamStation(snapshot.teams[3])
        ) : (
          <div
            data-testid="three-team-standings"
            className="arcade-station-well rounded-xl px-2.5 py-1 flex-1 min-w-0 max-w-[292px]"
          >
            <div className="flex items-center justify-between text-[10px] font-black text-amber-200 mb-1">
              <span>BẢNG XẾP HẠNG TRỰC TIẾP</span>
              <span className="text-cyan-300">3 ĐỘI</span>
            </div>
            <div className="space-y-0.5">
              {activeTeams
                .slice()
                .sort((a, b) => b.balance - a.balance)
                .map((tm, idx) => (
                  <div
                    key={tm.id}
                    className="flex items-center justify-between text-[11px] px-1.5 py-0.5 rounded bg-black/35"
                  >
                    <span className="font-bold truncate" style={{ color: TEAM_PALETTES[tm.id].secondary }}>
                      #{idx + 1} {tm.name}
                    </span>
                    <span className="font-led font-black text-amber-200 shrink-0">{tm.balance} đ</span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </footer>

      {/* Boss / Mythical HUD Health Bar + Banners */}
      <div className="fixed top-[106px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
        {(() => {
          const activeBoss = snapshot.fishes.find((f) => !f.dead && (f.isBoss || f.isMythical));
          if (!activeBoss) return null;
          const pct = Math.max(0, Math.min(100, Math.round((activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)));
          const stateBadge =
            activeBoss.aiState === 'defending'
              ? 'GIÁP PHÒNG THỦ'
              : activeBoss.aiState === 'vulnerable'
                ? 'ĐIỂM YẾU ×1.6!'
                : activeBoss.aiState === 'evading'
                  ? 'ĐANG NÉ!'
                  : null;
          return (
            <div
              data-testid="boss-hud-bar"
              className="px-4 py-1.5 rounded-2xl bg-[#041822]/90 border-2 border-amber-400/80 shadow-xl min-w-[290px] sm:min-w-[380px]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-black mb-1">
                <span className={activeBoss.isMythical ? 'text-fuchsia-200' : 'text-amber-200'}>
                  {activeBoss.name}
                </span>
                <div className="flex items-center gap-1.5">
                  {stateBadge && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        activeBoss.aiState === 'vulnerable'
                          ? 'bg-red-700 text-yellow-200'
                          : 'bg-sky-800 text-sky-100'
                      }`}
                    >
                      {stateBadge}
                    </span>
                  )}
                  <span className="font-led text-yellow-300">
                    {activeBoss.hp}/{activeBoss.maxHp}
                  </span>
                </div>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-700">
                <div
                  className={`h-full transition-all duration-150 ${
                    activeBoss.aiState === 'vulnerable'
                      ? 'bg-gradient-to-r from-red-500 to-amber-400'
                      : activeBoss.isMythical
                        ? 'bg-gradient-to-r from-cyan-400 to-fuchsia-400'
                        : 'bg-gradient-to-r from-amber-500 to-yellow-300'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })()}

        {snapshot.bossWarningTimer > 0 && (
          <div
            data-testid="boss-warning-banner"
            className="px-6 py-2 rounded-full bg-red-950/95 border-2 border-yellow-300 text-yellow-200 font-black text-sm md:text-base shadow-xl animate-pulse"
          >
            {snapshot.bossBannerText || 'CẢNH BÁO: BOSS ĐẠI DƯƠNG ĐANG TIẾN VÀO ĐẠI DƯƠNG!'}
          </div>
        )}

        {snapshot.fishStorm.active && (
          <div
            data-testid="banner-fish-storm"
            className="px-6 py-2 rounded-full bg-cyan-950/95 border-2 border-cyan-300 text-cyan-100 font-black text-sm md:text-base shadow-xl"
          >
            FISH STORM INCOMING! — Đàn cá khổng lồ ({Math.max(1, Math.ceil(snapshot.fishStorm.remainingSec))}s)
          </div>
        )}

        {snapshot.fishEvents?.circleSwarm?.active && (
          <div className="px-5 py-1.5 rounded-full bg-sky-950/95 border-2 border-sky-300 text-sky-100 font-black text-xs md:text-sm shadow-xl">
            🌀 SỰ KIỆN CÁ VÒNG TRÒN ({Math.max(1, Math.ceil(snapshot.fishEvents.circleSwarm.remainingSec))}s)
          </div>
        )}

        {snapshot.fishEvents?.bossWave?.active && (
          <div className="px-5 py-1.5 rounded-full bg-purple-950/95 border-2 border-purple-300 text-purple-100 font-black text-xs md:text-sm shadow-xl">
            🌊 LÀN SÓNG BOSS ({Math.max(1, Math.ceil(snapshot.fishEvents.bossWave.remainingSec))}s)
          </div>
        )}

        {snapshot.fishEvents?.toxicEvent?.active && (
          <div className="px-5 py-1.5 rounded-full bg-lime-950/95 border-2 border-lime-400 text-lime-200 font-black text-xs md:text-sm shadow-xl">
            ☠️ CẢNH BÁO CÁ ĐỘC — TRÁNH BẮN TRÚNG ({Math.max(1, Math.ceil(snapshot.fishEvents.toxicEvent.remainingSec))}s)
          </div>
        )}

        {snapshot.phase === 'paused' && (
          <div className="px-6 py-2 rounded-full bg-amber-950/95 border-2 border-amber-300 text-amber-100 font-black text-sm md:text-base shadow-xl">
            TRẬN ĐẤU ĐANG TẠM DỪNG BỞI QUẢN TRÒ
          </div>
        )}

        {snapshot.phase === 'lobby' && (
          <div
            data-testid="banner-waiting-admin"
            className="modal-ocean-card px-6 py-3 rounded-2xl text-center pointer-events-auto"
          >
            <div className="text-base font-black text-amber-200 mb-1">
              Đã vào phòng {snapshot.roomId} — Đang chờ Quản trò bắt đầu!
            </div>
            <div className="text-xs text-sky-200 flex items-center justify-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>
                {myTeam
                  ? `Bạn đang điều khiển ${myTeam.name} (${myTeam.balance} đạn khởi đầu)`
                  : `Màn hình trình chiếu (${activeTeamCount} đội) đã sẵn sàng`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Transient Notification Toast */}
      {toast && (
        <div className="fixed bottom-[106px] left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-red-950/95 border border-red-400 text-red-100 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      {/* Optional [?] 10s Keybind Popover */}
      {showHelp && (
        <div className="fixed top-[106px] right-4 z-30 modal-ocean-card rounded-2xl p-4 w-80 text-xs space-y-2">
          <div className="font-black text-amber-200 text-sm">Điều khiển đội của bạn</div>
          <div className="flex justify-between gap-2">
            <span>Ngắm & Bắn chuột:</span>
            <span className="text-cyan-200 font-bold">Di chuột + Chuột trái</span>
          </div>
          <div className="flex justify-between">
            <span>Xoay nòng phím:</span>
            <span><span className="kbd-chip">A</span> / <span className="kbd-chip">D</span> hoặc <span className="kbd-chip">◀</span> <span className="kbd-chip">▶</span></span>
          </div>
          <div className="flex justify-between">
            <span>Bắn đạn / Cướp Quiz:</span>
            <span><span className="kbd-chip">W</span> / <span className="kbd-chip">▲</span> / <span className="kbd-chip">Space</span></span>
          </div>
          <div className="flex justify-between">
            <span>Đổi súng (LV1–LV6):</span>
            <span><span className="kbd-chip">S</span> / <span className="kbd-chip">1</span>–<span className="kbd-chip">6</span></span>
          </div>
          <div className="flex justify-between">
            <span>Công kích / Phóng Bom:</span>
            <span><span className="kbd-chip">Q</span> / <span className="kbd-chip">E</span></span>
          </div>
          <div className="flex justify-between">
            <span>Tắt/bật âm thanh:</span>
            <span className="kbd-chip">M</span>
          </div>
        </div>
      )}
    </div>
  );
};
