import React, { useState, useMemo, useEffect } from 'react';
import {
  Gamepad2, Search, Filter, Play,
  Sparkles, X, ArrowUpDown, RotateCcw, Trophy
} from 'lucide-react';
import { Game, GameCategory } from '../types';
import { useAuth } from '../context/AuthContext';
import { GameCard } from '../components/GameCard';
import { GameDetailModal } from '../components/GameDetailModal';
import { PurchaseModal } from '../components/PurchaseModal';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { SeoHead } from '../components/common/SeoHead';

const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

// Debounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

interface MarketplacePageProps {
  games: Game[];
  loading?: boolean;
  gameCategories?: GameCategory[];
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  onPlayGame: (game: Game, levelNum?: number) => void;
  onNavigateToWallet?: () => void;
}

const FALLBACK_CATEGORIES: GameCategory[] = [
  { code: 'iq', label: 'Tư Duy IQ Não Bộ', icon: '🧠', sort_order: 1, is_active: true },
  { code: 'math', label: 'Toán Học Logic', icon: '🔢', sort_order: 2, is_active: true },
  { code: 'scratch', label: 'Lập Trình & Thuật Toán', icon: '💻', sort_order: 3, is_active: true },
  { code: 'vietnamese', label: 'Tiếng Việt & Ngôn Ngữ', icon: '📖', sort_order: 4, is_active: true },
  { code: 'english', label: 'Tiếng Anh Tiểu Học', icon: '🇬🇧', sort_order: 5, is_active: true },
];

