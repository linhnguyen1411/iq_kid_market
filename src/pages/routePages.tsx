import React, { lazy, Suspense } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

const LandingPage = lazy(() => import('./LandingPage'));
const MarketplacePage = lazy(() => import('./MarketplacePage'));
const ScratchPage = lazy(() => import('./ScratchPage'));
const LeaderboardPage = lazy(() => import('./LeaderboardPage'));
const ProfilePage = lazy(() => import('./ProfilePage'));
const WalletPage = lazy(() => import('./WalletPage'));
const AdminPage = lazy(() => import('./AdminPage'));

const RouteLoading = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 select-none">
    <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Đang nạp màn chơi...</p>
  </div>
);
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../layouts/AppShell';
import { paths } from '../routes/paths';

export function HomeRoute() {
  const { games, gamesLoading, scratchSummary, leaderboard, setSelectedCategory, startPlay } = useAppData();
  const navigate = useNavigate();
  return (
    <Suspense fallback={<RouteLoading />}>
      <LandingPage
        games={games}
        gamesLoading={gamesLoading}
        scratchSummary={scratchSummary}
        leaderboard={leaderboard}
        onExplore={() => navigate(paths.marketplace)}
        onSelectCategory={(cat) => {
          setSelectedCategory(cat);
          navigate(cat && cat !== 'all' ? `${paths.marketplace}?mon=${encodeURIComponent(cat)}` : paths.marketplace);
        }}
        onSelectGame={(game) => startPlay(game, 1)}
        onViewLeaderboard={() => navigate(paths.leaderboard)}
      />
    </Suspense>
  );
}

export function MarketplaceRoute() {
  const {
    games,
    gamesLoading,
    gameCategories,
    selectedCategory,
    setSelectedCategory,
    startPlay,
    goWallet,
    refreshGames,
  } = useAppData();

  // Đồng bộ lại list publish mỗi lần vào chợ (sau duyệt CMS / import)
  React.useEffect(() => {
    void refreshGames();
  }, [refreshGames]);

  return (
    <Suspense fallback={<RouteLoading />}>
      <MarketplacePage
        games={games}
        loading={gamesLoading}
        gameCategories={gameCategories}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        onPlayGame={startPlay}
        onNavigateToWallet={goWallet}
      />
    </Suspense>
  );
}

export function ScratchRoute() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ScratchPage />
    </Suspense>
  );
}

export function LeaderboardRoute() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <LeaderboardPage />
    </Suspense>
  );
}

export function WalletRoute() {
  const { user, authToken, loadingSession } = useAuth();
  if (loadingSession) {
    return <RouteLoading />;
  }
  if (!authToken || !user || !['student', 'parent'].includes(user.role)) {
    return <Navigate to={paths.home} replace />;
  }
  return (
    <Suspense fallback={<RouteLoading />}>
      <WalletPage />
    </Suspense>
  );
}

export function ProfileRoute() {
  const { games, startPlay, goWallet } = useAppData();
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProfilePage
        games={games}
        onPlayGame={startPlay}
        onNavigateToWallet={goWallet}
      />
    </Suspense>
  );
}

export function StudioRoute() {
  const { user, authToken, loadingSession } = useAuth();
  const { games, refreshGames } = useAppData();
  if (loadingSession) {
    return <RouteLoading />;
  }
  const allowed = Boolean(authToken && user && ['admin', 'teacher', 'creator'].includes(user.role));
  if (!allowed) return <Navigate to={paths.home} replace />;
  return (
    <Suspense fallback={<RouteLoading />}>
      <AdminPage games={games} onRefreshGames={refreshGames} />
    </Suspense>
  );
}

export function TeacherRoute({ children }: { children: React.ReactNode }) {
  const { user, authToken, loadingSession } = useAuth();
  if (loadingSession) {
    return <RouteLoading />;
  }
  if (!authToken || user?.role !== 'teacher') {
    return <Navigate to={paths.home} replace />;
  }
  return <>{children}</>;
}

