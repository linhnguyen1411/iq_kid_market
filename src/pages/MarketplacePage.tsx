import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  Search, Sparkles, X, RotateCcw, SlidersHorizontal, Check, Trophy, Gamepad2,
} from 'lucide-react';
import { Game, GameCategory } from '../types';
import { useAuth } from '../context/AuthContext';
import { GameCard } from '../components/GameCard';
import { GameDetailModal } from '../components/GameDetailModal';
import { PurchaseModal } from '../components/PurchaseModal';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { SeoHead } from '../components/common/SeoHead';
import {
  ALL_SUBJECT_META,
  GRADE_FILTER_OPTIONS,
  SUBJECT_ORDER,
  getSubjectMeta,
} from '../lib/subjectMeta';

const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const RETURN_KEY = 'iqkids_library_return';
const RETURN_TTL_MS = 10 * 60 * 1000;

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

const ChipScroller: React.FC<{ ariaLabel: string; children: React.ReactNode }> = ({
  ariaLabel,
  children,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 4;
    const right = maxScroll - el.scrollLeft > 4;
    setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateEdges();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(el);
    Array.from(el.children).forEach((child: Element) => observer.observe(child));
    window.addEventListener('resize', updateEdges);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateEdges);
    };
  }, [updateEdges]);

  return (
    <div className="relative flex-1 min-w-0">
      <div
        ref={scrollerRef}
        role="group"
        aria-label={ariaLabel}
        onScroll={updateEdges}
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
      >
        {children}
      </div>
      {edges.left && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-white via-white/80 to-transparent"
        />
      )}
      {edges.right && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white via-white/80 to-transparent"
        />
      )}
    </div>
  );
};

