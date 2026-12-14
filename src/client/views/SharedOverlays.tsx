import React, { useState } from 'react';
import { isSafeImageUrl } from '../../engine/AdminManager.ts';
import type { ClientRole, QuizSession, TeamId, TeamState } from '../../engine/types.ts';
import { TEAM_PALETTES } from '../../engine/types.ts';

interface SharedQuizOverlayProps {
  quiz: QuizSession;
  teams: TeamState[];
  activeTeamCount?: 3 | 4;
  role: ClientRole;
  myTeamId: TeamId | null;
  onClaimSteal: (teamId?: TeamId) => void;
  onSubmitMc: (idx: number) => void;
  onSubmitShort: (text: string) => void;
  onAdminContinue: () => void;
  onAdminJudge: (correct: boolean) => void;
}

export const SharedQuizOverlay: React.FC<SharedQuizOverlayProps> = ({
  quiz,
  teams,
  activeTeamCount = 4,
  role,
  myTeamId,
  onClaimSteal,
  onSubmitMc,
  onSubmitShort,
  onAdminContinue,
  onAdminJudge,
}) => {
  const [shortInput, setShortInput] = useState('');
  const letters = ['A', 'B', 'C', 'D'];
  const trigTeam = teams[quiz.triggerTeamId];
  const activeTeam = quiz.activeTeamId !== null ? teams[quiz.activeTeamId] : null;
  const wrongTeams = quiz.wrongTeams || [];
  const priorityLock = (quiz.priorityLockTimer || 0) > 0;
  const priorityTeam =
    quiz.priorityTeamId !== null && quiz.priorityTeamId !== undefined
      ? teams[quiz.priorityTeamId]
      : null;

  const isLockedOut = myTeamId !== null && wrongTeams.includes(myTeamId);
  const blockedByPriority =
    Boolean(quiz.allTeamsMode) &&
    priorityLock &&
    myTeamId !== null &&
    myTeamId !== quiz.priorityTeamId;

  const isMyTurn = quiz.allTeamsMode
    ? myTeamId !== null &&
      quiz.phase === 'QUIZ_ACTIVE' &&
      !isLockedOut &&
      !blockedByPriority
    : myTeamId !== null &&
      quiz.activeTeamId === myTeamId &&
      (quiz.phase === 'QUIZ_ACTIVE' || quiz.phase === 'STEAL_ANSWER');

  const canISteal =
    !quiz.allTeamsMode &&
    myTeamId !== null &&
    quiz.phase === 'STEAL_PHASE' &&
    myTeamId !== quiz.triggerTeamId;
  const isAdmin = role === 'admin';
  const safeImg = quiz.question.imageUrl && isSafeImageUrl(quiz.question.imageUrl) ? quiz.question.imageUrl : null;

  let bannerBg = 'rgba(255, 71, 87, 0.22)';
  let bannerBorder = TEAM_PALETTES[quiz.triggerTeamId].primary;
  let bannerTitle =
    quiz.milestoneValue > 0
      ? `CƠ HỘI BỨT PHÁ CHO ${trigTeam.name.toUpperCase()} — MỐC ${quiz.milestoneValue} ĐIỂM!`
      : `CÂU HỎI KHẢO BÀI CHO ${trigTeam.name.toUpperCase()} (+${quiz.reward} ĐIỂM & SUPER WEAPON)!`;

  if (quiz.allTeamsMode) {
    if (priorityTeam && priorityLock) {
      bannerBg = 'rgba(134, 25, 143, 0.35)';
      bannerBorder = '#e879f9';
      bannerTitle = `👑 ĐẶC QUYỀN ${priorityTeam.name.toUpperCase()} (${Math.ceil(
        quiz.priorityLockTimer
      )}s) — TRẢ LỜI ĐÚNG ×2 ĐIỂM!`;
    } else {
      bannerBg = 'rgba(14, 116, 144, 0.32)';
      bannerBorder = '#22d3ee';
      bannerTitle = `ĐUA TOÀN BỘ ${activeTeamCount} ĐỘI! ĐỘI ĐÚNG ĐẦU TIÊN +${quiz.reward} ĐIỂM & SUPER WEAPON!`;
    }
  } else if (quiz.phase === 'STEAL_PHASE') {
    bannerBg = 'rgba(234, 88, 12, 0.30)';
    bannerBorder = '#fb923c';
    bannerTitle = `CƯỚP QUYỀN TRẢ LỜI! (+${quiz.reward} BALANCE & SUPER WEAPON)`;
  } else if (quiz.phase === 'STEAL_ANSWER' && activeTeam) {
    bannerBg = `${TEAM_PALETTES[activeTeam.id].primary}33`;
    bannerBorder = TEAM_PALETTES[activeTeam.id].primary;
    bannerTitle = `${activeTeam.name.toUpperCase()} ĐÃ GIÀNH QUYỀN TRẢ LỜI!`;
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
    >
      <div className="modal-ocean-card rounded-3xl max-w-3xl w-full p-6">
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 mb-4 font-extrabold text-sm md:text-base"
          style={{ background: bannerBg, borderColor: bannerBorder }}
        >
          <span>{bannerTitle}</span>
          <span className="font-led text-2xl text-yellow-300 shrink-0">
            {quiz.paused ? 'TẠM DỪNG' : `${Math.max(0, Math.ceil(quiz.timer))}s`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-sky-300 mb-2">
          <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-600">
            Chủ đề: {quiz.question.topic}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-600">
            Độ khó: {quiz.question.difficulty.toUpperCase()}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-600">
            Loại: {quiz.question.type === 'short' ? 'Trả lời ngắn' : 'Trắc nghiệm'}
          </span>
          {priorityTeam && (
            <span className="px-2 py-0.5 rounded bg-fuchsia-900/90 border border-fuchsia-400 text-fuchsia-100 font-bold">
              👑 {priorityTeam.name} ×2 điểm
            </span>
          )}
          {activeTeam && (
            <span
              className="px-2 py-0.5 rounded font-bold"
              style={{
                background: `${TEAM_PALETTES[activeTeam.id].primary}33`,
                color: TEAM_PALETTES[activeTeam.id].secondary,
              }}
            >
              Đang trả lời: {activeTeam.name}
            </span>
          )}
        </div>

        {quiz.allTeamsMode && (
          <div className="flex flex-wrap items-center gap-1.5 mb-3 text-xs">
            {teams.slice(0, activeTeamCount).map((t) => {
              const wrong = wrongTeams.includes(t.id);
              const isWinner = quiz.winnerTeamId === t.id;
              const isPrio = quiz.priorityTeamId === t.id;
              return (
                <span
                  key={t.id}
                  className={`px-2.5 py-1 rounded-lg border font-bold ${
                    isWinner
                      ? 'bg-emerald-800 border-emerald-300 text-emerald-100'
                      : wrong
                        ? 'bg-red-950/80 border-red-500/70 text-red-200 line-through opacity-75'
                        : isPrio
                          ? 'bg-fuchsia-900/80 border-fuchsia-300 text-fuchsia-100'
                          : 'bg-slate-900/85 border-slate-600 text-slate-200'
                  }`}
                >
                  {t.name}{' '}
                  {isWinner ? '✓ ĐÚNG' : wrong ? '✕ SAI' : isPrio ? '👑 Ưu tiên ×2' : '· Sẵn sàng'}
                </span>
              );
            })}
          </div>
        )}

        {quiz.penaltySummary && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-red-950/75 border border-red-400/70 text-xs font-bold text-red-100">
            ⚠️ {quiz.penaltySummary}
          </div>
        )}

        {isLockedOut && quiz.phase !== 'RESOLVED' && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/80 border border-rose-400 text-xs font-bold text-rose-100">
            Đội của bạn đã trả lời sai câu hỏi này — chờ các đội còn lại hoàn thành!
          </div>
        )}

        {blockedByPriority && !isLockedOut && quiz.phase !== 'RESOLVED' && priorityTeam && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-fuchsia-950/80 border border-fuchsia-400 text-xs font-bold text-fuchsia-100">
            👑 {priorityTeam.name} đang giữ quyền ưu tiên trả lời trước ({Math.ceil(quiz.priorityLockTimer)}s)...
          </div>
        )}

        <h2 className="text-xl md:text-2xl font-extrabold text-white leading-snug mb-4">
          {quiz.question.prompt}
        </h2>

        {safeImg && (
          <div className="mb-4 flex justify-center">
            <img
              src={safeImg}
              alt="Minh họa câu hỏi"
              className="max-h-44 rounded-xl border border-amber-400/50 object-contain"
            />
          </div>
        )}

        {quiz.phase === 'STEAL_PHASE' && !quiz.allTeamsMode && (
          <div className="p-4 rounded-2xl bg-orange-950/60 border-2 border-orange-400 text-center mb-4">
            <div className="text-lg font-black text-orange-200 mb-1">
              CƯỚP QUYỀN TRẢ LỜI! (+{quiz.reward} BALANCE)
            </div>
            <p className="text-xs text-orange-100 mb-3">
              Các đội còn lại bấm nhanh phím bắn (W / ↑ / Space) hoặc nhấn nút Giành quyền!
            </p>
            {canISteal && (
              <button
                id="btn-claim-steal"
                type="button"
                onClick={() => onClaimSteal()}
                className="btn-gold-arcade px-6 py-2.5 rounded-xl text-base cursor-pointer"
              >
                {teams[myTeamId!].name} — GIÀNH QUYỀN TRẢ LỜI!
              </button>
            )}
            {role === 'projector' && (
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {teams
                  .slice(0, activeTeamCount)
                  .filter((t) => t.id !== quiz.triggerTeamId)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onClaimSteal(t.id)}
                      className="px-4 py-2 rounded-xl font-bold text-sm text-white border-2 cursor-pointer"
                      style={{
                        background: TEAM_PALETTES[t.id].primary,
                        borderColor: TEAM_PALETTES[t.id].secondary,
                      }}
                    >
                      {t.name} Cướp quyền
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        {quiz.question.type === 'mc' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            {quiz.question.options.map((opt, idx) => {
              const eliminated = quiz.eliminatedOptions.includes(idx);
              const isResolved = quiz.phase === 'RESOLVED';
              const isRight = isResolved && idx === quiz.question.correctIndex;
              const disabled = !isMyTurn || eliminated || isResolved;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSubmitMc(idx)}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left font-bold transition ${
                    isRight
                      ? 'bg-emerald-800/80 border-emerald-400 text-emerald-50'
                      : eliminated
                        ? 'bg-red-950/75 border-red-400 text-red-100 opacity-85'
                        : isMyTurn
                          ? 'bg-[#0d333d] border-sky-700 hover:border-amber-400 text-white cursor-pointer'
                          : 'bg-[#09262e] border-slate-700 text-slate-300 opacity-80'
                  }`}
                >
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center font-led font-black bg-amber-200/15 border border-amber-200/40 text-amber-300 shrink-0">
                    {letters[idx]}
                  </span>
                  <span className="text-sm md:text-base">{opt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mb-4 space-y-3">
            {quiz.submittedShortText && (
              <div className="p-3 rounded-xl bg-slate-900/90 border border-sky-400/50 text-sm">
                <span className="text-sky-300 font-bold">Câu trả lời đã gửi: </span>
                <span className="text-white font-extrabold">{quiz.submittedShortText}</span>
              </div>
            )}
            {isMyTurn && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={shortInput}
                  onChange={(e) => setShortInput(e.target.value)}
                  placeholder="Nhập câu trả lời ngắn của đội..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#051820] border-2 border-teal-500 text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (shortInput.trim()) onSubmitShort(shortInput.trim());
                  }}
                  className="btn-gold-arcade px-5 py-2.5 rounded-xl cursor-pointer"
                >
                  Gửi đáp án
                </button>
              </div>
            )}
            {isAdmin && quiz.phase !== 'RESOLVED' && (
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-900/80 border border-amber-500/40">
                <span className="text-xs text-amber-200 font-bold">
                  Đáp án chuẩn: {quiz.question.shortAnswer || '(Tự chấm)'}
                </span>
                <button
                  type="button"
                  onClick={() => onAdminJudge(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Admin chấm ĐÚNG
                </button>
                <button
                  type="button"
                  onClick={() => onAdminJudge(false)}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Admin chấm SAI
                </button>
              </div>
            )}
          </div>
        )}

        {quiz.phase === 'RESOLVED' && (
          <div
            className={`p-4 rounded-xl border-2 flex flex-wrap items-center justify-between gap-3 ${
              quiz.isCorrect
                ? 'bg-emerald-950/75 border-emerald-400'
                : 'bg-red-950/65 border-red-400'
            }`}
          >
            <div>
              <div className="font-black text-base text-white mb-1">
                {quiz.isCorrect && quiz.winnerTeamId !== null
                  ? `CHÍNH XÁC! ${teams[quiz.winnerTeamId].name} nhận +${quiz.reward} balance & Super Weapon!`
                  : quiz.question.type === 'mc'
                    ? `Rất tiếc! Đáp án đúng là ${letters[quiz.question.correctIndex]}.`
                    : `Đáp án chuẩn: ${quiz.question.shortAnswer || '—'}`}
              </div>
              <div className="text-sm text-slate-200">
                {quiz.question.explanation || 'Sẵn sàng quay lại đại dương!'}
              </div>
            </div>
            {isAdmin && (
              <button
                id="btn-quiz-admin-continue"
                type="button"
                onClick={onAdminContinue}
                className="btn-gold-arcade px-5 py-2.5 rounded-xl cursor-pointer"
              >
                Tiếp tục trận đấu
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface PodiumModalProps {
  teams: TeamState[];
  activeTeamCount?: 3 | 4;
  reason: string;
  canRestart: boolean;
  onRestart: () => void;
  onLogout: () => void;
}

export const PodiumModal: React.FC<PodiumModalProps> = ({
  teams,
  activeTeamCount = 4,
  reason,
  canRestart,
  onRestart,
  onLogout,
}) => {
  const ranked = teams
    .slice(0, activeTeamCount)
    .sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      if (b.correctAnswers !== a.correctAnswers) return b.correctAnswers - a.correctAnswers;
      return b.fishCaught - a.fishCaught;
    });

  const rankBadges = ['HẠNG 1 — QUÁN QUÂN', 'HẠNG 2 — Á QUÂN', 'HẠNG 3', 'HẠNG 4'];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
    >
      <div className="modal-ocean-card rounded-3xl max-w-5xl w-full p-6 md:p-8 text-center">
        <h2 className="text-2xl md:text-3xl font-black text-amber-200 mb-1">
          Bục Vinh Quang — Kết Quả Chung Cuộc
        </h2>
        <p className="text-sm text-sky-200 mb-5">
          {reason || 'FINAL SCORE = REMAINING BALANCE (Đạn còn lại = Điểm chung cuộc)'}
        </p>

        <div
          className={`grid grid-cols-1 ${
            ranked.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4'
          } gap-3 items-end mb-6`}
        >
          {ranked.map((team, idx) => {
            const rank = idx + 1;
            const pal = TEAM_PALETTES[team.id];
            const isFirst = rank === 1;
            return (
              <div
                key={team.id}
                className={`rounded-2xl p-4 border-2 flex flex-col items-center ${
                  isFirst
                    ? 'bg-gradient-to-b from-amber-600/35 to-[#082028] border-yellow-300 shadow-[0_0_28px_rgba(250,204,21,0.35)] md:min-h-[260px]'
                    : 'bg-[#082028]/95 border-slate-500 md:min-h-[215px]'
                }`}
              >
                <div className="text-3xl font-black mb-1" style={{ color: isFirst ? '#fde047' : '#e2e8f0' }}>
                  #{rank}
                </div>
                <div className="font-extrabold text-base mb-1" style={{ color: pal.secondary }}>
                  {team.name}
                </div>
                <div className="font-led text-2xl font-black text-amber-100 mb-2">
                  {team.balance} điểm
                </div>
                <div className="text-xs text-slate-300 space-y-1">
                  <div className="font-bold text-amber-300">{rankBadges[idx]}</div>
                  <div>Cá bắt: <strong>{team.fishCaught}</strong> · Boss: <strong>{team.bossesKilled}</strong></div>
                  <div>Quiz đúng: <strong>{team.correctAnswers}</strong> câu</div>
                  <div>Công / Bị công: <strong>{team.attacksSent}</strong> / <strong>{team.attacksReceived}</strong></div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {canRestart && (
            <button
              id="btn-podium-restart"
              type="button"
              onClick={onRestart}
              className="btn-gold-arcade px-6 py-3 rounded-xl text-base cursor-pointer"
            >
              Chơi trận mới
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="px-6 py-3 rounded-xl border-2 border-teal-400 bg-teal-950/90 text-teal-100 font-bold cursor-pointer"
          >
            Đăng xuất tài khoản
          </button>
        </div>
      </div>
    </div>
  );
};
