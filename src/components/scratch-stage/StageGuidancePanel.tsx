import React from 'react';
import { CheckCircle2, Circle, Lightbulb, Sparkles, Target } from 'lucide-react';
import type { StageChecklistItem } from './stageRegistry';
import type { StageChecklistResult } from './stageChecklist';

export interface StageGuidancePanelProps {
  goal?: string | null;
  title?: string;
  checklist: StageChecklistItem[];
  results: StageChecklistResult[];
  hints: string[];
  revealedHints: number;
  onRevealHint: () => void;
  xpReward: number;
  guestMode: boolean;
}

const HINT_LABELS = ['Nhắc lại kiến thức', 'Bước đầu tiên', 'Gần như cách làm'];

export const StageGuidancePanel: React.FC<StageGuidancePanelProps> = ({
  goal,
  title,
  checklist,
  results,
  hints,
  revealedHints,
  onRevealHint,
  xpReward,
  guestMode,
}) => {
  const resultMap = new Map(results.map((r) => [r.id, r.passed]));
  const passedCount = checklist.filter((item) => resultMap.get(item.id)).length;

  return (
    <div className="flex flex-col gap-2.5">
      {(goal || title) && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-indigo-900">
              <Target className="w-4 h-4" />
              Nhiệm vụ của bé
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-black text-black bg-amber-400 border border-amber-500 rounded-lg px-2 py-0.5">
              <Sparkles className="w-3.5 h-3.5" />
              {guestMode ? 'Chế độ khách' : `+${xpReward} XP`}
            </span>
          </div>
          {title && <p className="text-sm sm:text-base font-black text-slate-900">{title}</p>}
          {goal && (
            <p className="text-sm sm:text-base font-semibold text-indigo-950 leading-relaxed mt-0.5 whitespace-pre-line">
              {goal}
            </p>
          )}
        </div>
      )}

      {checklist.length > 0 && (
        <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm sm:text-base font-black text-emerald-900">✅ Checklist hoàn thành</h3>
            <span className="text-[11px] sm:text-xs font-black text-emerald-800 bg-white border border-emerald-300 rounded-full px-2 py-0.5">
              {passedCount}/{checklist.length}
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {checklist.map((item) => {
              const passed = Boolean(resultMap.get(item.id));
              return (
                <li key={item.id} className="flex items-start gap-2">
                  {passed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span
                    className={`text-sm sm:text-base font-bold leading-snug ${
                      passed ? 'text-emerald-900' : 'text-slate-700'
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] sm:text-xs font-semibold text-emerald-800/80 mt-2">
            Bé bấm ▶ Chạy thử rồi bấm Nộp bài. Bài chỉ được tính khi tất cả mục đều xanh.
          </p>
        </div>
      )}

      {hints.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-3">
          <h3 className="text-sm sm:text-base font-black text-amber-900 inline-flex items-center gap-1.5 mb-2">
            <Lightbulb className="w-4 h-4" />
            Gợi ý từng bước
          </h3>
          <div className="flex flex-col gap-2">
            {hints.slice(0, revealedHints).map((hint, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-white border border-amber-300 px-3 py-2 text-sm sm:text-base font-semibold text-amber-950 leading-relaxed"
              >
                <span className="block text-[11px] font-black uppercase tracking-wide text-amber-700 mb-0.5">
                  Gợi ý {idx + 1} · {HINT_LABELS[idx] || 'Thêm'}
                </span>
                {hint}
              </div>
            ))}
            {revealedHints < hints.length ? (
              <button
                type="button"
                onClick={onRevealHint}
                className="min-h-[44px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 border-2 border-amber-500 text-amber-950 text-sm font-black cursor-pointer active:scale-95 transition-all"
              >
                💡 Xem gợi ý {revealedHints + 1}/{hints.length}
              </button>
            ) : (
              <p className="text-xs font-bold text-amber-800">
                Bé đã xem hết gợi ý. Hãy thử từng bước một nhé!
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StageGuidancePanel;
