import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ClientRole, QuizQuestion, RoomSnapshot, TeamId } from './engine/types.ts';
import { SoundFX } from './client/audio/SoundFX.ts';
import { AuthProvider, useAuth } from './client/auth/AuthContext.tsx';
import { GameClient } from './client/net/GameClient.ts';
import { AdminDashboard } from './client/views/AdminDashboard.tsx';
import { ArenaView } from './client/views/ArenaView.tsx';
import { LoginScreen } from './client/views/LoginScreen.tsx';
import { PodiumModal, SharedQuizOverlay } from './client/views/SharedOverlays.tsx';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class GameErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Lỗi hiển thị không xác định' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Fishing Quiz Battle UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#042731] flex items-center justify-center p-4">
          <div className="modal-ocean-card rounded-3xl max-w-md w-full px-8 py-6 text-center space-y-4">
            <div className="text-xl font-black text-amber-200">
              Đã xảy ra lỗi hiển thị
            </div>
            <p className="text-xs text-sky-200 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-gold-arcade px-6 py-2.5 rounded-xl text-sm cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function parseInitialRoomId(): string {
  if (typeof window === 'undefined') return 'LOP10A';
  const sp = new URLSearchParams(window.location.search);
  const raw = (sp.get('room') || 'LOP10A').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
  return raw || 'LOP10A';
}

