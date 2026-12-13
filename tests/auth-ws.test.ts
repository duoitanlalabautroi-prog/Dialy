import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { createDefaultConfig, createDefaultQuestions } from '../src/engine/AdminManager.ts';
import { NetworkManager } from '../src/engine/NetworkManager.ts';
import { AuthManager } from '../src/server/AuthManager.ts';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'fqb-auth-test-'));
}

function connectWsAndCollect(url: string): Promise<{
  ws: WebSocket;
  messages: Array<{ type: string; payload: any }>;
  waitFor: (predicate: (msg: { type: string; payload: any }) => boolean, timeoutMs?: number) => Promise<{ type: string; payload: any }>;
  waitForClose: (timeoutMs?: number) => Promise<{ code: number; reason: string }>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const messages: Array<{ type: string; payload: any }> = [];
    const waiters: Array<{
      predicate: (m: { type: string; payload: any }) => boolean;
      res: (m: { type: string; payload: any }) => void;
    }> = [];
    let closedInfo: { code: number; reason: string } | null = null;
    const closeWaiters: Array<(info: { code: number; reason: string }) => void> = [];

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw));
        messages.push(parsed);
        for (let i = waiters.length - 1; i >= 0; i--) {
          if (waiters[i].predicate(parsed)) {
            const w = waiters.splice(i, 1)[0];
            w.res(parsed);
          }
        }
      } catch {}
    });

    ws.on('close', (code, reasonBuf) => {
      closedInfo = { code, reason: reasonBuf.toString('utf8') };
      while (closeWaiters.length > 0) {
        const fn = closeWaiters.shift()!;
        fn(closedInfo);
      }
    });

    ws.once('open', () => {
      resolve({
        ws,
        messages,
        waitFor(predicate, timeoutMs = 3000) {
          const hit = messages.find(predicate);
          if (hit) return Promise.resolve(hit);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error('Timed out waiting for WS message'));
            }, timeoutMs);
            waiters.push({
              predicate,
              res: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
        waitForClose(timeoutMs = 3000) {
          if (closedInfo) return Promise.resolve(closedInfo);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              rej(new Error('Timed out waiting for WS close'));
            }, timeoutMs);
            closeWaiters.push((info) => {
              clearTimeout(timer);
              res(info);
            });
          });
        },
      });
    });

    ws.once('error', reject);
  });
}

