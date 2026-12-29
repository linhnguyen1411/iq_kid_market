import React, { useState, useEffect } from 'react';
import {
  X, Play, Star, Trophy, Sparkles,
  BookOpen, Lock, Unlock,
} from 'lucide-react';
import { Game } from '../types';
import { api } from '../services/api';
import { playSynthSound } from './game-engines/soundUtils';
import { LEVEL_XP_REWARD, levelXpReward, canAccessLevel, isLevelFree, summarizeLevelAccess } from '../lib/gameAccess';
import { formatGradeRange } from '../lib/subjectMeta';
import { useAuth } from '../context/AuthContext';

interface GameDetailModalProps {
  game: Game;
  isPurchased: boolean;
  onClose: () => void;
  onPlayGame: (game: Game, levelNum?: number) => void;
  onInitiatePurchase: (game: Game) => void;
}

export const GameDetailModal: React.FC<GameDetailModalProps> = ({
  game,
  isPurchased,
  onClose,
  onPlayGame,
  onInitiatePurchase,
}) => {
  const { storeEnabled, features } = useAuth();
  const [activeGame, setActiveGame] = useState<Game>(game);

  useEffect(() => {
    setActiveGame(game);
    api.games.getGameById(game.id)
      .then((g) => {
        if (g && ((g.levels && g.levels.length > 0) || g.level_count)) {
          setActiveGame((prev) => ({ ...prev, ...g }));
        }
      })
      .catch(() => {});
  }, [game]);

  const levels = activeGame.levels || [];
  const totalLevels = activeGame.level_count ?? (levels.length || 0);
  const levelXpValues = levels.map((lvl) => levelXpReward(lvl));
  const minLevelXp = levelXpValues.length > 0 ? Math.min(...levelXpValues) : LEVEL_XP_REWARD;
  const maxLevelXp = levelXpValues.length > 0 ? Math.max(...levelXpValues) : LEVEL_XP_REWARD;
  const access = summarizeLevelAccess(totalLevels, {
    features,
    levels,
    allLevelsFree: activeGame.all_levels_free,
    freeLevelCount: activeGame.free_level_count,
    lockedLevelCount: activeGame.locked_level_count,
  });
  const freeCount = access.freeCount;
  const paidCount = access.lockedCount;
  const needsUnlock = storeEnabled && !isPurchased && activeGame.price > 0 && paidCount > 0;
  const accessOpts = {
    features,
    levels,
    allLevelsFree: activeGame.all_levels_free,
  };
  const hasRating = typeof activeGame.rating_avg === 'number' && activeGame.rating_avg > 0;
  const playsCount = activeGame.plays_count || 0;

  const categoryName = (cat: string) => {
    switch (cat) {
      case 'math': return 'Toán Học Logic & Số Học';
      case 'iq': return 'Tư Duy IQ Não Bộ';
      case 'scratch': return 'Lập Trình Khối Lệnh Robot';
      case 'vietnamese': return 'Tiếng Việt & Ngôn Ngữ Học';
      case 'english': return 'Tiếng Anh Tiểu Học';
      default: return 'Trí Tuệ Toàn Diện';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết trò chơi ${activeGame.title}`}
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
    >
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 md:p-8 shadow-2xl border border-slate-100 relative text-left my-8 overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-3 right-3 min-h-[48px] min-w-[48px] p-2 rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors z-10 flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4 mb-6">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-slate-100 via-indigo-50 to-pink-50 flex items-center justify-center text-4xl border border-slate-200 shadow-md shrink-0">
            {game.thumbnail || '🎮'}
          </div>

          <div className="flex-1 pr-8 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-pink-600 bg-pink-50 px-2.5 py-0.5 rounded-full border border-pink-100">
                {categoryName(game.category)}
              </span>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                Khối {formatGradeRange(game.grade_from, game.grade_to)}
              </span>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                {storeEnabled && paidCount > 0 ? `${freeCount} màn free` : 'Miễn phí toàn bộ'}
              </span>
            </div>

            <h3 className="text-xl font-black text-slate-800 tracking-tight mb-1">
              {game.title}
            </h3>

            <p className="text-xs text-slate-400 font-mono">
              Tác giả: <strong className="text-slate-600">{game.creator_name || 'IQ Kids'}</strong>
              {playsCount > 0 && <> • {playsCount} lượt chơi</>}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-100 text-center mb-6">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block mb-0.5">Số Màn Chơi</span>
            <span className="text-sm font-black text-slate-800 flex items-center justify-center gap-1">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              <span>{totalLevels > 0 ? `${totalLevels} Màn` : 'Đang cập nhật'}</span>
            </span>
          </div>

          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block mb-0.5">
              {hasRating ? 'Đánh Giá' : 'Điểm Mỗi Màn'}
            </span>
            {hasRating ? (
              <span className="text-sm font-black text-amber-500 flex items-center justify-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span>{activeGame.rating_avg!.toFixed(1)} / 5.0</span>
              </span>
            ) : (
              <span className="text-sm font-black text-indigo-600">
                +{minLevelXp === maxLevelXp ? minLevelXp : `${minLevelXp}–${maxLevelXp}`} XP
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block mb-0.5">Học Phí</span>
            <span className={`text-sm font-black ${needsUnlock ? 'text-pink-600 font-mono' : 'text-emerald-600'}`}>
              {!storeEnabled
                ? 'Miễn phí'
                : isPurchased
                ? 'Đã mở'
                : needsUnlock
                ? `${game.price.toLocaleString('vi-VN')} Sao IQ`
                : 'Miễn phí'}
            </span>
          </div>
        </div>

        <div className="space-y-3 mb-6">
          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>MÔ TẢ & MỤC TIÊU BÀI HỌC</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              {game.detailed_description || game.description}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>
                {storeEnabled && paidCount > 0
                  ? `LỘ TRÌNH (${totalLevels || 1} MÀN · ${freeCount} FREE + ${paidCount} LOCK)`
                  : `LỘ TRÌNH (${totalLevels || 1} MÀN · MIỄN PHÍ)`}
              </span>
            </h4>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {(levels.length > 0
                ? levels
                : [{ level_num: 1, title: 'Màn 1: Khởi động trí tuệ', xp_reward: LEVEL_XP_REWARD, coin_reward: 0 }]
              ).map((lvl, idx) => {
                const levelNum = lvl.level_num || idx + 1;
                const unlocked = canAccessLevel(levelNum, isPurchased, accessOpts);
                const levelFree = isLevelFree(levelNum, features, accessOpts);
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      if (unlocked) {
                        onClose();
                        playSynthSound('click');
                        onPlayGame(activeGame, levelNum);
                      } else if (storeEnabled) {
                        playSynthSound('click');
                        onInitiatePurchase(activeGame);
                      }
                    }}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      unlocked
                        ? 'bg-slate-50 hover:bg-indigo-50/80 border-slate-100 hover:border-indigo-200'
                        : 'bg-slate-100/70 border-slate-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-6 h-6 rounded-lg text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0 ${
                        unlocked ? 'bg-indigo-600' : 'bg-slate-400'
                      }`}>
                        {levelNum}
                      </span>
                      <span className="text-xs font-bold text-slate-800 line-clamp-1">{lvl.title}</span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] font-bold shrink-0">
                      {unlocked ? (
                        <>
                          <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            {levelFree ? 'Miễn phí' : 'Đã mở'}
                          </span>
                          <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                            +{levelXpReward(lvl)} XP
                          </span>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                          <Lock className="w-3 h-3" /> Khóa
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-stretch gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              playSynthSound('click');
              onPlayGame(activeGame, 1);
            }}
            className="flex-1 min-h-[48px] py-3.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-2xl font-black text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>
              {storeEnabled && !isPurchased && paidCount > 0
                ? `CHƠI ${freeCount} MÀN FREE 🚀`
                : storeEnabled && isPurchased && paidCount > 0
                  ? 'CHƠI TẤT CẢ MÀN 🚀'
                  : 'CHƠI NGAY 🚀'}
            </span>
          </button>

          {needsUnlock && (
            <button
              type="button"
              onClick={() => {
                playSynthSound('click');
                onInitiatePurchase(activeGame);
              }}
              className="flex-1 min-h-[48px] py-3.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:opacity-95 text-white rounded-2xl font-black text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98"
            >
              <Unlock className="w-4 h-4 text-amber-200" />
              <span>MỞ {paidCount} MÀN · {game.price.toLocaleString('vi-VN')} SAO</span>
              <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
            </button>
          )}
        </div>

        {(!storeEnabled || paidCount === 0) && (
          <p className="mt-3 text-center text-[11px] text-slate-500 font-semibold">
            Tất cả màn chơi đang mở miễn phí — không cần nạp ví hay mua Sao.
          </p>
        )}
      </div>
    </div>
  );
};

export default GameDetailModal;
