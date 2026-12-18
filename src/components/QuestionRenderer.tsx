import React, { useState, useEffect } from "react";
import { Sparkles, Award, ArrowRight, AlertCircle, Lightbulb, RefreshCw, Star } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { GAME_ENGINES } from "./game-engines/registry";
import type { Question } from "./game-engines/types";
import TextToSpeechButton from "./TextToSpeechButton";
import { playSynthSound } from "./game-engines/soundUtils";

export interface AttemptOutcome {
  success?: boolean;
  isCorrect?: boolean;
  feedback?: string;
  hint?: string | null;
  retryAllowed?: boolean;
  requiresAccount?: boolean;
  guest?: boolean;
  xpAwarded?: number;
}

export interface QuestionRendererProps {
  key?: React.Key;
  question: Question;
  levelNum: number;
  xpReward: number;
  coinReward: number;
  onSuccess: (score: number, submittedAnswer?: any) => void | AttemptOutcome | Promise<void | AttemptOutcome>;
  onBack: () => void;
  /**
   * true (mặc định, dùng admin preview): hiện màn thưởng local rồi mới gọi onSuccess.
   * false (GamePlayPage): gọi onSuccess ngay khi giải xong — parent hiện thưởng từ API (tránh double UI).
   */
  showLocalRewardScreen?: boolean;
  /** Chỉ hiện thưởng Sao khi bật thanh toán (mặc định tắt trong giai đoạn miễn phí). */
  showCoins?: boolean;
  /** Ẩn header điều hướng khi đã có top bar của play shell (tránh lồng 2 menu). */
  hideHeader?: boolean;
}

