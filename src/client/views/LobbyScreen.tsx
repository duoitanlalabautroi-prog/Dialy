import React, { useEffect, useRef, useState } from 'react';
import type { ClientRole } from '../../engine/types.ts';
import { TEAM_PALETTES } from '../../engine/types.ts';
import { useFirebase } from '../firebase/FirebaseProvider.tsx';
import { OceanRenderer } from '../render/OceanRenderer.ts';

interface LobbyScreenProps {
  initialRoomId: string;
  initialRole: ClientRole;
  onJoin: (roomId: string, role: ClientRole) => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  initialRoomId,
  initialRole,
  onJoin,
}) => {
  const [roomId, setRoomId] = useState(initialRoomId);
  const [selectedRole, setSelectedRole] = useState<ClientRole>(initialRole);
  const { user, profile, authBusy, authError, signInWithGoogle, signOutUser } = useFirebase();
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oceanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const renderer = new OceanRenderer();
    const bgCanvas = bgCanvasRef.current;
    const oceanCanvas = oceanCanvasRef.current;
    if (!bgCanvas || !oceanCanvas) return;

    const resize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      renderer.renderStaticBackdrop(bgCanvas, w, h);
      oceanCanvas.width = w;
      oceanCanvas.height = h;
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      renderer.stepEffects(dt, elapsed, false, false);
      const ctx = oceanCanvas.getContext('2d');
      if (ctx) {
        renderer.renderScene(ctx, oceanCanvas.width, oceanCanvas.height, elapsed, [], [], [], false);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const roles: Array<{ role: ClientRole; label: string; desc: string; border: string; accent: string }> = [
    {
      role: 'team0',
      label: 'Đội 1 — Đỏ',
      desc: 'Pháo Trên-Trái · A/D xoay · W bắn · S đổi súng',
      border: TEAM_PALETTES[0].primary,
      accent: '#ff6b78',
    },
    {
      role: 'team1',
      label: 'Đội 2 — Xanh Dương',
      desc: 'Pháo Trên-Phải · A/D xoay · W bắn · S đổi súng',
      border: TEAM_PALETTES[1].primary,
      accent: '#60a5fa',
    },
    {
      role: 'team2',
      label: 'Đội 3 — Vàng',
      desc: 'Pháo Dưới-Trái · A/D xoay · W bắn · S đổi súng',
      border: TEAM_PALETTES[2].primary,
      accent: '#fde047',
    },
    {
      role: 'team3',
      label: 'Đội 4 — Xanh Lá',
      desc: 'Pháo Dưới-Phải · A/D xoay · W bắn · S đổi súng',
      border: TEAM_PALETTES[3].primary,
      accent: '#4ade80',
    },
    {
      role: 'projector',
      label: 'Màn Hình Trình Chiếu',
      desc: 'Hiển thị toàn bộ đại dương 4 đội & câu hỏi chung',
      border: '#38bdf8',
      accent: '#7dd3fc',
    },
    {
      role: 'admin',
      label: 'Quản Trò (Admin Dashboard)',
      desc: 'Điều khiển trận đấu, câu hỏi, bão cá & giám sát 2×2',
      border: '#f5c84c',
      accent: '#fde047',
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoin(roomId.trim() || 'LOP10A', selectedRole);
  };

  return (
    <div className="relative w-screen min-h-screen h-screen overflow-y-auto overflow-x-hidden flex items-center justify-center p-3 sm:p-4">
      <canvas ref={bgCanvasRef} className="fixed inset-0 w-full h-full pointer-events-none z-0" />
      <canvas ref={oceanCanvasRef} className="fixed inset-0 w-full h-full pointer-events-none z-[1]" />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 my-auto modal-ocean-card rounded-3xl max-w-4xl w-full p-5 sm:p-6 md:p-8 text-center"
      >
        <svg className="w-16 h-16 mx-auto mb-3" viewBox="0 0 96 96" aria-hidden="true">
          <defs>
            <linearGradient id="crestGoldLobby" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff3bf" />
              <stop offset="50%" stopColor="#f5c84c" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <circle cx="48" cy="48" r="43" fill="#083340" stroke="url(#crestGoldLobby)" strokeWidth="5" />
          <path d="M24 50 C34 32, 58 32, 68 48 C58 64, 34 64, 24 50 Z" fill="#f97316" stroke="#fff3bf" strokeWidth="2" />
          <path d="M66 48 L80 37 L77 48 L80 59 Z" fill="#fbbf24" stroke="#fff3bf" strokeWidth="1.8" />
          <circle cx="36" cy="46" r="3.5" fill="#ffffff" />
          <circle cx="35.5" cy="46" r="1.8" fill="#0f172a" />
        </svg>

        <h1 className="text-2xl md:text-4xl font-black text-[#fff8db] drop-shadow mb-2">
          Bắn Cá Khảo Bài — Đấu Trường 4 Đội Multiplayer
        </h1>
        <p className="text-sm md:text-base text-sky-200 max-w-2xl mx-auto mb-5">
          4 đội kết nối thời gian thực trên 4 thiết bị riêng. <strong>Đạn = Điểm (300 balance khởi đầu)</strong>,
          cướp quyền khảo bài chung, tấn công bom và bảng điều khiển Quản Trò toàn quyền.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-4">
          <label htmlFor="lobby-room-input" className="text-sm font-bold text-amber-200">
            Mã phòng chơi:
          </label>
          <input
            id="lobby-room-input"
            type="text"
            maxLength={16}
            value={roomId}
            onChange={(e) => setRoomId(e.target.value.toUpperCase())}
            className="px-4 py-2 rounded-xl bg-[#051820] border-2 border-amber-500/70 text-amber-200 font-led text-lg font-extrabold tracking-wider w-44 text-center"
            placeholder="LOP10A"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-5 px-3 py-2 rounded-2xl bg-[#051820]/85 border border-amber-500/35 text-xs">
          {user ? (
            <>
              <span className="text-emerald-300 font-bold">
                Cloud đã kết nối: {profile?.displayName || user.displayName || user.email}
                {profile?.role === 'admin' ? ' (Admin)' : ''}
              </span>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="px-3 py-1 rounded-lg bg-slate-800 border border-slate-500 text-slate-200 font-bold cursor-pointer"
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <span className="text-sky-200">
                Giáo viên đăng nhập Google để đồng bộ ngân hàng câu hỏi &amp; lịch sử trận Cloud:
              </span>
              <button
                type="button"
                data-testid="btn-google-signin-lobby"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="px-3.5 py-1.5 rounded-xl bg-amber-900/90 border border-amber-400 text-amber-100 font-extrabold cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'Đang đăng nhập...' : 'Đăng nhập Google'}
              </button>
            </>
          )}
          {authError && <span className="text-rose-300 font-semibold w-full">{authError}</span>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6 text-left">
          {roles.map((item) => {
            const active = selectedRole === item.role;
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => setSelectedRole(item.role)}
                style={{
                  borderColor: active ? item.border : 'rgba(148, 163, 184, 0.25)',
                  background: active ? 'rgba(12, 48, 58, 0.96)' : 'rgba(5, 22, 29, 0.85)',
                  boxShadow: active ? `0 0 18px ${item.border}44` : 'none',
                }}
                className="p-3.5 rounded-2xl border-2 transition cursor-pointer"
              >
                <div className="font-extrabold text-sm md:text-base mb-1" style={{ color: item.accent }}>
                  {item.label}
                </div>
                <div className="text-xs text-slate-300 leading-snug">{item.desc}</div>
              </button>
            );
          })}
        </div>

        <button
          id="btn-join-room"
          type="submit"
          className="btn-gold-arcade px-8 py-3.5 rounded-2xl text-lg cursor-pointer"
        >
          Vào phòng đấu ngay
        </button>
      </form>
    </div>
  );
};
