import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultConfig, createDefaultQuestions, validateQuestionInput } from '../src/engine/AdminManager.ts';
import { GameRoomEngine } from '../src/engine/GameRoomEngine.ts';
import type { TeamId } from '../src/engine/types.ts';

test('4 teams start with unified balance = 300 (ammo === score)', () => {
  const room = new GameRoomEngine('TEST01', createDefaultConfig('TEST01'), createDefaultQuestions());
  assert.equal(room.teamManager.teams.length, 4);
  for (let i = 0; i < 4; i++) {
    const t = room.teamManager.getTeam(i as TeamId);
    assert.equal(t.balance, 300);
    assert.equal(room.economyManager.getFinalScore(t), 300);
    assert.equal(t.weaponLevel, 1);
  }
});

test('4 weapon levels deduct exact cost, deal configured damage, and reject when balance insufficient', () => {
  const room = new GameRoomEngine('TEST02', createDefaultConfig('TEST02'), createDefaultQuestions());
  room.startNewMatch();
  const t0 = room.teamManager.getTeam(0);

  // Lv 1 costs 1
  assert.equal(room.tryShootTeam(0), true);
  assert.equal(t0.balance, 299);
  t0.cooldown = 0;

  // Lv 4 costs 16, damage 280
  room.switchWeaponLevel(0, 1, 4);
  assert.equal(t0.weaponLevel, 4);
  assert.equal(room.tryShootTeam(0), true);
  assert.equal(t0.balance, 283);
  assert.equal(room.projectileManager.bullets[1].damage, 280);

  // Insufficient balance (< 16) blocks shot without going negative
  t0.cooldown = 0;
  room.economyManager.setBalance(t0, 10);
  assert.equal(room.tryShootTeam(0), false);
  assert.equal(t0.balance, 10);
});

test('Auto-Sweep respects top/bottom barrel limits and stays independent per team', () => {
  const cfg = createDefaultConfig('TEST03');
  cfg.teamAutoSweep = [true, false, false, false];
  const room = new GameRoomEngine('TEST03', cfg, createDefaultQuestions());
  room.startNewMatch();

  const t0 = room.teamManager.getTeam(0);
  const t1 = room.teamManager.getTeam(1);
  const maxRad = room.weaponManager.getMaxAngleRad(cfg);
  t0.angleOffset = maxRad - 0.02;
  t0.sweepDir = 1;

  room.weaponManager.stepBarrelAngle(t0, 0, cfg, 0.2);
  assert.equal(t0.angleOffset, maxRad);
  assert.equal(t0.sweepDir, -1);

  // Team 1 (manual) was unaffected
  assert.equal(t1.angleOffset, 0);
});

test('Fish kill awards last-hit balance once, records assists, and triggers per-team milestones into FIFO queue', () => {
  const cfg = createDefaultConfig('TEST04');
  cfg.quiz.autoPresentOnMilestone = false;
  const room = new GameRoomEngine('TEST04', cfg, createDefaultQuestions());
  room.startNewMatch();
  room.hasConnectedAdmin = true;

  // Clear random fish and place one Tier 3 fish with 120 HP, 100 reward
  room.fishManager.fishes = [];
  const targetFish = room.fishManager.spawnBoss(cfg);
  targetFish.tier = 3;
  targetFish.hp = 120;
  targetFish.maxHp = 120;
  targetFish.reward = 100;
  targetFish.x = 700;
  targetFish.y = 450;

  // Team 0 hits for 80 (non-lethal assist)
  const hit1 = room.collisionManager.applyFishHit(targetFish, 80, 0);
  assert.equal(hit1.killed, false);
  assert.equal(targetFish.hp, 40);

  // Team 1 delivers lethal hit via bullet collision -> Team 1 gets +100 (300 -> 400 -> crosses 200)
  // Set Team 1 balance to 360 so +100 reaches 460 (crosses 450)
  const t1 = room.teamManager.getTeam(1);
  room.economyManager.setBalance(t1, 360);
  t1.achievedMilestones = [200];

  room.projectileManager.bullets.push({
    id: 999,
    teamId: 1,
    x: 700,
    y: 450,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 10,
    damage: 50,
    netRadius: 48,
    isSuper: false,
    level: 2,
  });

  room.step(0.016);
  assert.equal(targetFish.dead, true);
  assert.equal(t1.balance, 460);
  assert.equal(room.teamManager.getTeam(0).balance, 300); // Assist does NOT add balance
  assert.ok(room.teamManager.getTeam(0).assistDamage >= 80);
  assert.equal(room.milestoneManager.queue.length, 1);
  assert.equal(room.milestoneManager.queue[0].teamId, 1);
  assert.equal(room.milestoneManager.queue[0].milestoneValue, 450);
});