export default function QuestionRenderer({
  question,
  levelNum,
  xpReward,
  coinReward,
  onSuccess,
  onBack,
  showLocalRewardScreen = true,
  showCoins = false,
  hideHeader = false,
}: QuestionRendererProps) {
  const [levelSolved, setLevelSolved] = useState(false);
  const [scoreEarned, setScoreEarned] = useState(0);
  const [submittedAnswerPayload, setSubmittedAnswerPayload] = useState<any>(null);
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; hint?: string | null } | null>(null);
  const [engineKey, setEngineKey] = useState(0);

  // Reset khi đổi màn / câu hỏi (không phụ thuộc object identity từng render)
  useEffect(() => {
    setLevelSolved(false);
    setScoreEarned(0);
    setSubmittedAnswerPayload(null);
    setSeconds(0);
    setSubmitting(false);
    setSubmitError(null);
    setFeedback(null);
    setEngineKey((k) => k + 1);
  }, [levelNum, question.id, question.prompt, question.question_type]);

  // Timer trong lúc chơi
  useEffect(() => {
    if (levelSolved || submitting) return;
    const interval = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [levelSolved, submitting]);

  const handleEngineComplete = async (score: number, submittedAnswer?: any) => {
    setScoreEarned(score);
    setSubmittedAnswerPayload(submittedAnswer);
    setSubmitError(null);
    setFeedback(null);
    if (showLocalRewardScreen) {
      playSynthSound('victory');
      setLevelSolved(true);
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      const outcome = await Promise.resolve(onSuccess(score, submittedAnswer));
      if (outcome && (outcome.isCorrect === false || outcome.success === false)) {
        playSynthSound('incorrect');
        setSubmitting(false);
        setFeedback({
          message: outcome.feedback || 'Chưa đúng rồi! Con hãy đọc lại đề và thử lại nhé.',
          hint: outcome.hint || null,
        });
        setEngineKey((k) => k + 1);
        return;
      }
      // Âm thanh kết quả chỉ phát theo chấm điểm phía máy chủ (tránh báo "đúng" khi trẻ làm sai).
      playSynthSound('victory');
      // Parent unmount khi thành công (levelCompleted). Nếu vẫn mount → giữ submitting đến khi parent đổi.
    } catch (err: any) {
      setSubmitting(false);
      setSubmitError(
        err?.message || "Kết nối bị gián đoạn. Kết quả vẫn được giữ, con hãy thử gửi lại nhé!",
      );
    }
  };

  const handleFinishLevelAndReward = () => {
    onSuccess(scoreEarned, submittedAnswerPayload);
  };

  const handleRetrySubmit = () => {
    setSubmitError(null);
    void handleEngineComplete(scoreEarned, submittedAnswerPayload);
  };

  const handleRetryAnswer = () => {
    setFeedback(null);
    setEngineKey((k) => k + 1);
  };

  const Engine = GAME_ENGINES[question.question_type];
  const explanation =
    typeof (question.data as Record<string, unknown> | undefined)?.explanation === 'string'
      ? String((question.data as Record<string, unknown>).explanation).trim()
      : '';

  return (
    <div className="bg-white rounded-3xl p-3 sm:p-5 md:p-8 shadow-xl border-4 border-slate-100 max-w-4xl mx-auto w-full min-w-0 kids-card-bouncy">

      {/* Upper header (điều hướng do play shell đảm nhiệm khi hideHeader) */}
      {hideHeader ? (
        <div className="flex flex-wrap items-center justify-end gap-2 pb-2 mb-3 border-b border-slate-100 text-slate-600 font-mono text-xs sm:text-sm">
          <div className="flex items-center gap-1 bg-yellow-50 text-yellow-600 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold border border-yellow-100">
            ⏳ {seconds} giây
          </div>
          <div className="flex items-center gap-1 bg-purple-50 text-purple-600 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold border border-purple-100">
            🎯 {question.points} điểm
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-between items-center gap-2 sm:gap-3 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b-2 border-slate-100">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              id="back_to_game_prep"
              onClick={onBack}
              className="min-h-[44px] px-3 sm:px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs sm:text-sm transition-all cursor-pointer shrink-0"
            >
              ↩️ Thoát
            </button>
            <div className="min-w-0">
              <h5 className="font-display text-[10px] sm:text-xs tracking-wide text-kids-blue uppercase truncate">Vui học cùng IQ Kids</h5>
              <h3 className="font-display text-base sm:text-lg md:text-xl text-slate-800 truncate">Màn chơi số {levelNum}</h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-slate-600 font-mono text-xs sm:text-sm">
            <div className="flex items-center gap-1 bg-yellow-50 text-yellow-600 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold border border-yellow-100">
              ⏳ {seconds} giây
            </div>
            <div className="flex items-center gap-1 bg-purple-50 text-purple-600 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold border border-purple-100">
              🎯 {question.points} điểm
            </div>
          </div>
        </div>
      )}

      {/* Prompts and Instructions */}
      <div className="text-center mb-5 sm:mb-8 flex flex-wrap items-center justify-center gap-2">
        <p className="inline-block max-w-full min-w-0 break-words bg-kids-blue/10 text-slate-800 px-3.5 sm:px-5 py-2.5 rounded-2xl sm:rounded-full text-xs sm:text-sm md:text-base font-medium border border-kids-blue/20">
          💡 {question.prompt}
        </p>
        <TextToSpeechButton text={question.prompt} />
      </div>

      <AnimatePresence mode="wait">
        {submitError && !showLocalRewardScreen ? (
          <motion.div
            key="submit_error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-10 flex flex-col items-center gap-4"
          >
            <p className="text-sm font-bold text-rose-600 max-w-md">{submitError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleRetrySubmit}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer"
              >
                Thử gửi lại
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-black cursor-pointer"
              >
                Về trang chơi
              </button>
            </div>
          </motion.div>
        ) : submitting && !showLocalRewardScreen ? (
          <motion.div
            key="submitting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-12 text-slate-500 text-sm font-bold"
          >
            Đang ghi nhận kết quả…
          </motion.div>
        ) : !levelSolved ? (
          <motion.div
            key="gameplay"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-full min-w-0 min-h-[250px] flex flex-col items-center justify-center gap-4"
          >
            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className="w-full max-w-lg rounded-2xl border-2 border-amber-200 bg-amber-50 p-3.5 sm:p-4 text-left"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-amber-900 break-words">{feedback.message}</p>
                    {feedback.hint && (
                      <p className="mt-1.5 text-xs text-amber-800 flex items-start gap-1.5 break-words">
                        <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                        <span><strong>Gợi ý:</strong> {feedback.hint}</span>
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRetryAnswer}
                  className="mt-3 min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử lại</span>
                </button>
              </div>
            )}
            {Engine ? (
              <Engine
                key={`${question.id}-${engineKey}`}
                question={question}
                onComplete={(score, submittedAnswer) => { void handleEngineComplete(score, submittedAnswer); }}
              />
            ) : (
              <div className="text-center text-rose-500 font-bold text-sm p-8">
                ⚠️ Màn chơi này chưa có dạng câu hỏi "{question.question_type}" được hỗ trợ.
                <br />
                Con hãy quay lại chọn trò chơi khác nhé!
              </div>
            )}
          </motion.div>
        ) : (
          /* LEVEL COMPLETE REWARDS SCREEN (admin / preview only) */
          <motion.div
            key="success_screen"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-6 flex flex-col items-center"
          >
            <div className="w-24 h-24 bg-yellow-100 rounded-full flex items-center justify-center mb-5 animate-bounce shadow">
              <Award className="w-12 h-12 text-yellow-500 stroke-[2.5]" />
            </div>

            <h2 className="font-display text-2xl md:text-3xl text-emerald-600 mb-2">QUÁ TUYỆT VỜI! 🎉</h2>
            <p className="text-slate-600 text-sm md:text-base max-w-md mb-4 leading-relaxed">
              Bạn nhỏ đã giải xong màn chơi này rồi!
            </p>

            {explanation && (
              <div className="w-full max-w-lg mb-5 sm:mb-6 rounded-2xl border-2 border-emerald-100 bg-emerald-50/70 p-3.5 sm:p-4 text-left">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700 mb-1 flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Giải thích đáp án</span>
                </p>
                <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed break-words">{explanation}</p>
              </div>
            )}

            <div className={`grid ${showCoins ? 'grid-cols-3' : 'grid-cols-2'} gap-2 sm:gap-3 md:gap-5 w-full max-w-md mb-6 sm:mb-8`}>
              <div className="bg-blue-50 border border-blue-100 rounded-2xl p-2.5 sm:p-4 flex flex-col items-center min-w-0">
                <span className="text-lg sm:text-xl md:text-2xl mb-1">⭐️</span>
                <span className="text-[10px] sm:text-xs text-slate-500 font-medium">Điểm số</span>
                <span className="font-mono font-bold text-xs sm:text-sm md:text-base text-blue-700">+{scoreEarned}</span>
              </div>
              <div className="bg-yellow-50 border border-yellow-100 rounded-2xl p-3 flex flex-col items-center min-w-0">
                <span className="text-lg sm:text-xl md:text-2xl mb-1">⚡</span>
                <span className="text-[10px] sm:text-xs text-slate-500 font-medium font-sans">Kinh nghiệm</span>
                <span className="font-mono font-bold text-xs sm:text-sm md:text-base text-yellow-700">+{xpReward} XP</span>
              </div>
              {showCoins && (
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-2.5 sm:p-4 flex flex-col items-center min-w-0">
                  <Star className="w-5 h-5 sm:w-6 sm:h-6 text-amber-500 fill-amber-400 mb-1" />
                  <span className="text-[10px] sm:text-xs text-slate-500 font-medium">Điểm thưởng</span>
                  <span className="font-mono font-bold text-xs sm:text-sm md:text-base text-emerald-700">+{coinReward} Sao</span>
                </div>
              )}
            </div>

            <button
              id="submit_rewards_btn"
              onClick={handleFinishLevelAndReward}
              className="min-h-[52px] px-6 sm:px-8 py-4 bg-kids-green text-slate-900 hover:bg-green-400 font-display text-sm sm:text-base font-bold rounded-2xl shadow-lg transition-all transform active:translate-y-1 hover:scale-103 flex items-center gap-2 kids-btn-shadow-green"
            >
              <Sparkles className="w-5 h-5" />
              Tiếp tục
              <ArrowRight className="w-5 h-5 ml-1" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
