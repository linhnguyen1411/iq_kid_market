import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import { Check, Sparkles, AlertCircle, Lightbulb } from "lucide-react";
import { playSynthSound, shuffleArray } from "./soundUtils";
import type { GameEngineProps } from "./types";

interface PairItem {
  left: string;
  right: string;
}

interface MatchingCard {
  uid: string;
  text: string;
  pairIndex: number;
}

async function computeMatchHash(left: string, right: string, salt: string): Promise<string> {
  const text = `${left.trim().toLowerCase()}::${right.trim().toLowerCase()}::${salt}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  }
  return '';
}

export default function MatchingEngine({ question, onComplete }: GameEngineProps) {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const questionRef = useRef(question);
  questionRef.current = question;

  // Trích xuất và chuẩn hóa danh sách cặp (nếu có định dạng thô đầy đủ)
  const rawPairs: PairItem[] = useMemo(() => {
    let raw = question?.data?.pairs || question?.data?.matching_pairs || (question as any)?.pairs || [];
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch {
        raw = [];
      }
    }
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p: any) => p && typeof p === 'object')
      .map((p: any) => ({
        left: String(p.left || p.term || p.question || '').trim(),
        right: String(p.right || p.match || p.answer || '').trim(),
      }))
      .filter((p: PairItem) => p.left && p.right);
  }, [question]);

  const leftList: string[] = useMemo(() => {
    if (Array.isArray(question?.data?.left_items) && question.data.left_items.length > 0) {
      return question.data.left_items.map((x: any) => String(x || '').trim()).filter(Boolean);
    }
    return rawPairs.map((p) => p.left);
  }, [question, rawPairs]);

  const rightList: string[] = useMemo(() => {
    if (Array.isArray(question?.data?.right_items) && question.data.right_items.length > 0) {
      return question.data.right_items.map((x: any) => String(x || '').trim()).filter(Boolean);
    }
    return rawPairs.map((p) => p.right);
  }, [question, rawPairs]);

  const totalPairs = rawPairs.length > 0 ? rawPairs.length : leftList.length;

  const [shuffledLefts, setShuffledLefts] = useState<MatchingCard[]>([]);
  const [shuffledRights, setShuffledRights] = useState<MatchingCard[]>([]);
  const [selectedLeftCard, setSelectedLeftCard] = useState<MatchingCard | null>(null);
  const [selectedRightCard, setSelectedRightCard] = useState<MatchingCard | null>(null);
  const [matchedLeftUids, setMatchedLeftUids] = useState<Set<string>>(new Set());
  const [matchedRightUids, setMatchedRightUids] = useState<Set<string>>(new Set());
  const [wrongMatch, setWrongMatch] = useState<{ leftUid: string; rightUid: string } | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; hint: string } | null>(null);

  const [userMatchedPairs, setUserMatchedPairs] = useState<Array<{ left: string; right: string }>>([]);

  // Xáo trộn các thẻ với định danh duy nhất (UID) khi đổi câu hỏi
  useEffect(() => {
    if (leftList.length > 0 && rightList.length > 0) {
      const lefts: MatchingCard[] = leftList.map((text, idx) => ({
        uid: `L-${idx}-${text}`,
        text,
        pairIndex: rawPairs.length > 0 ? idx : -1,
      }));
      const rights: MatchingCard[] = rightList.map((text, idx) => ({
        uid: `R-${idx}-${text}`,
        text,
        pairIndex: rawPairs.length > 0 ? idx : -1,
      }));
      setShuffledLefts(shuffleArray(lefts));
      setShuffledRights(shuffleArray(rights));
    } else {
      setShuffledLefts([]);
      setShuffledRights([]);
    }
    setSelectedLeftCard(null);
    setSelectedRightCard(null);
    setMatchedLeftUids(new Set());
    setMatchedRightUids(new Set());
    setUserMatchedPairs([]);
    setWrongMatch(null);
    setFeedback(null);
  }, [leftList, rightList, rawPairs.length]);

  // Kiểm tra ghép cặp khi đã chọn cả 2 bên
  // Chỉ phụ thuộc vào 2 lựa chọn: re-render do đồng hồ/cha không được hủy bộ đếm reset cặp sai.
  useEffect(() => {
    if (!selectedLeftCard || !selectedRightCard) return;

    let isCancelled = false;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;
    const leftCard = selectedLeftCard;
    const rightCard = selectedRightCard;
    const { match_hashes: hashes, match_salt: salt, hint, explanation } = questionRef.current?.data || {};

    const evaluateSelection = async () => {
      let isCorrect = false;

      if (Array.isArray(hashes) && typeof salt === 'string' && hashes.length > 0) {
        const h = await computeMatchHash(leftCard.text, rightCard.text, salt);
        isCorrect = hashes.includes(h);
      } else if (rawPairs.length > 0) {
        isCorrect = rawPairs.some((p) => p.left === leftCard.text && p.right === rightCard.text);
      }

      if (isCancelled) return;

      if (isCorrect) {
        playSynthSound('correct');
        setFeedback(null);
        const nextMatchedLefts = new Set(matchedLeftUids);
        const nextMatchedRights = new Set(matchedRightUids);
        nextMatchedLefts.add(leftCard.uid);
        nextMatchedRights.add(rightCard.uid);

        setMatchedLeftUids(nextMatchedLefts);
        setMatchedRightUids(nextMatchedRights);

        const updatedPairs = [...userMatchedPairs, { left: leftCard.text, right: rightCard.text }];
        setUserMatchedPairs(updatedPairs);

        setSelectedLeftCard(null);
        setSelectedRightCard(null);

        if (nextMatchedLefts.size === totalPairs && totalPairs > 0) {
          playSynthSound('victory');
          setTimeout(() => {
            onCompleteRef.current(questionRef.current.points || 25, { pairs: updatedPairs });
          }, 600);
        }
      } else {
        playSynthSound('incorrect');
        setFeedback({
          message: 'Chưa đúng cặp này rồi! Con hãy thử nối lại nhé.',
          hint: hint || explanation || 'Con hãy đọc kỹ cả hai ô và tìm mối liên hệ phù hợp giữa chúng.',
        });
        setWrongMatch({
          leftUid: leftCard.uid,
          rightUid: rightCard.uid,
        });
        resetTimer = setTimeout(() => {
          setWrongMatch(null);
          setSelectedLeftCard(null);
          setSelectedRightCard(null);
        }, 1100);
      }
    };

    evaluateSelection();

    return () => {
      isCancelled = true;
      if (resetTimer) clearTimeout(resetTimer);
    };
  }, [selectedLeftCard, selectedRightCard, rawPairs, totalPairs, matchedLeftUids, matchedRightUids, userMatchedPairs]);

  const handleLeftClick = (card: MatchingCard) => {
    if (matchedLeftUids.has(card.uid)) return; // Đã ghép rồi
    playSynthSound('click');
    setFeedback(null);
    setWrongMatch(null);
    setSelectedLeftCard(selectedLeftCard?.uid === card.uid ? null : card);
  };

  const handleRightClick = (card: MatchingCard) => {
    if (matchedRightUids.has(card.uid)) return; // Đã ghép rồi
    playSynthSound('click');
    setFeedback(null);
    setWrongMatch(null);
    setSelectedRightCard(selectedRightCard?.uid === card.uid ? null : card);
  };

  if (totalPairs === 0) {
    return (
      <div className="text-center py-12 text-slate-400 text-xs font-medium">
        Đang tải dữ liệu các cặp ghép...
      </div>
    );
  }

  const completedCount = matchedLeftUids.size;
  const totalCount = totalPairs;

  return (
    <div id="matching_board" className="w-full flex flex-col gap-4 sm:gap-5 max-w-2xl mx-auto select-none min-w-0">
      {/* Thanh trạng thái tiến độ */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 sm:px-2 text-[11px] sm:text-xs font-bold text-slate-600">
        <span className="flex items-start sm:items-center gap-1.5 text-indigo-600 min-w-0">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
          <span className="min-w-0">Chạm vào 1 ô ở Cột A và 1 ô ở Cột B để nối cặp:</span>
        </span>
        <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full font-mono shrink-0">
          {completedCount} / {totalCount} cặp
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-3 text-left"
        >
          <p className="flex items-start gap-2 text-xs sm:text-sm font-bold text-amber-900 break-words">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{feedback.message}</span>
          </p>
          <p className="mt-1.5 pl-6 text-xs text-amber-800 flex items-start gap-1.5 break-words">
            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
            <span><strong>Gợi ý:</strong> {feedback.hint}</span>
          </p>
        </div>
      )}

      {/* Bảng ghép cặp 2 cột */}
      <div className="grid grid-cols-2 gap-2 sm:gap-6">
        {/* CỘT A */}
        <div className="flex flex-col gap-2.5 sm:gap-3">
          <div className="text-center text-[11px] sm:text-xs font-black text-slate-500 uppercase tracking-wider py-1 bg-slate-100 rounded-xl">
            CỘT A
          </div>

          {shuffledLefts.map((leftCard) => {
            const isMatched = matchedLeftUids.has(leftCard.uid);
            const isSelected = selectedLeftCard?.uid === leftCard.uid;
            const isWrong = wrongMatch?.leftUid === leftCard.uid;

            return (
              <motion.button
                key={leftCard.uid}
                type="button"
                whileTap={{ scale: isMatched ? 1 : 0.96 }}
                onClick={() => handleLeftClick(leftCard)}
                disabled={isMatched}
                className={`p-2.5 sm:p-4 min-h-[50px] min-w-0 text-xs sm:text-sm font-black rounded-2xl border-2 transition-all duration-150 text-left flex items-center justify-between shadow-xs cursor-pointer ${
                  isMatched
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 opacity-90 cursor-default shadow-none'
                    : isWrong
                    ? 'bg-rose-100 border-rose-500 text-rose-800 animate-shake ring-2 ring-rose-300'
                    : isSelected
                    ? 'bg-indigo-50 border-indigo-600 text-indigo-700 ring-4 ring-indigo-200 shadow-md scale-[1.02]'
                    : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800 hover:shadow-sm'
                }`}
              >
                <span className="line-clamp-2 min-w-0 break-words">{leftCard.text}</span>
                {isMatched ? (
                  <Check className="w-4 h-4 text-emerald-600 stroke-[3] shrink-0 ml-1.5" />
                ) : isSelected ? (
                  <div className="w-2 h-2 rounded-full bg-indigo-600 animate-ping shrink-0 ml-1.5" />
                ) : null}
              </motion.button>
            );
          })}
        </div>

        {/* CỘT B */}
        <div className="flex flex-col gap-2.5 sm:gap-3">
          <div className="text-center text-[11px] sm:text-xs font-black text-slate-500 uppercase tracking-wider py-1 bg-slate-100 rounded-xl">
            CỘT B
          </div>

          {shuffledRights.map((rightCard) => {
            const isMatched = matchedRightUids.has(rightCard.uid);
            const isSelected = selectedRightCard?.uid === rightCard.uid;
            const isWrong = wrongMatch?.rightUid === rightCard.uid;

            return (
              <motion.button
                key={rightCard.uid}
                type="button"
                whileTap={{ scale: isMatched ? 1 : 0.96 }}
                onClick={() => handleRightClick(rightCard)}
                disabled={isMatched}
                className={`p-2.5 sm:p-4 min-h-[50px] min-w-0 text-xs sm:text-sm font-black rounded-2xl border-2 transition-all duration-150 text-left flex items-center justify-between shadow-xs cursor-pointer ${
                  isMatched
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 opacity-90 cursor-default shadow-none'
                    : isWrong
                    ? 'bg-rose-100 border-rose-500 text-rose-800 animate-shake ring-2 ring-rose-300'
                    : isSelected
                    ? 'bg-indigo-50 border-indigo-600 text-indigo-700 ring-4 ring-indigo-200 shadow-md scale-[1.02]'
                    : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800 hover:shadow-sm'
                }`}
              >
                <span className="line-clamp-2 min-w-0 break-words">{rightCard.text}</span>
                {isMatched ? (
                  <Check className="w-4 h-4 text-emerald-600 stroke-[3] shrink-0 ml-1.5" />
                ) : isSelected ? (
                  <div className="w-2 h-2 rounded-full bg-indigo-600 animate-ping shrink-0 ml-1.5" />
                ) : null}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
