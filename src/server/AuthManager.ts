import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ClientRole, TeamId } from '../engine/types.ts';

export type ManagedUsername = 'admin' | 'red' | 'blue' | 'yellow' | 'green';

export interface AccountRecord {
  username: ManagedUsername;
  displayName: string;
  role: ClientRole;
  teamId: TeamId | null;
  passwordSalt: string;
  passwordHash: string;
  locked: boolean;
  tokenVersion: number;
  lastLoginAt: number | null;
}

export interface AuthStoreData {
  initialized: boolean;
  singleDevicePerTeam: boolean;
  projectorPin: string;
  accounts: Record<string, AccountRecord>;
}

export interface SessionTokenPayload {
  sub: ManagedUsername;
  role: ClientRole;
  teamId: TeamId | null;
  tv: number; // tokenVersion
  exp: number;
  kind: 'session' | 'ws';
}

export interface PublicAccountView {
  username: ManagedUsername;
  displayName: string;
  role: ClientRole;
  teamId: TeamId | null;
  locked: boolean;
  lastLoginAt: number | null;
  online: boolean;
  activeConnections: number;
}

const VALID_USERNAMES: ManagedUsername[] = ['admin', 'red', 'blue', 'yellow', 'green'];

const USERNAME_META: Record<
  ManagedUsername,
  { displayName: string; role: ClientRole; teamId: TeamId | null }
