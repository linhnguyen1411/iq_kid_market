import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, MinusCircle, Clock, Trophy, RotateCcw } from 'lucide-react';
import { ExamAttemptResult } from '../../types';

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

interface ExamReviewViewProps {
  result: ExamAttemptResult;
  showSummary?: boolean;
}

export const ExamReviewView: React.FC<ExamReviewViewProps> = ({ result, showSummary = true }) => {
  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong' | 'blank'>('all');

  const counts = useMemo(() => {
    const correct = result.review.filter((q) => q.is_correct).length;
    const blank = result.review.filter((q) => q.selected_index === null || q.selected_index === undefined).length;
    const wrong = result.review.length - correct - blank;
    return { correct, wrong, blank };
  }, [result.review]);

  const filtered = result.review.filter((q) => {
    if (filter === 'all') return true;
    const isBlank = q.selected_index === null || q.selected_index === undefined;
    if (filter === 'correct') return q.is_correct;
    if (filter === 'blank') return isBlank;
    return !q.is_correct && !isBlank;
  });

  return (
    <div className="flex flex-col gap-4 text-left">
      {showSummary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/80 block">Điểm số</span>
            <span className="text-2xl font-black">{result.score.toFixed(1)}<span className="text-sm font-bold text-white/80">/10</span></span>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Trophy className="w-3 h-3" /> Số câu đúng
            </span>
            <span className="text-xl font-black text-emerald-600">{result.correct_count}/{result.question_count}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Thời gian làm
            </span>
            <span className="text-xl font-black text-slate-800">{formatDuration(result.time_spent_sec)}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <RotateCcw className="w-3 h-3" /> Số lần làm
            </span>
            <span className="text-xl font-black text-slate-800">
              {result.attempts_used}{result.max_attempts > 0 ? `/${result.max_attempts}` : ''}
            </span>
          </div>
        </div>
      )}

      {result.auto_submitted && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
          ⏰ Bài làm đã được nộp tự động vì hết thời gian {result.duration_minutes} phút.
        </div>
      )}

      {/* Filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { key: 'all', label: `Tất cả (${result.review.length})`, tone: 'bg-indigo-600 text-white' },
          { key: 'correct', label: `Đúng (${counts.correct})`, tone: 'bg-emerald-600 text-white' },
          { key: 'wrong', label: `Sai (${counts.wrong})`, tone: 'bg-rose-600 text-white' },
          { key: 'blank', label: `Chưa làm (${counts.blank})`, tone: 'bg-slate-600 text-white' },
        ] as const).map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setFilter(chip.key)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              filter === chip.key ? chip.tone : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Review list */}
      <div className="flex flex-col gap-3">
        {filtered.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-500">
            Không có câu hỏi nào trong nhóm này.
          </div>
        ) : (
          filtered.map((q) => {
            const isBlank = q.selected_index === null || q.selected_index === undefined;
            return (
              <div key={q.id} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <span className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-lg shrink-0">
                    Câu {q.order_num}
                  </span>
                  {q.is_correct ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Chính xác
                    </span>
                  ) : isBlank ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full">
                      <MinusCircle className="w-3.5 h-3.5" /> Chưa làm
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">
                      <XCircle className="w-3.5 h-3.5" /> Chưa đúng
                    </span>
                  )}
                </div>

                <p className="text-sm font-bold text-slate-900 whitespace-pre-wrap mb-3">{q.prompt}</p>

                <div className="flex flex-col gap-1.5">
                  {q.options.map((opt, i) => {
                    const isCorrectOption = i === q.correct_index;
                    const isSelected = i === q.selected_index;
                    let cls = 'border-slate-200 bg-slate-50 text-slate-700';
                    if (isCorrectOption) cls = 'border-emerald-400 bg-emerald-50 text-emerald-900';
                    else if (isSelected) cls = 'border-rose-400 bg-rose-50 text-rose-900';
                    return (
                      <div key={i} className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border text-xs font-semibold ${cls}`}>
                        <span className="w-5 h-5 rounded-lg bg-white/80 border border-current/20 flex items-center justify-center text-[10px] font-black shrink-0">
                          {OPTION_LABELS[i] || i + 1}
                        </span>
                        <span className="flex-1">{opt}</span>
                        {isCorrectOption && (
                          <span className="text-[10px] font-black uppercase shrink-0">Đáp án đúng</span>
                        )}
                        {isSelected && !isCorrectOption && (
                          <span className="text-[10px] font-black uppercase shrink-0">Em đã chọn</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <div className="mt-3 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
                    <span className="font-black">Giải thích: </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ExamReviewView;
