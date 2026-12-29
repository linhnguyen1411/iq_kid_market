import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import Header from '../layouts/Header';
import NavigationTabs from '../layouts/NavigationTabs';
import MobileBottomNav from '../layouts/MobileBottomNav';
import Footer from '../layouts/Footer';
import { AuthModal } from '../components/AuthModal';
import { PurchaseModal } from '../components/PurchaseModal';
import { useAuth } from '../context/AuthContext';
import { Game, LeaderboardItem, GameCategory } from '../types';
import { api } from '../services/api';
import { trackPageView } from '../services/analytics';
import { paths } from '../routes/paths';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

interface ScratchSummary {
  tracks: number;
  lessons: number;
}

interface AppDataContextValue {
  games: Game[];
  gamesLoading: boolean;
  gameCategories: GameCategory[];
  scratchSummary: ScratchSummary | null;
  leaderboard: LeaderboardItem[];
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  refreshGames: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  startPlay: (game: Game, levelNum?: number) => void;
  goWallet: () => void;
  unlockGame: Game | null;
  setUnlockGame: (game: Game | null) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppShell');
  return ctx;
}

export function AppShell() {
  const { isAuthModalOpen, authModalMode, closeAuthModal, login, user, paymentsEnabled, storeEnabled } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');
  useDocumentTitle();

  useEffect(() => {
    if (isAdminRoute) return;
    trackPageView(location.pathname, location.pathname);
  }, [location.pathname, isAdminRoute]);

  const [games, setGames] = useState<Game[]>([]);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [gameCategories, setGameCategories] = useState<GameCategory[]>([]);
  const [scratchSummary, setScratchSummary] = useState<ScratchSummary | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [unlockGame, setUnlockGame] = useState<Game | null>(null);
  const [hideChrome, setHideChrome] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const refreshCategories = useCallback(async () => {
    try {
      const data = await api.categories.list();
      setGameCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn('Lỗi khi tải thể loại game:', err);
    }
  }, []);

  const refreshGames = useCallback(async () => {
    // Tải trò chơi và bảng vàng độc lập: lỗi bảng vàng không được làm mất danh sách trò chơi
    const [gamesRes, lbRes] = await Promise.allSettled([
      api.games.getGames(),
      api.scores.getLeaderboard(),
    ]);
    if (gamesRes.status === 'fulfilled') {
      setGames(gamesRes.value || []);
    } else {
      console.warn('Lỗi khi tải danh sách trò chơi:', gamesRes.reason);
    }
    if (lbRes.status === 'fulfilled') {
      setLeaderboard(lbRes.value || []);
    } else {
      console.warn('Lỗi khi tải bảng vàng:', lbRes.reason);
    }
    setGamesLoading(false);
  }, []);

  useEffect(() => {
    refreshGames();
    refreshCategories();
  }, [refreshGames, refreshCategories]);

  useEffect(() => {
    let cancelled = false;
    api.scratch
      .getCourses()
      .then((courses) => {
        if (cancelled) return;
        const visible = (Array.isArray(courses) ? courses : []).filter((c) => {
          const lessons = c.lessons || [];
          return (
            lessons.length > 0 &&
            lessons.some((l) => (l.engine_type || 'algorithm_maze') !== 'scratch_studio')
          );
        });
        if (visible.length > 0) {
          setScratchSummary({
            tracks: visible.length,
            lessons: visible.reduce((sum, c) => sum + (c.lessons?.length || 0), 0),
          });
        }
      })
      .catch(() => {
        // Số liệu Scratch trên trang chủ chỉ là thông tin bổ trợ
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const startPlay = useCallback(
    (game: Game, levelNum = 1) => {
      if (game.category === 'scratch' || game.id === 'g_scratch_studio') {
        navigate(paths.scratch);
        return;
      }
      navigate(paths.play(game.id, levelNum));
    },
    [navigate],
  );

  const goWallet = useCallback(() => {
    if (storeEnabled && (user?.role === 'student' || user?.role === 'parent')) navigate(paths.wallet);
  }, [navigate, storeEnabled, user?.role]);

  const value = useMemo(
    () => ({
      games,
      gamesLoading,
      gameCategories,
      scratchSummary,
      leaderboard,
      selectedCategory,
      setSelectedCategory,
      refreshGames,
      refreshCategories,
      startPlay,
      goWallet,
      unlockGame,
      setUnlockGame,
    }),
    [
      games,
      gamesLoading,
      gameCategories,
      scratchSummary,
      leaderboard,
      selectedCategory,
      refreshGames,
      refreshCategories,
      startPlay,
      goWallet,
      unlockGame,
    ],
  );

  const outletContext = useMemo(() => ({ setHideChrome }), []);

  return (
    <AppDataContext.Provider value={value}>
      <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 antialiased selection:bg-indigo-500 selection:text-white">
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="bg-amber-500 text-white text-center py-1.5 px-4 text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-50 shadow-sm transition-all"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>Mất kết nối Internet. Một số tính năng trực tuyến có thể bị gián đoạn.</span>
          </div>
        )}
        {!hideChrome && <Header />}
        {!hideChrome && !isAdminRoute && <NavigationTabs />}

        <main className={isAdminRoute ? "flex-1 w-full mx-auto p-0" : "flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8 pb-24 sm:pb-24 md:pb-8"}>
          <Outlet context={outletContext} />
        </main>

        {!hideChrome && !isAdminRoute && <MobileBottomNav />}
        {!hideChrome && !isAdminRoute && <Footer />}

        {isAuthModalOpen && (
          <AuthModal
            isOpen={isAuthModalOpen}
            initialMode={authModalMode}
            onClose={closeAuthModal}
            onAuthSuccess={(payload) => {
              login(payload.access_token, payload.user as any);
            }}
          />
        )}

        {storeEnabled && unlockGame && (
          <PurchaseModal
            game={unlockGame}
            onClose={() => setUnlockGame(null)}
            onSuccess={() => setUnlockGame(null)}
            onNavigateToWallet={() => {
              setUnlockGame(null);
              goWallet();
            }}
          />
        )}
      </div>
    </AppDataContext.Provider>
  );
}