> = {
  admin: { displayName: 'Quản Trò (Admin)', role: 'admin', teamId: null },
  red: { displayName: 'Đội Đỏ', role: 'team0', teamId: 0 },
  blue: { displayName: 'Đội Xanh Dương', role: 'team1', teamId: 1 },
  yellow: { displayName: 'Đội Vàng', role: 'team2', teamId: 2 },
  green: { displayName: 'Đội Xanh Lá', role: 'team3', teamId: 3 },
};

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!password || !salt || !expectedHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export class AuthManager {
  private readonly dataDir: string;
  private readonly storePath: string;
  private readonly sessionSecret: Buffer;
  private store: AuthStoreData;

  constructor(dataDir: string) {
    this.dataDir = path.resolve(dataDir);
    this.storePath = path.resolve(this.dataDir, 'auth-accounts.json');
    this.assertInsideDataDir(this.storePath);

    const envSecret = process.env.SESSION_SECRET?.trim();
    this.sessionSecret = envSecret
      ? crypto.createHash('sha256').update(envSecret).digest()
      : crypto.randomBytes(32);

    this.store = this.loadStore();
    this.applyEnvAdminOverride();
  }

  private assertInsideDataDir(targetPath: string): void {
    const resolved = path.resolve(targetPath);
    if (!resolved.startsWith(this.dataDir + path.sep)) {
      throw new Error('Invalid auth persistence path outside data directory');
    }
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  private createEmptyStore(): AuthStoreData {
    return {
      initialized: false,
      singleDevicePerTeam: true,
      projectorPin: String(Math.floor(100000 + crypto.randomInt(900000))),
      accounts: {},
    };
  }

  private loadStore(): AuthStoreData {
    try {
      this.assertInsideDataDir(this.storePath);
      if (!fs.existsSync(this.storePath)) {
        return this.createEmptyStore();
      }
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      return {
        initialized: Boolean(parsed.initialized),
        singleDevicePerTeam:
          typeof parsed.singleDevicePerTeam === 'boolean' ? parsed.singleDevicePerTeam : true,
        projectorPin:
          typeof parsed.projectorPin === 'string' && parsed.projectorPin.length >= 4
            ? parsed.projectorPin
            : String(Math.floor(100000 + crypto.randomInt(900000))),
        accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
      };
    } catch {
      return this.createEmptyStore();
    }
  }

  private saveStore(): void {
    try {
      this.ensureDataDir();
      this.assertInsideDataDir(this.storePath);
      fs.writeFileSync(this.storePath, JSON.stringify(this.store, null, 2), 'utf8');
    } catch {
      // Non-fatal on read-only edge envs; memory store remains authoritative
    }
  }

  private applyEnvAdminOverride(): void {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (!envPass) return;
    const { salt, hash } = hashPassword(envPass);
    const prev = this.store.accounts.admin;
    this.store.accounts.admin = {
      username: 'admin',
      displayName: USERNAME_META.admin.displayName,
      role: 'admin',
      teamId: null,
      passwordSalt: salt,
      passwordHash: hash,
      locked: false,
      tokenVersion: prev?.tokenVersion ?? 1,
      lastLoginAt: prev?.lastLoginAt ?? null,
    };
    this.store.initialized = true;
    this.saveStore();
  }

  public isInitialized(): boolean {
    return this.store.initialized && Boolean(this.store.accounts.admin?.passwordHash);
  }

  public getSingleDevicePerTeam(): boolean {
    return this.store.singleDevicePerTeam;
  }

  public setSingleDevicePerTeam(enabled: boolean): void {
    this.store.singleDevicePerTeam = enabled;
    this.saveStore();
  }

  public getProjectorPin(): string {
    return this.store.projectorPin;
  }

  public rotateProjectorPin(): string {
    this.store.projectorPin = String(Math.floor(100000 + crypto.randomInt(900000)));
    this.saveStore();
    return this.store.projectorPin;
  }

  public verifyProjectorPin(pin: string): boolean {
    const clean = String(pin || '').trim();
    if (!clean || !this.store.projectorPin) return false;
    const a = Buffer.from(clean);
    const b = Buffer.from(this.store.projectorPin);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  public setupInitialAccounts(params: {
    adminPassword: string;
    redPassword: string;
    bluePassword: string;
    yellowPassword: string;
    greenPassword?: string;
  }): { ok: true } | { ok: false; error: string } {
    if (this.isInitialized()) {
      return { ok: false, error: 'Hệ thống tài khoản đã được thiết lập trước đó.' };
    }

    const adminPass = String(params.adminPassword || '').trim();
    const redPass = String(params.redPassword || '').trim();
    const bluePass = String(params.bluePassword || '').trim();
    const yellowPass = String(params.yellowPassword || '').trim();
    const greenPass = String(params.greenPassword || yellowPass || '').trim();

    if (adminPass.length < 6) {
      return { ok: false, error: 'Mật khẩu Admin phải có ít nhất 6 ký tự.' };
    }
    if (redPass.length < 4 || bluePass.length < 4 || yellowPass.length < 4) {
      return { ok: false, error: 'Mật khẩu các đội chơi phải có ít nhất 4 ký tự.' };
    }

    const createRec = (username: ManagedUsername, pass: string): AccountRecord => {
      const meta = USERNAME_META[username];
      const { salt, hash } = hashPassword(pass);
      return {
        username,
        displayName: meta.displayName,
        role: meta.role,
        teamId: meta.teamId,
        passwordSalt: salt,
        passwordHash: hash,
        locked: false,
        tokenVersion: 1,
        lastLoginAt: null,
      };
    };

    this.store.accounts = {
      admin: createRec('admin', adminPass),
      red: createRec('red', redPass),
      blue: createRec('blue', bluePass),
      yellow: createRec('yellow', yellowPass),
      green: createRec('green', greenPass),
    };
    this.store.initialized = true;
    this.saveStore();
    return { ok: true };
  }

  public authenticate(
    rawUsername: string,
    rawPassword: string,
    expectedArea?: 'player' | 'admin'
  ): { ok: true; account: AccountRecord } | { ok: false; status: number; error: string } {
    if (!this.isInitialized()) {
      return {
        ok: false,
        status: 409,
        error: 'Hệ thống chưa được thiết lập tài khoản lần đầu.',
      };
    }

    const username = String(rawUsername || '').trim().toLowerCase() as ManagedUsername;
    if (!VALID_USERNAMES.includes(username)) {
      return { ok: false, status: 401, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    }

    if (expectedArea === 'admin' && username !== 'admin') {
      return { ok: false, status: 403, error: 'Tài khoản đội chơi không được đăng nhập ở cổng Admin.' };
    }
    if (expectedArea === 'player' && username === 'admin') {
      return { ok: false, status: 403, error: 'Tài khoản Admin phải đăng nhập ở khu vực ADMIN LOGIN.' };
    }

    const rec = this.store.accounts[username];
    if (!rec) {
      return { ok: false, status: 401, error: 'Tài khoản chưa tồn tại.' };
    }
    if (rec.locked) {
      return { ok: false, status: 403, error: 'Tài khoản này đang bị Quản trò khóa.' };
    }
    if (!verifyPassword(String(rawPassword || ''), rec.passwordSalt, rec.passwordHash)) {
      return { ok: false, status: 401, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    }

    rec.lastLoginAt = Date.now();
    this.saveStore();
    return { ok: true, account: rec };
  }

  public signToken(
    account: Pick<AccountRecord, 'username' | 'role' | 'teamId' | 'tokenVersion'>,
    kind: 'session' | 'ws',
    ttlSec: number
  ): string {
    const payload: SessionTokenPayload = {
      sub: account.username,
      role: account.role,
      teamId: account.teamId,
      tv: account.tokenVersion,
      exp: Date.now() + ttlSec * 1000,
      kind,
    };
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.sessionSecret).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  public signProjectorToken(ttlSec = 12 * 3600): string {
    const payload = {
      sub: 'projector',
      role: 'projector' as ClientRole,
      teamId: null,
      tv: 1,
      exp: Date.now() + ttlSec * 1000,
      kind: 'ws' as const,
      pinHash: crypto.createHash('sha256').update(this.store.projectorPin).digest('hex').slice(0, 16),
    };
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.sessionSecret).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  public verifyToken(token: string):
    | { ok: true; payload: SessionTokenPayload & { isProjector?: boolean } }
    | { ok: false; status: number; error: string } {
    if (!token || typeof token !== 'string') {
      return { ok: false, status: 401, error: 'Thiếu token xác thực.' };
    }
    const parts = token.split('.');
    if (parts.length !== 2) {
      return { ok: false, status: 401, error: 'Token không hợp lệ.' };
    }
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(body)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, status: 401, error: 'Chữ ký token không hợp lệ.' };
    }

    let parsed: SessionTokenPayload & { pinHash?: string };
    try {
      parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
      return { ok: false, status: 401, error: 'Nội dung token bị hỏng.' };
    }

    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return { ok: false, status: 401, error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' };
    }

    if (parsed.role === 'projector') {
      const currentPinHash = crypto
        .createHash('sha256')
        .update(this.store.projectorPin)
        .digest('hex')
        .slice(0, 16);
      if (parsed.pinHash !== currentPinHash) {
        return { ok: false, status: 401, error: 'Mã trình chiếu đã thay đổi.' };
      }
      return { ok: true, payload: { ...parsed, isProjector: true } };
    }

    const rec = this.store.accounts[parsed.sub];
    if (!rec) {
      return { ok: false, status: 401, error: 'Tài khoản không còn tồn tại.' };
    }
    if (rec.locked) {
      return { ok: false, status: 403, error: 'Tài khoản đã bị Quản trò khóa.' };
    }
    if (rec.tokenVersion !== parsed.tv) {
      return { ok: false, status: 401, error: 'Phiên đăng nhập đã bị thu hồi từ xa.' };
    }

    return {
      ok: true,
      payload: {
        sub: rec.username,
        role: rec.role,
        teamId: rec.teamId,
        tv: rec.tokenVersion,
        exp: parsed.exp,
        kind: parsed.kind,
      },
    };
  }

  public getAccount(username: string): AccountRecord | null {
    return this.store.accounts[username] || null;
  }

  public setAccountLocked(username: ManagedUsername, locked: boolean): AccountRecord | null {
    if (username === 'admin') return null; // Never lock the admin account
    const rec = this.store.accounts[username];
    if (!rec) return null;
    rec.locked = locked;
    if (locked) {
      rec.tokenVersion += 1;
    }
    this.saveStore();
    return rec;
  }

  public revokeAccountSessions(username: ManagedUsername): AccountRecord | null {
    const rec = this.store.accounts[username];
    if (!rec) return null;
    rec.tokenVersion += 1;
    this.saveStore();
    return rec;
  }

  public resetPassword(
    username: ManagedUsername,
    newPassword: string
  ): { ok: true; account: AccountRecord } | { ok: false; error: string } {
    const clean = String(newPassword || '').trim();
    const minLen = username === 'admin' ? 6 : 4;
    if (clean.length < minLen) {
      return { ok: false, error: `Mật khẩu mới phải có ít nhất ${minLen} ký tự.` };
    }
    if (username === 'admin' && process.env.ADMIN_PASSCODE?.trim()) {
      return { ok: false, error: 'ADMIN_PASSCODE đang được cố định qua biến môi trường.' };
    }
    let rec = this.store.accounts[username];
    if (!rec) {
      const meta = USERNAME_META[username];
      const { salt, hash } = hashPassword(clean);
      rec = {
        username,
        displayName: meta.displayName,
        role: meta.role,
        teamId: meta.teamId,
        passwordSalt: salt,
        passwordHash: hash,
        locked: false,
        tokenVersion: 1,
        lastLoginAt: null,
      };
      this.store.accounts[username] = rec;
    } else {
      const { salt, hash } = hashPassword(clean);
      rec.passwordSalt = salt;
      rec.passwordHash = hash;
      rec.tokenVersion += 1;
    }
    this.saveStore();
    return { ok: true, account: rec };
  }

  public listPublicAccounts(
    connectionStats: Record<string, { count: number }>
  ): PublicAccountView[] {
    const order: ManagedUsername[] = ['admin', 'red', 'blue', 'yellow', 'green'];
    return order
      .map((uname) => this.store.accounts[uname])
      .filter((rec): rec is AccountRecord => Boolean(rec))
      .map((rec) => {
        const stats = connectionStats[rec.username] || { count: 0 };
        return {
          username: rec.username,
          displayName: rec.displayName,
          role: rec.role,
          teamId: rec.teamId,
          locked: rec.locked,
          lastLoginAt: rec.lastLoginAt,
          online: stats.count > 0,
          activeConnections: stats.count,
        };
      });
  }
}