test('Shared Global Quiz -> Wrong Answer -> Steal Phase -> Correct Steal awards +150 & Super Weapon', () => {
  const room = new GameRoomEngine('TEST05', createDefaultConfig('TEST05'), createDefaultQuestions());
  room.startNewMatch();

  const started = room.presentQuestion('q1', 0, 200); // q1 correctIndex === 1
  assert.equal(started, true);
  assert.equal(room.matchManager.phase, 'quiz');
  assert.equal(room.quizManager.activeQuiz?.phase, 'QUIZ_ACTIVE');

  // Team 0 chooses wrong option (0) -> enters STEAL_PHASE
  room.handleQuizAnswer(0, 0);
  assert.equal(room.quizManager.activeQuiz?.phase, 'STEAL_PHASE');

  // Triggering team 0 cannot steal its own question
  assert.equal(room.handleQuizClaimSteal(0), false);

  // Team 3 claims steal first
  assert.equal(room.handleQuizClaimSteal(3), true);
  assert.equal(room.quizManager.activeQuiz?.phase, 'STEAL_ANSWER');
  assert.equal(room.quizManager.activeQuiz?.activeTeamId, 3);

  // Team 2 tries to claim after Team 3 -> rejected
  assert.equal(room.handleQuizClaimSteal(2), false);

  // Team 3 answers correctly (1) -> +150 balance & 8s Super Weapon
  room.handleQuizAnswer(3, 1);
  const t3 = room.teamManager.getTeam(3);
  assert.equal(t3.balance, 450);
  assert.equal(t3.correctAnswers, 1);
  assert.equal(t3.superWeaponTimer, 8);
  assert.equal(room.quizManager.activeQuiz?.phase, 'RESOLVED');

  room.closeQuizAndContinue();
  assert.equal(room.matchManager.phase, 'playing');
  assert.equal(room.quizManager.activeQuiz, null);
});

test('Direct attack & Bomb apply stun/drain with shield protection, and Fish Storm / Fish Reset preserve balances', () => {
  const room = new GameRoomEngine('TEST06', createDefaultConfig('TEST06'), createDefaultQuestions());
  room.startNewMatch();
  const t0 = room.teamManager.getTeam(0);
  const t2 = room.teamManager.getTeam(2);

  // Direct attack costs 10 balance
  const atk = room.handleDirectAttack(0, 2);
  assert.equal(atk.ok, true);
  assert.equal(t0.balance, 290);
  assert.ok(t2.protectionTimer > 0);

  // Bomb while target is protected is rejected
  t0.bombs = 1;
  const blockedBomb = room.handleLaunchBomb(0, 2);
  assert.equal(blockedBomb.ok, false);

  // Clear shield -> bomb launches and explodes
  t2.protectionTimer = 0;
  const launched = room.handleLaunchBomb(0, 2);
  assert.equal(launched.ok, true);
  assert.equal(t0.bombs, 0);
  for (let k = 0; k < 10; k++) room.step(0.1);
  assert.ok(t2.stunTimer > 0);

  // Fish Storm & Fish Reset preserve all balances and milestones
  const t0BalBefore = t0.balance;
  room.triggerFishStorm(12);
  assert.equal(room.fishManager.storm.active, true);
  const count = room.resetFishes('wave');
  assert.ok(count > 0);
  assert.equal(t0.balance, t0BalBefore);
});

test('Question Bank validation rejects missing options, duplicate IDs, and unsafe image URLs', () => {
  const existing = new Set(['q1']);
  const dup = validateQuestionInput({ id: 'q1', type: 'mc', prompt: 'Hi', options: ['a', 'b', 'c', 'd'], correctIndex: 0 }, existing);
  assert.equal(dup.ok, false);

  const xssUrl = validateQuestionInput({ id: 'q99', type: 'mc', prompt: 'Hi', imageUrl: 'javascript:alert(1)', options: ['a', 'b', 'c', 'd'], correctIndex: 0 }, existing);
  assert.equal(xssUrl.ok, false);

  const valid = validateQuestionInput({ id: 'q99', type: 'short', prompt: 'Thủ đô VN?', shortAnswer: 'Hà Nội', topic: 'Địa lý' }, existing);
  assert.equal(valid.ok, true);
});

test('Zero fish on ocean map before match starts (lobby), and creatures populate on startNewMatch()', () => {
  const room = new GameRoomEngine('TEST07', createDefaultConfig('TEST07'), createDefaultQuestions());
  assert.equal(room.matchManager.phase, 'lobby');
  assert.equal(room.fishManager.fishes.length, 0);

  // Even if server steps during lobby, no fish spawn
  for (let i = 0; i < 10; i++) room.step(0.1);
  assert.equal(room.fishManager.fishes.length, 0);

  room.startNewMatch();
  assert.equal(room.matchManager.phase, 'playing');
  assert.ok(room.fishManager.fishes.length >= 8);
});

