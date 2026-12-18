import React, { useEffect, useState } from 'react';
import type { GameEngineProps } from './types';
import { playSynthSound } from './soundUtils';
import { Delete, Check, Lightbulb, Sparkles } from 'lucide-react';

/**
 * SCHEMA DATA FOR MathEngine:
 * {
 *   expression?: string;        // vd: "25 + 17 = ?" hoặc "15 x 3 = ?"
 *   answer: string | number;    // vd: "42" hoặc 42
 *   visual_items?: {            // Hình ảnh que tính, hoa quả minh họa
 *     emoji: string;            // vd: "🍎"
 *     count_left: number;
 *     count_right: number;
 *     operator: string;
 *   };
 *   hint?: string;              // Lời gợi ý phương pháp giải
 * }
 */
export default function MathEngine({ question, onComplete }: GameEngineProps) {
  const data = question.data || {};
  const [inputVal, setInputVal] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const [solved, setSolved] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; hint: string } | null>(null);

  const correctAnswer = data.answer !== undefined && data.answer !== null ? String(data.answer).trim() : null;
  const hintText = data.hint || 'Con hãy tính lại từng bước và kiểm tra phép tính nhé!';

  const handleDigit = (digit: string) => {
    if (solved || inputVal.length >= 6) return;
    playSynthSound('click');
    setInputVal((prev) => prev + digit);
    setIsWrong(false);
  };

  const handleDelete = () => {
    if (solved) return;
    playSynthSound('click');
    setInputVal((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (solved) return;
    playSynthSound('click');
    setInputVal('');
    setFeedback(null);
    setShowHint(false);
  };

  const handleCheck = () => {
    if (solved || !inputVal) return;

    if (!correctAnswer) {
      // Đáp án bị ẩn để chống gian lận: gửi lên máy chủ chấm, âm thanh do kết quả máy chủ quyết định.
      onComplete(question.points, { answer: inputVal.trim() });
      return;
    }

    if (inputVal.trim() !== correctAnswer) {
      setIsWrong(true);
      playSynthSound('incorrect');
      setFeedback({
        message: 'Chưa đúng rồi! Con hãy kiểm tra lại phép tính và thử lại nhé.',
        hint: hintText,
      });
      setShowHint(true);
      setTimeout(() => setIsWrong(false), 800);
      return;
    }

    setSolved(true);
    setFeedback(null);
    onComplete(question.points, { answer: inputVal.trim() });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDelete();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleCheck();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const expressionDisplay =
    data.expression ||
    (data.num1 !== undefined && data.num2 !== undefined
      ? `${data.num1} ${data.operator || '+'} ${data.num2} = ?`
      : 'Điền kết quả = ?');

  return (
    <div className="flex flex-col items-center gap-4 sm:gap-5 w-full max-w-lg mx-auto text-left">
      {/* Phép tính lớn trực quan */}
      <div className="bg-gradient-to-br from-blue-50 via-indigo-50 to-pink-50 border-2 border-indigo-200/80 rounded-3xl p-3 sm:p-6 w-full text-center shadow-xs relative overflow-hidden">
        <div className="absolute top-2 right-3 text-indigo-400 opacity-60">
          <Sparkles className="w-5 h-5" />
        </div>

        <p className="text-xs font-bold text-slate-500 mb-2 break-words">
          {question.prompt || 'Em hãy tính và điền kết quả chính xác:'}
        </p>

        <h2 className="text-2xl sm:text-3xl md:text-4xl font-black font-mono text-indigo-950 tracking-normal sm:tracking-wider mb-4 break-words">
          {expressionDisplay}
        </h2>

        {data.visual_items && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-2 px-2 sm:px-3 bg-white/70 backdrop-blur-xs rounded-2xl border border-indigo-100 mb-4 max-w-full sm:max-w-xs mx-auto text-xs font-bold">
            <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[80px] sm:max-w-[90px]">
              {Array.from({ length: Math.min(15, data.visual_items.count_left || 0) }).map((_, i) => (
                <span key={i} className="text-base">{data.visual_items.emoji || '🍎'}</span>
              ))}
            </div>
            <span className="text-sm font-black text-indigo-600 font-mono">
              {data.visual_items.operator || '+'}
            </span>
            <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[80px] sm:max-w-[90px]">
              {Array.from({ length: Math.min(15, data.visual_items.count_right || 0) }).map((_, i) => (
                <span key={i} className="text-base">{data.visual_items.emoji || '🍎'}</span>
              ))}
            </div>
          </div>
        )}

        <div
          className={`mx-auto min-w-[140px] max-w-[180px] h-14 bg-white rounded-2xl border-3 flex items-center justify-center text-2xl md:text-3xl font-mono font-black transition-all shadow-inner ${
            isWrong
              ? 'border-rose-500 bg-rose-50 text-rose-600 animate-shake'
              : solved
              ? 'border-emerald-500 bg-emerald-50 text-emerald-600 scale-105'
              : 'border-indigo-400 text-slate-800 focus:border-indigo-600'
          }`}
        >
          {inputVal ? inputVal : <span className="text-slate-300 font-normal">?</span>}
        </div>
        <p className="mt-2 text-[10px] text-slate-400 font-medium hidden sm:block">
          Con có thể gõ số trên bàn phím và nhấn Enter để kiểm tra.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="w-full rounded-2xl border-2 border-amber-200 bg-amber-50 p-3.5 text-left"
        >
          <p className="text-xs sm:text-sm font-bold text-amber-900 break-words">{feedback.message}</p>
          <p className="mt-1.5 text-xs text-amber-800 flex items-start gap-1.5 break-words">
            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
            <span><strong>Gợi ý:</strong> {feedback.hint}</span>
          </p>
        </div>
      )}

      {data.hint && (
        <div className="w-full">
          {!showHint ? (
            <button
              type="button"
              onClick={() => {
                setShowHint(true);
                playSynthSound('click');
              }}
              className="min-h-[44px] text-xs text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1.5 mx-auto bg-indigo-50 px-4 py-2 rounded-full border border-indigo-200/60 cursor-pointer transition-colors"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Gợi ý cách giải 💡</span>
            </button>
          ) : (
            <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-amber-900 text-xs font-medium text-center animate-in fade-in break-words">
              💡 <strong>Gợi ý:</strong> {data.hint}
            </div>
          )}
        </div>
      )}

      {/* Bàn Phím Số Ảo (0-9 + Backspace + OK) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5 w-full max-w-xs mx-auto">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
          <button
            key={num}
            type="button"
            disabled={solved}
            onClick={() => handleDigit(String(num))}
            className="h-[52px] min-h-[48px] bg-white hover:bg-slate-50 border-2 border-slate-200/80 active:border-indigo-400 rounded-2xl font-black text-xl text-slate-700 shadow-xs active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {num}
          </button>
        ))}

        <button
          type="button"
          disabled={solved || !inputVal}
          onClick={handleDelete}
          className="h-[52px] min-h-[48px] bg-rose-50 hover:bg-rose-100 border-2 border-rose-200/80 rounded-2xl flex items-center justify-center text-rose-600 shadow-xs active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-40"
          title="Xóa 1 ký tự"
          aria-label="Xóa 1 chữ số"
        >
          <Delete className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={solved}
          onClick={() => handleDigit('0')}
          className="h-[52px] min-h-[48px] bg-white hover:bg-slate-50 border-2 border-slate-200/80 active:border-indigo-400 rounded-2xl font-black text-xl text-slate-700 shadow-xs active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
        >
          0
        </button>

        <button
          type="button"
          disabled={solved || !inputVal}
          onClick={handleCheck}
          className="h-[52px] min-h-[48px] bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-2xl flex items-center justify-center font-black text-lg shadow-md active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-40"
          title="Kiểm tra đáp án"
          aria-label="Kiểm tra đáp án"
        >
          <Check className="w-6 h-6 stroke-[3]" />
        </button>
      </div>

      {inputVal && !solved && (
        <button
          type="button"
          onClick={handleClear}
          className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          Xóa hết
        </button>
      )}
    </div>
  );
}
