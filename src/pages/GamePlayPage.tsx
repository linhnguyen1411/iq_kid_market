import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Sparkles, Star, CheckCircle2, RefreshCw, Lock,
  ShieldCheck, Award, ArrowRight, UserPlus, Play,
} from 'lucide-react';
import { Game, Level } from '../types';
import QuestionRenderer, { AttemptOutcome } from '../components/QuestionRenderer';
import { PlayModeShell, PlayFullscreenButton } from '../components/play/PlayModeShell';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { trackEvent } from '../services/analytics';
import { canAccessLevel, isLevelFree, levelXpReward } from '../lib/gameAccess';

interface GamePlayPageProps {
  game: Game;
  initialLevelNum?: number;
  activityId?: string;
  liveSessionId?: string;
  onBack: () => void;
  onRequestUnlock?: (game: Game) => void;
  onLevelCompleteNotify?: (levelNum: number, score: number) => void;
}

interface LevelResultState {
  levelNum: number;
  score: number;
  xpAwarded: number;
  starBonus: number;
  newStreak: number;
  guest: boolean;
  requiresAccount: boolean;
  isLast: boolean;
  explanation?: string;
}

export const GamePlayPage: React.FC<GamePlayPageProps> = ({
  game,
  initialLevelNum = 1,
  activityId,
  liveSessionId,
  onBack,
  onRequestUnlock,
  onLevelCompleteNotify,
}) => {
  const {
    user, wallet, purchases, features, paymentsEnabled, storeEnabled,
    updateUserStats, updateUserWallet, openAuthModal,
  } = useAuth();
  const levels: Level[] = game.levels || [];
  const isAdminPreview = user?.role === 'admin';
  const isCreator = Boolean(user && game.creator_id && user.id === game.creator_id);
  const isPurchased = isAdminPreview || isCreator || Boolean(activityId) || purchases.includes(game.id);
  const accessOpts = {
    isAdminPreview,
    isCreator,
    features,
    levels,
    allLevelsFree: game.all_levels_free,
  };

  const safeInitial = canAccessLevel(initialLevelNum, isPurchased, accessOpts) ? initialLevelNum : 1;
  const [currentLevelNum, setCurrentLevelNum] = useState(safeInitial);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const questionScoresRef = useRef<Record<number, number>>({});
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [pendingAdvance, setPendingAdvance] = useState<{ nextIndex: number; explanation: string } | null>(null);
  const [levelResult, setLevelResult] = useState<LevelResultState | null>(null);
  const [gameClearResult, setGameClearResult] = useState<{
    xpAwarded: number;
    coinReward: number;
    starBonus: number;
    newStreak: number;
    message?: string;
    requiresAccount?: boolean;
  } | null>(null);

  const startedAtRef = useRef<number>(Date.now());

  const currentLevel = levels.find((l) => l.level_num === currentLevelNum) || levels[0];
  const levelQuestions = currentLevel?.questions || [];
  const totalQuestions = Math.max(1, levelQuestions.length);
  const activeQuestionIndex = currentQuestionIndex < levelQuestions.length ? currentQuestionIndex : 0;
  const currentLevelXpReward = levelXpReward(currentLevel);
  const hasNextLevel = (fromLevelNum: number) => levels.some((l) => l.level_num === fromLevelNum + 1);

  const resetQuestionProgress = () => {
    questionScoresRef.current = {};
    setPendingAdvance(null);
    setCurrentQuestionIndex(0);
  };

  useEffect(() => {
    startedAtRef.current = Date.now();
    if (!isAdminPreview) {
      trackEvent('game_start', {
        screen: 'game_play',
        page: `/choi/${game.id}`,
        metadata: { gameId: game.id, levelCount: levels.length },
      });
    }
  }, [game.id, isAdminPreview, levels.length]);

  const goNextOrFinish = (fromLevelNum: number) => {
    const nextNum = fromLevelNum + 1;
    if (!hasNextLevel(fromLevelNum)) {
      onBack();
      return;
    }
    if (!canAccessLevel(nextNum, isPurchased, accessOpts)) {
      setLockNotice(
        `Màn ${nextNum} cần mở khóa để tiếp tục.`,
      );
      onRequestUnlock?.(game);
      return;
    }
    setLockNotice(null);
    setLevelResult(null);
    resetQuestionProgress();
    setCurrentLevelNum(nextNum);
  };

  const restartLevel = () => {
    setLevelResult(null);
    setGameClearResult(null);
    setLockNotice(null);
    resetQuestionProgress();
  };

  const replayFromStart = () => {
    if (!isAdminPreview) {
      trackEvent('game_replay', {
        screen: 'game_result',
        page: `/choi/${game.id}`,
        metadata: { gameId: game.id },
      });
    }
    startedAtRef.current = Date.now();
    setGameClearResult(null);
    setLevelResult(null);
    setLockNotice(null);
    resetQuestionProgress();
    setCurrentLevelNum(levels[0]?.level_num || 1);
  };

  const handleLevelComplete = async (score: number, submittedAnswer?: any): Promise<AttemptOutcome> => {
    const levelJustFinished = currentLevelNum;
    const qi = activeQuestionIndex;
    const isAnonymous = !user;

    try {
      const res = await api.attempts.submit({
        ...(user ? { userId: user.id } : {}),
        gameId: game.id,
        levelNum: levelJustFinished,
        questionIndex: qi,
        activityId,
        liveSessionId,
        score,
        completed: true,
        submittedAnswer,
        preview: isAdminPreview,
      });

      // Đáp án sai: trả phản hồi + gợi ý để trẻ thử lại thay vì coi là lỗi
      if (res.isCorrect === false || (res.success === false && res.retryAllowed)) {
        return {
          success: false,
          isCorrect: false,
          feedback: res.feedback || 'Chưa đúng rồi! Con hãy đọc lại đề và thử lại nhé.',
          hint: res.hint || null,
          retryAllowed: res.retryAllowed !== false,
        };
      }

      if (!res?.success) {
        throw new Error(res?.feedback || 'Máy chủ chưa xác nhận kết quả. Con hãy thử gửi lại nhé!');
      }

      const serverScore = Number((res as { score?: number }).score);
      const recorded = Number.isFinite(serverScore) ? serverScore : score;
      const mergedScores: Record<number, number> = { ...questionScoresRef.current, [qi]: recorded };
      questionScoresRef.current = mergedScores;
      const totalScore = Object.values(mergedScores).reduce((acc: number, val: number) => acc + val, 0);

      const serverTotal = Number((res as { totalQuestions?: number }).totalQuestions);
      const resolvedTotal = Number.isFinite(serverTotal) && serverTotal > 0 ? serverTotal : totalQuestions;
      const levelCompleted = (res as { levelCompleted?: boolean }).levelCompleted !== false;
      const currentExplanationRaw = (levelQuestions[qi] as { data?: Record<string, unknown> } | undefined)?.data?.explanation;
      const currentExplanation = typeof currentExplanationRaw === 'string' ? currentExplanationRaw.trim() : '';

      const serverLevelScore = Number((res as { levelScore?: number }).levelScore);
      const useServerTotal = !isAnonymous && !isAdminPreview && Number.isFinite(serverLevelScore);
      const finalScore = useServerTotal ? serverLevelScore : totalScore;

      if (!levelCompleted) {
        const nextIdx = Math.min(qi + 1, resolvedTotal - 1);
        if (currentExplanation) {
          setPendingAdvance({ nextIndex: nextIdx, explanation: currentExplanation });
        } else {
          setCurrentQuestionIndex(nextIdx);
        }
        return { ...res, isCorrect: true };
      }

      setCurrentQuestionIndex(qi);
      onLevelCompleteNotify?.(levelJustFinished, finalScore);

      const starBonus = Number((res as { starBonus?: number }).starBonus) || 0;

      if (!isAnonymous && !isAdminPreview) {
        updateUserStats(res.xpAwarded ?? 0, res.newLevel, res.newStreak);
        const serverBal = Number((res as { newBalance?: number }).newBalance);
        const coinReward = paymentsEnabled ? (res.coinReward ?? 0) : 0;
        if (Number.isFinite(serverBal)) {
          updateUserWallet(serverBal);
        } else if ((coinReward > 0 || starBonus > 0) && wallet && Number.isFinite(Number(wallet.balance))) {
          updateUserWallet(Number(wallet.balance) + coinReward + starBonus);
        }
      }

      const guestLike = isAnonymous || Boolean(res.requiresAccount) || Boolean(res.guest);
      const isLast = !hasNextLevel(levelJustFinished);

      // Hoàn thành toàn bộ game lần đầu → màn thưởng tổng kết
      if (res.gameCleared) {
        setLevelResult(null);
        setGameClearResult({
          xpAwarded: res.xpAwarded ?? 0,
          coinReward: paymentsEnabled ? (res.coinReward ?? 0) : 0,
          starBonus,
          newStreak: res.newStreak ?? user?.streak ?? 0,
          message: res.message || '',
          requiresAccount: guestLike,
        });
        if (!isAdminPreview) {
          trackEvent('game_complete', {
            screen: 'game_result',
            page: `/choi/${game.id}`,
            metadata: {
              gameId: game.id,
              xpAwarded: res.xpAwarded ?? 0,
              durationSec: Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000)),
            },
          });
        }
        return { ...res, isCorrect: true };
      }

      setLevelResult({
        levelNum: levelJustFinished,
        score: finalScore,
        xpAwarded: res.xpAwarded ?? 0,
        starBonus,
        newStreak: res.newStreak ?? user?.streak ?? 0,
        guest: isAnonymous,
        requiresAccount: guestLike,
        isLast,
        explanation: currentExplanation || undefined,
      });
      if (!isAdminPreview) {
        trackEvent('level_complete', {
          screen: 'game_result',
          page: `/choi/${game.id}`,
          metadata: { gameId: game.id, levelNum: levelJustFinished, score: finalScore },
        });
      }
      return { ...res, isCorrect: true };
    } catch (err: unknown) {
      console.error('Lỗi nộp kết quả màn chơi:', err);
      const message = err instanceof Error ? err.message : String(err || 'Lỗi ghi nhận');
      if (message.includes('mở khóa')) {
        setLockNotice(message);
      }
      throw err instanceof Error ? err : new Error(message);
    }
  };

  const AccountInvite = ({ guestAccount }: { guestAccount?: boolean }) => (
    <div className="mt-5 rounded-2xl border-2 border-indigo-100 bg-indigo-50/70 p-3.5 sm:p-4 text-left max-w-md mx-auto">
      <div className="flex items-start gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-white border border-indigo-200 flex items-center justify-center shrink-0">
          <UserPlus className="w-4 h-4 text-indigo-600" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-black text-indigo-900">
            {guestAccount ? 'Lưu kết quả lâu dài bằng tài khoản miễn phí' : 'Muốn lưu tiến trình học tập?'}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-indigo-800/80 leading-relaxed">
            {guestAccount
              ? 'Con đang dùng tài khoản khách. Hãy tạo tài khoản học sinh miễn phí (có xác nhận của bố mẹ hoặc người giám hộ) để lưu tiến trình học tập lâu dài nhé.'
              : 'Con vẫn chơi tiếp và chơi lại bình thường, không cần tài khoản. Nếu muốn lưu tiến trình học tập, hãy tạo tài khoản học sinh miễn phí (có xác nhận của bố mẹ hoặc người giám hộ).'}
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="mt-2.5 min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Tạo tài khoản học sinh</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const isLockedNext = !storeEnabled ? false : !canAccessLevel(currentLevelNum + 1, isPurchased, accessOpts);
  const clearHasCoin = Boolean(gameClearResult && paymentsEnabled && gameClearResult.coinReward > 0);
  const clearHasStar = Boolean(gameClearResult && gameClearResult.starBonus > 0);
  const clearGridClass = clearHasCoin && clearHasStar
    ? 'grid-cols-2 sm:grid-cols-4 max-w-lg'
    : clearHasCoin || clearHasStar
      ? 'grid-cols-2 sm:grid-cols-3 max-w-md'
      : 'grid-cols-2 max-w-md';
  const levelHasStar = Boolean(levelResult && !levelResult.guest && levelResult.starBonus > 0);
  const levelGridClass = levelResult?.guest
    ? 'grid-cols-1 max-w-[180px]'
    : levelHasStar
      ? 'grid-cols-2 sm:grid-cols-4 max-w-lg'
      : 'grid-cols-3 max-w-md';

  return (
    <PlayModeShell>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 sm:gap-6 overscroll-y-contain">
        <div className="flex items-center gap-2 bg-white rounded-2xl p-2.5 sm:p-4 border border-slate-200/80 shadow-xs">
          <button
            onClick={onBack}
            aria-label="Trở về"
            className="flex items-center justify-center gap-2 min-h-[48px] min-w-[48px] px-2.5 sm:px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Trở về</span>
          </button>

          <div className="text-center min-w-0 flex-1 px-1">
            <h2 className="text-xs sm:text-sm font-black text-slate-800 break-words leading-snug">{game.title}</h2>
            <span className="block text-[10px] font-mono font-bold text-indigo-600 leading-snug whitespace-normal break-words">
              Màn {currentLevelNum} / {levels.length || 1} • {currentLevel?.title || 'Màn chơi'}
              {totalQuestions > 1 ? ` • Câu ${activeQuestionIndex + 1}/${totalQuestions}` : ''}
              {isAdminPreview
                ? ' • Chơi thử Admin'
                : !storeEnabled || isLevelFree(currentLevelNum, features, accessOpts)
                  ? ' • Miễn phí'
                  : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1 sm:gap-2 text-[10px] sm:text-xs font-bold text-amber-600 bg-amber-50 px-2 sm:px-3 min-h-[48px] rounded-xl border border-amber-200">
              {isAdminPreview ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="text-indigo-700 hidden sm:inline">Không tính điểm</span>
                  <span className="text-indigo-700 sm:hidden">Admin</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span title={`Màn này hoàn thành lần đầu được cộng ${currentLevelXpReward} XP`}>
                    +{currentLevelXpReward} XP<span className="hidden sm:inline"> / màn</span>
                  </span>
                </>
              )}
            </div>
            <PlayFullscreenButton />
          </div>
        </div>

        {isAdminPreview && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 sm:px-4 sm:py-3 text-[11px] sm:text-xs font-bold text-indigo-800 flex items-start sm:items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Chế độ chơi thử Admin — mở toàn bộ màn, không ghi nhận XP hay bảng xếp hạng.
            </span>
          </div>
        )}

        {lockNotice && storeEnabled && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-start gap-2 text-xs sm:text-sm text-amber-900 font-bold">
              <Lock className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{lockNotice}</span>
            </div>
            {onRequestUnlock && game.price > 0 && !isAdminPreview && (
              <button
                type="button"
                onClick={() => onRequestUnlock(game)}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black shrink-0"
              >
                Mở khóa {game.price.toLocaleString('vi-VN')} Sao IQ
              </button>
            )}
          </div>
        )}

        {gameClearResult ? (
          <div className="bg-white rounded-3xl p-4 sm:p-8 border border-slate-200/80 shadow-xl text-center animate-in zoom-in-95 duration-150">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-tr from-amber-400 to-yellow-500 flex items-center justify-center text-4xl shadow-lg mb-4 animate-bounce">
              🏆
            </div>

            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              HOÀN THÀNH TRÒ CHƠI
            </span>

            <h3 className="text-xl sm:text-2xl font-black text-slate-800 mt-2 mb-1">Chúc mừng con đã hoàn thành toàn bộ trò chơi!</h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-5 sm:mb-6 leading-relaxed">
              {gameClearResult.message || 'Con đã đi hết các màn chơi. Hãy chơi lại để luyện tập thêm nhé!'}
            </p>

            <div className={`grid ${clearGridClass} gap-2 sm:gap-3 mx-auto mb-6 sm:mb-8`}>
              <div className="p-2.5 sm:p-3 bg-indigo-50 rounded-2xl border border-indigo-100">
                <Sparkles className="w-5 h-5 text-indigo-600 mx-auto mb-1" />
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Kinh nghiệm</span>
                <span className="text-sm font-black text-indigo-700">
                  {gameClearResult.requiresAccount && !user ? 'Luyện tập miễn phí' : `+${gameClearResult.xpAwarded} XP`}
                </span>
              </div>
              {clearHasStar && (
                <div className="p-2.5 sm:p-3 bg-amber-50 rounded-2xl border border-amber-100">
                  <Star className="w-5 h-5 text-amber-500 fill-amber-400 mx-auto mb-1" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Sao thưởng</span>
                  <span className="text-xs sm:text-sm font-black text-amber-700">+{gameClearResult.starBonus} Sao</span>
                </div>
              )}
              {clearHasCoin && (
                <div className="p-2.5 sm:p-3 bg-amber-50 rounded-2xl border border-amber-100">
                  <Star className="w-5 h-5 text-amber-500 fill-amber-400 mx-auto mb-1" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Thưởng ví</span>
                  <span className="text-xs sm:text-sm font-black text-amber-700">+{gameClearResult.coinReward} Sao</span>
                </div>
              )}
              <div className="p-2.5 sm:p-3 bg-rose-50 rounded-2xl border border-rose-100">
                <span className="text-lg block mb-0.5">🔥</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Chuỗi ngày</span>
                <span className="text-sm font-black text-rose-700">
                  {user ? `${gameClearResult.newStreak} ngày` : 'Chơi tự do'}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 max-w-sm mx-auto">
              <button
                onClick={replayFromStart}
                className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Chơi lại từ đầu</span>
              </button>
              <button
                onClick={onBack}
                className="w-full sm:w-auto min-h-[52px] px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-xl font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <span>Về kho game</span>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>

            {gameClearResult.requiresAccount && (
              <AccountInvite guestAccount={Boolean(user)} />
            )}
          </div>
        ) : levelResult ? (
          <div className="bg-white rounded-3xl p-4 sm:p-5 md:p-8 shadow-xl border-4 border-slate-100 max-w-4xl mx-auto kids-card-bouncy">
            <div className="text-center py-4 sm:py-6 flex flex-col items-center animate-in zoom-in-95 duration-150">
              <div className="w-24 h-24 bg-yellow-100 rounded-full flex items-center justify-center mb-5 animate-bounce shadow">
                <Award className="w-12 h-12 text-yellow-500 stroke-[2.5]" />
              </div>

              <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 mb-2">
                {levelResult.isLast ? 'Hoàn thành trò chơi' : `Hoàn thành màn ${levelResult.levelNum}`}
              </span>
              <h2 className="font-display text-xl sm:text-2xl md:text-3xl text-emerald-600 mb-2">
                {levelResult.isLast ? 'Chúc mừng con đã hoàn thành trò chơi! 🎉' : 'Giỏi lắm! Con đã giải đúng rồi! 🎉'}
              </h2>
              <p className="text-slate-600 text-sm md:text-base max-w-md mb-5 leading-relaxed">
                {levelResult.guest
                  ? 'Kết quả của con vẫn được giữ nguyên trên màn hình này. Con có thể chơi lại hoặc sang màn tiếp theo ngay, không cần tài khoản.'
                  : levelResult.isLast
                    ? 'Con đã vượt qua tất cả các màn chơi. Tuyệt vời lắm!'
                    : 'Con đã vượt qua màn chơi này. Sẵn sàng khám phá màn tiếp theo chưa?'}
              </p>

              {levelResult.explanation && (
                <div className="w-full max-w-lg mb-5 rounded-2xl border-2 border-emerald-100 bg-emerald-50/70 p-3.5 sm:p-4 text-left">
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700 mb-1">
                    Giải thích đáp án
                  </p>
                  <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed break-words">
                    {levelResult.explanation}
                  </p>
                </div>
              )}

              <div className={`grid ${levelGridClass} gap-2 sm:gap-3 w-full mb-6`}>
                <div className="p-2.5 sm:p-3 bg-blue-50 rounded-2xl border border-blue-100">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Điểm số</span>
                  <span className="text-sm font-black text-blue-700">{levelResult.score} điểm</span>
                </div>
                {!levelResult.guest && (
                  <>
                    <div className="p-2.5 sm:p-3 bg-indigo-50 rounded-2xl border border-indigo-100">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Kinh nghiệm</span>
                      <span className="text-sm font-black text-indigo-700">+{levelResult.xpAwarded} XP</span>
                    </div>
                    {levelHasStar && (
                      <div className="p-2.5 sm:p-3 bg-amber-50 rounded-2xl border border-amber-100">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 uppercase">
                          Sao thưởng
                          <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                        </span>
                        <span className="block text-sm font-black text-amber-700">+{levelResult.starBonus} Sao</span>
                      </div>
                    )}
                    <div className="p-2.5 sm:p-3 bg-rose-50 rounded-2xl border border-rose-100">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Chuỗi ngày</span>
                      <span className="text-sm font-black text-rose-700">{levelResult.newStreak} ngày</span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 w-full max-w-md">
                {!levelResult.isLast && (
                  <button
                    type="button"
                    onClick={() => goNextOrFinish(levelResult.levelNum)}
                    disabled={isLockedNext}
                    className="w-full sm:w-auto min-h-[52px] px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-2xl font-black text-sm shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98 disabled:opacity-50"
                  >
                    <span>Sang màn {levelResult.levelNum + 1}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={restartLevel}
                  className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Chơi lại màn này</span>
                </button>
                {levelResult.isLast && (
                  <button
                    type="button"
                    onClick={replayFromStart}
                    className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Chơi lại từ đầu</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Về kho game</span>
                </button>
              </div>

              {levelResult.requiresAccount && (
                <AccountInvite guestAccount={Boolean(user)} />
              )}
            </div>
          </div>
        ) : pendingAdvance ? (
          <div className="bg-white rounded-3xl p-4 sm:p-6 md:p-8 shadow-xl border-4 border-emerald-100 max-w-4xl mx-auto kids-card-bouncy">
            <div className="text-center py-4 flex flex-col items-center">
              <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>
              <h3 className="font-display text-xl sm:text-2xl text-emerald-600 mb-3">Chính xác! Con giỏi lắm!</h3>
              <div className="w-full max-w-lg rounded-2xl border-2 border-emerald-100 bg-emerald-50/70 p-3.5 sm:p-4 text-left mb-5">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700 mb-1">Giải thích đáp án</p>
                <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed break-words">{pendingAdvance.explanation}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCurrentQuestionIndex(pendingAdvance.nextIndex);
                  setPendingAdvance(null);
                }}
                className="min-h-[52px] px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-2xl font-black text-sm shadow-md flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98"
              >
                <span>Tiếp tục</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-3 sm:p-6 md:p-8 border border-slate-200/80 shadow-md overscroll-y-contain">
            {levelQuestions.length > 0 ? (
              <QuestionRenderer
                key={`${game.id}-${currentLevelNum}-${activeQuestionIndex}`}
                question={{
                  ...levelQuestions[activeQuestionIndex],
                  points: levelQuestions[activeQuestionIndex].points ?? 25,
                } as any}
                levelNum={currentLevelNum}
                xpReward={currentLevelXpReward}
                coinReward={0}
                showCoins={false}
                showLocalRewardScreen={false}
                hideHeader
                onSuccess={handleLevelComplete}
                onBack={onBack}
              />
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                Màn chơi chưa có câu hỏi nào được thiết lập!
              </div>
            )}
          </div>
        )}
      </div>
    </PlayModeShell>
  );
};

export default GamePlayPage;
