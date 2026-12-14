import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  LogOut,
  Maximize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Skull,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { AdminManager, WEAPON_LEVELS } from '../../engine/AdminManager.ts';
import type { FishResetMode } from '../../engine/FishManager.ts';
import type {
  FishTier,
  GameConfig,
  QuestionDifficulty,
  QuestionType,
  QuizQuestion,
  QuizWrongPenaltyMode,
  RoomSnapshot,
  TeamId,
  TeamState,
} from '../../engine/types.ts';
import { ARENA, TEAM_PALETTES } from '../../engine/types.ts';
import { SoundFX } from '../audio/SoundFX.ts';
import { getApiHeaders, getApiUrl } from '../net/apiConfig.ts';
import type { GameClient } from '../net/GameClient.ts';
import { CannonRenderer } from '../render/CannonRenderer.ts';
import { OceanRenderer } from '../render/OceanRenderer.ts';
import { AccountManagerTab } from './AccountManagerTab.tsx';
import { CreatureManagerTab } from './CreatureManagerTab.tsx';

interface AdminDashboardProps {
  client: GameClient;
  snapshot: RoomSnapshot;
  questionBank: QuizQuestion[];
  sound: SoundFX;
  accountLabel?: string;
  onLogout: () => void;
}

type AdminTab = 'monitor' | 'quiz' | 'params' | 'creatures' | 'logs' | 'accounts';

interface TeamMonitorTileProps {
  team: TeamState;
  snapshot: RoomSnapshot;
  onZoom: (teamId: TeamId) => void;
  onAdjustBalance: (teamId: TeamId, newBalance: number) => void;
  onAdjustBombs: (teamId: TeamId, bombs: number) => void;
}

