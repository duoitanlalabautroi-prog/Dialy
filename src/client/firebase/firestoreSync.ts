import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { GameConfig, QuizQuestion, TeamState } from '../../engine/types.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export interface CloudMatchTeamSummary {
  id: number;
  name: string;
  balance: number;
  fishCaught: number;
  bossesKilled: number;
  correctAnswers: number;
}

export interface CloudMatchRecord {
  matchId: string;
  roomId: string;
  reason: string;
  durationSec: number;
  winnerTeamName: string;
  winnerBalance: number;
  teams: CloudMatchTeamSummary[];
  createdAtMs: number;
}

function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeRoomId(raw: string): string {
  const cleaned = String(raw || 'LOP10A')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned || 'LOP10A';
}

function sanitizeHttpUrl(raw?: string): string | undefined {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return undefined;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed.slice(0, 500);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeQuestionPayload(uid: string, q: QuizQuestion): {
  questionId: string;
  createData: Record<string, unknown>;
  updateData: Record<string, unknown>;
} {
  const safeUid = sanitizeId(uid, 'user');
  const questionId = sanitizeId(q.id, 'q');
  const type = q.type === 'short' ? 'short' : 'mc';
  const prompt = String(q.prompt || 'Câu hỏi khảo bài').trim().slice(0, 600) || 'Câu hỏi khảo bài';
  const options: [string, string, string, string] = [
    String(q.options?.[0] ?? '').slice(0, 240),
    String(q.options?.[1] ?? '').slice(0, 240),
    String(q.options?.[2] ?? '').slice(0, 240),
    String(q.options?.[3] ?? '').slice(0, 240),
  ];
  const correctIndex = clampInt(q.correctIndex, 0, 3, 0);
  const topic = String(q.topic || 'Chung').trim().slice(0, 80) || 'Chung';
  const difficulty = q.difficulty === 'medium' || q.difficulty === 'hard' ? q.difficulty : 'easy';
  const timeLimitSec = clampInt(q.timeLimitSec, 5, 300, 15);
  const imageUrl = sanitizeHttpUrl(q.imageUrl);
  const shortAnswer = q.shortAnswer ? String(q.shortAnswer).trim().slice(0, 200) : '';
  const explanation = q.explanation ? String(q.explanation).trim().slice(0, 500) : '';

  const baseFields: Record<string, unknown> = {
    type,
    prompt,
    options,
    correctIndex,
    topic,
    difficulty,
    timeLimitSec,
    updatedAt: serverTimestamp(),
  };
  if (imageUrl) baseFields.imageUrl = imageUrl;
  if (shortAnswer) baseFields.shortAnswer = shortAnswer;
  if (explanation) baseFields.explanation = explanation;

  return {
    questionId,
    createData: {
      ownerId: safeUid,
      questionId,
      ...baseFields,
      createdAt: serverTimestamp(),
    },
    updateData: baseFields,
  };
}

export async function fetchCloudQuestions(uid: string): Promise<QuizQuestion[]> {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/questions`;
  try {
    const qRef = query(
      collection(db, 'users', safeUid, 'questions'),
      where('ownerId', '==', safeUid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(qRef);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.questionId || d.id),
        type: data.type === 'short' ? 'short' : 'mc',
        prompt: String(data.prompt || ''),
        imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
        options: [
          String(data.options?.[0] ?? ''),
          String(data.options?.[1] ?? ''),
          String(data.options?.[2] ?? ''),
          String(data.options?.[3] ?? ''),
        ],
        correctIndex: clampInt(data.correctIndex, 0, 3, 0),
        shortAnswer: typeof data.shortAnswer === 'string' ? data.shortAnswer : undefined,
        explanation: typeof data.explanation === 'string' ? data.explanation : undefined,
        topic: String(data.topic || 'Chung'),
        difficulty: data.difficulty === 'medium' || data.difficulty === 'hard' ? data.difficulty : 'easy',
        timeLimitSec: clampInt(data.timeLimitSec, 5, 300, 15),
        status: 'unused',
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function saveCloudQuestion(uid: string, q: QuizQuestion): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const normalized = normalizeQuestionPayload(safeUid, q);
  const path = `users/${safeUid}/questions/${normalized.questionId}`;
  const ref = doc(db, 'users', safeUid, 'questions', normalized.questionId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, normalized.updateData);
    } else {
      await setDoc(ref, normalized.createData);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudQuestionsBulk(uid: string, questions: QuizQuestion[]): Promise<number> {
  const bounded = questions.slice(0, 100);
  let count = 0;
  for (const q of bounded) {
    await saveCloudQuestion(uid, q);
    count++;
  }
  return count;
}

export async function deleteCloudQuestion(uid: string, questionId: string): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeQid = sanitizeId(questionId, 'q');
  const path = `users/${safeUid}/questions/${safeQid}`;
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'questions', safeQid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudRoomConfig(uid: string, roomId: string, config: GameConfig): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const safeRoomId = sanitizeRoomId(roomId || config.roomId);
  const path = `users/${safeUid}/roomConfigs/${safeRoomId}`;
  const ref = doc(db, 'users', safeUid, 'roomConfigs', safeRoomId);

  const teamNames: [string, string, string, string] = [
    String(config.teamNames?.[0] || 'Đội Đỏ').trim().slice(0, 40) || 'Đội Đỏ',
    String(config.teamNames?.[1] || 'Đội Xanh Dương').trim().slice(0, 40) || 'Đội Xanh Dương',
    String(config.teamNames?.[2] || 'Đội Vàng').trim().slice(0, 40) || 'Đội Vàng',
    String(config.teamNames?.[3] || 'Đội Xanh Lá').trim().slice(0, 40) || 'Đội Xanh Lá',
  ];
  const teamAutoSweep: [boolean, boolean, boolean, boolean] = [
    Boolean(config.teamAutoSweep?.[0]),
    Boolean(config.teamAutoSweep?.[1]),
    Boolean(config.teamAutoSweep?.[2]),
    Boolean(config.teamAutoSweep?.[3]),
  ];

  const mutableFields: Record<string, unknown> = {
    startingBalance: clampInt(config.startingBalance, 50, 5000, 300),
    matchDurationSec: clampInt(config.matchDurationSec, 30, 3600, 180),
    gameSpeed: clampNum(config.gameSpeed, 0.5, 2.0, 1.0),
    maxFishes: clampInt(config.maxFishes, 5, 100, 26),
    bossIntervalSec: clampInt(config.bossIntervalSec, 10, 600, 30),
    bossHp: clampInt(config.bossHp, 10, 5000, 750),
    bossReward: clampInt(config.bossReward, 10, 5000, 400),
    teamNames,
    teamAutoSweep,
    configMap: {
      ...config,
      roomId: safeRoomId,
      teamNames,
      teamAutoSweep,
    },
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ownerId: safeUid,
        roomId: safeRoomId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCloudRoomConfig(uid: string, roomId: string): Promise<GameConfig | null> {
  const safeUid = sanitizeId(uid, 'user');
  const safeRoomId = sanitizeRoomId(roomId);
  const path = `users/${safeUid}/roomConfigs/${safeRoomId}`;
  try {
    const snap = await getDoc(doc(db, 'users', safeUid, 'roomConfigs', safeRoomId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data?.configMap || typeof data.configMap !== 'object') return null;
    return data.configMap as GameConfig;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudMatchRecord(
  uid: string,
  params: {
    roomId: string;
    reason: string;
    durationSec: number;
    teams: TeamState[];
  }
): Promise<string> {
  const safeUid = sanitizeId(uid, 'user');
  const safeRoomId = sanitizeRoomId(params.roomId);
  const matchId = `match_${safeRoomId}_${Date.now()}`;
  const path = `users/${safeUid}/matches/${matchId}`;

  const sorted = [...params.teams].sort((a, b) => b.balance - a.balance);
  const winner = sorted[0];
  const teamSummaries: CloudMatchTeamSummary[] = params.teams.slice(0, 4).map((t) => ({
    id: clampInt(t.id, 0, 3, 0),
    name: String(t.name || `Đội ${t.id + 1}`).slice(0, 40),
    balance: clampInt(t.balance, 0, 1000000, 0),
    fishCaught: clampInt(t.fishCaught, 0, 100000, 0),
    bossesKilled: clampInt(t.bossesKilled, 0, 10000, 0),
    correctAnswers: clampInt(t.correctAnswers, 0, 10000, 0),
  }));

  try {
    await setDoc(doc(db, 'users', safeUid, 'matches', matchId), {
      ownerId: safeUid,
      matchId,
      roomId: safeRoomId,
      reason: String(params.reason || 'Kết thúc trận đấu!').trim().slice(0, 200) || 'Kết thúc trận đấu!',
      durationSec: clampInt(params.durationSec, 0, 7200, 180),
      winnerTeamName: String(winner?.name || 'Đội Đỏ').slice(0, 60),
      winnerBalance: clampInt(winner?.balance ?? 0, 0, 1000000, 0),
      teams: teamSummaries,
      status: 'finished',
      createdAt: serverTimestamp(),
    });
    return matchId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchCloudMatchHistory(uid: string): Promise<CloudMatchRecord[]> {
  const safeUid = sanitizeId(uid, 'user');
  const colPath = `users/${safeUid}/matches`;
  try {
    const qRef = query(
      collection(db, 'users', safeUid, 'matches'),
      where('ownerId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(qRef);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt;
      const createdAtMs =
        ts && typeof ts.toMillis === 'function' ? Number(ts.toMillis()) : Date.now();
      return {
        matchId: String(data.matchId || d.id),
        roomId: String(data.roomId || 'LOP10A'),
        reason: String(data.reason || ''),
        durationSec: Number(data.durationSec || 0),
        winnerTeamName: String(data.winnerTeamName || ''),
        winnerBalance: Number(data.winnerBalance || 0),
        teams: Array.isArray(data.teams) ? (data.teams as CloudMatchTeamSummary[]) : [],
        createdAtMs,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}
