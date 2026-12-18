import { useState, useEffect } from "react";
import { playSynthSound } from "./soundUtils";
import type { GameEngineProps } from "./types";

// data schema: { grid: string[][]; answer?: string; target_row?: number; target_col?: number }
export default function ObservationEngine({ question, onComplete }: GameEngineProps) {
  const [solved, setSolved] = useState(false);
  const [isObsFailed, setIsObsFailed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setSolved(false);
    setIsObsFailed(false);
    setFeedback(null);
  }, [question]);

  const handleTap = (cell: string, r: number, c: number) => {
    if (solved) return;
    playSynthSound('click');

    const cellText = String(cell || "").trim();
    const answerText = question.data?.answer ? String(question.data.answer).trim() : null;
    const targetRow = question.data?.target_row;
    const targetCol = question.data?.target_col;

    const hasLocalAnswer = Boolean(answerText) || (targetRow !== undefined && targetCol !== undefined);
    if (!hasLocalAnswer) {
      // Đáp án bị ẩn để chống gian lận: gửi lên máy chủ chấm, âm thanh do kết quả máy chủ quyết định.
      onComplete(question.points, { row: r, col: c, cell: cellText, answer: cellText });
      return;
    }

    const isCorrect =
      (answerText && cellText === answerText) ||
      (targetRow === r && targetCol === c);
    if (!isCorrect) {
      playSynthSound('incorrect');
      setIsObsFailed(true);
      setFeedback(
        question.data?.hint ||
          question.data?.explanation ||
          'Chưa đúng ô rồi! Con hãy quan sát kỹ hình và thử lại nhé.',
      );
      setTimeout(() => setIsObsFailed(false), 800);
      return;
    }

    setFeedback(null);
    setSolved(true);
    onComplete(question.points, { row: r, col: c, cell: cellText, answer: cellText });
  };

  const gridData: string[][] = question.data?.grid || [];
  const maxCols = gridData.reduce((max, row) => Math.max(max, row.length), 0) || 1;

  return (
    <div className="w-full max-w-lg mx-auto flex flex-col items-center">
      <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-3 sm:p-5 mb-4 sm:mb-6 text-center text-slate-700 font-bold text-xs sm:text-sm w-full break-words">
        👀 {question.prompt}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="w-full mb-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-3 text-xs sm:text-sm font-bold text-amber-900 text-left break-words"
        >
          💡 {feedback}
        </div>
      )}

      <div className="bg-white border-2 border-slate-100 shadow rounded-2xl p-2 sm:p-5 w-full max-w-full overflow-x-auto no-scrollbar flex flex-col gap-2 sm:gap-2.5 justify-center items-center">
        <div
          className="grid gap-2 sm:gap-2.5 w-full max-w-md mx-auto"
          style={{ gridTemplateColumns: `repeat(${maxCols}, minmax(44px, 1fr))` }}
        >
          {gridData.flatMap((row: string[], rIdx: number) =>
            row.map((cell: string, cIdx: number) => (
              <button
                key={`${rIdx}-${cIdx}`}
                onClick={() => handleTap(cell, rIdx, cIdx)}
                className="w-full aspect-square min-w-0 min-h-[44px] bg-gradient-to-br from-slate-50 to-slate-100 hover:from-slate-100 hover:to-slate-200 rounded-xl text-xl sm:text-2xl flex items-center justify-center border-2 border-slate-200 shadow-sm transition-all duration-100 active:scale-90 cursor-pointer"
              >
                {cell}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