test('AuthManager: scrypt hashing, area isolation, lockout, and token revocation', () => {
  const dir = makeTempDir();
  try {
    const auth = new AuthManager(dir);
    assert.equal(auth.isInitialized(), false);

    const setup = auth.setupInitialAccounts({
      adminPassword: 'AdminStrong!99',
      redPassword: 'RedTeam#11',
      bluePassword: 'BlueTeam#22',
      yellowPassword: 'YellowTeam#33',
    });
    assert.equal(setup.ok, true);
    assert.equal(auth.isInitialized(), true);

    // Duplicate setup blocked
    const dup = auth.setupInitialAccounts({
      adminPassword: 'OtherAdmin!99',
      redPassword: 'RedTeam#11',
      bluePassword: 'BlueTeam#22',
      yellowPassword: 'YellowTeam#33',
    });
    assert.equal(dup.ok, false);

    // Raw file does not contain plaintext passwords
    const rawDisk = fs.readFileSync(path.join(dir, 'auth-accounts.json'), 'utf8');
    assert.equal(rawDisk.includes('AdminStrong!99'), false);
    assert.equal(rawDisk.includes('RedTeam#11'), false);

    // Admin cannot log into player form
    const adminOnPlayer = auth.authenticate('admin', 'AdminStrong!99', 'player');
    assert.equal(adminOnPlayer.ok, false);
    if (!adminOnPlayer.ok) assert.equal(adminOnPlayer.status, 403);

    // Player cannot log into admin form
    const redOnAdmin = auth.authenticate('red', 'RedTeam#11', 'admin');
    assert.equal(redOnAdmin.ok, false);
    if (!redOnAdmin.ok) assert.equal(redOnAdmin.status, 403);

    // Valid logins work & preserve fixed teamId
    const redLogin = auth.authenticate('red', 'RedTeam#11', 'player');
    assert.equal(redLogin.ok, true);
    if (redLogin.ok) {
      assert.equal(redLogin.account.role, 'team0');
      assert.equal(redLogin.account.teamId, 0);
    }

    // Wrong password returns 401
    const badPwd = auth.authenticate('blue', 'WrongPass', 'player');
    assert.equal(badPwd.ok, false);
    if (!badPwd.ok) assert.equal(badPwd.status, 401);

    // Token verification & password reset revocation
    const blueAcc = auth.getAccount('blue')!;
    const oldToken = auth.signToken(blueAcc, 'ws', 600);
    assert.equal(auth.verifyToken(oldToken).ok, true);

    const resetRes = auth.resetPassword('blue', 'BlueNew!44');
    assert.equal(resetRes.ok, true);
    const oldVerify = auth.verifyToken(oldToken);
    assert.equal(oldVerify.ok, false);

    // Locking blocks login and verifyToken
    auth.setAccountLocked('yellow', true);
    const lockedLogin = auth.authenticate('yellow', 'YellowTeam#33', 'player');
    assert.equal(lockedLogin.ok, false);
    if (!lockedLogin.ok) assert.equal(lockedLogin.status, 403);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('WebSocket RBAC, spoof prevention, 3-team concurrent online play, single-device & remote lock', async () => {
  const dir = makeTempDir();
  const auth = new AuthManager(dir);
  auth.setupInitialAccounts({
    adminPassword: 'AdminPass!2026',
    redPassword: 'RedPass!11',
    bluePassword: 'BluePass!22',
    yellowPassword: 'YellowPass!33',
  });

  const cfg = createDefaultConfig('DEMO01');
  assert.equal(cfg.activeTeamCount, 3);
  const net = new NetworkManager(
    {
      loadConfig: () => cfg,
      saveConfig: () => {},
      loadQuestions: () => createDefaultQuestions(),
      saveQuestions: () => {},
    },
    auth
  );

  const server = http.createServer();
  const wss = new WebSocketServer({ server, path: '/ws' });
  net.attachWebSocketServer(wss);

  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  const adminToken = auth.signToken(auth.getAccount('admin')!, 'ws', 600);
  const redToken = auth.signToken(auth.getAccount('red')!, 'ws', 600);
  const blueToken = auth.signToken(auth.getAccount('blue')!, 'ws', 600);
  const yellowToken = auth.signToken(auth.getAccount('yellow')!, 'ws', 600);

  const openClients: WebSocket[] = [];

  try {
    // 1. Unauthenticated / invalid token WS join must be rejected
    const anon = await connectWsAndCollect(wsUrl);
    openClients.push(anon.ws);
    anon.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', role: 'admin', token: 'forged.jwt.token' }));
    const authErr = await anon.waitFor((m) => m.type === 'auth:error');
    assert.equal(authErr.payload.code, 401);
    const anonClose = await anon.waitForClose();
    assert.equal(anonClose.code, 4001);

    // 2. Spoofed role/teamId inside join is ignored; server derives team0 from redToken & omits questionBank
    const red = await connectWsAndCollect(wsUrl);
    openClients.push(red.ws);
    red.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', role: 'admin', teamId: 2, token: redToken }));
    const redInit = await red.waitFor((m) => m.type === 'init:snapshot');
    assert.equal(redInit.payload.role, 'team0');
    assert.equal(redInit.payload.teamId, 0);
    assert.deepEqual(redInit.payload.questionBank, []);

    // 3. Player cannot invoke admin commands
    red.ws.send(JSON.stringify({ type: 'admin:match_start', payload: {} }));
    const denied = await red.waitFor((m) => m.type === 'action:rejected');
    assert.match(denied.payload.message, /Quản trò|Admin/i);

    // 4. Connect Admin + Blue + Yellow concurrently (3 devices + Admin)
    const admin = await connectWsAndCollect(wsUrl);
    const blue = await connectWsAndCollect(wsUrl);
    const yellow = await connectWsAndCollect(wsUrl);
    openClients.push(admin.ws, blue.ws, yellow.ws);

    admin.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', token: adminToken }));
    blue.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', token: blueToken }));
    yellow.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', token: yellowToken }));

    const adminInit = await admin.waitFor((m) => m.type === 'init:snapshot');
    const blueInit = await blue.waitFor((m) => m.type === 'init:snapshot');
    const yellowInit = await yellow.waitFor((m) => m.type === 'init:snapshot');

    assert.equal(adminInit.payload.role, 'admin');
    assert.ok(Array.isArray(adminInit.payload.questionBank) && adminInit.payload.questionBank.length > 0);
    assert.equal(blueInit.payload.teamId, 1);
    assert.equal(yellowInit.payload.teamId, 2);

    // 4b. Admin updates match duration limit in lobby -> syncs matchTimeRemaining; player cannot
    red.ws.send(JSON.stringify({ type: 'admin:set_match_time', payload: { durationSec: 60 } }));
    const redTimeDenied = await red.waitFor(
      (m) => m.type === 'action:rejected' && String(m.payload?.message || '').includes('Quản trò')
    );
    assert.ok(redTimeDenied);

    admin.ws.send(JSON.stringify({ type: 'admin:set_match_time', payload: { durationSec: 300 } }));
    const cfgUpdate = await red.waitFor(
      (m) => m.type === 'config:updated' && m.payload?.config?.matchDurationSec === 300
    );
    assert.equal(cfgUpdate.payload.matchTimeRemaining, 300);

    // 5. Admin starts match -> all 3 teams play simultaneously
    admin.ws.send(JSON.stringify({ type: 'admin:match_start', payload: {} }));
    await Promise.all([
      red.waitFor((m) => m.type === 'match:started'),
      blue.waitFor((m) => m.type === 'match:started'),
      yellow.waitFor((m) => m.type === 'match:started'),
    ]);

    // 5b. Admin adds +60s live mid-match
    admin.ws.send(JSON.stringify({ type: 'admin:set_match_time', payload: { deltaSec: 60 } }));
    const liveAdj = await blue.waitFor((m) => m.type === 'match:time_adjusted');
    assert.ok(liveAdj.payload.matchTimeRemaining >= 355);

    // 6. All 3 devices shoot -> balances deduct independently
    red.ws.send(JSON.stringify({ type: 'team:shoot', payload: {} }));
    blue.ws.send(JSON.stringify({ type: 'team:shoot', payload: {} }));
    yellow.ws.send(JSON.stringify({ type: 'team:shoot', payload: {} }));

    await Promise.all([
      red.waitFor((m) => m.type === 'bullet:fired' && m.payload?.bullet?.teamId === 0),
      blue.waitFor((m) => m.type === 'bullet:fired' && m.payload?.bullet?.teamId === 1),
      yellow.waitFor((m) => m.type === 'bullet:fired' && m.payload?.bullet?.teamId === 2),
    ]);

    const room = net.getOrCreateRoom('DEMO01');
    assert.equal(room.teamManager.getTeam(0).balance, 299);
    assert.equal(room.teamManager.getTeam(1).balance, 299);
    assert.equal(room.teamManager.getTeam(2).balance, 299);

    // 7. Inactive 4th team (teamId 3) cannot be attacked in 3-team mode
    red.ws.send(JSON.stringify({ type: 'team:attack', payload: { toTeamId: 3 } }));
    const invalidTarget = await red.waitFor(
      (m) => m.type === 'action:rejected' && String(m.payload?.message || '').includes('không tham gia')
    );
    assert.ok(invalidTarget);

    // 8. Single-device enforcement: second socket for `red` is rejected with 409/4009
    const red2 = await connectWsAndCollect(wsUrl);
    openClients.push(red2.ws);
    red2.ws.send(JSON.stringify({ type: 'join', roomId: 'DEMO01', token: redToken }));
    const dupErr = await red2.waitFor((m) => m.type === 'auth:error');
    assert.equal(dupErr.payload.code, 409);
    const red2Close = await red2.waitForClose();
    assert.equal(red2Close.code, 4009);

    // 9. Locking yellow disconnects yellow immediately
    auth.setAccountLocked('yellow', true);
    net.disconnectByUsername('yellow', 'Tài khoản đã bị khóa.');
    const yellowClose = await yellow.waitForClose();
    assert.equal(yellowClose.code, 4003);
  } finally {
    openClients.forEach((ws) => {
      try {
        ws.close();
      } catch {}
    });
    net.dispose();
    wss.close();
    await new Promise<void>((res) => server.close(() => res()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
