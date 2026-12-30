import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Trophy, ChevronRight, ChevronLeft, ArrowRight,
  CheckCircle2, Pause, Play,
} from 'lucide-react';
import { Game, LeaderboardItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { paths } from '../routes/paths';
import { SeoHead } from '../components/common/SeoHead';
import { AffiliatePlacement } from '../components/AffiliatePlacement';
import {
  SUBJECT_ORDER,
  clampGrade,
  formatGradeRange,
  getSubjectMeta,
} from '../lib/subjectMeta';

interface LandingPageProps {
  games: Game[];
  gamesLoading?: boolean;
  scratchSummary?: { tracks: number; lessons: number } | null;
  leaderboard: LeaderboardItem[];
  onExplore: () => void;
  onSelectCategory: (category: string) => void;
  onSelectGame: (game: Game) => void;
  onViewLeaderboard: () => void;
}

const levelCountOf = (game: Game) => game.level_count ?? (game.levels?.length || 0);

export const LandingPage: React.FC<LandingPageProps> = ({
  games,
  gamesLoading = false,
  scratchSummary = null,
  leaderboard,
  onExplore,
  onSelectCategory,
  onSelectGame,
  onViewLeaderboard,
}) => {
  const { storeEnabled } = useAuth();
  const navigate = useNavigate();

  const [activeSlide, setActiveSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const totalGames = games.length;
  const totalLevels = useMemo(
    () => games.reduce((sum, g) => sum + levelCountOf(g), 0),
    [games],
  );
  const isInitialLoading = gamesLoading && games.length === 0;
  const englishVisible = gamesLoading ? true : games.some((g) => g.category === 'english');
  const subjectListForSeo = englishVisible
    ? 'tư duy IQ, toán học, tiếng Việt, tiếng Anh và lập trình Scratch'
    : 'tư duy IQ, toán học, tiếng Việt và lập trình Scratch';

  // Phạm vi lớp thực tế của thư viện: Tiểu học Lớp 1–5
  const gradeRange = useMemo(() => {
    if (games.length === 0) return 'Lớp 1–5';
    const min = Math.min(...games.map((g) => clampGrade(g.grade_from || 1)));
    const max = Math.max(...games.map((g) => clampGrade(g.grade_to || g.grade_from || min)));
    return min === max ? `Lớp ${min}` : `Lớp ${min}–${max}`;
  }, [games]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    if (mq.addEventListener) mq.addEventListener('change', update);
    else (mq as any).addListener(update);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', update);
      else (mq as any).removeListener(update);
    };
  }, []);

  const categoryCards = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const g of games) {
      const code = g.category || 'iq';
      counts[code] = (counts[code] || 0) + 1;
    }
    const known: readonly string[] = SUBJECT_ORDER;
    const orderedCodes = [
      ...known.filter((code) => counts[code]),
      ...Object.keys(counts).filter((code) => !known.includes(code)),
    ];
    return orderedCodes.map((code) => {
      const meta = getSubjectMeta(code);
      let countText = `${counts[code]} trò chơi`;
      if (code === 'scratch') {
        countText = scratchSummary
          ? `${counts[code]} trò chơi · ${scratchSummary.tracks} lộ trình · ${scratchSummary.lessons} bài học`
          : `${counts[code]} trò chơi · gồm các lộ trình Scratch`;
      }
      return {
        key: code,
        label: meta.label,
        sublabel: meta.fullLabel,
        color: meta.gradient,
        icon: meta.icon,
        count: countText,
        onClick: () => onSelectCategory(code),
      };
    });
  }, [games, scratchSummary, onSelectCategory]);

  const scratchCountingNote = scratchSummary
    ? `Trò chơi Lập trình được đếm là 1 trò chơi, gồm ${scratchSummary.tracks} lộ trình với ${scratchSummary.lessons} bài học Scratch.`
    : 'Trò chơi Lập trình gồm nhiều lộ trình bài học Scratch bên trong.';

  const slides = useMemo(
    () => [
      {
        id: 'overview',
        tabLabel: 'Tổng quan',
        tabIcon: '🎮',
        badge: 'HỌC VUI MỖI NGÀY',
        subBadge: totalGames > 0 ? `MIỄN PHÍ · ${totalGames} TRÒ CHƠI` : 'MIỄN PHÍ TRONG GIAI ĐOẠN HỌC THỬ',
        title: (
          <>
            Học Vui Qua Trò Chơi Trí Tuệ <br className="hidden sm:inline" /> Cùng IQ Kids!
          </>
        ),
        description:
          `IQ Kids biến mỗi giờ học thành trò chơi trực quan cho học sinh Lớp 1–5: tư duy IQ, toán học, tiếng Việt${englishVisible ? ', tiếng Anh' : ''} và lập trình Scratch. Trong giai đoạn học thử, toàn bộ trò chơi và bài học đang được mở miễn phí.`,
        highlights: [
          totalGames > 0
            ? `${totalGames} trò chơi với ${totalLevels} màn chơi trực quan cho Lớp 1–5`
            : 'Trò chơi trí tuệ trực quan đang được cập nhật',
          scratchCountingNote,
          'Phụ huynh tạo tài khoản và quản lý hồ sơ của bé bằng biệt danh an toàn',
        ],
        ctaLabel: 'Khám Phá Kho Game',
        ctaAction: onExplore,
        bgGradient: 'from-indigo-600 via-purple-600 to-pink-500',
        heroEmoji: '🎮',
        floatingBadge1: 'Miễn phí',
        floatingBadge2: gradeRange,
      },
      {
        id: 'math',
        tabLabel: 'Toán Logic',
        tabIcon: '🔢',
        badge: 'TOÁN HỌC LOGIC',
        subBadge: 'RÈN TƯ DUY TÍNH TOÁN',
        title: (
          <>
            Khám Phá Quy Luật Toán Học <br className="hidden sm:inline" /> Qua Từng Màn Chơi!
          </>
        ),
        description:
          'Bé làm quen với quy luật số học, phép tính và tư duy logic qua các màn chơi tương tác. Mỗi câu trả lời đều có phản hồi dễ hiểu để bé biết mình đúng hay sai và cách sửa.',
        highlights: [
          'Rèn phản xạ tính nhẩm và tư duy logic qua từng màn chơi',
          'Mỗi câu trả lời đều có giải thích và gợi ý khi làm sai',
          'Bé được thử lại ngay mà không bị ngắt mạch học tập',
        ],
        ctaLabel: 'Chơi Game Toán Học',
        ctaAction: () => onSelectCategory('math'),
        bgGradient: 'from-blue-700 via-indigo-800 to-cyan-600',
        heroEmoji: '📐',
        floatingBadge1: 'Học qua chơi',
        floatingBadge2: 'Có gợi ý khi sai',
      },
      {
        id: 'language',
        tabLabel: englishVisible ? 'Tiếng Việt & Anh' : 'Tiếng Việt',
        tabIcon: '📚',
        badge: 'NGÔN NGỮ & TỪ VỰNG',
        subBadge: englishVisible ? 'TIẾNG VIỆT · TIẾNG ANH' : 'TIẾNG VIỆT',
        title: (
          <>
            Ghép Chữ, Mở Rộng Vốn Từ <br className="hidden sm:inline" /> Mỗi Ngày!
          </>
        ),
        description: englishVisible
          ? 'Bé làm quen tiếng Việt và tiếng Anh qua trò chơi ghép cặp, nhận biết từ vựng và luyện nghe phát âm. Nội dung có hỗ trợ đọc to và nút dừng đọc để bé chủ động học theo tốc độ của mình.'
          : 'Bé làm quen tiếng Việt qua trò chơi ghép cặp, nhận biết từ vựng và luyện đọc. Nội dung có hỗ trợ đọc to và nút dừng đọc để bé chủ động học theo tốc độ của mình.',
        highlights: [
          'Nghe phát âm và nhận biết từ vựng qua hình ảnh trực quan',
          'Luyện ghép cặp và phản xạ ngôn ngữ mỗi ngày',
          'Có nút dừng đọc để bé chủ động luyện nghe',
        ],
        ctaLabel: 'Khám Phá Game Ngôn Ngữ',
        ctaAction: () => onSelectCategory('vietnamese'),
        bgGradient: 'from-rose-600 via-pink-600 to-amber-600',
        heroEmoji: '📚',
        floatingBadge1: englishVisible ? 'Tiếng Việt & Anh' : 'Tiếng Việt',
        floatingBadge2: 'Hỗ trợ đọc to',
      },
      {
        id: 'scratch',
        tabLabel: 'Lập trình',
        tabIcon: '🧩',
        badge: 'LẬP TRÌNH & THUẬT TOÁN',
        subBadge: 'MÊ CUNG · KHỐI LỆNH',
        title: (
          <>
            Rèn Tư Duy Thuật Toán <br className="hidden sm:inline" /> Qua Mê Cung &amp; Khối Lệnh!
          </>
        ),
        description:
          'Lộ trình mê cung thuật toán và thử thách khối lệnh giúp bé làm quen tư duy lập trình từng bước: quan sát, sắp xếp các bước đi và sửa lỗi để hoàn thành nhiệm vụ.',
        highlights: [
          scratchSummary
            ? `${scratchSummary.tracks} lộ trình với ${scratchSummary.lessons} bài học Scratch thực hành từng bước`
            : 'Sắp xếp bước đi để dẫn nhân vật tới đích',
          'Nhận gợi ý khi làm sai để bé tự sửa và thử lại',
          'Tiến độ được lưu theo tài khoản gia đình khi bé đăng nhập',
        ],
        ctaLabel: 'Vào Học Lập Trình',
        ctaAction: () => navigate(paths.scratch),
        bgGradient: 'from-teal-700 via-emerald-600 to-cyan-700',
        heroEmoji: '🧩',
        floatingBadge1: 'Mê cung thuật toán',
        floatingBadge2: 'Khối lệnh trực quan',
      },
    ],
    [englishVisible, gradeRange, navigate, onExplore, onSelectCategory, scratchCountingNote, scratchSummary, totalGames, totalLevels],
  );

  useEffect(() => {
    if (isPaused || isHovered || isFocused || prefersReducedMotion) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [isPaused, isHovered, isFocused, prefersReducedMotion, slides.length]);

  const handlePrev = () => {
    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveSlide((prev) => (prev + 1) % slides.length);
  };

  const curSlide = slides[activeSlide];

  const categoryToVietnamese = (cat: string) => getSubjectMeta(cat).fullLabel;

  return (
    <div className="flex flex-col gap-10">
      <SeoHead
        title="IQ Kids — Học vui qua trò chơi trí tuệ & lập trình cho trẻ Lớp 1–5"
        description={
          totalGames > 0
            ? `IQ Kids có ${totalGames} trò chơi giáo dục với ${totalLevels} màn chơi ${subjectListForSeo} miễn phí cho học sinh Lớp 1–5. Phụ huynh quản lý hồ sơ và dõi tiến độ học tập của bé.`
            : `IQ Kids mang đến trò chơi giáo dục ${subjectListForSeo} trực quan cho học sinh Lớp 1–5. Phụ huynh quản lý hồ sơ và dõi tiến độ học tập của bé.`
        }
        ogType="website"
      />

      {/* Hero Slider Section */}
      <section
        aria-roledescription="carousel"
        aria-label="Giới thiệu IQ Kids"
        className="relative group flex flex-col gap-3"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
      >
        {/* Quick Curriculum Switcher Tabs + Pause control */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1">
            {slides.map((s, idx) => {
              const isActive = idx === activeSlide;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-pressed={isActive}
                  className={`flex items-center gap-1.5 min-h-[48px] px-4 py-2 rounded-full text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-sm ring-2 ring-indigo-300/60'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-2 border-slate-300 shadow-2xs'
                  }`}
                >
                  <span>{s.tabIcon}</span>
                  <span>{s.tabLabel}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            aria-label={isPaused ? 'Tiếp tục tự động chuyển slide' : 'Tạm dừng tự động chuyển slide'}
            title={isPaused ? 'Tiếp tục tự động chuyển slide' : 'Tạm dừng tự động chuyển slide'}
            aria-pressed={isPaused}
            className="min-h-[48px] px-3.5 rounded-full bg-white border-2 border-slate-300 text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer transition-colors shadow-xs"
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            <span>{isPaused ? 'Tiếp tục' : 'Tạm dừng'}</span>
          </button>
        </div>

        {/* Slide Card */}
        <div
          role="group"
          aria-roledescription="slide"
          aria-label={`Slide ${activeSlide + 1} / ${slides.length}: ${curSlide.tabLabel}`}
          className={`bg-gradient-to-r ${curSlide.bgGradient} rounded-3xl p-5 sm:p-7 md:p-10 flex flex-col md:flex-row items-center gap-6 shadow-xl relative overflow-hidden text-white`}
        >
          <div className="flex-1 text-center md:text-left z-10 w-full">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md font-black text-[11px] sm:text-xs px-3.5 py-1 rounded-full tracking-wide shadow-xs border border-white/25">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                {curSlide.badge}
              </span>
              <span className="inline-flex items-center gap-1 bg-amber-400 text-slate-900 font-extrabold text-[10px] sm:text-[11px] px-2.5 py-0.5 rounded-full shadow-xs uppercase tracking-wider">
                {curSlide.subBadge}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black tracking-tight leading-tight mb-3">
              {curSlide.title}
            </h1>

            <p className="text-white/95 text-xs sm:text-sm max-w-xl mb-4 font-medium leading-relaxed">
              {curSlide.description}
            </p>

            <ul className="space-y-1.5 mb-6 text-left max-w-lg mx-auto md:mx-0">
              {curSlide.highlights.map((point, pIdx) => (
                <li key={pIdx} className="flex items-start gap-2 text-xs text-white/90">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span className="font-semibold leading-snug">{point}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row items-center gap-3 justify-center md:justify-start">
              <button
                type="button"
                onClick={curSlide.ctaAction}
                className="w-full sm:w-auto px-8 py-3.5 min-h-[52px] bg-white text-slate-900 hover:bg-slate-50 font-black text-sm rounded-2xl shadow-lg hover:shadow-xl transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{curSlide.ctaLabel}</span>
                <ArrowRight className="w-4 h-4 text-indigo-600" />
              </button>
              <span className="text-[11px] font-bold text-white/80 hidden sm:inline">
                Học miễn phí trong giai đoạn học thử
              </span>
            </div>
          </div>

          <div className="w-40 sm:w-56 h-36 sm:h-52 md:h-60 shrink-0 relative flex items-center justify-center select-none">
            <div className="text-6xl sm:text-7xl md:text-8xl filter drop-shadow-2xl">
              {curSlide.heroEmoji}
            </div>
            <div className="absolute top-2 right-1 sm:right-2 bg-white/20 backdrop-blur-md text-white rounded-full px-3 py-1.5 text-xs font-black shadow-lg border border-white/30 motion-safe:animate-bounce">
              {curSlide.floatingBadge2}
            </div>
            <div className="absolute bottom-2 left-1 sm:left-2 bg-white/20 backdrop-blur-md text-white rounded-xl px-3 py-1 text-xs font-extrabold border border-white/20 transform -rotate-3 shadow-md">
              {curSlide.floatingBadge1}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrev}
            title="Slide trước"
            className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md border-2 border-white/40 transition-colors cursor-pointer shadow-md"
            aria-label="Slide trước"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            title="Slide kế tiếp"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md border-2 border-white/40 transition-colors cursor-pointer shadow-md"
            aria-label="Slide kế tiếp"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center z-20">
            {slides.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                onClick={() => setActiveSlide(dotIdx)}
                title={`Chuyển đến slide ${dotIdx + 1}`}
                className="min-w-[48px] min-h-[48px] flex items-center justify-center cursor-pointer"
                aria-label={`Chuyển đến slide ${dotIdx + 1}`}
                aria-current={dotIdx === activeSlide ? 'true' : undefined}
              >
                <span
                  className={`block transition-all rounded-full border-2 border-white/70 ${
                    dotIdx === activeSlide
                      ? 'w-7 h-3 bg-white shadow-xs'
                      : 'w-3 h-3 bg-white/45 hover:bg-white/80'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="absolute bottom-2.5 right-4 hidden md:block text-[10px] font-mono font-bold tracking-widest text-white/70">
            {String(activeSlide + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </div>
        </div>
      </section>

      {/* Categories Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg md:text-xl text-slate-800 font-black flex items-center gap-2">
            <span aria-hidden="true">🏛️</span>
            <span>DANH MỤC HỌC TẬP</span>
          </h2>
        </div>

        <div
          className={`grid grid-cols-2 sm:grid-cols-3 ${
            isInitialLoading || categoryCards.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-4`}
          aria-busy={isInitialLoading}
        >
          {isInitialLoading
            ? Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={`cat-skeleton-${idx}`}
                  className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col items-center min-h-[148px] animate-pulse"
                >
                  <div className="w-12 h-12 rounded-xl bg-slate-200 mb-3" />
                  <div className="h-3.5 w-20 bg-slate-200 rounded-md" />
                  <div className="h-3 w-16 bg-slate-100 rounded-md mt-2" />
                </div>
              ))
            : categoryCards.map((cat) => (
                <button
                  type="button"
                  key={cat.key}
                  onClick={cat.onClick}
                  className="bg-white hover:bg-slate-50 rounded-2xl p-4 border border-slate-200/80 hover:border-indigo-300 shadow-xs hover:shadow-md cursor-pointer transition-all flex flex-col items-center text-center group min-h-[48px]"
                >
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-tr ${cat.color} text-white flex items-center justify-center mb-3 shadow-xs group-hover:scale-105 transition-transform text-2xl`}>
                    <span aria-hidden="true">{cat.icon}</span>
                  </div>
                  <span className="text-xs text-slate-800 font-extrabold block group-hover:text-indigo-600 transition-colors uppercase tracking-wide leading-tight">
                    {cat.label}
                  </span>
                  <span className="text-[10px] text-slate-500 font-semibold block mt-0.5 leading-tight">
                    {cat.sublabel}
                  </span>
                  <span className="text-[10px] font-mono text-slate-600 font-bold block mt-1 leading-snug">
                    {cat.count}
                  </span>
                </button>
              ))}
        </div>
      </div>

      {/* Featured Games & Quick Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          <div className="flex justify-between items-center mb-4 gap-2">
            <h2 className="text-lg md:text-xl text-slate-800 font-black flex items-center gap-2">
              <span aria-hidden="true">⭐</span>
              <span>TRÒ CHƠI NỔI BẬT</span>
            </h2>
            <button
              type="button"
              onClick={onExplore}
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 hover:underline flex items-center gap-1 cursor-pointer min-h-[48px] px-2"
            >
              {isInitialLoading ? (
                <span className="h-4 w-24 rounded-md bg-slate-200 animate-pulse block" aria-label="Đang tải số trò chơi" />
              ) : (
                <span>{totalGames > 0 ? `Xem tất cả (${totalGames})` : 'Xem tất cả'}</span>
              )}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {isInitialLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-busy="true">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`featured-skeleton-${idx}`}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex gap-4 animate-pulse"
                >
                  <div className="w-16 h-16 shrink-0 rounded-xl bg-slate-200" />
                  <div className="flex-1 space-y-2">
                    <div className="h-2.5 w-16 bg-slate-200 rounded-md" />
                    <div className="h-4 w-3/4 bg-slate-200 rounded-md" />
                    <div className="h-3 w-full bg-slate-100 rounded-md" />
                    <div className="h-3 w-2/3 bg-slate-100 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          ) : games.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-600 font-medium">
              Chưa tải được danh sách trò chơi. Bé hãy thử tải lại trang hoặc ghé lại sau nhé!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {games.slice(0, 4).map((game) => {
                const levels = levelCountOf(game);
                const gradeLabel = formatGradeRange(game.grade_from, game.grade_to);
                const meta = getSubjectMeta(game.category);

                return (
                  <button
                    type="button"
                    key={game.id}
                    onClick={() => onSelectGame(game)}
                    className="bg-white rounded-2xl border border-slate-200/80 hover:border-indigo-300 p-4 shadow-xs hover:shadow-md cursor-pointer transition-all flex gap-4 text-left w-full"
                  >
                    <div className="w-16 h-16 shrink-0 rounded-xl bg-gradient-to-tr from-slate-50 to-indigo-50/30 flex items-center justify-center text-3xl border border-slate-100 shadow-2xs">
                      {game.thumbnail || '🎮'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${meta.badge} mb-1`}>
                        <span aria-hidden="true">{meta.icon}</span>
                        <span>{meta.label}</span>
                      </span>
                      <h3 className="text-sm text-slate-800 font-black line-clamp-2 leading-snug">{game.title}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1 mb-2 leading-relaxed">
                        {game.description}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-[10px] font-bold text-slate-600">
                          {gradeLabel} · {levels} màn
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${
                            storeEnabled && game.price > 0
                              ? 'text-amber-700 bg-amber-50 border-amber-200'
                              : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          }`}
                        >
                          {storeEnabled && game.price > 0
                            ? `${game.price.toLocaleString('vi-VN')} Sao IQ`
                            : 'Miễn phí'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Leaderboard Preview */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs text-left">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100 mb-3">
            <h2 className="text-sm text-slate-800 font-extrabold flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>BẢNG VÀNG</span>
            </h2>
            <button
              type="button"
              onClick={onViewLeaderboard}
              className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer min-h-[48px] px-2"
            >
              Xem tất cả
            </button>
          </div>

          {leaderboard.length > 0 ? (
            <div className="flex flex-col gap-2">
              {leaderboard.slice(0, 5).map((item, idx) => (
                <div
                  key={item.userId || item.id || idx}
                  className="flex items-center justify-between p-2 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 font-mono text-xs font-black rounded-full flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-slate-900 shadow-2xs'
                          : idx === 1
                          ? 'bg-slate-300 text-slate-800'
                          : idx === 2
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-500 bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="truncate">
                      <span className="text-xs text-slate-800 font-bold block truncate">
                        {item.name || item.username}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono block">
                        Cấp {item.level || 1} · {item.streak || 0} ngày liên tiếp
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-black text-rose-500 shrink-0">
                    {(item.score || 0).toLocaleString('vi-VN')} XP
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 px-2 text-slate-500 text-xs font-medium leading-relaxed">
              Chưa có bạn nhỏ nào bật hiển thị. Phụ huynh có thể bật bảng vàng bằng biệt danh trong Hồ sơ cho bé.
            </div>
          )}
          <p className="mt-3 pt-3 border-t border-slate-100 text-[10px] text-slate-500 leading-relaxed">
            Bảng vàng chỉ hiển thị biệt danh khi phụ huynh đồng ý. Phụ huynh có thể tắt hiển thị bất cứ lúc nào.
          </p>
        </div>
      </div>

      <div className="mt-6">
        <AffiliatePlacement placement="iqkids:parent-article-end" page="/" />
      </div>
    </div>
  );
};

export default LandingPage;
