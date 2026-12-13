import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import {
  createDefaultConfig,
  createDefaultQuestions,
  validateQuestionInput,
} from './src/engine/AdminManager.ts';
import { NetworkManager } from './src/engine/NetworkManager.ts';
import type { ClientRole, GameConfig, QuizQuestion, TeamId } from './src/engine/types.ts';
import { AuthManager, type ManagedUsername } from './src/server/AuthManager.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const CONFIG_FILE = path.resolve(DATA_DIR, 'admin-config.json');
const QUESTIONS_FILE = path.resolve(DATA_DIR, 'question-bank.json');
const SESSION_COOKIE_NAME = 'fqb_session';
const VALID_MANAGED_USERS: ManagedUsername[] = ['admin', 'red', 'blue', 'yellow', 'green'];

interface AuthenticatedRequest extends Request {
  authUser?: {
    username: string;
    role: ClientRole;
    teamId: TeamId | null;
    tokenVersion: number;
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function assertInsideDataDir(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid persistence path outside data directory');
  }
}

function loadConfigFromDisk(): GameConfig | null {
  try {
    assertInsideDataDir(CONFIG_FILE);
    if (!fs.existsSync(CONFIG_FILE)) return null;
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    return JSON.parse(raw) as GameConfig;
  } catch {
    return null;
  }
}

function saveConfigToDisk(config: GameConfig): void {
  try {
    ensureDataDir();
    assertInsideDataDir(CONFIG_FILE);
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only edge envs
  }
}

function loadQuestionsFromDisk(): QuizQuestion[] {
  try {
    assertInsideDataDir(QUESTIONS_FILE);
    if (!fs.existsSync(QUESTIONS_FILE)) {
      const defaults = createDefaultQuestions();
      saveQuestionsToDisk(defaults);
      return defaults;
    }
    const raw = fs.readFileSync(QUESTIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as QuizQuestion[];
    }
    return createDefaultQuestions();
  } catch {
    return createDefaultQuestions();
  }
}

function saveQuestionsToDisk(questions: QuizQuestion[]): void {
  try {
    ensureDataDir();
    assertInsideDataDir(QUESTIONS_FILE);
    fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(questions, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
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

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || xfProto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=43200',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

function checkCsrfGuard(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  if (String(req.headers.authorization || '').startsWith('Bearer ')) return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const configured = String(process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configured.length > 0) {
    return configured.some((pattern) => {
      if (pattern === '*') return true;
      if (pattern.startsWith('https://*.')) {
        const suffix = pattern.slice('https://*.'.length);
        return parsed.protocol === 'https:' && (parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`));
      }
      return origin === pattern.replace(/\/+$/, '');
    });
  }

  // Default classroom-safe split-hosting origins: localhost, APP_URL, and *.netlify.app
  if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
  if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.netlify.app')) return true;
  if (process.env.APP_URL) {
    try {
      if (new URL(process.env.APP_URL).origin === origin) return true;
    } catch {}
  }
  return false;
}

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedCorsOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  const authManager = new AuthManager(DATA_DIR);
  const networkManager = new NetworkManager(
    {
      loadConfig: loadConfigFromDisk,
      saveConfig: saveConfigToDisk,
      loadQuestions: loadQuestionsFromDisk,
      saveQuestions: saveQuestionsToDisk,
    },
    authManager
  );

  // Pre-create default classroom room
  networkManager.getOrCreateRoom('LOP10A');

  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!checkCsrfGuard(req)) {
      res.status(403).json({ error: 'Yêu cầu bị từ chối bởi chính sách bảo vệ CSRF.' });
      return;
    }
    const token = extractToken(req);
    const verified = authManager.verifyToken(token);
    if (!verified.ok) {
      res.status(verified.status).json({ error: verified.error });
      return;
    }
    req.authUser = {
      username: verified.payload.sub,
      role: verified.payload.role,
      teamId: verified.payload.teamId,
      tokenVersion: verified.payload.tv,
    };
    next();
  };

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (req.authUser?.role !== 'admin') {
        res.status(403).json({ error: 'Chỉ Quản trò (Admin) mới có quyền truy cập.' });
        return;
      }
      next();
    });
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, time: Date.now() });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      initialized: authManager.isInitialized(),
      envManagedAdmin: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      singleDevicePerTeam: authManager.getSingleDevicePerTeam(),
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    if (!checkCsrfGuard(req)) {
      res.status(403).json({ error: 'CSRF check failed.' });
      return;
    }
    const result = authManager.setupInitialAccounts({
      adminPassword: String(req.body?.adminPassword || ''),
      redPassword: String(req.body?.redPassword || ''),
      bluePassword: String(req.body?.bluePassword || ''),
      yellowPassword: String(req.body?.yellowPassword || ''),
      greenPassword: req.body?.greenPassword ? String(req.body.greenPassword) : undefined,
    });
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    const adminRec = authManager.getAccount('admin')!;
    const sessionToken = authManager.signToken(adminRec, 'session', 12 * 3600);
    const wsToken = authManager.signToken(adminRec, 'ws', 12 * 3600);
    setSessionCookie(req, res, sessionToken);
    res.json({
      ok: true,
      user: {
        username: adminRec.username,
        displayName: adminRec.displayName,
        role: adminRec.role,
        teamId: adminRec.teamId,
      },
      wsToken,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkCsrfGuard(req)) {
      res.status(403).json({ error: 'CSRF check failed.' });
      return;
    }
    const username = String(req.body?.username || '');
    const password = String(req.body?.password || '');
    const area = req.body?.area === 'admin' ? 'admin' : req.body?.area === 'player' ? 'player' : undefined;

    const authRes = authManager.authenticate(username, password, area);
    if (!authRes.ok) {
      res.status(authRes.status).json({ error: authRes.error });
      return;
    }

    const rec = authRes.account;
    const sessionToken = authManager.signToken(rec, 'session', 12 * 3600);
    const wsToken = authManager.signToken(rec, 'ws', 12 * 3600);
    setSessionCookie(req, res, sessionToken);
    res.json({
      ok: true,
      user: {
        username: rec.username,
        displayName: rec.displayName,
        role: rec.role,
        teamId: rec.teamId,
      },
      wsToken,
    });
  });

  app.post('/api/auth/projector', (req, res) => {
    if (!checkCsrfGuard(req)) {
      res.status(403).json({ error: 'CSRF check failed.' });
      return;
    }
    if (!authManager.isInitialized()) {
      res.status(409).json({ error: 'Hệ thống chưa được Quản trò thiết lập lần đầu.' });
      return;
    }
    const pin = String(req.body?.pin || '');
    if (!authManager.verifyProjectorPin(pin)) {
      res.status(401).json({ error: 'Mã trình chiếu (Projector PIN) không chính xác.' });
      return;
    }
    const wsToken = authManager.signProjectorToken(12 * 3600);
    setSessionCookie(req, res, wsToken);
    res.json({
      ok: true,
      user: {
        username: 'projector',
        displayName: 'Màn Hình Trình Chiếu',
        role: 'projector' as ClientRole,
        teamId: null,
      },
      wsToken,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractToken(req);
    if (!token) {
      res.json({ authenticated: false, initialized: authManager.isInitialized() });
      return;
    }
    const verified = authManager.verifyToken(token);
    if (!verified.ok) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false, initialized: authManager.isInitialized() });
      return;
    }

    if (verified.payload.role === 'projector') {
      const wsToken = authManager.signProjectorToken(12 * 3600);
      res.json({
        authenticated: true,
        initialized: authManager.isInitialized(),
        user: {
          username: 'projector',
          displayName: 'Màn Hình Trình Chiếu',
          role: 'projector' as ClientRole,
          teamId: null,
        },
        wsToken,
      });
      return;
    }

    const rec = authManager.getAccount(verified.payload.sub);
    if (!rec) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false, initialized: authManager.isInitialized() });
      return;
    }
    const wsToken = authManager.signToken(rec, 'ws', 12 * 3600);
    res.json({
      authenticated: true,
      initialized: authManager.isInitialized(),
      user: {
        username: rec.username,
        displayName: rec.displayName,
        role: rec.role,
        teamId: rec.teamId,
      },
      wsToken,
    });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    if (!checkCsrfGuard(req)) {
      res.status(403).json({ error: 'CSRF check failed.' });
      return;
    }
    const token = extractToken(req);
    if (token) {
      const verified = authManager.verifyToken(token);
      if (verified.ok && verified.payload.role !== 'projector') {
        networkManager.disconnectByUsername(verified.payload.sub, 'Bạn đã đăng xuất.');
      }
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Admin Account Management endpoints
  app.get('/api/auth/accounts', requireAdmin, (_req, res) => {
    const accounts = authManager.listPublicAccounts(networkManager.getConnectionStats());
    res.json({
      accounts,
      singleDevicePerTeam: authManager.getSingleDevicePerTeam(),
      projectorPin: authManager.getProjectorPin(),
    });
  });

  app.post('/api/auth/accounts/:username/lock', requireAdmin, (req, res) => {
    const username = String(req.params.username || '').toLowerCase() as ManagedUsername;
    if (!VALID_MANAGED_USERS.includes(username) || username === 'admin') {
      res.status(400).json({ error: 'Không thể khóa tài khoản này.' });
      return;
    }
    const locked = Boolean(req.body?.locked);
    const updated = authManager.setAccountLocked(username, locked);
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }
    if (locked) {
      networkManager.disconnectByUsername(username, 'Tài khoản của bạn đã bị Quản trò khóa.');
    }
    networkManager.notifyAdminsAccountsUpdated();
    res.json({
      ok: true,
      accounts: authManager.listPublicAccounts(networkManager.getConnectionStats()),
    });
  });

  app.post('/api/auth/accounts/:username/reset-password', requireAdmin, (req, res) => {
    const username = String(req.params.username || '').toLowerCase() as ManagedUsername;
    if (!VALID_MANAGED_USERS.includes(username)) {
      res.status(400).json({ error: 'Tài khoản không hợp lệ.' });
      return;
    }
    const newPassword = String(req.body?.password || '');
    const result = authManager.resetPassword(username, newPassword);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    if (username !== 'admin') {
      networkManager.disconnectByUsername(
        username,
        'Quản trò đã đặt lại mật khẩu. Vui lòng đăng nhập lại.'
      );
    }
    networkManager.notifyAdminsAccountsUpdated();
    res.json({
      ok: true,
      accounts: authManager.listPublicAccounts(networkManager.getConnectionStats()),
    });
  });

  app.post('/api/auth/accounts/:username/kick', requireAdmin, (req, res) => {
    const username = String(req.params.username || '').toLowerCase() as ManagedUsername;
    if (!VALID_MANAGED_USERS.includes(username) || username === 'admin') {
      res.status(400).json({ error: 'Không thể ngắt kết nối tài khoản này.' });
      return;
    }
    const updated = authManager.revokeAccountSessions(username);
    if (!updated) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }
    const disconnected = networkManager.disconnectByUsername(
      username,
      'Quản trò đã đăng xuất thiết bị này từ xa.'
    );
    networkManager.notifyAdminsAccountsUpdated();
    res.json({
      ok: true,
      disconnected,
      accounts: authManager.listPublicAccounts(networkManager.getConnectionStats()),
    });
  });

  app.post('/api/auth/policy', requireAdmin, (req, res) => {
    if (typeof req.body?.singleDevicePerTeam === 'boolean') {
      authManager.setSingleDevicePerTeam(req.body.singleDevicePerTeam);
    }
    if (req.body?.rotateProjectorPin) {
      authManager.rotateProjectorPin();
    }
    networkManager.notifyAdminsAccountsUpdated();
    res.json({
      ok: true,
      singleDevicePerTeam: authManager.getSingleDevicePerTeam(),
      projectorPin: authManager.getProjectorPin(),
    });
  });

  app.get('/api/room/:roomId/state', requireAuth, (req, res) => {
    const room = networkManager.getOrCreateRoom(String(req.params.roomId || 'LOP10A'));
    res.json(room.getSnapshot());
  });

  app.get('/api/questions', requireAdmin, (req, res) => {
    const roomId = String(req.query.roomId || 'LOP10A');
    const room = networkManager.getOrCreateRoom(roomId);
    res.json({ questions: room.questionBank });
  });

  app.post('/api/questions/import', requireAdmin, (req, res) => {
    const roomId = String(req.body?.roomId || 'LOP10A');
    const room = networkManager.getOrCreateRoom(roomId);
    const items = Array.isArray(req.body?.questions) ? req.body.questions : [];
    const existingIds = new Set(room.questionBank.map((q) => q.id));
    let added = 0;
    const errors: string[] = [];
    for (const item of items) {
      const check = validateQuestionInput(item, existingIds);
      if (check.ok) {
        existingIds.add(check.question.id);
        room.questionBank.push(check.question);
        added++;
      } else {
        errors.push(check.error);
      }
    }
    saveQuestionsToDisk(room.questionBank);
    res.json({ added, errors, total: room.questionBank.length });
  });

  app.post('/api/config/reset', requireAdmin, (req, res) => {
    const roomId = String(req.body?.roomId || 'LOP10A');
    const room = networkManager.getOrCreateRoom(roomId);
    room.config = createDefaultConfig(room.roomId);
    room.teamManager.syncFromConfig(room.config);
    saveConfigToDisk(room.config);
    res.json({ ok: true, config: room.config });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  networkManager.attachWebSocketServer(wss);

  const distDir = path.resolve(process.cwd(), 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const isProd = process.env.NODE_ENV === 'production' || (!isDevLifecycle && hasDist);

  const serveDist = () => {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
          allowedHosts: true,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (hasDist) {
        console.warn('Vite dev middleware failed, falling back to built dist/:', err);
        serveDist();
      } else {
        throw err;
      }
    }
  } else {
    serveDist();
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Fishing Quiz Battle multiplayer server listening on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