export const MarketplacePage: React.FC<MarketplacePageProps> = ({
  games,
  loading = false,
  gameCategories,
  setSelectedCategory,
  onPlayGame,
  onNavigateToWallet = () => {},
}) => {
  const { user, purchases, storeEnabled } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const qParam = searchParams.get('q') || '';
  const monParam = searchParams.get('mon');
  const lopParam = searchParams.get('lop');

  const studentDefaultGrade = useMemo(() => {
    if (user?.role !== 'student') return null;
    const raw = Number((user as { grade?: number | string | null }).grade);
    return Number.isFinite(raw) && raw >= 1 && raw <= 5 ? String(Math.round(raw)) : null;
  }, [user]);

  const defaultGradeValue = studentDefaultGrade ?? 'all';
  const selectedGrade =
    lopParam && (lopParam === 'all' || ['1', '2', '3', '4', '5'].includes(lopParam))
      ? lopParam
      : defaultGradeValue;
  const subjectParam = monParam && monParam !== 'all' ? monParam : 'all';

  const [searchInput, setSearchInput] = useState(qParam);
  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  const [selectedType, setSelectedType] = useState('all');
  const defaultSort = storeEnabled ? 'popular' : 'default';
  const [sortBy, setSortBy] = useState(defaultSort);
  useEffect(() => {
    setSortBy(defaultSort);
    setSelectedType('all');
  }, [defaultSort]);

  const [showExtraFilters, setShowExtraFilters] = useState(false);

  const [detailGame, setDetailGame] = useState<Game | null>(null);
  const [purchaseGame, setPurchaseGame] = useState<Game | null>(null);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([key, value]) => {
          if (value === null || value === '') next.delete(key);
          else next.set(key, value);
        });
        return next;
      }, { replace: true });
    },
    [setSearchParams],
  );

  const handleGradeChange = (value: string) => {
    playSynthSound('click');
    updateParams({ lop: value });
  };

  const handleSubjectChange = (value: string) => {
    playSynthSound('click');
    updateParams({ mon: value === 'all' ? null : value });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    updateParams({ q: value.length ? value : null });
  };

  const subjectFilterOptions = useMemo(() => {
    const activeCats = (gameCategories || []).filter((c) => c.is_active !== false && c.code);
    let codes: string[];
    if (activeCats.length > 0) {
      const catCodes = activeCats.map((c) => c.code);
      codes = [
        ...SUBJECT_ORDER.filter((code) => catCodes.includes(code)),
        ...catCodes.filter((code) => !(SUBJECT_ORDER as readonly string[]).includes(code)),
      ];
    } else if (games.length > 0) {
      const present = new Set<string>(games.map((g) => String(g.category || 'iq')));
      codes = [
        ...SUBJECT_ORDER.filter((code) => present.has(code)),
        ...Array.from(present).filter((code) => !(SUBJECT_ORDER as readonly string[]).includes(code)),
      ];
    } else {
      const fallbackCodes = FALLBACK_CATEGORIES.filter((c) => c.is_active !== false).map((c) => c.code);
      codes = [
        ...SUBJECT_ORDER.filter((code) => fallbackCodes.includes(code)),
        ...fallbackCodes.filter((code) => !(SUBJECT_ORDER as readonly string[]).includes(code)),
      ];
    }
    return [
      { code: 'all', meta: ALL_SUBJECT_META },
      ...codes.map((code) => ({ code, meta: getSubjectMeta(code) })),
    ];
  }, [gameCategories, games]);

  const selectedSubject = useMemo(() => {
    if (subjectParam === 'all') return 'all';
    return subjectFilterOptions.some((opt) => opt.code === subjectParam) ? subjectParam : 'all';
  }, [subjectParam, subjectFilterOptions]);
  const currentSubjectMeta = getSubjectMeta(selectedSubject);

  const visibleSubjectCodes = useMemo(
    () => subjectFilterOptions.filter((opt) => opt.code !== 'all').map((opt) => opt.code),
    [subjectFilterOptions],
  );
  const visibleSubjectLabels = useMemo(
    () => visibleSubjectCodes.map((code) => (code === 'scratch' ? 'Lập trình Scratch' : getSubjectMeta(code).label)),
    [visibleSubjectCodes],
  );
  const visibleSubjectText = useMemo(() => {
    if (visibleSubjectLabels.length === 0) return '';
    if (visibleSubjectLabels.length === 1) return visibleSubjectLabels[0];
    return `${visibleSubjectLabels.slice(0, -1).join(', ')} và ${visibleSubjectLabels[visibleSubjectLabels.length - 1]}`;
  }, [visibleSubjectLabels]);
  const hasEnglishSubject = visibleSubjectCodes.includes('english');

  useEffect(() => {
    setSelectedCategory(selectedSubject);
  }, [selectedSubject, setSelectedCategory]);

  const totalLevels = useMemo(
    () => games.reduce((sum, g) => sum + (g.level_count ?? g.levels?.length ?? 0), 0),
    [games],
  );

  const normalizedQuery = normalizeSearch(searchInput);

  const filteredAndSortedGames = useMemo(() => {
    const list = games.filter((game) => {
      if (searchInput.trim()) {
        const term = normalizedQuery;
        const haystack = normalizeSearch(
          `${game.title || ''} ${game.description || ''} ${game.detailed_description || ''}`,
        );
        if (!haystack.includes(term)) return false;
      }

      if (selectedSubject !== 'all' && game.category !== selectedSubject) {
        return false;
      }

      if (selectedGrade !== 'all') {
        const gNum = parseInt(selectedGrade, 10);
        if (gNum < game.grade_from || gNum > game.grade_to) return false;
      }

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
  }, [games, searchInput, normalizedQuery, selectedSubject, selectedGrade, selectedType, sortBy, storeEnabled]);

  const activeSecondaryCount =
    (storeEnabled && selectedType !== 'all' ? 1 : 0) + (sortBy !== defaultSort ? 1 : 0);
  const hasActiveMainFilters =
    selectedSubject !== 'all' ||
    searchInput.trim() !== '' ||
    selectedGrade !== defaultGradeValue;

  const isInitialLoading = loading && games.length === 0;

  const gradeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const subjectButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const ensureChipVisible = (el: HTMLButtonElement | null | undefined) => {
    if (!el) return;
    const container = el.parentElement;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.left < cRect.left || eRect.right > cRect.right) {
      const delta = eRect.left - cRect.left;
      container.scrollTo({
        left: container.scrollLeft + delta - (cRect.width - eRect.width) / 2,
        behavior: 'smooth',
      });
    }
  };

  useEffect(() => {
    ensureChipVisible(gradeButtonRefs.current[selectedGrade]);
  }, [selectedGrade]);

  useEffect(() => {
    ensureChipVisible(subjectButtonRefs.current[selectedSubject]);
  }, [selectedSubject]);

  const rememberLibraryPosition = () => {
    try {
      const search = window.location.search || '';
      sessionStorage.setItem(
        RETURN_KEY,
        JSON.stringify({ search, scrollY: window.scrollY, ts: Date.now() }),
      );
    } catch {
      // Bỏ qua nếu trình duyệt chặn sessionStorage
    }
  };

  const pendingScrollRef = useRef<number | null>(null);
  const expectedSearchRef = useRef<string | null>(null);

  useEffect(() => {
    let target: number | null = null;
    const navState = location.state as { restoreScroll?: number } | null;
    if (navState && typeof navState.restoreScroll === 'number') {
      target = navState.restoreScroll;
    }
    try {
      const raw = sessionStorage.getItem(RETURN_KEY);
      if (raw) {
        sessionStorage.removeItem(RETURN_KEY);
        const parsed = JSON.parse(raw) as { search?: string; scrollY?: number; ts?: number };
        if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < RETURN_TTL_MS) {
          if (target === null && typeof parsed.scrollY === 'number') target = parsed.scrollY;
          const savedSearch =
            typeof parsed.search === 'string' && parsed.search !== '?' ? parsed.search : '';
          if (!window.location.search && savedSearch) {
            setSearchParams(new URLSearchParams(savedSearch.replace(/^\?/, '')), { replace: true });
          }
          expectedSearchRef.current = savedSearch || window.location.search || '';
        }
      }
    } catch {
      // Bỏ qua lỗi đọc sessionStorage
    }
    if (target !== null) {
      pendingScrollRef.current = target;
      if (expectedSearchRef.current === null) {
        expectedSearchRef.current = window.location.search || '';
      }
    }
    // Chỉ chạy một lần khi vào thư viện
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searchString = searchParams.toString();

  useEffect(() => {
    if (pendingScrollRef.current === null) return;
    if (loading && games.length === 0) return;
    const expected = expectedSearchRef.current;
    if (expected && expected !== `?${searchString}`) return;
    const target = pendingScrollRef.current;
    pendingScrollRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.scrollTo({ top: target, behavior: 'auto' });
      }, 80);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [loading, games.length, searchString]);

  const handlePlayGame = (game: Game, levelNum?: number) => {
    rememberLibraryPosition();
    onPlayGame(game, levelNum);
  };

  const clearSecondaryFilters = () => {
    playSynthSound('click');
    setSelectedType('all');
    setSortBy(defaultSort);
  };

  const handleResetFilters = () => {
    playSynthSound('click');
    setSearchInput('');
    setSelectedType('all');
    setSortBy(defaultSort);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleShowAllGames = () => {
    playSynthSound('click');
    setSearchInput('');
    setSelectedType('all');
    updateParams({ q: null, mon: null, lop: 'all' });
  };

  const sortOptions = storeEnabled
    ? [
        { value: 'popular', label: 'Phổ biến nhất' },
        { value: 'rating', label: 'Đánh giá cao' },
        { value: 'price_asc', label: 'Giá: Thấp đến Cao' },
        { value: 'price_desc', label: 'Giá: Cao đến Thấp' },
        { value: 'newest', label: 'Mới nhất' },
      ]
    : [
        { value: 'default', label: 'Mặc định' },
        { value: 'name', label: 'Tên A → Z' },
        { value: 'grade', label: 'Khối lớp thấp → cao' },
      ];

  const extraFilterPanel = (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900">Bộ lọc thêm</h3>
        <button
          type="button"
          onClick={() => setShowExtraFilters(false)}
          aria-label="Đóng bộ lọc thêm"
          className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border-2 border-slate-200 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div>
        <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-2">
          Sắp xếp theo
        </h4>
        <div className="grid grid-cols-1 gap-1.5">
          {sortOptions.map((opt) => {
            const active = sortBy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSortBy(opt.value);
                  playSynthSound('click');
                }}
                className={`w-full min-h-[48px] px-3.5 rounded-xl border-2 text-xs font-black flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-600'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span>{opt.label}</span>
                {active && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      </div>

      {storeEnabled && (
        <div>
          <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider mb-2">
            Loại bản quyền
          </h4>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { code: 'all', label: 'Tất cả' },
              { code: 'free', label: 'Miễn phí' },
              { code: 'paid', label: 'Có phí' },
            ].map((item) => {
              const active = selectedType === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedType(item.code);
                    playSynthSound('click');
                  }}
                  className={`min-h-[48px] px-2 rounded-xl border-2 text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 pt-1 border-t border-slate-100">
        <button
          type="button"
          onClick={clearSecondaryFilters}
          disabled={activeSecondaryCount === 0}
          className="w-full min-h-[48px] px-4 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Xóa tất cả lọc phụ</span>
        </button>
        <button
          type="button"
          onClick={() => setShowExtraFilters(false)}
          className="w-full min-h-[52px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black cursor-pointer transition-colors"
        >
          Xong
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-5 text-left">
      <SeoHead
        title="Thư Viện Game Trí Tuệ Lớp 1–5"
        description={`Khám phá ${games.length} trò chơi giáo dục giúp phát triển tư duy logic, toán học, tiếng Việt${hasEnglishSubject ? ', tiếng Anh' : ''} và lập trình cho học sinh Lớp 1–5.`}
        ogType="website"
      />

      {/* Banner giới thiệu thư viện */}
      <div className="bg-gradient-to-r from-indigo-900 via-purple-900 to-pink-900 rounded-2xl sm:rounded-3xl p-4 md:p-7 text-white shadow-xl relative overflow-hidden border border-purple-500/20">
        <div className="z-10 relative max-w-3xl">
          <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-md text-[10px] font-bold px-3 py-1 rounded-full mb-1.5 uppercase tracking-wider text-yellow-300 border border-white/20">
            <Sparkles className="w-3.5 h-3.5" />
            Thư viện trò chơi IQ Kids
          </span>
          <h2 className="text-lg md:text-3xl font-black mb-1.5 tracking-tight">
            Kho Game Trí Tuệ Cho Bé Lớp 1–5 🚀
          </h2>
          <p className="text-[11px] md:text-sm text-purple-100 leading-relaxed">
            {isInitialLoading ? (
              <span className="inline-block h-4 w-64 max-w-full rounded bg-white/20 animate-pulse align-middle" />
            ) : games.length > 0 ? (
              <>
                Hiện có <strong className="text-white">{games.length} trò chơi</strong>
                {totalLevels > 0 && (
                  <>
                    {' '}với tổng cộng <strong className="text-white">{totalLevels} màn chơi</strong>
                  </>
                )}{' '}
                {visibleSubjectLabels.length > 0 && (
                  <>
                    {' '}thuộc {visibleSubjectLabels.length} môn: {visibleSubjectText}.
                  </>
                )}
                {visibleSubjectCodes.includes('scratch') &&
                  ' Môn Scratch tính là 1 trò chơi gồm các lộ trình bài học riêng khi vào mục Học Scratch.'}
              </>
            ) : (
              'Thư viện trò chơi đang được cập nhật.'
            )}{' '}
            {storeEnabled
              ? 'Mỗi trò chơi có các màn học thử miễn phí, mở khóa thêm bằng Sao IQ.'
              : 'Tất cả trò chơi và màn chơi đang miễn phí trong giai đoạn học thử.'}
          </p>
          <div className="hidden sm:flex flex-wrap gap-2 mt-4">
            {isInitialLoading ? (
              <span className="inline-block h-7 w-28 rounded-full bg-white/20 animate-pulse" />
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] font-bold">
                  <Gamepad2 className="w-3.5 h-3.5 text-emerald-300" />
                  {games.length} trò chơi
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1.5 text-[11px] font-bold">
                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                  {totalLevels} màn chơi
                </span>
              </>
            )}
          </div>
        </div>
        <div className="absolute -right-12 -bottom-12 w-56 h-56 bg-pink-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -top-12 w-56 h-56 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {showExtraFilters && (
        <button
          type="button"
          aria-label="Đóng bộ lọc thêm"
          onClick={() => setShowExtraFilters(false)}
          className="hidden lg:block fixed inset-0 z-20 cursor-default"
        />
      )}

      {/* Thanh lọc: tìm kiếm + Bộ lọc thêm + hai hàng lớp/môn, dính khi cuộn */}
      <div className="sticky top-14 md:top-[128px] z-30 [@media(max-height:500px)]:static -mx-3 sm:mx-0 bg-white/95 backdrop-blur-md border-y-2 sm:border-2 border-slate-200 sm:rounded-2xl shadow-sm px-3 py-2 flex flex-col gap-1.5">
        {/* Hàng trên: ô tìm kiếm + nút Bộ lọc thêm */}
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              inputMode="search"
              aria-label="Tìm kiếm trò chơi (gõ không dấu vẫn ra)"
              placeholder="Tìm trò chơi..."
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full min-h-[48px] bg-slate-50 border-2 border-slate-200 focus:border-indigo-500 focus:bg-white outline-hidden rounded-xl py-2 pl-10 pr-12 text-base sm:text-sm font-semibold text-slate-800 transition-all"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => handleSearchChange('')}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowExtraFilters((v) => !v)}
            aria-expanded={showExtraFilters}
            aria-controls="extra-filters-panel"
            className={`min-h-[48px] px-2.5 sm:px-4 rounded-xl border-2 text-[11px] sm:text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
              showExtraFilters || activeSecondaryCount > 0
                ? 'bg-indigo-50 border-indigo-400 text-indigo-800'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Bộ lọc thêm</span>
            {activeSecondaryCount > 0 && (
              <span className="min-w-[20px] h-[20px] px-1 rounded-full bg-amber-500 text-white text-[11px] font-black inline-flex items-center justify-center">
                {activeSecondaryCount}
              </span>
            )}
          </button>

          {showExtraFilters && (
            <div
              id="extra-filters-panel"
              className="hidden lg:block absolute right-0 top-full mt-2 w-[360px] max-h-[70vh] overflow-y-auto bg-white rounded-2xl border-2 border-slate-200 shadow-2xl p-4 z-40"
            >
              {extraFilterPanel}
            </div>
          )}
        </div>

        {/* Tóm tắt lựa chọn hiện tại */}
        <p
          data-testid="library-summary"
          aria-live="polite"
          className="text-xs sm:text-sm font-bold text-slate-700 min-w-0 leading-snug px-0.5"
        >
          {isInitialLoading ? (
            <span className="inline-block h-4 w-48 max-w-full rounded bg-slate-200 animate-pulse align-middle" />
          ) : (
            <>
              <span className="text-slate-900 font-black">
                {selectedGrade === 'all' ? 'Tất cả lớp' : `Lớp ${selectedGrade}`}
              </span>
              <span className="text-slate-400"> · </span>
              <span className="text-slate-900 font-black">
                <span aria-hidden>{currentSubjectMeta.icon}</span>{' '}
                {selectedSubject === 'all' ? 'Tất cả môn' : currentSubjectMeta.label}
              </span>
              <span className="text-slate-400"> · </span>
              <span className="text-indigo-700 font-black">
                {filteredAndSortedGames.length} trò chơi
              </span>
              {searchInput.trim() && (
                <>
                  <span className="text-slate-400"> · </span>
                  <span className="text-slate-700">“{searchInput.trim()}”</span>
                </>
              )}
            </>
          )}
        </p>

        {/* Hàng lọc lớp */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="hidden md:inline-block w-8 shrink-0 text-[10px] font-black uppercase tracking-wider text-slate-400">
            Lớp
          </span>
          <ChipScroller ariaLabel="Lọc theo lớp">
            {GRADE_FILTER_OPTIONS.map((gradeVal) => {
              const active = selectedGrade === gradeVal;
              return (
                <button
                  key={gradeVal}
                  type="button"
                  ref={(el) => {
                    gradeButtonRefs.current[gradeVal] = el;
                  }}
                  aria-pressed={active}
                  onClick={() => handleGradeChange(gradeVal)}
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 sm:px-4 rounded-full border-2 text-xs sm:text-sm font-black whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-slate-900'
                  }`}
                >
                  {active && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                  <span>{gradeVal === 'all' ? 'Tất cả' : `Lớp ${gradeVal}`}</span>
                </button>
              );
            })}
          </ChipScroller>
        </div>

        {/* Hàng lọc môn + nút Đặt lại */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="hidden md:inline-block w-8 shrink-0 text-[10px] font-black uppercase tracking-wider text-slate-400">
            Môn
          </span>
          <ChipScroller ariaLabel="Lọc theo môn học">
            {subjectFilterOptions.map((opt) => {
              const active = selectedSubject === opt.code;
              const meta = opt.meta;
              return (
                <button
                  key={opt.code}
                  type="button"
                  ref={(el) => {
                    subjectButtonRefs.current[opt.code] = el;
                  }}
                  aria-pressed={active}
                  onClick={() => handleSubjectChange(opt.code)}
                  className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3.5 sm:px-4 rounded-full border-2 text-xs sm:text-sm font-black whitespace-nowrap transition-all cursor-pointer ${
                    active ? `${meta.activeChip} shadow-sm` : meta.idleChip
                  }`}
                >
                  {active && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                  <span aria-hidden>{meta.icon}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </ChipScroller>
          {hasActiveMainFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="Đặt lại bộ lọc"
              className="shrink-0 inline-flex items-center gap-1 min-h-[48px] px-2.5 sm:px-3 rounded-full bg-rose-50 border-2 border-rose-200 text-rose-700 hover:bg-rose-100 text-[11px] sm:text-xs font-black cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </div>

      {/* Danh sách trò chơi */}
      <div className="min-w-0">
        {isInitialLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
              <div
                key={idx}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs animate-pulse space-y-4"
              >
                <div className="w-14 h-14 bg-slate-200 rounded-2xl mx-auto" />
                <div className="space-y-2">
                  <div className="h-4 bg-slate-200 rounded-md w-3/4 mx-auto" />
                  <div className="h-3 bg-slate-100 rounded-md w-full" />
                  <div className="h-3 bg-slate-100 rounded-md w-2/3 mx-auto" />
                </div>
                <div className="h-12 bg-emerald-100 rounded-xl w-full" />
              </div>
            ))}
          </div>
        ) : filteredAndSortedGames.length === 0 ? (
          <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border-2 border-dashed border-slate-300 shadow-xs flex flex-col items-center gap-3">
            <div className="text-5xl" aria-hidden>🔍</div>
            <h3 className="text-base sm:text-lg font-black text-slate-800">
              Không tìm thấy trò chơi phù hợp
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-md leading-relaxed">
              Chưa có trò chơi nào khớp với{' '}
              <strong className="text-slate-900">
                {selectedGrade === 'all' ? 'tất cả lớp' : `Lớp ${selectedGrade}`}
                {selectedSubject !== 'all' ? ` · ${currentSubjectMeta.label}` : ''}
              </strong>
              {searchInput.trim() ? ` · từ khóa “${searchInput.trim()}”` : ''}. Bé hãy thử chọn lớp
              hoặc môn khác nhé!
            </p>
            <button
              type="button"
              onClick={handleShowAllGames}
              className="mt-1 min-h-[52px] px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-md inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Xóa bộ lọc, xem tất cả trò chơi</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredAndSortedGames.map((game) => {
              const isBought = user?.role === 'admin' || purchases.includes(game.id);
              return (
                <GameCard
                  key={game.id}
                  game={game}
                  isPurchased={isBought}
                  onSelectDetail={(g) => setDetailGame(g)}
                  onPlayDirect={(g) => handlePlayGame(g, 1)}
                  onBuyDirect={(g) => {
                    if (storeEnabled) setPurchaseGame(g);
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom sheet Bộ lọc thêm trên mobile */}
      {showExtraFilters && (
        <div
          className="lg:hidden fixed inset-0 z-[60] flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Bộ lọc thêm"
        >
          <button
            type="button"
            aria-label="Đóng bộ lọc thêm"
            onClick={() => setShowExtraFilters(false)}
            className="absolute inset-0 bg-slate-900/50 cursor-default"
          />
          <div
            id="extra-filters-sheet"
            className="relative w-full max-h-[82vh] overflow-y-auto bg-white rounded-t-3xl border-t-2 border-slate-200 shadow-2xl p-4 pb-6 animate-in slide-in-from-bottom duration-200"
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" />
            {extraFilterPanel}
          </div>
        </div>
      )}

      {/* Modal chi tiết trò chơi */}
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
            handlePlayGame(g, lvl);
          }}
          onInitiatePurchase={(g) => {
            if (!storeEnabled) return;
            if (user?.role === 'admin' || (g.creator_id && user?.id === g.creator_id)) return;
            setDetailGame(null);
            setPurchaseGame(g);
          }}
        />
      )}

      {/* Modal mua bằng Sao IQ */}
      {storeEnabled && purchaseGame && user?.role !== 'admin' && (
        <PurchaseModal
          game={purchaseGame}
          onClose={() => setPurchaseGame(null)}
          onSuccess={(g) => {
            setPurchaseGame(null);
            handlePlayGame(g, 1);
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