function AppContent() {
  const initialRoom = useMemo(() => parseInitialRoomId(), []);
  const clientRef = useRef<GameClient | null>(null);
  if (!clientRef.current) clientRef.current = new GameClient();
  const soundRef = useRef<SoundFX | null>(null);
  if (!soundRef.current) soundRef.current = new SoundFX();

  const { authLoading, user, wsToken, refreshSession, logout } = useAuth();

  const [roomId, setRoomId] = useState<string>(initialRoom);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [questionBank, setQuestionBank] = useState<QuizQuestion[]>([]);
  const [myTeamId, setMyTeamId] = useState<TeamId | null>(null);
  const [endReason, setEndReason] = useState<string>('');
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const client = clientRef.current;
  const sound = soundRef.current;

  useEffect(() => {
    let lastUiSync = 0;
    const canvasOnlyEvents = new Set([
      'bullet:fired',
      'combat:impacts',
      'boss:spawned',
      'mermaid:spawned',
      'combat:bomb_launched',
      'combat:bomb_exploded',
      'combat:attack_result',
      'team:shot_rejected',
      'action:rejected',
    ]);

    const unsub = client.onMessage((type, payload) => {
      if (type === 'ws:connected') {
        setWsConnected(Boolean(payload.connected));
        setWsError(payload?.error ? String(payload.error) : null);
      } else if (type === 'auth:error' || type === 'auth:revoked') {
        const msg = String(payload?.message || 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.');
        setSessionNotice(msg);
        setWsError(msg);
        client.disconnect();
        setSnapshot(null);
        setMyTeamId(null);
        void refreshSession();
      } else if (type === 'match:ended' && payload?.reason) {
        setEndReason(String(payload.reason));
      } else if (type === 'match:started') {
        setEndReason('');
      }

      if (canvasOnlyEvents.has(type)) {
        return;
      }

      if (type === 'tick:delta') {
        const now = performance.now();
        if (now - lastUiSync < 125) return;
        lastUiSync = now;
      }

      if (client.snapshot) {
        setSnapshot({ ...client.snapshot });
        setMyTeamId(client.teamId);
      }
      if ((type === 'init:snapshot' || type === 'questions:updated') && client.questionBank) {
        setQuestionBank(client.questionBank.slice());
      }
    });

    return () => {
      unsub();
      client.disconnect();
    };
  }, [client, refreshSession]);

  // Connect WebSocket strictly after backend auth succeeds; disconnect whenever unauthenticated
  useEffect(() => {
    if (authLoading) return;
    if (!user || !wsToken) {
      client.disconnect();
      setSnapshot(null);
      setMyTeamId(null);
      setQuestionBank([]);
      return;
    }

    const cleanRoom = (roomId || 'LOP10A').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'LOP10A';
    setSessionNotice(null);
    setWsError(null);
    setSnapshot(null);
    client.connect(cleanRoom, user.role, wsToken);
  }, [authLoading, client, roomId, user, wsToken]);

  const handleRoomChange = useCallback((nextRoom: string) => {
    const clean = nextRoom.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
    setRoomId(clean || 'LOP10A');
  }, []);

  const handleLogout = useCallback(async () => {
    client.disconnect();
    setSnapshot(null);
    setMyTeamId(null);
    setQuestionBank([]);
    setWsError(null);
    setSessionNotice(null);
    await logout();
  }, [client, logout]);

  if (authLoading) {
    return (
      <div className="w-screen h-screen bg-[#042731] flex items-center justify-center p-4">
        <div className="modal-ocean-card rounded-3xl max-w-sm w-full px-8 py-6 text-center space-y-2">
          <div className="text-lg font-black text-amber-200">Đang kiểm tra phiên đăng nhập...</div>
          <div className="text-xs text-sky-200">Vui lòng chờ trong giây lát</div>
        </div>
      </div>
    );
  }

  if (!user || !wsToken) {
    return (
      <LoginScreen
        initialRoomId={initialRoom}
        roomId={roomId}
        onChangeRoomId={handleRoomChange}
        sessionNotice={sessionNotice}
      />
    );
  }

  if (!snapshot) {
    return (
      <div className="w-screen h-screen bg-[#042731] flex items-center justify-center p-4">
        <div className="modal-ocean-card rounded-3xl max-w-md w-full px-8 py-6 text-center space-y-3">
          <div className="text-xl font-black text-amber-200">
            Đang kết nối phòng {roomId}...
          </div>
          <div className="text-xs text-sky-200">
            Tài khoản: <strong>{user.displayName}</strong> (<span className="uppercase">{user.role}</span>) · WebSocket:{' '}
            {wsConnected ? 'Đã mở' : 'Đang thiết lập'}
          </div>
          {wsError && (
            <div className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-xl px-3 py-2">
              {wsError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => client.connect(roomId, user.role, wsToken)}
              className="btn-gold-arcade px-4 py-2 rounded-xl text-xs cursor-pointer"
            >
              Thử kết nối lại
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 text-xs font-bold cursor-pointer"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Strictly derive UI role from server-authenticated session + WebSocket snapshot
  const verifiedRole: ClientRole = user.role;
  const activeTeamCount = snapshot.config.activeTeamCount ?? 4;

  return (
    <>
      {verifiedRole === 'admin' ? (
        <AdminDashboard
          client={client}
          snapshot={snapshot}
          questionBank={questionBank}
          sound={sound}
          accountLabel={user.displayName}
          onLogout={() => void handleLogout()}
        />
      ) : (
        <ArenaView
          client={client}
          snapshot={snapshot}
          role={verifiedRole}
          myTeamId={myTeamId}
          accountLabel={user.displayName}
          sound={sound}
          onLogout={() => void handleLogout()}
        />
      )}

      {/* Shared Global Quiz Overlay synced across Admin, Projector, and Teams */}
      {snapshot.activeQuiz && (
        <SharedQuizOverlay
          quiz={snapshot.activeQuiz}
          teams={snapshot.teams}
          activeTeamCount={activeTeamCount}
          role={verifiedRole}
          myTeamId={myTeamId}
          onClaimSteal={(tid) => client.send('quiz:steal', tid !== undefined ? { teamId: tid } : {})}
          onSubmitMc={(optionIndex) => client.send('quiz:answer', { optionIndex })}
          onSubmitShort={(shortText) => client.send('quiz:answer', { shortText })}
          onAdminContinue={() => client.send('admin:quiz_continue', {})}
          onAdminJudge={(isCorrect) => client.send('admin:quiz_judge', { isCorrect })}
        />
      )}

      {/* Final Podium Modal */}
      {snapshot.phase === 'gameover' && (
        <PodiumModal
          teams={snapshot.teams}
          activeTeamCount={activeTeamCount}
          reason={endReason}
          canRestart={verifiedRole === 'admin'}
          onRestart={() => client.send('admin:match_start', {})}
          onLogout={() => void handleLogout()}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <GameErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </GameErrorBoundary>
  );
}
