import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Monitor, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.tsx';
import { OceanRenderer } from '../render/OceanRenderer.ts';

interface LoginScreenProps {
  initialRoomId: string;
  roomId: string;
  onChangeRoomId: (roomId: string) => void;
  sessionNotice?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  roomId,
  onChangeRoomId,
  sessionNotice,
}) => {
  const { initialized, authError, setupAccounts, login, loginProjector } = useAuth();

  // Player Login state (no role/team picker allowed!)
  const [playerUsername, setPlayerUsername] = useState('');
  const [playerPassword, setPlayerPassword] = useState('');
  const [showPlayerPwd, setShowPlayerPwd] = useState(false);
  const [playerBusy, setPlayerBusy] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);

  // Admin Login state
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPwd, setShowAdminPwd] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Projector PIN login state
  const [showProjectorForm, setShowProjectorForm] = useState(false);
  const [projectorPin, setProjectorPin] = useState('');
  const [projectorBusy, setProjectorBusy] = useState(false);
  const [projectorError, setProjectorError] = useState<string | null>(null);

  // First-Run Setup state (only shown when server has not been initialized yet)
  const [setupAdminPwd, setSetupAdminPwd] = useState('');
  const [setupRedPwd, setSetupRedPwd] = useState('');
  const [setupBluePwd, setSetupBluePwd] = useState('');
  const [setupYellowPwd, setSetupYellowPwd] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oceanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const pinFromUrl = sp.get('projectorPin');
    if (pinFromUrl && initialized) {
      setShowProjectorForm(true);
      setProjectorPin(pinFromUrl);
    }
  }, [initialized]);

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

  const handlePlayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlayerError(null);
    setPlayerBusy(true);
    try {
      const res = await login(playerUsername.trim(), playerPassword, 'player');
      if (!res.ok) {
        setPlayerError(res.error || 'Sai tài khoản hoặc mật khẩu đội chơi.');
      }
    } finally {
      setPlayerBusy(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminBusy(true);
    try {
      const res = await login(adminUsername.trim(), adminPassword, 'admin');
      if (!res.ok) {
        setAdminError(res.error || 'Sai thông tin đăng nhập Quản trò.');
      }
    } finally {
      setAdminBusy(false);
    }
  };

  const handleProjectorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProjectorError(null);
    setProjectorBusy(true);
    try {
      const res = await loginProjector(projectorPin.trim());
      if (!res.ok) {
        setProjectorError(res.error || 'Mã trình chiếu không đúng.');
      }
    } finally {
      setProjectorBusy(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    setSetupBusy(true);
    try {
      const res = await setupAccounts({
        adminPassword: setupAdminPwd,
        redPassword: setupRedPwd,
        bluePassword: setupBluePwd,
        yellowPassword: setupYellowPwd,
      });
      if (!res.ok) {
        setSetupError(res.error || 'Không thể thiết lập tài khoản.');
      }
    } finally {
      setSetupBusy(false);
    }
  };

  const generateQuickTeamCodes = () => {
    const rand = () => Math.random().toString(36).slice(2, 8).toUpperCase();
    setSetupRedPwd(rand());
    setSetupBluePwd(rand());
    setSetupYellowPwd(rand());
  };

  return (
    <div className="relative w-screen min-h-screen h-screen overflow-y-auto overflow-x-hidden flex items-center justify-center p-4 sm:p-6">
      <canvas ref={bgCanvasRef} className="fixed inset-0 w-full h-full pointer-events-none z-0" />
      <canvas ref={oceanCanvasRef} className="fixed inset-0 w-full h-full pointer-events-none z-[1]" />

      <div className="relative z-10 my-auto modal-ocean-card rounded-3xl max-w-5xl w-full p-5 sm:p-8 space-y-6">
        {/* Ocean Arcade Header */}
        <div className="text-center space-y-2">
          <svg className="w-14 h-14 mx-auto" viewBox="0 0 96 96" aria-hidden="true">
            <defs>
              <linearGradient id="crestGoldLogin" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff3bf" />
                <stop offset="50%" stopColor="#f5c84c" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
            </defs>
            <circle cx="48" cy="48" r="43" fill="#083340" stroke="url(#crestGoldLogin)" strokeWidth="5" />
            <path d="M24 50 C34 32, 58 32, 68 48 C58 64, 34 64, 24 50 Z" fill="#f97316" stroke="#fff3bf" strokeWidth="2" />
            <path d="M66 48 L80 37 L77 48 L80 59 Z" fill="#fbbf24" stroke="#fff3bf" strokeWidth="1.8" />
            <circle cx="36" cy="46" r="3.5" fill="#ffffff" />
            <circle cx="35.5" cy="46" r="1.8" fill="#0f172a" />
          </svg>

          <h1 className="text-2xl md:text-4xl font-black text-[#fff8db] tracking-tight">
            Bắn Cá Khảo Bài — Đấu Trường Đại Dương
          </h1>
          <p className="text-xs sm:text-sm text-sky-200 max-w-2xl mx-auto">
            Hệ thống thi đấu trực tuyến thời gian thực dành cho 3 đội chơi và Quản trò điều phối.
          </p>
        </div>

        {/* Room Code Bar */}
        <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 rounded-2xl bg-[#051820]/90 border border-amber-500/40 max-w-md mx-auto">
          <label htmlFor="login-room-input" className="text-xs sm:text-sm font-bold text-amber-200">
            Mã phòng đấu:
          </label>
          <input
            id="login-room-input"
            type="text"
            maxLength={16}
            value={roomId}
            onChange={(e) => onChangeRoomId(e.target.value.toUpperCase())}
            className="px-3 py-1.5 rounded-xl bg-[#031016] border-2 border-amber-500/70 text-amber-200 font-led text-base font-extrabold tracking-wider w-36 text-center"
            placeholder="LOP10A"
          />
        </div>

        {(sessionNotice || (authError && !playerError && !adminError && !projectorError)) && (
          <div
            role="alert"
            className="max-w-2xl mx-auto px-4 py-3 rounded-xl bg-rose-950/85 border border-rose-400/70 text-rose-100 text-xs sm:text-sm font-semibold text-center"
          >
            {sessionNotice || authError}
          </div>
        )}

        {!initialized ? (
          /* FIRST-RUN ADMIN + 3 TEAM INITIALIZATION FORM (No hardcoded passwords!) */
          <form
            onSubmit={handleSetupSubmit}
            className="arcade-station-well rounded-2xl p-5 sm:p-6 max-w-2xl mx-auto space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-200 font-black text-base sm:text-lg">
                <KeyRound className="w-5 h-5 text-amber-300" />
                <span>Thiết lập mật khẩu lần đầu cho buổi trình chiếu</span>
              </div>
              <button
                type="button"
                onClick={generateQuickTeamCodes}
                className="px-3 py-1.5 rounded-lg bg-cyan-900/90 border border-cyan-400/60 text-cyan-100 text-xs font-bold cursor-pointer"
              >
                Tạo mã ngẫu nhiên cho 3 đội
              </button>
            </div>
            <p className="text-xs text-sky-200 leading-relaxed">
              Thiết lập mật khẩu cho Quản trò (<code>admin</code>) và 3 đội chơi (<code>red</code>, <code>blue</code>, <code>yellow</code>). Sau bước này, chỉ Quản trò mới có quyền đổi mật khẩu hoặc khóa tài khoản.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block sm:col-span-2">
                <span className="font-bold text-amber-200">Mật khẩu Quản trò (admin) * — tối thiểu 6 ký tự</span>
                <input
                  data-testid="setup-admin-password"
                  type="password"
                  required
                  minLength={6}
                  value={setupAdminPwd}
                  onChange={(e) => setSetupAdminPwd(e.target.value)}
                  placeholder="Nhập mật khẩu riêng của Quản trò"
                  className="w-full mt-1 px-3 py-2.5 rounded-xl bg-[#051820] border border-amber-500/60 text-white"
                />
              </label>

              <label className="block">
                <span className="font-bold text-rose-300">Mật khẩu Đội Đỏ (username: red) *</span>
                <input
                  data-testid="setup-red-password"
                  type="text"
                  required
                  minLength={4}
                  value={setupRedPwd}
                  onChange={(e) => setSetupRedPwd(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-rose-500/50 text-white font-led"
                />
              </label>

              <label className="block">
                <span className="font-bold text-sky-300">Mật khẩu Đội Xanh (username: blue) *</span>
                <input
                  data-testid="setup-blue-password"
                  type="text"
                  required
                  minLength={4}
                  value={setupBluePwd}
                  onChange={(e) => setSetupBluePwd(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-sky-500/50 text-white font-led"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="font-bold text-yellow-300">Mật khẩu Đội Vàng (username: yellow) *</span>
                <input
                  data-testid="setup-yellow-password"
                  type="text"
                  required
                  minLength={4}
                  value={setupYellowPwd}
                  onChange={(e) => setSetupYellowPwd(e.target.value)}
                  placeholder="Tối thiểu 4 ký tự"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-yellow-500/50 text-white font-led"
                />
              </label>
            </div>

            {setupError && (
              <div className="px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-400 text-rose-100 text-xs font-semibold">
                {setupError}
              </div>
            )}

            <button
              data-testid="btn-setup-submit"
              type="submit"
              disabled={setupBusy}
              className="w-full btn-gold-arcade py-3 rounded-xl text-sm sm:text-base cursor-pointer"
            >
              {setupBusy ? 'Đang khởi tạo bảo mật...' : 'Lưu thiết lập & Vào Admin Dashboard'}
            </button>
          </form>
        ) : (
          /* TWO-ZONE AUTHENTICATED LOGIN: PLAYER LOGIN + ADMIN LOGIN */
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* PLAYER LOGIN */}
              <form
                onSubmit={handlePlayerSubmit}
                data-testid="player-login-form"
                className="arcade-station-well rounded-2xl p-5 flex flex-col justify-between gap-4 border-2 border-cyan-500/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 border-b border-cyan-500/25 pb-3">
                    <div className="w-9 h-9 rounded-xl bg-cyan-950 border border-cyan-400/60 flex items-center justify-center text-cyan-300 shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-cyan-200">PLAYER LOGIN</h2>
                      <p className="text-xs text-slate-300">Đăng nhập cho thiết bị của Đội Đỏ, Xanh Dương, Vàng</p>
                    </div>
                  </div>

                  <label className="block text-xs">
                    <span className="font-bold text-sky-200">Username đội chơi</span>
                    <input
                      data-testid="input-player-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={playerUsername}
                      onChange={(e) => setPlayerUsername(e.target.value)}
                      placeholder="red / blue / yellow"
                      className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#051820] border border-cyan-500/50 text-white text-sm focus:outline-none focus:border-amber-400"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="font-bold text-sky-200">Mật khẩu</span>
                    <div className="relative mt-1">
                      <input
                        data-testid="input-player-password"
                        type={showPlayerPwd ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={playerPassword}
                        onChange={(e) => setPlayerPassword(e.target.value)}
                        placeholder="Nhập mật khẩu do Quản trò cấp"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#051820] border border-cyan-500/50 text-white text-sm focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPlayerPwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Hiện/ẩn mật khẩu"
                      >
                        {showPlayerPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  {playerError && (
                    <div
                      data-testid="player-login-error"
                      className="px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-400/70 text-rose-100 text-xs font-semibold"
                    >
                      {playerError}
                    </div>
                  )}
                </div>

                <button
                  data-testid="btn-player-login"
                  type="submit"
                  disabled={playerBusy}
                  className="w-full py-3 rounded-xl bg-gradient-to-b from-cyan-400 to-teal-600 border-2 border-cyan-200 text-slate-950 font-black text-sm hover:brightness-105 disabled:opacity-50 cursor-pointer transition"
                >
                  {playerBusy ? 'Đang xác thực...' : 'Đăng nhập Đội Chơi'}
                </button>
              </form>

              {/* ADMIN LOGIN */}
              <form
                onSubmit={handleAdminSubmit}
                data-testid="admin-login-form"
                className="arcade-station-well rounded-2xl p-5 flex flex-col justify-between gap-4 border-2 border-amber-500/60"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 border-b border-amber-500/25 pb-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-950 border border-amber-400/70 flex items-center justify-center text-amber-300 shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-amber-200">ADMIN LOGIN</h2>
                      <p className="text-xs text-slate-300">Điều khiển trận đấu, câu hỏi, bão cá & quản lý tài khoản</p>
                    </div>
                  </div>

                  <label className="block text-xs">
                    <span className="font-bold text-amber-200">Tài khoản Quản trò</span>
                    <input
                      data-testid="input-admin-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      className="w-full mt-1 px-3.5 py-2.5 rounded-xl bg-[#051820] border border-amber-500/50 text-white text-sm focus:outline-none focus:border-amber-300"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="font-bold text-amber-200">Mật khẩu Quản trò</span>
                    <div className="relative mt-1">
                      <input
                        data-testid="input-admin-password"
                        type={showAdminPwd ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Nhập mật khẩu Admin"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-[#051820] border border-amber-500/50 text-white text-sm focus:outline-none focus:border-amber-300"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        aria-label="Hiện/ẩn mật khẩu Admin"
                      >
                        {showAdminPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  {adminError && (
                    <div
                      data-testid="admin-login-error"
                      className="px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-400/70 text-rose-100 text-xs font-semibold"
                    >
                      {adminError}
                    </div>
                  )}
                </div>

                <button
                  data-testid="btn-admin-login"
                  type="submit"
                  disabled={adminBusy}
                  className="w-full btn-gold-arcade py-3 rounded-xl text-sm cursor-pointer"
                >
                  {adminBusy ? 'Đang xác thực Admin...' : 'Đăng nhập Quản Trò'}
                </button>
              </form>
            </div>

            {/* Secondary Projector Display Mode (protected by Admin Projector PIN) */}
            <div className="pt-1 text-center">
              {!showProjectorForm ? (
                <button
                  type="button"
                  onClick={() => setShowProjectorForm(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Mở Màn Hình Trình Chiếu lớp học (Projector)</span>
                </button>
              ) : (
                <form
                  onSubmit={handleProjectorSubmit}
                  className="max-w-lg mx-auto p-3.5 rounded-2xl bg-[#051820]/90 border border-sky-500/40 flex flex-wrap items-center justify-center gap-2.5 text-xs"
                >
                  <Lock className="w-4 h-4 text-sky-300 shrink-0" />
                  <input
                    type="text"
                    required
                    value={projectorPin}
                    onChange={(e) => setProjectorPin(e.target.value)}
                    placeholder="Nhập mã PIN trình chiếu từ Admin"
                    className="px-3 py-1.5 rounded-lg bg-[#031016] border border-sky-500/50 text-white font-led w-56"
                  />
                  <button
                    type="submit"
                    disabled={projectorBusy}
                    className="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {projectorBusy ? 'Đang mở...' : 'Vào Trình Chiếu'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProjectorForm(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
                  >
                    Đóng
                  </button>
                  {projectorError && (
                    <div className="w-full text-rose-300 font-semibold">{projectorError}</div>
                  )}
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
