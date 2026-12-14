import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Monitor,
  Power,
  RefreshCw,
  Shield,
  Unlock,
  Users,
} from 'lucide-react';
import { getApiHeaders, getApiUrl } from '../net/apiConfig.ts';
import type { GameClient } from '../net/GameClient.ts';

export interface AccountRow {
  username: 'admin' | 'red' | 'blue' | 'yellow' | 'green';
  displayName: string;
  role: string;
  teamId: number | null;
  locked: boolean;
  lastLoginAt: number | null;
  online: boolean;
  activeConnections: number;
}

interface AccountManagerTabProps {
  client: GameClient;
  activeTeamCount: 3 | 4;
  onToast: (msg: string) => void;
}

export const AccountManagerTab: React.FC<AccountManagerTabProps> = ({
  client,
  activeTeamCount,
  onToast,
}) => {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [singleDevicePerTeam, setSingleDevicePerTeam] = useState(true);
  const [projectorPin, setProjectorPin] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch(getApiUrl('/api/auth/accounts'), {
        credentials: 'include',
        headers: getApiHeaders(),
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      if (typeof data.singleDevicePerTeam === 'boolean') {
        setSingleDevicePerTeam(data.singleDevicePerTeam);
      }
      if (typeof data.projectorPin === 'string') {
        setProjectorPin(data.projectorPin);
      }
    } catch {
      onToast('Không thể tải danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    return client.onMessage((type, payload) => {
      if (type === 'admin:accounts_updated') {
        if (Array.isArray(payload?.accounts)) {
          setAccounts(payload.accounts);
        }
        if (typeof payload?.singleDevicePerTeam === 'boolean') {
          setSingleDevicePerTeam(payload.singleDevicePerTeam);
        }
      }
    });
  }, [client]);

  const safeJson = async (res: Response): Promise<any> => {
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) return null;
    try {
      return await res.json();
    } catch {
      return null;
    }
  };

  const handleToggleLock = async (acc: AccountRow) => {
    setBusyUser(acc.username);
    try {
      const res = await fetch(getApiUrl(`/api/auth/accounts/${acc.username}/lock`), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ locked: !acc.locked }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data) {
        onToast(data?.error || 'Không thể cập nhật trạng thái khóa.');
        return;
      }
      if (Array.isArray(data.accounts)) setAccounts(data.accounts);
      onToast(
        acc.locked
          ? `Đã mở khóa tài khoản ${acc.displayName}.`
          : `Đã khóa & ngắt kết nối ${acc.displayName}.`
      );
    } catch {
      onToast('Lỗi kết nối khi cập nhật trạng thái khóa.');
    } finally {
      setBusyUser(null);
    }
  };

  const handleKick = async (acc: AccountRow) => {
    setBusyUser(acc.username);
    try {
      const res = await fetch(getApiUrl(`/api/auth/accounts/${acc.username}/kick`), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      const data = await safeJson(res);
      if (!res.ok || !data) {
        onToast(data?.error || 'Không thể đăng xuất từ xa.');
        return;
      }
      if (Array.isArray(data.accounts)) setAccounts(data.accounts);
      onToast(`Đã đăng xuất thiết bị của ${acc.displayName} khỏi phiên hiện tại.`);
    } catch {
      onToast('Lỗi kết nối khi đăng xuất thiết bị từ xa.');
    } finally {
      setBusyUser(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusyUser(resetTarget);
    try {
      const res = await fetch(getApiUrl(`/api/auth/accounts/${resetTarget}/reset-password`), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data) {
        onToast(data?.error || 'Đổi mật khẩu thất bại.');
        return;
      }
      if (Array.isArray(data.accounts)) setAccounts(data.accounts);
      onToast(`Đã đặt lại mật khẩu mới cho tài khoản ${resetTarget}.`);
      setResetTarget(null);
      setNewPassword('');
    } catch {
      onToast('Lỗi kết nối khi đặt lại mật khẩu.');
    } finally {
      setBusyUser(null);
    }
  };

  const handlePolicyUpdate = async (patch: {
    singleDevicePerTeam?: boolean;
    rotateProjectorPin?: boolean;
  }) => {
    try {
      const res = await fetch(getApiUrl('/api/auth/policy'), {
        method: 'POST',
        credentials: 'include',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      const data = await safeJson(res);
      if (!res.ok || !data) {
        onToast(data?.error || 'Không thể cập nhật chính sách.');
        return;
      }
      if (typeof data.singleDevicePerTeam === 'boolean') {
        setSingleDevicePerTeam(data.singleDevicePerTeam);
      }
      if (typeof data.projectorPin === 'string') {
        setProjectorPin(data.projectorPin);
      }
      onToast('Đã cập nhật chính sách kết nối & bảo mật.');
    } catch {
      onToast('Lỗi kết nối khi lưu chính sách.');
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      onToast('Trình duyệt không cho phép sao chép tự động.');
    }
  };

  const visibleAccounts = accounts.filter(
    (a) => a.username !== 'green' || activeTeamCount === 4
  );

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const isPrivateDevPreview =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');
  const projectorUrl = projectorPin ? `${baseUrl}/?projectorPin=${encodeURIComponent(projectorPin)}` : baseUrl;

  const teamAccent: Record<string, string> = {
    admin: '#fde047',
    red: '#ff6b78',
    blue: '#60a5fa',
    yellow: '#fde047',
    green: '#4ade80',
  };

  return (
    <div className="space-y-4">
      {/* Top Row: Quick Presentation Links + Session Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-amber-200 flex items-center gap-2">
              <Users className="w-5 h-5 text-cyan-300" />
              <span>Kết nối 3 thiết bị chơi trực tuyến</span>
            </h2>
            <button
              type="button"
              onClick={() => void loadAccounts()}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Làm mới</span>
            </button>
          </div>
          <p className="text-xs text-sky-200 leading-relaxed">
            Mở liên kết dưới đây trên 3 máy tính hoặc điện thoại của 3 đội, sau đó đăng nhập bằng tài khoản{' '}
            <strong className="text-rose-300">red</strong>,{' '}
            <strong className="text-sky-300">blue</strong>,{' '}
            <strong className="text-yellow-300">yellow</strong> và mật khẩu bạn đã thiết lập.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#051820] border border-cyan-500/40 text-xs text-cyan-200 font-led truncate">
              {baseUrl}/
            </code>
            <button
              type="button"
              onClick={() => void copyText('player-url', `${baseUrl}/`)}
              className="btn-gold-arcade px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'player-url' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedKey === 'player-url' ? 'Đã chép link' : 'Chép link vào game'}</span>
            </button>
          </div>
          {isPrivateDevPreview && (
            <div className="px-3 py-2 rounded-xl bg-amber-950/90 border border-amber-400/70 text-amber-100 text-[11px] leading-relaxed">
              <strong>Lưu ý:</strong> Link <code>ais-dev-...</code> là môi trường phát triển riêng của AI Studio nên máy tính khác sẽ không mở được. Để 3 đội vào chơi online, hãy mở bằng link sau khi deploy (Netlify / Render) hoặc link <strong>Share App</strong> (<code>ais-pre-...</code>).
            </div>
          )}
          <label className="flex items-center gap-2 pt-1 text-xs text-amber-100 cursor-pointer">
            <input
              type="checkbox"
              checked={singleDevicePerTeam}
              onChange={(e) => void handlePolicyUpdate({ singleDevicePerTeam: e.target.checked })}
            />
            <span>Chỉ cho phép 1 thiết bị điều khiển chủ động cho mỗi đội (khuyên bật khi thi đấu)</span>
          </label>
        </div>

        <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-sky-200 flex items-center gap-2">
              <Monitor className="w-5 h-5 text-sky-300" />
              <span>Màn hình Trình chiếu (Projector)</span>
            </h2>
            <button
              type="button"
              onClick={() => void handlePolicyUpdate({ rotateProjectorPin: true })}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-600 text-xs font-bold cursor-pointer"
            >
              Đổi mã PIN
            </button>
          </div>
          <p className="text-xs text-slate-300">
            Dùng mã PIN này khi mở màn hình máy chiếu lớn để hiển thị cả 3 đội mà không cần quyền Admin:
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="led-box rounded-xl px-4 py-1.5 flex items-center gap-2">
              <span className="text-[11px] text-sky-300 font-bold">PIN</span>
              <span data-testid="projector-pin-display" className="led-digits text-lg font-black tracking-widest">
                {projectorPin || '------'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void copyText('projector-url', projectorUrl)}
              className="px-3.5 py-2 rounded-xl bg-sky-800 border border-sky-400 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'projector-url' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedKey === 'projector-url' ? 'Đã chép link chiếu' : 'Chép link trình chiếu'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Account Table */}
      <div className="modal-ocean-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-amber-200 flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-300" />
            <span>ACCOUNT MANAGEMENT — QUẢN LÝ {visibleAccounts.length} TÀI KHOẢN HỆ THỐNG</span>
          </h2>
          <span className="text-xs text-slate-300">
            Mật khẩu được mã hóa scrypt ở máy chủ (không hiển thị mật khẩu hiện tại)
          </span>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-sky-200">Đang tải danh sách tài khoản...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-amber-500/30 text-slate-400 font-bold">
                  <th className="py-2.5 px-3">Username</th>
                  <th className="py-2.5 px-3">Vai trò / Đội</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 px-3">Đăng nhập gần nhất</th>
                  <th className="py-2.5 px-3 text-right">Thao tác Quản trị</th>
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((acc) => (
                  <tr
                    key={acc.username}
                    data-testid={`account-row-${acc.username}`}
                    className="border-b border-slate-800/80 hover:bg-[#082c36]/60"
                  >
                    <td className="py-3 px-3 font-led font-black text-sm" style={{ color: teamAccent[acc.username] || '#fff' }}>
                      {acc.username}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-white">{acc.displayName}</div>
                      <div className="text-[11px] text-slate-400">
                        {acc.teamId === null ? 'Quản trị toàn hệ thống' : `Team ID: ${acc.teamId} (${acc.role})`}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[11px] ${
                            acc.online
                              ? 'bg-emerald-900/90 text-emerald-200 border border-emerald-400/50'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {acc.online ? `ONLINE (${acc.activeConnections})` : 'OFFLINE'}
                        </span>
                        {acc.locked && (
                          <span className="px-2 py-0.5 rounded bg-rose-900 text-rose-100 font-black text-[11px]">
                            ĐANG KHÓA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-led text-slate-300">
                      {acc.lastLoginAt
                        ? new Date(acc.lastLoginAt).toLocaleString('vi-VN')
                        : 'Chưa đăng nhập'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          data-testid={`btn-reset-pwd-${acc.username}`}
                          disabled={busyUser === acc.username}
                          onClick={() => {
                            setResetTarget(acc.username);
                            setNewPassword('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-900/90 border border-amber-400/60 text-amber-100 font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Đặt lại MK</span>
                        </button>

                        {acc.username !== 'admin' && (
                          <>
                            <button
                              type="button"
                              data-testid={`btn-lock-${acc.username}`}
                              disabled={busyUser === acc.username}
                              onClick={() => void handleToggleLock(acc)}
                              className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer ${
                                acc.locked
                                  ? 'bg-emerald-800 border-emerald-400 text-emerald-100'
                                  : 'bg-rose-950 border-rose-400/70 text-rose-100'
                              }`}
                            >
                              {acc.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                              <span>{acc.locked ? 'Mở khóa' : 'Khóa'}</span>
                            </button>

                            <button
                              type="button"
                              data-testid={`btn-kick-${acc.username}`}
                              disabled={busyUser === acc.username || !acc.online}
                              onClick={() => void handleKick(acc)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-500 text-slate-200 font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>Đăng xuất từ xa</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleResetPassword}
            className="modal-ocean-card rounded-2xl max-w-md w-full p-5 space-y-4 text-xs"
          >
            <h3 className="text-base font-black text-amber-200">
              Đặt lại mật khẩu cho tài khoản: <span className="uppercase">{resetTarget}</span>
            </h3>
            <p className="text-slate-300">
              Thao tác này sẽ thu hồi phiên đăng nhập cũ và ngắt kết nối thiết bị hiện tại (nếu là tài khoản đội).
            </p>
            <label className="block">
              <span className="font-bold text-sky-200">
                Mật khẩu mới ({resetTarget === 'admin' ? 'tối thiểu 6 ký tự' : 'tối thiểu 4 ký tự'})
              </span>
              <input
                data-testid="input-reset-new-password"
                type="text"
                required
                minLength={resetTarget === 'admin' ? 6 : 4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới..."
                className="w-full mt-1 px-3 py-2 rounded-xl bg-[#051820] border border-amber-500/60 text-white font-led"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setNewPassword('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-500 font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                data-testid="btn-confirm-reset-password"
                type="submit"
                disabled={busyUser === resetTarget}
                className="btn-gold-arcade px-5 py-2 rounded-xl cursor-pointer"
              >
                Lưu mật khẩu mới
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