const TeamMonitorTile: React.FC<TeamMonitorTileProps> = ({
  team,
  snapshot,
  onZoom,
  onAdjustBalance,
  onAdjustBombs,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const pal = TEAM_PALETTES[team.id];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ocean = new OceanRenderer();
    const cannon = new CannonRenderer();
    const bgCanvas = document.createElement('canvas');
    const sceneCanvas = document.createElement('canvas');
    const cannonCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    sceneCanvas.width = canvas.width;
    sceneCanvas.height = canvas.height;
    cannonCanvas.width = canvas.width;
    cannonCanvas.height = canvas.height;
    ocean.renderStaticBackdrop(bgCanvas, canvas.width, canvas.height);

    const sCtx = sceneCanvas.getContext('2d');
    const cCtx = cannonCanvas.getContext('2d');
    const ctx = canvas.getContext('2d');

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let elapsed = 0;

    const renderFrame = (now: number) => {
      raf = requestAnimationFrame(renderFrame);
      if (now - lastDraw < 100) return;
      lastDraw = now;

      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const snap = snapshotRef.current;
      ocean.stepEffects(dt, elapsed, snap.fishStorm.active, false);

      if (ctx && sCtx && cCtx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bgCanvas, 0, 0);

        const sx = canvas.width / ARENA.WIDTH;
        const sy = canvas.height / ARENA.HEIGHT;

        ocean.renderScene(
          sCtx,
          canvas.width,
          canvas.height,
          elapsed,
          snap.fishes,
          snap.bullets,
          snap.bombsInFlight,
          snap.fishStorm.active,
          snap.inkClouds || []
        );
        ctx.drawImage(sceneCanvas, 0, 0);

        cannon.renderCannons(
          cCtx,
          canvas.width,
          canvas.height,
          snap.teams,
          elapsed,
          team.id,
          snap.config.activeTeamCount ?? 4
        );
        ctx.drawImage(cannonCanvas, 0, 0);

        ctx.save();
        ctx.strokeStyle = pal.primary;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(team.x * sx - 26, team.y * sy - 18, 52, 36);
        ctx.restore();
      }
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [pal.primary, team.id, team.x, team.y]);

  const deg = Math.round((team.angleOffset * 180) / Math.PI);
  const quizStatus =
    snapshot.activeQuiz?.activeTeamId === team.id
      ? 'Đang trả lời Quiz'
      : snapshot.activeQuiz?.phase === 'STEAL_PHASE' && snapshot.activeQuiz.triggerTeamId !== team.id
        ? 'Có thể cướp quyền'
        : '—';

  return (
    <div
      data-testid={`monitor-tile-${team.id}`}
      className="arcade-station-well rounded-2xl p-2.5 flex flex-col gap-2 relative overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{
              background: team.connected ? '#4ade80' : '#ef4444',
              boxShadow: team.connected ? '0 0 8px #4ade80' : 'none',
            }}
          />
          <span className="font-black text-sm truncate" style={{ color: pal.secondary }}>
            {team.name}
          </span>
          <span
            data-testid={`monitor-status-${team.id}`}
            className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
              team.connected ? 'bg-emerald-900/90 text-emerald-200' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {team.connected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>

        <button
          type="button"
          data-testid={`btn-zoom-team-${team.id}`}
          onClick={() => onZoom(team.id)}
          className="px-2 py-1 rounded-lg bg-slate-900 border border-amber-400/60 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Phóng to</span>
        </button>
      </div>

      <div className="relative rounded-xl overflow-hidden border border-amber-500/40 bg-[#042731]">
        <canvas ref={canvasRef} width={384} height={216} className="w-full aspect-video block" />
        {!team.connected && (
          <div className="absolute inset-0 bg-slate-950/35 pointer-events-none flex items-end justify-end p-2">
            <span className="px-2 py-0.5 rounded bg-slate-900/90 text-[10px] font-bold text-slate-300">
              Chờ thiết bị đội kết nối
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
        <div className="led-box rounded-lg px-2 py-1">
          <div className="text-slate-400 text-[10px]">Balance</div>
          <div data-testid={`monitor-balance-${team.id}`} className="led-digits font-black text-sm">
            {team.balance}
          </div>
        </div>
        <div className="bg-slate-900/80 border border-slate-700 rounded-lg px-2 py-1">
          <div className="text-slate-400 text-[10px]">Súng / Góc</div>
          <div className="font-led font-bold text-amber-200">
            LV{team.weaponLevel} · {deg}°
          </div>
        </div>
        <div className="bg-slate-900/80 border border-slate-700 rounded-lg px-2 py-1">
          <div className="text-slate-400 text-[10px]">Bom / Quiz</div>
          <div className="font-bold text-sky-200 truncate">
            💣{team.bombs} · {quizStatus}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onAdjustBalance(team.id, Math.max(0, team.balance - 50))}
            className="px-2 py-0.5 rounded bg-red-950 border border-red-400/50 text-red-100 font-bold cursor-pointer"
          >
            -50
          </button>
          <button
            type="button"
            onClick={() => onAdjustBalance(team.id, team.balance + 50)}
            className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-400/50 text-emerald-100 font-bold cursor-pointer"
          >
            +50
          </button>
          <button
            type="button"
            onClick={() => onAdjustBombs(team.id, team.bombs + 1)}
            className="px-2 py-0.5 rounded bg-amber-950 border border-amber-400/50 text-amber-100 font-bold cursor-pointer"
          >
            +1 Bom
          </button>
        </div>
        <div className="flex items-center gap-1">
          {team.stunTimer > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-red-700 text-white font-black">
              CHOÁNG {Math.ceil(team.stunTimer)}s
            </span>
          )}
          {team.superWeaponTimer > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-600 text-white font-black">
              SUPER {Math.ceil(team.superWeaponTimer)}s
            </span>
          )}
          {team.protectionTimer > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-sky-700 text-white font-black">
              KHIÊN
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  client,
  snapshot,
  questionBank,
  sound,
  accountLabel,
  onLogout,
}) => {
  const activeTeamCount = snapshot.config.activeTeamCount ?? 4;
  const activeTeams = useMemo(
    () => snapshot.teams.slice(0, activeTeamCount),
    [snapshot.teams, activeTeamCount]
  );
  const [tab, setTab] = useState<AdminTab>('monitor');
  const [muted, setMuted] = useState(sound.muted);
  const [toast, setToast] = useState<string | null>(null);
  const [zoomTeamId, setZoomTeamId] = useState<TeamId | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  // Confirmation modal for Fish Reset
  const [confirmResetMode, setConfirmResetMode] = useState<FishResetMode | null>(null);

  // Quiz Present controls
  const [presentQId, setPresentQId] = useState<string>('');
  const [presentTeamId, setPresentTeamId] = useState<TeamId>(0);
  const [transferTeamId, setTransferTeamId] = useState<TeamId>(0);

  // Question Bank filters & editor
  const [qSearch, setQSearch] = useState('');
  const [qTopicFilter, setQTopicFilter] = useState('all');
  const [qDiffFilter, setQDiffFilter] = useState('all');
  const [qStatusFilter, setQStatusFilter] = useState('all');
  const [editingQuestion, setEditingQuestion] = useState<Partial<QuizQuestion> | null>(null);
  const [editingOriginalId, setEditingOriginalId] = useState<string | undefined>(undefined);
  const [previewQuestion, setPreviewQuestion] = useState<QuizQuestion | null>(null);
  const [importModalMode, setImportModalMode] = useState<'json' | 'csv' | null>(null);
  const [importText, setImportText] = useState('');

  // Editable local config copy synced with snapshot.config
  const [draftConfig, setDraftConfig] = useState<GameConfig>(() =>
    JSON.parse(JSON.stringify(snapshot.config))
  );
  useEffect(() => {
    setDraftConfig(JSON.parse(JSON.stringify(snapshot.config)));
  }, [snapshot.config]);

  // Event log filter & Match duration draft
  const [logFilter, setLogFilter] = useState<string>('all');
  const [customMinutes, setCustomMinutes] = useState<number>(() =>
    Math.floor(snapshot.config.matchDurationSec / 60)
  );
  const [customSeconds, setCustomSeconds] = useState<number>(() =>
    snapshot.config.matchDurationSec % 60
  );
  useEffect(() => {
    setCustomMinutes(Math.floor(snapshot.config.matchDurationSec / 60));
    setCustomSeconds(snapshot.config.matchDurationSec % 60);
  }, [snapshot.config.matchDurationSec]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    return client.onMessage((type, payload) => {
      if (type === 'action:rejected') {
        setToast(payload.message || 'Thao tác bị từ chối.');
      } else if (type === 'questions:updated' && payload.importSummary) {
        const { added, errors } = payload.importSummary;
        setToast(`Import xong: +${added} câu (${errors?.length || 0} lỗi).`);
      } else if (type === 'config:updated') {
        setToast('Đã lưu & đồng bộ cấu hình phòng!');
      } else if (type === 'match:time_adjusted') {
        setToast('Đã điều chỉnh thời gian thi đấu!');
      }
    });
  }, [client]);

  // Zoom Modal live renderer
  useEffect(() => {
    if (zoomTeamId === null || !zoomCanvasRef.current) return;
    const canvas = zoomCanvasRef.current;
    const ocean = new OceanRenderer();
    const cannon = new CannonRenderer();
    const bgCanvas = document.createElement('canvas');
    const sceneC = document.createElement('canvas');
    const cannonC = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    sceneC.width = canvas.width;
    sceneC.height = canvas.height;
    cannonC.width = canvas.width;
    cannonC.height = canvas.height;
    ocean.renderStaticBackdrop(bgCanvas, canvas.width, canvas.height);
    const sCtx = sceneC.getContext('2d');
    const cCtx = cannonC.getContext('2d');
    const ctx = canvas.getContext('2d');

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let elapsed = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - lastDraw < 65) return;
      lastDraw = now;
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const snap = snapshotRef.current;
      ocean.stepEffects(dt, elapsed, snap.fishStorm.active, false);
      if (ctx && sCtx && cCtx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bgCanvas, 0, 0);
        ocean.renderScene(
          sCtx,
          canvas.width,
          canvas.height,
          elapsed,
          snap.fishes,
          snap.bullets,
          snap.bombsInFlight,
          snap.fishStorm.active,
          snap.inkClouds || [],
          snap.fishEvents
        );
        ctx.drawImage(sceneC, 0, 0);
        cannon.renderCannons(
          cCtx,
          canvas.width,
          canvas.height,
          snap.teams,
          elapsed,
          zoomTeamId,
          snap.config.activeTeamCount ?? 4
        );
        ctx.drawImage(cannonC, 0, 0);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [zoomTeamId]);

  const formatClock = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  const topics = useMemo(() => {
    const set = new Set<string>();
    questionBank.forEach((q) => set.add(q.topic || 'Chung'));
    return Array.from(set);
  }, [questionBank]);

  const filteredQuestions = useMemo(() => {
    return questionBank.filter((q) => {
      if (qTopicFilter !== 'all' && q.topic !== qTopicFilter) return false;
      if (qDiffFilter !== 'all' && q.difficulty !== qDiffFilter) return false;
      if (qStatusFilter !== 'all' && q.status !== qStatusFilter) return false;
      if (qSearch.trim()) {
        const needle = qSearch.trim().toLowerCase();
        const hay = `${q.id} ${q.prompt} ${q.topic}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [questionBank, qTopicFilter, qDiffFilter, qStatusFilter, qSearch]);

  const saveConfigPatch = (patch: Partial<GameConfig>) => {
    client.send('admin:update_config', { config: patch });
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuestion) return;
    client.send('admin:question_save', {
      editingId: editingOriginalId,
      question: editingQuestion,
    });
    setEditingQuestion(null);
    setEditingOriginalId(undefined);
  };

  const handleImportSubmit = () => {
    if (!importText.trim() || !importModalMode) return;
    if (importModalMode === 'json') {
      try {
        const parsed = JSON.parse(importText);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        client.send('admin:question_import', { questions: list });
        setImportModalMode(null);
        setImportText('');
      } catch {
        setToast('JSON không hợp lệ — vui lòng kiểm tra cú pháp.');
      }
    } else {
      const parser = new AdminManager();
      const list = parser.parseCsvQuestions(importText);
      if (list.length === 0) {
        setToast('Không đọc được dòng CSV nào hợp lệ.');
        return;
      }
      client.send('admin:question_import', { questions: list });
      setImportModalMode(null);
      setImportText('');
    }
  };

  const exportQuestions = (format: 'json' | 'csv') => {
    let content = '';
    let mime = 'application/json';
    let filename = `question-bank-${snapshot.roomId}.json`;
    if (format === 'json') {
      content = JSON.stringify(questionBank, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8';
      filename = `question-bank-${snapshot.roomId}.csv`;
      const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
      const header = 'id,type,prompt,optA,optB,optC,optD,correctIndex,shortAnswer,topic,difficulty,timeLimitSec,explanation';
      const rows = questionBank.map((q) =>
        [
          esc(q.id),
          esc(q.type),
          esc(q.prompt),
          esc(q.options[0]),
          esc(q.options[1]),
          esc(q.options[2]),
          esc(q.options[3]),
          q.correctIndex,
          esc(q.shortAnswer || ''),
          esc(q.topic),
          esc(q.difficulty),
          q.timeLimitSec,
          esc(q.explanation || ''),
        ].join(',')
      );
      content = [header, ...rows].join('\n');
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetDefaultConfig = async () => {
    try {
      const res = await fetch(getApiUrl('/api/config/reset'), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ roomId: snapshot.roomId }),
      });
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        setDraftConfig(data.config);
        client.send('admin:update_config', { config: data.config });
        setToast('Đã khôi phục cấu hình mặc định!');
      } else {
        setToast('Không thể khôi phục cấu hình mặc định.');
      }
    } catch {
      setToast('Lỗi kết nối khi khôi phục cấu hình mặc định.');
    }
  };

  const phaseLabels: Record<string, string> = {
    lobby: 'CHỜ BẮT ĐẦU',
    playing: 'ĐANG THI ĐẤU',
    paused: 'TẠM DỪNG',
    quiz: 'ĐANG KHẢO BÀI',
    gameover: 'ĐÃ KẾT THÚC',
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#042731] via-[#073642] to-[#041d24] text-slate-100 flex flex-col">
      {/* Top Metallic Gold Admin Header */}
      <header className="arcade-bezel-top px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-black text-base md:text-lg text-[#fff8db] tracking-wide">
            ADMIN CONTROL — PHÒNG {snapshot.roomId}
          </div>
          <span
            data-testid="admin-phase-badge"
            className="px-2.5 py-0.5 rounded-lg bg-[#051820] border border-amber-400/70 text-xs font-black text-amber-200"
          >
            {phaseLabels[snapshot.phase] || snapshot.phase.toUpperCase()}
          </span>
          <div className="led-box rounded-lg px-2.5 py-0.5 flex items-center gap-1.5">
            <span className="text-[10px] text-sky-300 font-bold">GIỜ</span>
            <span className="led-digits text-sm font-black">
              {formatClock(snapshot.matchTimeRemaining)}
            </span>
          </div>
          <div className="led-box rounded-lg px-2.5 py-0.5 flex items-center gap-1.5">
            <span className="text-[10px] text-amber-300 font-bold">BOSS</span>
            <span className="font-led text-xs font-black text-yellow-200">
              {Math.max(0, Math.ceil(snapshot.bossTimer))}s
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-slate-900/90 border border-cyan-500/50 text-xs font-bold text-cyan-200">
            Cá trên sân: {snapshot.fishes.length}
          </span>
          {snapshot.fishStorm.active && (
            <span className="px-2 py-0.5 rounded bg-cyan-600 text-white text-xs font-black animate-pulse">
              BÃO CÁ ({Math.ceil(snapshot.fishStorm.remainingSec)}s)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-admin-start"
            data-testid="btn-admin-start"
            type="button"
            onClick={() => client.send('admin:match_start', {})}
            className="btn-gold-arcade px-3.5 py-1.5 rounded-xl text-xs md:text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{snapshot.phase === 'lobby' || snapshot.phase === 'gameover' ? 'Bắt đầu trận' : 'Đấu lại mới'}</span>
          </button>

          {snapshot.phase === 'playing' && (
            <button
              data-testid="btn-admin-pause"
              type="button"
              onClick={() => client.send('admin:match_pause', {})}
              className="px-3 py-1.5 rounded-xl bg-amber-800 border border-amber-300 text-amber-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
          )}
          {snapshot.phase === 'paused' && (
            <button
              data-testid="btn-admin-resume"
              type="button"
              onClick={() => client.send('admin:match_resume', {})}
              className="px-3 py-1.5 rounded-xl bg-emerald-700 border border-emerald-300 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Tiếp tục</span>
            </button>
          )}

          <button
            data-testid="btn-admin-boss"
            type="button"
            disabled={snapshot.phase !== 'playing'}
            onClick={() => client.send('admin:spawn_boss', {})}
            className="px-3 py-1.5 rounded-xl bg-purple-900 border border-purple-300 text-purple-100 text-xs font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Skull className="w-4 h-4" />
            <span>Gọi Boss</span>
          </button>

          <button
            data-testid="btn-admin-end"
            type="button"
            disabled={snapshot.phase === 'lobby' || snapshot.phase === 'gameover'}
            onClick={() => client.send('admin:match_end', {})}
            className="px-3 py-1.5 rounded-xl bg-red-800 border border-red-300 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Kết thúc</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.muted = !sound.muted;
              setMuted(sound.muted);
            }}
            className="w-8 h-8 rounded-xl bg-slate-900 border border-amber-400/60 flex items-center justify-center text-amber-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <span className="px-2.5 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/60 text-xs font-bold text-amber-200 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
            <span>{accountLabel || 'ADMIN'}</span>
          </span>

          <button
            data-testid="btn-admin-logout"
            type="button"
            onClick={onLogout}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-500 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer hover:border-rose-400"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="px-4 pt-3 flex flex-wrap gap-2 border-b border-amber-500/30 bg-[#05232c]">
        {[
          { id: 'monitor', label: `1. Giám sát ${activeTeamCount} Đội & Event` },
          { id: 'quiz', label: `2. Quiz Control & Ngân hàng (${questionBank.length})` },
          { id: 'params', label: '3. Thông số Đội, Vũ khí, Cá & Mốc' },
          { id: 'creatures', label: `4. Sinh vật & AI (${snapshot.config.creatures?.length || 16})` },
          { id: 'logs', label: `5. Nhật ký trận (${snapshot.eventLog.length})` },
          { id: 'accounts', label: '6. Tài khoản & Thiết bị' },
        ].map((item) => (
          <button
            key={item.id}
            data-testid={`admin-tab-${item.id}`}
            type="button"
            onClick={() => setTab(item.id as AdminTab)}
            className={`px-4 py-2 rounded-t-xl text-xs md:text-sm font-extrabold border-t-2 border-x-2 transition cursor-pointer ${
              tab === item.id
                ? 'bg-[#0a3642] border-amber-400 text-amber-200'
                : 'bg-[#041a21] border-transparent text-slate-300 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-amber-950 border-2 border-amber-400 text-amber-100 text-xs font-extrabold shadow-xl">
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-4">
        {/* TAB 1: LIVE 2x2 TEAM MONITORING + EVENT CONTROL */}
        {tab === 'monitor' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left 8 cols: 2x2 LIVE TEAM MONITORING */}
            <section className="xl:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-amber-200 tracking-wide">
                  LIVE TEAM MONITORING — GIÁM SÁT {activeTeamCount} ĐỘI THỜI GIAN THỰC
                </h2>
                <div className="flex items-center gap-2 text-xs text-sky-200">
                  <span>Tốc độ game:</span>
                  {[0.75, 1, 1.25, 1.5].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => saveConfigPatch({ gameSpeed: spd })}
                      className={`px-2 py-0.5 rounded border font-bold cursor-pointer ${
                        snapshot.config.gameSpeed === spd
                          ? 'bg-amber-500 text-slate-950 border-amber-200'
                          : 'bg-slate-900 text-slate-200 border-slate-600'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeTeams.map((t) => (
                  <TeamMonitorTile
                    key={t.id}
                    team={t}
                    snapshot={snapshot}
                    onZoom={(tid) => setZoomTeamId(tid)}
                    onAdjustBalance={(tid, bal) =>
                      client.send('admin:set_team_balance', { teamId: tid, balance: bal })
                    }
                    onAdjustBombs={(tid, bm) =>
                      client.send('admin:set_team_bombs', { teamId: tid, bombs: bm })
                    }
                  />
                ))}
              </div>
            </section>

            {/* Right 4 cols: MATCH TIMER LIMIT + EVENT CONTROL + MILESTONE QUEUE */}
            <aside className="xl:col-span-4 space-y-4">
              {/* MATCH DURATION LIMIT & LIVE TIMER CONTROL */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-black text-amber-200 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-amber-300" />
                    <span>GIỚI HẠN THỜI GIAN THI ĐẤU</span>
                  </h2>
                  <span className="led-box rounded-lg px-2.5 py-0.5 led-digits text-sm font-black">
                    {formatClock(snapshot.matchTimeRemaining)}
                  </span>
                </div>

                <div className="text-[11px] text-sky-200 flex flex-wrap items-center justify-between gap-1">
                  <span>
                    Thời lượng mặc định mỗi trận:{' '}
                    <strong className="text-amber-200 font-led">
                      {formatClock(snapshot.config.matchDurationSec)} ({snapshot.config.matchDurationSec}s)
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[1, 2, 3, 5, 10, 15, 20].map((mins) => {
                    const sec = mins * 60;
                    const active = snapshot.config.matchDurationSec === sec;
                    return (
                      <button
                        key={mins}
                        type="button"
                        data-testid={`btn-duration-preset-${mins}m`}
                        onClick={() => client.send('admin:set_match_time', { durationSec: sec })}
                        className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-200'
                            : 'bg-slate-900 text-slate-200 border-slate-600 hover:border-amber-400'
                        }`}
                      >
                        {mins} phút
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const totalSec = Math.max(
                      10,
                      Math.min(7200, Math.round(customMinutes * 60 + customSeconds))
                    );
                    client.send('admin:set_match_time', { durationSec: totalSec });
                  }}
                  className="flex flex-wrap items-end gap-2 text-xs"
                >
                  <label className="w-20">
                    <span className="text-slate-300 block text-[11px]">Phút</span>
                    <input
                      data-testid="input-duration-minutes"
                      type="number"
                      min={0}
                      max={120}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(Math.max(0, Math.min(120, Number(e.target.value) || 0)))}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-amber-200 font-led"
                    />
                  </label>
                  <label className="w-20">
                    <span className="text-slate-300 block text-[11px]">Giây</span>
                    <input
                      data-testid="input-duration-seconds"
                      type="number"
                      min={0}
                      max={59}
                      value={customSeconds}
                      onChange={(e) => setCustomSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-amber-200 font-led"
                    />
                  </label>
                  <button
                    data-testid="btn-apply-duration"
                    type="submit"
                    className="btn-gold-arcade px-3 py-1.5 rounded-xl text-xs cursor-pointer flex-1 min-w-[120px]"
                  >
                    Áp dụng giới hạn
                  </button>
                </form>

                {snapshot.phase !== 'lobby' && snapshot.phase !== 'gameover' && (
                  <div className="pt-2 border-t border-amber-500/25 space-y-1.5">
                    <div className="text-[11px] font-bold text-cyan-200">
                      Chỉnh nhanh đồng hồ đang chạy:
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {[
                        { label: '-30s', delta: -30 },
                        { label: '+30s', delta: 30 },
                        { label: '+1 phút', delta: 60 },
                        { label: '+5 phút', delta: 300 },
                      ].map((adj) => (
                        <button
                          key={adj.label}
                          type="button"
                          onClick={() => client.send('admin:set_match_time', { deltaSec: adj.delta })}
                          className="px-2.5 py-1 rounded-lg bg-[#051a22] border border-cyan-500/50 text-cyan-100 font-bold cursor-pointer hover:border-amber-300"
                        >
                          {adj.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* EVENT CONTROL: FISH STORM & FISH RESET */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black text-cyan-200 flex items-center gap-2">
                    <Waves className="w-5 h-5 text-cyan-300" />
                    <span>EVENT CONTROL</span>
                  </h2>
                  <span className="text-xs font-led text-amber-200">
                    Cá: {snapshot.fishes.length}
                  </span>
                </div>

                {/* Fish Storm Controls */}
                <div className="p-3 rounded-xl bg-[#051a22] border border-cyan-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-cyan-100">
                      Cơn Bão Cá (Fish Storm)
                    </span>
                    <span className="font-led text-xs text-cyan-300">
                      {snapshot.fishStorm.active
                        ? `Đang bão: ${Math.ceil(snapshot.fishStorm.remainingSec)}s`
                        : `CD: ${Math.ceil(snapshot.fishStorm.cooldownSec)}s`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      data-testid="btn-start-fish-storm"
                      type="button"
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() => client.send('admin:storm_start', {})}
                      className="btn-gold-arcade py-2 px-3 rounded-xl text-xs font-black disabled:opacity-45 cursor-pointer"
                    >
                      START FISH STORM
                    </button>
                    <button
                      data-testid="btn-stop-fish-storm"
                      type="button"
                      disabled={!snapshot.fishStorm.active}
                      onClick={() => client.send('admin:storm_stop', {})}
                      className="py-2 px-3 rounded-xl bg-red-900 border border-red-400 text-white text-xs font-black disabled:opacity-45 cursor-pointer"
                    >
                      STOP FISH STORM
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <label className="block">
                      <span className="text-slate-300">Thời lượng (s)</span>
                      <input
                        type="number"
                        value={draftConfig.fishStorm.durationSec}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            fishStorm: { ...draftConfig.fishStorm, durationSec: Number(e.target.value) },
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-amber-200 font-led"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-300">Tốc độ spawn</span>
                      <input
                        type="number"
                        step="0.2"
                        value={draftConfig.fishStorm.spawnRateMultiplier}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            fishStorm: {
                              ...draftConfig.fishStorm,
                              spawnRateMultiplier: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-amber-200 font-led"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-300">Max cá bão</span>
                      <input
                        type="number"
                        value={draftConfig.fishStorm.maxFishCount}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            fishStorm: { ...draftConfig.fishStorm, maxFishCount: Number(e.target.value) },
                          })
                        }
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-amber-200 font-led"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftConfig.fishStorm.autoEnabled}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            fishStorm: { ...draftConfig.fishStorm, autoEnabled: e.target.checked },
                          })
                        }
                      />
                      <span>Bão tự động</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => saveConfigPatch({ fishStorm: draftConfig.fishStorm })}
                      className="px-2.5 py-1 rounded bg-cyan-800 border border-cyan-400 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Lưu cấu hình bão
                    </button>
                  </div>
                </div>

                {/* 3 Special Fish Events */}
                <div className="p-3 rounded-xl bg-[#051a22] border border-fuchsia-500/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-fuchsia-200">
                      Sự Kiện Cá Đặc Biệt (3 Sự Kiện Mới)
                    </span>
                    <button
                      type="button"
                      onClick={() => client.send('admin:event_stop_all', {})}
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-500 text-[10px] font-bold text-slate-200 cursor-pointer"
                    >
                      Dừng sự kiện
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      data-testid="btn-event-circle-swarm"
                      type="button"
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() => client.send('admin:event_circle_swarm', { durationSec: 18 })}
                      className="py-2 px-3 rounded-xl bg-sky-900/90 border border-sky-400 text-sky-100 text-xs font-extrabold text-left flex justify-between items-center disabled:opacity-45 cursor-pointer"
                    >
                      <span>🌀 1. CÁ VÒNG TRÒN (Tâm đại dương)</span>
                      <span className="font-led text-[10px] text-sky-200">
                        {snapshot.fishEvents?.circleSwarm?.active
                          ? `${Math.ceil(snapshot.fishEvents.circleSwarm.remainingSec)}s`
                          : '18s'}
                      </span>
                    </button>
                    <button
                      data-testid="btn-event-boss-wave"
                      type="button"
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() => client.send('admin:event_boss_wave', { durationSec: 20 })}
                      className="py-2 px-3 rounded-xl bg-purple-900/90 border border-purple-400 text-purple-100 text-xs font-extrabold text-left flex justify-between items-center disabled:opacity-45 cursor-pointer"
                    >
                      <span>🌊 2. LÀN SÓNG BOSS (Từ 1 phía)</span>
                      <span className="font-led text-[10px] text-purple-200">
                        {snapshot.fishEvents?.bossWave?.active
                          ? `${Math.ceil(snapshot.fishEvents.bossWave.remainingSec)}s`
                          : 'Tất cả Boss'}
                      </span>
                    </button>
                    <button
                      data-testid="btn-event-toxic-fish"
                      type="button"
                      disabled={snapshot.phase !== 'playing'}
                      onClick={() =>
                        client.send('admin:event_toxic_fish', { durationSec: 18, penalty: 25 })
                      }
                      className="py-2 px-3 rounded-xl bg-lime-950/90 border border-lime-400 text-lime-200 text-xs font-extrabold text-left flex justify-between items-center disabled:opacity-45 cursor-pointer"
                    >
                      <span>☠️ 3. CÁ ĐỘC (Trừ điểm nếu bắn trúng)</span>
                      <span className="font-led text-[10px] text-lime-300">
                        {snapshot.fishEvents?.toxicEvent?.active
                          ? `${Math.ceil(snapshot.fishEvents.toxicEvent.remainingSec)}s`
                          : '-25 điểm'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Fish Reset Controls */}
                <div className="p-3 rounded-xl bg-[#051a22] border border-amber-500/40 space-y-2">
                  <div className="font-extrabold text-sm text-amber-200 flex items-center gap-1.5">
                    <RefreshCw className="w-4 h-4" />
                    <span>Tái Tạo Đàn Cá (Giữ nguyên điểm & mốc)</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      data-testid="btn-quick-reset"
                      type="button"
                      onClick={() => setConfirmResetMode('quick')}
                      className="py-2 px-3 rounded-xl bg-teal-900 border border-teal-400 text-teal-100 text-xs font-extrabold text-left flex justify-between items-center cursor-pointer"
                    >
                      <span>QUICK RESET</span>
                      <span className="text-[10px] text-teal-200">Xóa cá & tạo đàn mới ngay</span>
                    </button>
                    <button
                      data-testid="btn-wave-reset"
                      type="button"
                      onClick={() => setConfirmResetMode('wave')}
                      className="py-2 px-3 rounded-xl bg-sky-900 border border-sky-400 text-sky-100 text-xs font-extrabold text-left flex justify-between items-center cursor-pointer"
                    >
                      <span>WAVE RESET</span>
                      <span className="text-[10px] text-sky-200">Tạo đàn cá theo đội hình sóng</span>
                    </button>
                    <button
                      data-testid="btn-full-refresh"
                      type="button"
                      onClick={() => setConfirmResetMode('full')}
                      className="py-2 px-3 rounded-xl bg-amber-900 border border-amber-400 text-amber-100 text-xs font-extrabold text-left flex justify-between items-center cursor-pointer"
                    >
                      <span>FULL FISH REFRESH</span>
                      <span className="text-[10px] text-amber-200">Làm mới cá + reset timer Boss</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Milestone Queue Quick View */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm font-black text-amber-200">
                  Hàng chờ Mốc Điểm ({snapshot.milestoneQueue.length})
                </h3>
                {snapshot.milestoneQueue.length === 0 ? (
                  <p className="text-xs text-slate-300">
                    Chưa có đội nào đang chờ mở câu hỏi mốc điểm.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {snapshot.milestoneQueue.map((req) => (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-xl bg-[#051820] border border-amber-400/50 flex items-center justify-between gap-2"
                      >
                        <div className="text-xs">
                          <div className="font-black text-amber-200">
                            {req.teamName} — Mốc {req.milestoneValue}
                          </div>
                          <div className="text-slate-300">Thưởng +{req.reward} · {req.timeLimitSec}s</div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              client.send('admin:quiz_present', {
                                questionId: presentQId || undefined,
                                teamId: req.teamId,
                                milestoneValue: req.milestoneValue,
                                reward: req.reward,
                                timeLimitSec: req.timeLimitSec,
                                milestoneReqId: req.id,
                              })
                            }
                            className="btn-gold-arcade px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                          >
                            Mở Quiz
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              client.send('admin:quiz_dismiss_milestone', { milestoneReqId: req.id })
                            }
                            className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                          >
                            Bỏ
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: QUIZ CONTROL + FULL QUESTION BANK */}
        {tab === 'quiz' && (
          <div className="space-y-4">
            {/* Top Row: PRESENT QUESTION + LIVE QUIZ CONTROL */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-black text-amber-200">
                  PRESENT QUESTION — TRÌNH CHIẾU CÂU HỎI CHO CẢ PHÒNG
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="block">
                    <span className="text-slate-300 font-bold">Chọn câu hỏi</span>
                    <select
                      data-testid="select-present-question"
                      value={presentQId}
                      onChange={(e) => setPresentQId(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-amber-500/50 text-white"
                    >
                      <option value="">-- Tự chọn câu chưa dùng kế tiếp --</option>
                      {questionBank.map((q) => (
                        <option key={q.id} value={q.id}>
                          [{q.status.toUpperCase()}] {q.id}: {q.prompt.slice(0, 56)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-300 font-bold">Đội trả lời đầu tiên</span>
                    <select
                      data-testid="select-present-team"
                      value={presentTeamId}
                      onChange={(e) => setPresentTeamId(Number(e.target.value) as TeamId)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-amber-500/50 text-white"
                    >
                      {activeTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.balance} điểm)
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs p-2.5 rounded-xl bg-[#051820] border border-cyan-500/40">
                  <label className="flex items-center gap-1.5 cursor-pointer font-bold text-cyan-200">
                    <input
                      data-testid="checkbox-all-teams-quiz"
                      type="checkbox"
                      checked={Boolean(snapshot.config.quiz.allTeamsRaceMode)}
                      onChange={(e) =>
                        saveConfigPatch({
                          quiz: { ...snapshot.config.quiz, allTeamsRaceMode: e.target.checked },
                        })
                      }
                    />
                    <span>Đua toàn bộ {activeTeamCount} đội cùng lúc</span>
                  </label>
                  <label className="block">
                    <span className="text-slate-300 font-bold">Phạt khi sai</span>
                    <select
                      data-testid="select-quiz-wrong-penalty"
                      value={snapshot.config.quiz.wrongPenaltyMode || 'deduct'}
                      onChange={(e) =>
                        saveConfigPatch({
                          quiz: {
                            ...snapshot.config.quiz,
                            wrongPenaltyMode: e.target.value as QuizWrongPenaltyMode,
                          },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 text-white"
                    >
                      <option value="deduct">Trừ điểm ({snapshot.config.quiz.wrongPenaltyPoints}đ)</option>
                      <option value="stun">Choáng ({snapshot.config.quiz.wrongStunDurationSec}s)</option>
                      <option value="both">Cả trừ điểm & choáng</option>
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block">
                      <span className="text-slate-300">Điểm trừ</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={draftConfig.quiz.wrongPenaltyPoints ?? 20}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDraftConfig({
                            ...draftConfig,
                            quiz: { ...draftConfig.quiz, wrongPenaltyPoints: val },
                          });
                        }}
                        onBlur={() => saveConfigPatch({ quiz: draftConfig.quiz })}
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-300">Choáng (s)</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={draftConfig.quiz.wrongStunDurationSec ?? 4}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDraftConfig({
                            ...draftConfig,
                            quiz: { ...draftConfig.quiz, wrongStunDurationSec: val },
                          });
                        }}
                        onBlur={() => saveConfigPatch({ quiz: draftConfig.quiz })}
                        className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-3 text-xs">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={snapshot.config.quiz.autoPresentOnMilestone}
                        onChange={(e) =>
                          saveConfigPatch({
                            quiz: {
                              ...snapshot.config.quiz,
                              autoPresentOnMilestone: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>Tự mở Quiz khi chạm mốc</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={snapshot.config.quiz.selfGradeMode}
                        onChange={(e) =>
                          saveConfigPatch({
                            quiz: { ...snapshot.config.quiz, selfGradeMode: e.target.checked },
                          })
                        }
                      />
                      <span>Tự động chấm câu trả lời ngắn</span>
                    </label>
                  </div>

                  <button
                    data-testid="btn-present-question"
                    type="button"
                    disabled={Boolean(snapshot.activeQuiz)}
                    onClick={() =>
                      client.send('admin:quiz_present', {
                        questionId: presentQId || undefined,
                        teamId: presentTeamId,
                        milestoneValue: 0,
                        allTeamsMode: Boolean(snapshot.config.quiz.allTeamsRaceMode),
                      })
                    }
                    className="btn-gold-arcade px-5 py-2 rounded-xl text-sm disabled:opacity-45 cursor-pointer"
                  >
                    PRESENT QUESTION
                  </button>
                </div>
              </div>

              {/* LIVE QUIZ OVERRIDE */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
                <h2 className="text-base font-black text-sky-200">
                  ĐIỀU KHIỂN PHIÊN KHẢO BÀI ĐANG MỞ
                </h2>
                {snapshot.activeQuiz ? (
                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-xl bg-[#051820] border border-sky-400/50">
                      <div className="flex justify-between font-black text-amber-200 mb-1">
                        <span>Phase: {snapshot.activeQuiz.phase}</span>
                        <span>Còn {Math.max(0, Math.ceil(snapshot.activeQuiz.timer))}s</span>
                      </div>
                      <div className="text-white font-bold">{snapshot.activeQuiz.question.prompt}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => client.send('admin:quiz_pause', {})}
                        className="px-3 py-1.5 rounded-lg bg-amber-800 border border-amber-300 text-white font-bold cursor-pointer"
                      >
                        {snapshot.activeQuiz.paused ? 'Tiếp tục đồng hồ' : 'Tạm dừng đồng hồ'}
                      </button>

                      <select
                        value={transferTeamId}
                        onChange={(e) => setTransferTeamId(Number(e.target.value) as TeamId)}
                        className="px-2 py-1.5 rounded-lg bg-[#051820] border border-slate-600 text-white"
                      >
                        {activeTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => client.send('admin:quiz_transfer', { teamId: transferTeamId })}
                        className="px-3 py-1.5 rounded-lg bg-sky-800 border border-sky-300 text-white font-bold cursor-pointer"
                      >
                        Chuyển lượt
                      </button>

                      <button
                        type="button"
                        onClick={() => client.send('admin:quiz_judge', { isCorrect: true })}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        Chấm ĐÚNG
                      </button>
                      <button
                        type="button"
                        onClick={() => client.send('admin:quiz_judge', { isCorrect: false })}
                        className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold cursor-pointer"
                      >
                        Chấm SAI
                      </button>
                      <button
                        data-testid="btn-admin-quiz-force-end"
                        type="button"
                        onClick={() => client.send('admin:quiz_force_end', {})}
                        className="btn-gold-arcade px-3 py-1.5 rounded-lg cursor-pointer"
                      >
                        Đóng & Tiếp tục trận
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-300">
                    Không có câu hỏi nào đang hiển thị. Hãy chọn câu hỏi và bấm <strong>PRESENT QUESTION</strong> hoặc mở từ hàng chờ mốc điểm.
                  </p>
                )}
              </div>
            </div>

            {/* FULL QUESTION BANK CRUD + SEARCH + IMPORT/EXPORT */}
            <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-black text-amber-200">
                  NGÂN HÀNG CÂU HỎI ({filteredQuestions.length}/{questionBank.length})
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    data-testid="btn-add-question"
                    type="button"
                    onClick={() => {
                      setEditingOriginalId(undefined);
                      setEditingQuestion({
                        id: 'q_' + Date.now(),
                        type: 'mc',
                        prompt: '',
                        options: ['', '', '', ''],
                        correctIndex: 0,
                        shortAnswer: '',
                        explanation: '',
                        topic: 'Chung',
                        difficulty: 'easy',
                        timeLimitSec: 15,
                        status: 'unused',
                      });
                    }}
                    className="btn-gold-arcade px-3 py-1.5 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Thêm câu hỏi</span>
                  </button>
                  <button
                    data-testid="btn-import-json"
                    type="button"
                    onClick={() => {
                      setImportModalMode('json');
                      setImportText('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-teal-900 border border-teal-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalMode('csv');
                      setImportText('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sky-900 border border-sky-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportQuestions('json')}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-500 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportQuestions('csv')}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-500 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Search & Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <input
                  type="text"
                  value={qSearch}
                  onChange={(e) => setQSearch(e.target.value)}
                  placeholder="Tìm kiếm theo ID, nội dung, chủ đề..."
                  className="px-3 py-2 rounded-xl bg-[#051820] border border-slate-600 text-white"
                />
                <select
                  value={qTopicFilter}
                  onChange={(e) => setQTopicFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#051820] border border-slate-600 text-white"
                >
                  <option value="all">Tất cả chủ đề</option>
                  {topics.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
                <select
                  value={qDiffFilter}
                  onChange={(e) => setQDiffFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#051820] border border-slate-600 text-white"
                >
                  <option value="all">Tất cả độ khó</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <select
                  value={qStatusFilter}
                  onChange={(e) => setQStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#051820] border border-slate-600 text-white"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="unused">Chưa dùng (unused)</option>
                  <option value="used">Đã dùng (used)</option>
                </select>
              </div>

              {/* Questions Table */}
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto border border-slate-700 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#051820] text-amber-200 sticky top-0">
                    <tr>
                      <th className="p-2.5">ID</th>
                      <th className="p-2.5">Loại</th>
                      <th className="p-2.5">Nội dung câu hỏi</th>
                      <th className="p-2.5">Chủ đề / Độ khó</th>
                      <th className="p-2.5">Trạng thái</th>
                      <th className="p-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredQuestions.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-900/50">
                        <td className="p-2.5 font-led text-amber-300">{q.id}</td>
                        <td className="p-2.5 uppercase font-bold">{q.type}</td>
                        <td className="p-2.5 max-w-md font-semibold text-white">{q.prompt}</td>
                        <td className="p-2.5 text-sky-200">
                          {q.topic} · {q.difficulty} ({q.timeLimitSec}s)
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold ${
                              q.status === 'unused'
                                ? 'bg-emerald-900/80 text-emerald-200'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {q.status}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewQuestion(q)}
                              className="p-1.5 rounded bg-slate-800 text-sky-200 cursor-pointer"
                              title="Xem trước"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOriginalId(q.id);
                                setEditingQuestion(JSON.parse(JSON.stringify(q)));
                              }}
                              className="p-1.5 rounded bg-slate-800 text-amber-200 cursor-pointer"
                              title="Sửa"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copy: QuizQuestion = {
                                  ...JSON.parse(JSON.stringify(q)),
                                  id: `${q.id}_copy_${Date.now().toString().slice(-4)}`,
                                  status: 'unused',
                                };
                                client.send('admin:question_save', { question: copy });
                              }}
                              className="p-1.5 rounded bg-slate-800 text-emerald-200 cursor-pointer"
                              title="Nhân bản"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                client.send('admin:question_delete', { id: q.id });
                              }}
                              className="p-1.5 rounded bg-red-950 text-red-200 cursor-pointer"
                              title="Xóa"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FULL SYSTEM PARAMETERS (TEAMS, ECONOMY, WEAPONS, BOSS, FISH TIERS, COMBAT, MILESTONES) */}
        {tab === 'params' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 modal-ocean-card rounded-2xl p-4">
              <div>
                <h2 className="text-base font-black text-amber-200">
                  CẤU HÌNH TOÀN HỆ THỐNG (13 NHÓM THAM SỐ)
                </h2>
                <p className="text-xs text-sky-200">
                  Chỉnh sửa trực tiếp và bấm Lưu & Đồng bộ để áp dụng ngay xuống toàn bộ phòng đấu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetDefaultConfig}
                  className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 text-xs font-bold cursor-pointer"
                >
                  Khôi phục mặc định
                </button>
                <button
                  data-testid="btn-save-config"
                  type="button"
                  onClick={() => saveConfigPatch(draftConfig)}
                  className="btn-gold-arcade px-5 py-2 rounded-xl text-sm cursor-pointer"
                >
                  Lưu & Đồng bộ cấu hình
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 1. Teams & Auto-Sweep */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-black text-sm text-amber-200">
                    Số đội thi đấu & Chế độ Auto-Sweep
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {([3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        data-testid={`btn-team-count-${cnt}`}
                        onClick={() => setDraftConfig({ ...draftConfig, activeTeamCount: cnt })}
                        className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                          (draftConfig.activeTeamCount ?? 4) === cnt
                            ? 'bg-amber-500 text-slate-950 border-amber-200'
                            : 'bg-slate-900 text-slate-300 border-slate-600'
                        }`}
                      >
                        {cnt} Đội
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {((draftConfig.activeTeamCount ?? 4) === 3
                    ? ([0, 1, 2] as TeamId[])
                    : ([0, 1, 2, 3] as TeamId[])
                  ).map((tid) => (
                    <div key={tid} className="p-2.5 rounded-xl bg-[#051820] border border-slate-700 space-y-1.5">
                      <input
                        type="text"
                        value={draftConfig.teamNames[tid]}
                        onChange={(e) => {
                          const nextNames = [...draftConfig.teamNames] as [string, string, string, string];
                          nextNames[tid] = e.target.value;
                          setDraftConfig({ ...draftConfig, teamNames: nextNames });
                        }}
                        className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white font-bold"
                      />
                      <label className="flex items-center gap-2 cursor-pointer text-sky-200">
                        <input
                          type="checkbox"
                          checked={draftConfig.teamAutoSweep[tid]}
                          onChange={(e) => {
                            const nextSweep = [...draftConfig.teamAutoSweep] as [boolean, boolean, boolean, boolean];
                            nextSweep[tid] = e.target.checked;
                            setDraftConfig({ ...draftConfig, teamAutoSweep: nextSweep });
                          }}
                        />
                        <span>Tự động quét nòng (Auto-Sweep)</span>
                      </label>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-slate-300">Tốc độ quét (rad/s)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={draftConfig.sweepSpeedRad}
                      onChange={(e) => setDraftConfig({ ...draftConfig, sweepSpeedRad: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-300">Biên độ góc (±độ)</span>
                    <input
                      type="number"
                      value={draftConfig.sweepAngleDeg}
                      onChange={(e) => setDraftConfig({ ...draftConfig, sweepAngleDeg: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                </div>
              </div>

              {/* 2. Economy, Match & Boss */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-3 text-xs">
                <h3 className="font-black text-sm text-amber-200">Kinh tế, Thời lượng Trận & Boss</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label>
                    <span className="text-slate-300">Balance đầu</span>
                    <input
                      type="number"
                      value={draftConfig.startingBalance}
                      onChange={(e) => setDraftConfig({ ...draftConfig, startingBalance: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">
                      Giờ trận (s · {Math.floor(draftConfig.matchDurationSec / 60)}p {draftConfig.matchDurationSec % 60}s)
                    </span>
                    <input
                      data-testid="input-param-match-duration"
                      type="number"
                      min={10}
                      max={7200}
                      value={draftConfig.matchDurationSec}
                      onChange={(e) => setDraftConfig({ ...draftConfig, matchDurationSec: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Max cá thường</span>
                    <input
                      type="number"
                      value={draftConfig.maxFishes}
                      onChange={(e) => setDraftConfig({ ...draftConfig, maxFishes: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Chu kỳ Boss (s)</span>
                    <input
                      type="number"
                      value={draftConfig.bossIntervalSec}
                      onChange={(e) => setDraftConfig({ ...draftConfig, bossIntervalSec: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">HP Boss</span>
                    <input
                      type="number"
                      value={draftConfig.bossHp}
                      onChange={(e) => setDraftConfig({ ...draftConfig, bossHp: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Thưởng Boss</span>
                    <input
                      type="number"
                      value={draftConfig.bossReward}
                      onChange={(e) => setDraftConfig({ ...draftConfig, bossReward: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Super DMG</span>
                    <input
                      type="number"
                      value={draftConfig.superWeaponDamage}
                      onChange={(e) => setDraftConfig({ ...draftConfig, superWeaponDamage: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Super Cost</span>
                    <input
                      type="number"
                      value={draftConfig.superWeaponCost}
                      onChange={(e) => setDraftConfig({ ...draftConfig, superWeaponCost: Number(e.target.value) })}
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-amber-200">
                  <input
                    type="checkbox"
                    checked={draftConfig.superWeaponFreeFire}
                    onChange={(e) => setDraftConfig({ ...draftConfig, superWeaponFreeFire: e.target.checked })}
                  />
                  <span>Super Weapon bắn miễn phí (0 cost)</span>
                </label>
              </div>

              {/* 3. Weapons Lv 1-6 */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-2 text-xs">
                <h3 className="font-black text-sm text-amber-200">Vũ khí Level 1–6</h3>
                <div className="grid grid-cols-5 gap-1.5 font-bold text-slate-400">
                  <span>Cấp</span>
                  <span>Giá đạn</span>
                  <span>Sát thương</span>
                  <span>Hồi (s)</span>
                  <span>Bán kính lưới</span>
                </div>
                {WEAPON_LEVELS.map((lvl) => (
                  <div key={lvl} className="grid grid-cols-5 gap-1.5 items-center">
                    <span className="font-black text-amber-300">LV{lvl}</span>
                    <input
                      type="number"
                      value={draftConfig.weapons[lvl].cost}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          weapons: {
                            ...draftConfig.weapons,
                            [lvl]: { ...draftConfig.weapons[lvl], cost: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      value={draftConfig.weapons[lvl].damage}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          weapons: {
                            ...draftConfig.weapons,
                            [lvl]: { ...draftConfig.weapons[lvl], damage: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      step="0.02"
                      value={draftConfig.weapons[lvl].cooldown}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          weapons: {
                            ...draftConfig.weapons,
                            [lvl]: { ...draftConfig.weapons[lvl], cooldown: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      value={draftConfig.weapons[lvl].netRadius}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          weapons: {
                            ...draftConfig.weapons,
                            [lvl]: { ...draftConfig.weapons[lvl], netRadius: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </div>
                ))}
              </div>

              {/* 4. Combat & Bombs */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-2 text-xs">
                <h3 className="font-black text-sm text-amber-200">Công kích Trực tiếp, Bom & Khiên</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <label>
                    <span className="text-slate-300">Giá công kích</span>
                    <input
                      type="number"
                      value={draftConfig.combat.attackCost}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, attackCost: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Cooldown (s)</span>
                    <input
                      type="number"
                      value={draftConfig.combat.attackCooldownSec}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, attackCooldownSec: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Tỉ lệ Choáng (0-1)</span>
                    <input
                      type="number"
                      step="0.05"
                      value={draftConfig.combat.stunChance}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, stunChance: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Tỉ lệ rơi Bom</span>
                    <input
                      type="number"
                      step="0.02"
                      value={draftConfig.combat.bombDropChance}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, bombDropChance: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Max Bom</span>
                    <input
                      type="number"
                      value={draftConfig.combat.maxBombs}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, maxBombs: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                  <label>
                    <span className="text-slate-300">Khiên bảo vệ (s)</span>
                    <input
                      type="number"
                      value={draftConfig.combat.protectionDurationSec}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          combat: { ...draftConfig.combat, protectionDurationSec: Number(e.target.value) },
                        })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </label>
                </div>
              </div>

              {/* 5. Fish Tiers 1-5 */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-2 text-xs lg:col-span-2">
                <h3 className="font-black text-sm text-amber-200">Các Hạng Cá (Tier 1–5)</h3>
                <div className="grid grid-cols-6 gap-2 font-bold text-slate-400">
                  <span>Hạng</span>
                  <span>HP Min</span>
                  <span>HP Max</span>
                  <span>Thưởng</span>
                  <span>Size Scale</span>
                  <span>Spawn Weight</span>
                </div>
                {([1, 2, 3, 4, 5] as FishTier[]).map((t) => (
                  <div key={t} className="grid grid-cols-6 gap-2 items-center">
                    <span className="font-bold text-sky-200">{draftConfig.fishTiers[t].label}</span>
                    <input
                      type="number"
                      value={draftConfig.fishTiers[t].hpMin}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          fishTiers: {
                            ...draftConfig.fishTiers,
                            [t]: { ...draftConfig.fishTiers[t], hpMin: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      value={draftConfig.fishTiers[t].hpMax}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          fishTiers: {
                            ...draftConfig.fishTiers,
                            [t]: { ...draftConfig.fishTiers[t], hpMax: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      value={draftConfig.fishTiers[t].reward}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          fishTiers: {
                            ...draftConfig.fishTiers,
                            [t]: { ...draftConfig.fishTiers[t], reward: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      step="0.05"
                      value={draftConfig.fishTiers[t].sizeScale}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          fishTiers: {
                            ...draftConfig.fishTiers,
                            [t]: { ...draftConfig.fishTiers[t], sizeScale: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                    <input
                      type="number"
                      value={draftConfig.fishTiers[t].spawnWeight}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          fishTiers: {
                            ...draftConfig.fishTiers,
                            [t]: { ...draftConfig.fishTiers[t], spawnWeight: Number(e.target.value) },
                          },
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                    />
                  </div>
                ))}
              </div>

              {/* 6. Milestones Management */}
              <div className="modal-ocean-card rounded-2xl p-4 space-y-2 text-xs lg:col-span-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-amber-200">Mốc Điểm Khảo Bài</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig({
                        ...draftConfig,
                        milestones: [
                          ...draftConfig.milestones,
                          { value: 2000, enabled: true, reward: 150, timeLimitSec: 15 },
                        ],
                      })
                    }
                    className="px-3 py-1 rounded bg-teal-800 border border-teal-400 text-white font-bold cursor-pointer"
                  >
                    + Thêm mốc
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {draftConfig.milestones.map((ms, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-[#051820] border border-slate-700 flex items-center gap-2"
                    >
                      <input
                        type="checkbox"
                        checked={ms.enabled}
                        onChange={(e) => {
                          const next = draftConfig.milestones.slice();
                          next[idx] = { ...ms, enabled: e.target.checked };
                          setDraftConfig({ ...draftConfig, milestones: next });
                        }}
                      />
                      <input
                        type="number"
                        value={ms.value}
                        onChange={(e) => {
                          const next = draftConfig.milestones.slice();
                          next[idx] = { ...ms, value: Number(e.target.value) };
                          setDraftConfig({ ...draftConfig, milestones: next });
                        }}
                        className="w-20 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                      />
                      <span className="text-slate-400">+</span>
                      <input
                        type="number"
                        value={ms.reward}
                        onChange={(e) => {
                          const next = draftConfig.milestones.slice();
                          next[idx] = { ...ms, reward: Number(e.target.value) };
                          setDraftConfig({ ...draftConfig, milestones: next });
                        }}
                        className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-600 font-led"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig({
                            ...draftConfig,
                            milestones: draftConfig.milestones.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1 rounded bg-red-950 text-red-200 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CREATURE MANAGER */}
        {tab === 'creatures' && <CreatureManagerTab client={client} snapshot={snapshot} />}

        {/* TAB 5: EVENT LOGS */}
        {tab === 'logs' && (
          <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black text-amber-200">
                NHẬT KÝ SỰ KIỆN TRẬN ĐẤU
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {['all', 'match', 'combat', 'quiz', 'storm', 'admin', 'network'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLogFilter(cat)}
                    className={`px-2.5 py-1 rounded-lg border font-bold uppercase cursor-pointer ${
                      logFilter === cat
                        ? 'bg-amber-500 text-slate-950 border-amber-200'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[380px] overflow-y-auto space-y-1.5 text-xs">
              {snapshot.eventLog
                .filter((e) => logFilter === 'all' || e.category === logFilter)
                .map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3 py-2 rounded-xl bg-[#051820] border border-slate-800 flex items-center gap-3"
                  >
                    <span className="font-led text-slate-400 shrink-0">
                      {new Date(entry.ts).toLocaleTimeString('vi-VN')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-bold uppercase text-[10px]">
                      {entry.category}
                    </span>
                    <span className="text-slate-100">{entry.message}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* TAB 6: ACCOUNT & DEVICE MANAGEMENT */}
        {tab === 'accounts' && (
          <AccountManagerTab
            client={client}
            activeTeamCount={activeTeamCount}
            onToast={setToast}
          />
        )}
      </main>

      {/* CONFIRMATION DIALOG FOR FISH RESET */}
      {confirmResetMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-ocean-card rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-black text-amber-200">
              Xác nhận tái tạo đàn cá ({confirmResetMode.toUpperCase()})
            </h3>
            <p className="text-sm text-sky-100">
              Thao tác này sẽ làm mới đàn cá trên đại dương và đạn đang bay,{' '}
              <strong>không ảnh hưởng đến balance, mốc điểm hay thời gian trận đấu của các đội</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetMode(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 text-xs font-bold cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                data-testid="btn-confirm-fish-reset"
                type="button"
                onClick={() => {
                  client.send('admin:fish_reset', { mode: confirmResetMode });
                  setConfirmResetMode(null);
                  setToast(`Đã thực hiện ${confirmResetMode.toUpperCase()}!`);
                }}
                className="btn-gold-arcade px-5 py-2 rounded-xl text-xs cursor-pointer"
              >
                Xác nhận thực hiện
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ZOOM TEAM MODAL */}
      {zoomTeamId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-ocean-card rounded-3xl max-w-3xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black" style={{ color: TEAM_PALETTES[zoomTeamId].secondary }}>
                Giám sát phóng to — {snapshot.teams[zoomTeamId].name}
              </h3>
              <button
                type="button"
                onClick={() => setZoomTeamId(null)}
                className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-500 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <canvas
              ref={zoomCanvasRef}
              width={680}
              height={382}
              className="w-full rounded-2xl border-2 border-amber-400/60"
            />
            <div className="grid grid-cols-4 gap-2 text-xs text-center">
              <div className="led-box rounded-xl p-2">
                <div className="text-slate-400">Balance</div>
                <div className="led-digits text-lg font-black">{snapshot.teams[zoomTeamId].balance}</div>
              </div>
              <div className="bg-slate-900 rounded-xl p-2 border border-slate-700">
                <div className="text-slate-400">Cấp súng</div>
                <div className="font-black text-amber-200">LV{snapshot.teams[zoomTeamId].weaponLevel}</div>
              </div>
              <div className="bg-slate-900 rounded-xl p-2 border border-slate-700">
                <div className="text-slate-400">Cá / Boss</div>
                <div className="font-black text-emerald-300">
                  {snapshot.teams[zoomTeamId].fishCaught} / {snapshot.teams[zoomTeamId].bossesKilled}
                </div>
              </div>
              <div className="bg-slate-900 rounded-xl p-2 border border-slate-700">
                <div className="text-slate-400">Bom</div>
                <div className="font-black text-yellow-300">{snapshot.teams[zoomTeamId].bombs}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUESTION EDITOR MODAL */}
      {editingQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveQuestion}
            className="modal-ocean-card rounded-3xl max-w-2xl w-full p-5 space-y-3 text-xs max-h-[92vh] overflow-y-auto"
          >
            <h3 className="text-base font-black text-amber-200">
              {editingOriginalId ? `Chỉnh sửa câu hỏi ${editingOriginalId}` : 'Thêm câu hỏi mới'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label>
                <span>ID</span>
                <input
                  type="text"
                  required
                  value={editingQuestion.id || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, id: e.target.value })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
              <label>
                <span>Loại câu hỏi</span>
                <select
                  value={editingQuestion.type || 'mc'}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, type: e.target.value as QuestionType })
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  <option value="mc">Trắc nghiệm (A–D)</option>
                  <option value="short">Trả lời ngắn</option>
                </select>
              </label>
              <label>
                <span>Độ khó</span>
                <select
                  value={editingQuestion.difficulty || 'easy'}
                  onChange={(e) =>
                    setEditingQuestion({
                      ...editingQuestion,
                      difficulty: e.target.value as QuestionDifficulty,
                    })
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span>Nội dung câu hỏi *</span>
              <textarea
                data-testid="input-question-prompt"
                rows={2}
                required
                value={editingQuestion.prompt || ''}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, prompt: e.target.value })}
                className="w-full mt-0.5 px-3 py-2 rounded bg-slate-950 border border-slate-600 text-white"
              />
            </label>

            {editingQuestion.type !== 'short' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[0, 1, 2, 3].map((idx) => (
                  <label key={idx}>
                    <span>Đáp án {['A', 'B', 'C', 'D'][idx]} *</span>
                    <input
                      data-testid={`input-question-opt-${idx}`}
                      type="text"
                      required
                      value={editingQuestion.options?.[idx] || ''}
                      onChange={(e) => {
                        const opts = [...(editingQuestion.options || ['', '', '', ''])] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        opts[idx] = e.target.value;
                        setEditingQuestion({ ...editingQuestion, options: opts });
                      }}
                      className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                    />
                  </label>
                ))}
                <label>
                  <span>Đáp án đúng</span>
                  <select
                    value={editingQuestion.correctIndex ?? 0}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, correctIndex: Number(e.target.value) })
                    }
                    className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                  >
                    <option value={0}>A</option>
                    <option value={1}>B</option>
                    <option value={2}>C</option>
                    <option value={3}>D</option>
                  </select>
                </label>
              </div>
            ) : (
              <label className="block">
                <span>Đáp án chuẩn (Trả lời ngắn) *</span>
                <input
                  type="text"
                  required
                  value={editingQuestion.shortAnswer || ''}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, shortAnswer: e.target.value })
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label>
                <span>Chủ đề</span>
                <input
                  type="text"
                  value={editingQuestion.topic || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, topic: e.target.value })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
              <label>
                <span>Thời gian (s)</span>
                <input
                  type="number"
                  value={editingQuestion.timeLimitSec ?? 15}
                  onChange={(e) =>
                    setEditingQuestion({ ...editingQuestion, timeLimitSec: Number(e.target.value) })
                  }
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
              <label>
                <span>Ảnh minh họa (URL https://)</span>
                <input
                  type="text"
                  value={editingQuestion.imageUrl || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, imageUrl: e.target.value })}
                  className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
                />
              </label>
            </div>

            <label className="block">
              <span>Giải thích</span>
              <input
                type="text"
                value={editingQuestion.explanation || ''}
                onChange={(e) => setEditingQuestion({ ...editingQuestion, explanation: e.target.value })}
                className="w-full mt-0.5 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-600 text-white"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingQuestion(null);
                  setEditingOriginalId(undefined);
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                data-testid="btn-save-question"
                type="submit"
                className="btn-gold-arcade px-5 py-2 rounded-xl cursor-pointer"
              >
                Lưu câu hỏi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PREVIEW QUESTION MODAL */}
      {previewQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-ocean-card rounded-3xl max-w-xl w-full p-5 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-amber-300">
                Xem trước câu hỏi ({previewQuestion.id})
              </span>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="px-3 py-1 rounded bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <div className="text-lg font-extrabold text-white">{previewQuestion.prompt}</div>
            {previewQuestion.type === 'mc' ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                {previewQuestion.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border ${
                      idx === previewQuestion.correctIndex
                        ? 'bg-emerald-950 border-emerald-400 text-emerald-100 font-bold'
                        : 'bg-slate-900 border-slate-700 text-slate-200'
                    }`}
                  >
                    {['A', 'B', 'C', 'D'][idx]}. {opt}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-950 border border-emerald-400 text-xs font-bold">
                Đáp án chuẩn: {previewQuestion.shortAnswer}
              </div>
            )}
            {previewQuestion.explanation && (
              <div className="text-xs text-sky-200">Giải thích: {previewQuestion.explanation}</div>
            )}
          </div>
        </div>
      )}

      {/* BULK IMPORT JSON / CSV MODAL */}
      {importModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
          role="dialog"
          aria-modal="true"
        >
          <div className="modal-ocean-card rounded-3xl max-w-2xl w-full p-5 space-y-3 text-xs">
            <h3 className="text-base font-black text-amber-200">
              Bulk Import ({importModalMode.toUpperCase()})
            </h3>
            <p className="text-sky-200">
              {importModalMode === 'json'
                ? 'Dán mảng JSON câu hỏi [{"id","type","prompt","options":["A","B","C","D"],"correctIndex":0,"topic","difficulty"}]'
                : 'Dán CSV theo cột: id,type,prompt,optA,optB,optC,optD,correctIndex,shortAnswer,topic,difficulty,timeLimitSec,explanation'}
            </p>
            <textarea
              data-testid="textarea-import"
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="w-full p-3 rounded-xl bg-[#051820] border border-slate-600 text-white font-led"
              placeholder={
                importModalMode === 'json'
                  ? '[{"id":"q100","type":"mc","prompt":"...","options":["A","B","C","D"],"correctIndex":1}]'
                  : 'q100,mc,"Câu hỏi mẫu",A,B,C,D,0,,Sinh học,easy,15,Giải thích'
              }
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalMode(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                data-testid="btn-confirm-import"
                type="button"
                onClick={handleImportSubmit}
                className="btn-gold-arcade px-5 py-2 rounded-xl cursor-pointer"
              >
                Import ngay
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
