import React from 'react';
import { Star, Play, CheckCircle2, Unlock } from 'lucide-react';
import { Game } from '../types';
import { playSynthSound } from './game-engines/soundUtils';
import { LEVEL_XP_REWARD, summarizeLevelAccess } from '../lib/gameAccess';
import { useAuth } from '../context/AuthContext';

interface GameCardProps {
  game: Game;
  isPurchased: boolean;
  onSelectDetail: (game: Game) => void;
  onPlayDirect: (game: Game) => void;
  onBuyDirect: (game: Game) => void;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isPurchased,
  onSelectDetail,
  onPlayDirect,
  onBuyDirect,
}) => {
  const { storeEnabled, features } = useAuth();
  const totalLevels = game.level_count ?? game.levels?.length ?? 0;
  const access = summarizeLevelAccess(totalLevels, {
    features,
    levels: game.levels,
    allLevelsFree: game.all_levels_free,
    freeLevelCount: game.free_level_count,
    lockedLevelCount: game.locked_level_count,
  });
  const paidCount = access.lockedCount;
  const freeCount = access.freeCount;
  const needsUnlock = storeEnabled && !isPurchased && game.price > 0 && paidCount > 0;
  const hasRating = typeof game.rating_avg === 'number' && game.rating_avg > 0;
  const playsCount = game.plays_count || 0;

  const getCategoryMeta = (cat: string) => {
    switch (cat) {
      case 'math':
        return { label: 'Toán Học Logic', bg: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'iq':
        return { label: 'Tư Duy IQ', bg: 'bg-purple-50 text-purple-700 border-purple-200' };
      case 'scratch':
        return { label: 'Lập Trình & Thuật Toán', bg: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'vietnamese':
        return { label: 'Tiếng Việt', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'english':
        return { label: 'Tiếng Anh', bg: 'bg-sky-50 text-sky-700 border-sky-200' };
      default:
        return { label: 'Trí Tuệ', bg: 'bg-pink-50 text-pink-700 border-pink-200' };
    }
  };

  const catMeta = getCategoryMeta(game.category);

  return (
    <div
      onClick={() => onSelectDetail(game)}
      className="bg-white rounded-3xl border border-slate-200/80 hover:border-indigo-400 p-4 sm:p-5 shadow-xs hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 cursor-pointer flex flex-col justify-between text-left group relative overflow-hidden"
    >
      <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-indigo-500/5 to-pink-500/5 rounded-bl-full pointer-events-none" />

      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-slate-50 via-indigo-50 to-pink-50 flex items-center justify-center text-2xl sm:text-3xl border border-slate-100 shadow-2xs group-hover:scale-110 transition-transform duration-300 shrink-0">
            {game.thumbnail || '🎮'}
          </div>

          <div className="flex flex-col items-end gap-1">
            <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${catMeta.bg}`}>
              {catMeta.label}
            </span>
            <span className="text-[9px] sm:text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
              Lớp {game.grade_from}-{game.grade_to}
            </span>
          </div>
        </div>

        <h4 className="text-sm sm:text-base font-black text-slate-800 line-clamp-1 mb-1 group-hover:text-indigo-600 transition-colors">
          {game.title}
        </h4>
        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
          {game.description}
        </p>
      </div>

      <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-semibold min-w-0">
            {hasRating ? (
              <>
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span className="text-amber-600 font-bold">{game.rating_avg!.toFixed(1)}</span>
              </>
            ) : null}
            {playsCount > 0 && (
              <span className="truncate">({playsCount} lượt chơi)</span>
            )}
            {!hasRating && playsCount === 0 && (
              <span className="truncate">
                {totalLevels > 0 ? `${totalLevels} màn chơi` : 'Trò chơi mới'}
              </span>
            )}
          </div>

          <div className="shrink-0">
            {storeEnabled ? (
              isPurchased ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-200">
                  <CheckCircle2 className="w-3 h-3 text-indigo-600" />
                  <span>ĐÃ MỞ KHÓA</span>
                </span>
              ) : paidCount > 0 ? (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  {freeCount} màn free
                </span>
              ) : (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Miễn phí toàn bộ
                </span>
              )
            ) : (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                Miễn phí
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            playSynthSound('click');
            onPlayDirect(game);
          }}
          className="w-full py-2.5 min-h-[44px] bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-xl font-black text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-98"
        >
          <Play className="w-3.5 h-3.5 fill-white" />
          <span>
            {storeEnabled && !isPurchased && paidCount > 0
              ? `CHƠI THỬ (${freeCount} MÀN FREE) 🚀`
              : 'CHƠI NGAY 🚀'}
          </span>
        </button>

        {needsUnlock && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              playSynthSound('click');
              onBuyDirect(game);
            }}
            className="w-full py-2.5 min-h-[44px] bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white rounded-xl font-black text-xs shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-98"
          >
            <Unlock className="w-3.5 h-3.5 text-amber-200" />
            <span>
              MỞ {paidCount} MÀN ({game.price.toLocaleString('vi-VN')} SAO)
            </span>
            <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
          </button>
        )}

        {!storeEnabled && (
          <p className="text-[10px] text-slate-500 text-center font-semibold">
            {game.total_xp && game.total_xp > 0
              ? `Tổng +${game.total_xp} XP cho ${game.level_count || game.levels?.length || 1} màn chơi`
              : `+${LEVEL_XP_REWARD} XP mỗi màn hoàn thành`}
          </p>
        )}
      </div>
    </div>
  );
};

export default GameCard;
