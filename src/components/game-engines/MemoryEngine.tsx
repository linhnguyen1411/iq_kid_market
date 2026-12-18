import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Lightbulb } from "lucide-react";
import { playSynthSound, shuffleArray } from "./soundUtils";
import type { GameEngineProps } from "./types";

// data schema: { items: string[]; theme?: "con_vat" | "trai_cay" | string }
export default function MemoryEngine({ question, onComplete }: GameEngineProps) {
  const [memCards, setMemCards] = useState<Array<{ id: number; symbol: string; isFlipped: boolean; isMatched: boolean }>>([]);
  const [selectedCardIdxs, setSelectedCardIdxs] = useState<number[]>([]);
  const [flipsCount, setFlipsCount] = useState(0);
  const [solved, setSolved] = useState(false);
  const [matchedPairs, setMatchedPairs] = useState<Array<{ left: string; right: string }>>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    const items = question.data?.items || [];
    const doubled = [...items, ...items].map((symbol, index) => ({
      id: index,
      symbol,
      isFlipped: false,
      isMatched: false
    }));
    setMemCards(shuffleArray(doubled));
    setSelectedCardIdxs([]);
    setFlipsCount(0);
    setSolved(false);
    setMatchedPairs([]);
    setFeedback(null);
    setShowHint(false);
  }, [question]);

  const handleCardClick = (idx: number) => {
    if (solved) return;
    const card = memCards[idx];
    if (card.isFlipped || card.isMatched) return;
    if (selectedCardIdxs.length >= 2) return;

    playSynthSound('click');
    setFeedback(null);
    setFlipsCount(f => f + 1);

    const updatedCards = [...memCards];
    updatedCards[idx].isFlipped = true;
    setMemCards(updatedCards);

    const newFlipped = [...selectedCardIdxs, idx];
    setSelectedCardIdxs(newFlipped);

    if (newFlipped.length === 2) {
      const idx1 = newFlipped[0];
      const idx2 = newFlipped[1];
      const card1 = updatedCards[idx1];
      const card2 = updatedCards[idx2];

      if (card1.symbol === card2.symbol) {
        setTimeout(() => {
          playSynthSound('correct');
          const matchedList = updatedCards.map((c, i) => {
            if (i === idx1 || i === idx2) {
              return { ...c, isMatched: true, isFlipped: true };
            }
            return c;
          });
          setMemCards(matchedList);
          setSelectedCardIdxs([]);

          const newPairs = [...matchedPairs, { left: card1.symbol, right: card2.symbol }];
          setMatchedPairs(newPairs);

          const isAllSolved = matchedList.every(c => c.isMatched);
          if (isAllSolved) {
            setSolved(true);
            playSynthSound('victory');
            const totalPairs = (question.data?.items || []).length;
            onComplete(question.points, {
              completed: true,
              matchesCount: totalPairs,
              flipsCount: Math.max(flipsCount + 1, totalPairs * 2),
              matchedPairs: newPairs,
            });
          }
        }, 500);
      } else {
        setTimeout(() => {
          playSynthSound('incorrect');
          setFeedback('Hai thẻ này chưa giống nhau. Con hãy nhớ vị trí của chúng rồi thử lại nhé!');
          const resetList = updatedCards.map((c, i) => {
            if (i === idx1 || i === idx2) {
              return { ...c, isFlipped: false };
            }
            return c;
          });
          setMemCards(resetList);
          setSelectedCardIdxs([]);
        }, 1000);
      }
    }
  };

  return (
    <div className="w-full flex flex-col items-center">
      <div className="flex flex-wrap justify-between items-center gap-2 w-full max-w-sm mb-4 px-2 text-xs font-mono text-slate-500 font-bold">
        <span>Chủ Đề: {question.data?.theme === 'con_vat' ? "Sở Thú 🦁" : question.data?.theme === 'trai_cay' ? "Trái Cây 🍎" : "Trường Học 🎒"}</span>
        <span>Lượt lật: {flipsCount}</span>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="w-full max-w-sm mb-3 rounded-2xl border-2 border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-900 flex items-start gap-2"
        >
          <span className="shrink-0">💡</span>
          <span className="min-w-0 break-words">{feedback}</span>
        </div>
      )}

      {!feedback && !solved && (
        <div className="w-full max-w-sm mb-3">
          {showHint ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900 flex items-start gap-1.5 break-words">
              <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
              <span><strong>Gợi ý:</strong> {question.data?.hint || 'Hãy lật từng thẻ và ghi nhớ vị trí của các hình giống nhau.'}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setShowHint(true);
                playSynthSound('click');
              }}
              className="min-h-[44px] mx-auto px-4 py-2 rounded-full bg-indigo-50 border border-indigo-200/60 text-xs font-bold text-indigo-600 flex items-center gap-1.5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>Xem gợi ý</span>
            </button>
          )}
        </div>
      )}

      <div
        id="memory_grid"
        className={`grid gap-2 sm:gap-3.5 max-w-[340px] sm:max-w-md w-full p-2 bg-slate-50 rounded-2xl border border-slate-100 justify-center ${
          memCards.length <= 4
          ? "grid-cols-2"
          : memCards.length <= 8
          ? "grid-cols-4"
          : "grid-cols-4"
        }`}
      >
        {memCards.map((card, idx) => {
          const visible = card.isFlipped || card.isMatched;

          return (
            <motion.button
              id={`card_tile_${idx}`}
              key={card.id}
              whileHover={{ scale: visible ? 1 : 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => handleCardClick(idx)}
              className={`w-full aspect-square min-w-0 min-h-[48px] rounded-2xl flex items-center justify-center font-display text-xl sm:text-2xl md:text-3xl font-bold transition-all duration-300 shadow ${
                card.isMatched
                ? "bg-emerald-50 border-3 border-emerald-300 text-emerald-700 pointer-events-none opacity-80"
                : card.isFlipped
                ? "bg-white border-3 border-kids-blue text-slate-800 rotate-y-180"
                : "bg-gradient-to-br from-kids-purple to-indigo-600 text-white border-3 border-white select-none shadow-md"
              }`}
            >
              {visible ? card.symbol : "❓"}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