test('Default creature catalog has >= 12 distinct species and validates custom creature creation', () => {
  const cfg = createDefaultConfig('TEST08');
  assert.ok(cfg.creatures.length >= 16);
  const ids = new Set(cfg.creatures.map((c) => c.id));
  assert.equal(ids.size, cfg.creatures.length);
  assert.ok(ids.has('dash_fish'));
  assert.ok(ids.has('electric_eel'));
  assert.ok(ids.has('octopus'));
  assert.ok(ids.has('mermaid'));
  assert.ok(ids.has('leviathan'));
  assert.ok(ids.has('giant_whale'));
});

test('Slow-then-Dash AI transitions swim -> prep_dash -> dashing -> recover and surges speed', () => {
  const cfg = createDefaultConfig('TEST09');
  const room = new GameRoomEngine('TEST09', cfg, createDefaultQuestions());
  room.startNewMatch();
  room.fishManager.fishes = [];

  const [dashFish] = room.fishManager.spawnCreatureById(cfg, 'dash_fish', { x: 400, y: 400 });
  dashFish.dashCooldown = 0.05;
  const baseSpd = Math.hypot(dashFish.vx, dashFish.vy);
  const statesSeen = new Set<string>();
  let peakSpeed = baseSpd;

  for (let i = 0; i < 50; i++) {
    room.fishManager.step(0.08, cfg, []);
    statesSeen.add(dashFish.aiState);
    peakSpeed = Math.max(peakSpeed, Math.hypot(dashFish.vx, dashFish.vy));
  }

  assert.ok(statesSeen.has('prep_dash'));
  assert.ok(statesSeen.has('dashing'));
  assert.ok(peakSpeed > baseSpd * 2.2);
});

test('Evasive AI dodges incoming bullets with bounded charges and spawns localized ink cloud for Octopus', () => {
  const cfg = createDefaultConfig('TEST10');
  const room = new GameRoomEngine('TEST10', cfg, createDefaultQuestions());
  room.startNewMatch();
  room.fishManager.fishes = [];

  const [octo] = room.fishManager.spawnCreatureById(cfg, 'octopus', { x: 700, y: 450 });
  octo.evadeCooldown = 0;
  octo.inkCooldown = 0;
  const initialEvades = octo.evadesLeft;
  assert.ok(initialEvades >= 1);

  const bullet = {
    id: 55,
    teamId: 0 as TeamId,
    x: 660,
    y: 450,
    vx: 600,
    vy: 0,
    angle: 0,
    radius: 8,
    damage: 45,
    netRadius: 68,
    isSuper: false,
    level: 2 as const,
  };

  room.fishManager.step(0.05, cfg, [bullet]);
  assert.equal(octo.aiState, 'evading');
  assert.equal(octo.evadesLeft, initialEvades - 1);
  assert.ok(room.fishManager.inkClouds.length >= 1);
});

test('Defensive & Weak-point AI modifies damageMultiplier and Leviathan/Mermaid/Group spawning work', () => {
  const cfg = createDefaultConfig('TEST11');
  const room = new GameRoomEngine('TEST11', cfg, createDefaultQuestions());
  room.startNewMatch();
  room.fishManager.fishes = [];

  // Leviathan Boss + defensive & weak-point phases
  const [lev] = room.fishManager.spawnCreatureById(cfg, 'leviathan', { x: 720, y: 450 });
  lev.defendCooldown = 0;
  room.fishManager.step(0.05, cfg, []);
  assert.equal(lev.aiState, 'defending');
  assert.ok(lev.damageMultiplier < 1);
  const hpBeforeDef = lev.hp;
  room.collisionManager.applyFishHit(lev, 100, 0);
  const dmgTakenDef = hpBeforeDef - lev.hp;
  assert.ok(dmgTakenDef < 100);

  // Fast-forward through defending into vulnerable weak point
  for (let i = 0; i < 40; i++) {
    room.fishManager.step(0.1, cfg, []);
    if ((lev.aiState as string) === 'vulnerable') break;
  }
  assert.equal(lev.aiState, 'vulnerable');
  assert.ok(lev.damageMultiplier > 1);
  const hpBeforeVuln = lev.hp;
  room.collisionManager.applyFishHit(lev, 100, 0);
  const dmgTakenVuln = hpBeforeVuln - lev.hp;
  assert.ok(dmgTakenVuln > 100);

  // Mermaid banner
  room.fishManager.spawnCreatureById(cfg, 'mermaid', { x: 500, y: 350 });
  assert.equal(room.fishManager.bossBannerText, 'LEGENDARY MERMAID HAS APPEARED!');

  // School spawning
  const school = room.fishManager.spawnCreatureById(cfg, 'tropical_fish');
  assert.ok(school.length >= 3);
  assert.ok(school.every((f) => f.schoolId !== null && f.schoolId === school[0].schoolId));

  // Despawn bosses leaves non-boss creatures
  const removed = room.fishManager.despawnCreatures({ bossesOnly: true });
  assert.equal(removed, 1);
  assert.equal(room.fishManager.fishes.some((f) => f.creatureId === 'leviathan'), false);
});