export const MarketplacePage: React.FC<MarketplacePageProps> = ({
  games,
  loading = false,
  gameCategories,
  selectedCategory,
  setSelectedCategory,
  onPlayGame,
  onNavigateToWallet = () => {},
}) => {
  const { user, purchases, storeEnabled } = useAuth();

  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);

  const [selectedGrade, setSelectedGrade] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [sortBy, setSortBy] = useState(storeEnabled ? 'popular' : 'default');

  useEffect(() => {
    if (storeEnabled && !['popular', 'rating', 'price_asc', 'price_desc', 'newest'].includes(sortBy)) {
      setSortBy('popular');
    } else if (!storeEnabled && !['default', 'name', 'grade'].includes(sortBy)) {
      setSortBy('default');
    }
  }, [storeEnabled, sortBy]);

  // Modals state
  const [detailGame, setDetailGame] = useState<Game | null>(null);
  const [purchaseGame, setPurchaseGame] = useState<Game | null>(null);
  const [showMobileFilter, setShowMobileFilter] = useState(false);

  const categoryFilterOptions = useMemo(() => {
    const list = (gameCategories?.length ? gameCategories : FALLBACK_CATEGORIES)
      .filter((c) => c.is_active)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    return [
      { code: 'all', label: 'Tất Cả Thể Loại', icon: '🎯' },
      ...list.map((c) => ({
        code: c.code,
        label: c.label,
        icon: c.icon || '🎮',
      })),
    ];
  }, [gameCategories]);

  const totalLevels = useMemo(
    () => games.reduce((sum, g) => sum + (g.level_count ?? g.levels?.length ?? 0), 0),
    [games],
  );

  // Filter & Search & Sort logic
  const filteredAndSortedGames = useMemo(() => {
    const list = games.filter((game) => {
      // 1. Tìm kiếm không dấu trên toàn bộ tên trò chơi, mô tả
      if (debouncedSearch.trim()) {
        const term = normalizeSearch(debouncedSearch);
        const haystack = normalizeSearch(
          `${game.title || ''} ${game.description || ''} ${game.detailed_description || ''}`,
        );
        if (!haystack.includes(term)) return false;
      }

      // 2. Category
      if (selectedCategory !== 'all' && game.category !== selectedCategory) {
        return false;
      }

      // 3. Grade
      if (selectedGrade !== 'all') {
        const gNum = parseInt(selectedGrade, 10);
        if (gNum < game.grade_from || gNum > game.grade_to) return false;
      }

      // 4. Loại phí (chỉ áp dụng khi bật thanh toán)
      if (storeEnabled) {
        if (selectedType === 'free' && game.price > 0) return false;
        if (selectedType === 'paid' && game.price === 0) return false;
      }

      return true;
    });

    const sorted = [...list];
    if (!storeEnabled) {
      if (sortBy === 'name') return sorted.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'vi'));
      if (sortBy === 'grade') return sorted.sort((a, b) => a.grade_from - b.grade_from);
      return sorted;
    }
    return sorted.sort((a, b) => {
      if (sortBy === 'newest') return (b.id || '').localeCompare(a.id || '');
      if (sortBy === 'rating') return (b.rating_avg || 0) - (a.rating_avg || 0);
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      return (b.plays_count || 0) - (a.plays_count || 0);
    });
  }, [games, debouncedSearch, selectedCategory, selectedGrade, selectedType, sortBy, storeEnabled]);

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedGrade('all');
    setSelectedType('all');
    setSortBy(storeEnabled ? 'popular' : 'default');
  };

  return (
    <div className="flex flex-col gap-6 text-left">
      <SeoHead
        title="Kho Game Trí Tuệ Miễn Phí"
        description={`Khám phá ${games.length} trò chơi giáo dục giúp phát triển tư duy logic, toán học, tiếng Việt và lập trình cho trẻ. Học miễn phí, không cần nạp tiền.`}
        ogType="website"
      />
      {/* 1. Real Stats Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-purple-900 to-pink-900 rounded-3xl p-6 md:p-8 text-white shadow-xl relative overflow-hidden border border-purple-500/20">
        <div className="z-10 relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-md text-[10px] font-bold px-3 py-1 rounded-full mb-2 uppercase tracking-wider text-yellow-300 border border-white/20">
            <Sparkles className="w-3.5 h-3.5" />
            Thư viện trò chơi IQ Kids
          </span>
          <h2 className="text-2xl md:text-3xl font-black mb-2 tracking-tight">
            Kho Game Trí Tuệ Cho Bé 🚀
          </h2>
          <p className="text-xs md:text-sm text-purple-100 leading-relaxed">
            {games.length > 0 ? (
              <>
                Hiện có <strong className="text-white">{games.length} trò chơi</strong>
                {totalLevels > 0 && (
                  <>
                    {' '}với tổng cộng <strong className="text-white">{totalLevels} màn chơi</strong>
                  </>
                )}{' '}
                thuộc các chủ đề Toán học, Tư duy IQ, Tiếng Việt và Lập trình.
              </>
            ) : (
              'Thư viện trò chơi đang được cập nhật.'
            )}{' '}
            {storeEnabled
              ? 'Mỗi trò chơi có các màn học thử miễn phí, mở khóa thêm bằng Sao IQ.'
              : 'Tất cả trò chơi và màn chơi đang miễn phí trong giai đoạn học thử.'}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] font-bold">
              <Gamepad2 className="w-3.5 h-3.5 text-emerald-300" />
              {games.length} trò chơi
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] font-bold">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              {totalLevels} màn chơi
            </span>
          </div>
        </div>
        <div className="absolute -right-12 -bottom-12 w-56 h-56 bg-pink-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -top-12 w-56 h-56 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* 2. Search & Toolbar Header */}
      <div className="flex flex-col gap-3 bg-white rounded-2xl p-4 shadow-xs border border-slate-200/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-pink-600" />
              <span>DANH MỤC TRÒ CHƠI GIÁO DỤC</span>
            </h3>
            <p className="text-slate-400 text-[11px] sm:text-xs">
              Tìm kiếm theo từ khóa hoặc tùy chọn khối lớp phù hợp với bé
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Real-time Debounced Search Input */}
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên trò chơi, chủ đề..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white outline-hidden rounded-xl py-2 pl-9 pr-8 text-xs font-semibold text-slate-800 transition-all"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile Filter Toggle Button */}
            <button
              type="button"
              onClick={() => setShowMobileFilter((v) => !v)}
              className={`lg:hidden flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                showMobileFilter || selectedGrade !== 'all' || (storeEnabled && selectedType !== 'all')
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Bộ lọc</span>
              {(selectedGrade !== 'all' || (storeEnabled && selectedType !== 'all')) && (
                <span className="w-2 h-2 rounded-full bg-indigo-600" />
              )}
            </button>
          </div>
        </div>

        {/* Category Horizontal Quick-Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 pb-1 -mx-1 px-1">
          {categoryFilterOptions.map((cat) => (
            <button
              key={cat.code}
              onClick={() => {
                setSelectedCategory(cat.code);
                playSynthSound('click');
              }}
              className={`shrink-0 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                selectedCategory === cat.code
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs scale-102'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Main Layout: Filters Sidebar (Left) + Games Grid (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Filters Sidebar (3 Cols on Desktop, Collapsible on Mobile) */}
        <div className={`lg:col-span-3 bg-white rounded-2xl p-4.5 border border-slate-200/80 shadow-xs flex-col gap-5 ${
          showMobileFilter ? 'flex' : 'hidden lg:flex'
        }`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-1.5 text-slate-800 text-xs font-black uppercase tracking-wide">
              <Filter className="w-4 h-4 text-indigo-600" />
              <span>BỘ LỌC ĐA CHIỀU</span>
            </div>
            {(selectedCategory !== 'all' || selectedGrade !== 'all' || (storeEnabled && selectedType !== 'all') || searchTerm) && (
              <button
                onClick={handleResetFilters}
                className="text-[10px] text-slate-400 hover:text-indigo-600 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>

          {/* Filter 1: Khối Lớp */}
          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
              KHỐI LỚP HỌC
            </h4>
            <div className="grid grid-cols-3 gap-1.5">
              {['all', '1', '2', '3', '4', '5'].map((gradeVal) => (
                <button
                  key={gradeVal}
                  onClick={() => {
                    setSelectedGrade(gradeVal);
                    playSynthSound('click');
                  }}
                  className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    selectedGrade === gradeVal
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-2xs font-extrabold'
                      : 'bg-slate-50 border-slate-200/60 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {gradeVal === 'all' ? 'Tất cả' : `Lớp ${gradeVal}`}
                </button>
              ))}
            </div>
          </div>

          {/* Filter 2: Thể Loại */}
          <div>
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
              THỂ LOẠI BÀI HỌC
            </h4>
            <div className="flex flex-col gap-1">
              {categoryFilterOptions.map((cat) => (
                <button
                  key={cat.code}
                  onClick={() => {
                    setSelectedCategory(cat.code);
                    playSynthSound('click');
                  }}
                  className={`text-left px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
                    selectedCategory === cat.code
                      ? 'bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Filter 3: Loại Phí (chỉ khi bật thanh toán) */}
          {storeEnabled && (
            <div>
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
                LOẠI BẢN QUYỀN
              </h4>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { code: 'all', label: 'Tất cả' },
                  { code: 'free', label: 'Miễn phí' },
                  { code: 'paid', label: 'Có phí' },
                ].map((typeItem) => (
                  <button
                    key={typeItem.code}
                    onClick={() => {
                      setSelectedType(typeItem.code);
                      playSynthSound('click');
                    }}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      selectedType === typeItem.code
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-2xs font-extrabold'
                        : 'bg-slate-50 border-slate-200/60 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {typeItem.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Games Grid & Sort (9 Cols) */}
        <div className="lg:col-span-9">
          {/* Sắp xếp & Số lượng Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white rounded-xl p-3 border border-slate-200/80">
            <p className="text-xs font-bold text-slate-600">
              Tìm thấy <strong className="text-indigo-600 font-extrabold">{filteredAndSortedGames.length}</strong> trò chơi phù hợp
            </p>

            <div className="flex items-center gap-2 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-400 font-medium">Sắp xếp theo:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-700 outline-hidden cursor-pointer"
              >
                {storeEnabled ? (
                  <>
                    <option value="popular">Phổ biến nhất</option>
                    <option value="rating">Đánh giá cao</option>
                    <option value="price_asc">Giá: Thấp đến Cao</option>
                    <option value="price_desc">Giá: Cao đến Thấp</option>
                    <option value="newest">Mới nhất</option>
                  </>
                ) : (
                  <>
                    <option value="default">Mặc định</option>
                    <option value="name">Tên A → Z</option>
                    <option value="grade">Khối lớp thấp → cao</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Games Card Grid or Skeleton */}
          {loading && games.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs animate-pulse space-y-4"
                >
                  <div className="w-14 h-14 bg-slate-200 rounded-2xl mx-auto" />
                  <div className="space-y-2">
                    <div className="h-4 bg-slate-200 rounded-md w-3/4 mx-auto" />
                    <div className="h-3 bg-slate-100 rounded-md w-full" />
                    <div className="h-3 bg-slate-100 rounded-md w-2/3 mx-auto" />
                  </div>
                  <div className="flex justify-between items-center pt-2">
                    <div className="h-4 bg-slate-100 rounded-md w-16" />
                    <div className="h-8 bg-indigo-100 rounded-xl w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filteredAndSortedGames.map((game) => {
                const isBought = user?.role === 'admin' || purchases.includes(game.id);

                return (
                  <GameCard
                    key={game.id}
                    game={game}
                    isPurchased={isBought}
                    onSelectDetail={(g) => setDetailGame(g)}
                    onPlayDirect={(g) => onPlayGame(g, 1)}
                    onBuyDirect={(g) => { if (storeEnabled) setPurchaseGame(g); }}
                  />
                );
              })}
            </div>
          )}

          {/* Empty State */}
          {!loading && filteredAndSortedGames.length === 0 && (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
              <div className="text-5xl mb-3">🔍</div>
              <h3 className="text-base font-bold text-slate-700 mb-1">Không tìm thấy trò chơi nào phù hợp</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto mb-4">
                {selectedCategory !== 'all'
                  ? `Chưa có trò chơi nào thuộc danh mục này hoặc bị lọc bởi khối lớp.`
                  : 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bấm đặt lại toàn bộ bộ lọc.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {selectedCategory !== 'all' && (
                  <button
                    onClick={() => setSelectedCategory('all')}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                  >
                    Xem tất cả thể loại
                  </button>
                )}
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Đặt lại tất cả bộ lọc
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Game Detail Modal */}
      {detailGame && (
        <GameDetailModal
          game={detailGame}
          isPurchased={
            user?.role === 'admin' ||
            Boolean(detailGame.creator_id && user?.id === detailGame.creator_id) ||
            purchases.includes(detailGame.id)
          }
          onClose={() => setDetailGame(null)}
          onPlayGame={(g, lvl) => {
            setDetailGame(null);
            onPlayGame(g, lvl);
          }}
          onInitiatePurchase={(g) => {
            if (!storeEnabled) return;
            if (user?.role === 'admin' || (g.creator_id && user?.id === g.creator_id)) return;
            setDetailGame(null);
            setPurchaseGame(g);
          }}
        />
      )}

      {/* 5. One-Click Purchase Checkout Modal */}
      {storeEnabled && purchaseGame && user?.role !== 'admin' && (
        <PurchaseModal
          game={purchaseGame}
          onClose={() => setPurchaseGame(null)}
          onSuccess={(g) => {
            setPurchaseGame(null);
            onPlayGame(g, 1);
          }}
          onNavigateToWallet={() => {
            setPurchaseGame(null);
            onNavigateToWallet();
          }}
        />
      )}
    </div>
  );
};

export default MarketplacePage;
