import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { AuthProvider } from './context/AuthContext';
import { SoundProvider } from './context/SoundContext';
import { AppShell } from './layouts/AppShell';
import {
  HomeRoute,
  MarketplaceRoute,
  ScratchRoute,
  LeaderboardRoute,
  WalletRoute,
  ProfileRoute,
  StudioRoute,
} from './pages/routePages';
import { paths } from './routes/paths';
import './index.css';

const AdminCmsPage = lazy(() => import('./pages/admin-cms/AdminCmsPage'));
const PlayGameRoute = lazy(() => import('./pages/PlayGameRoute'));

const GlobalPageLoading = () => (
  <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 select-none">
    <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Đang nạp màn chơi... 🎮</p>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <AuthProvider>
          <SoundProvider>
          <Suspense fallback={<GlobalPageLoading />}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomeRoute />} />
                <Route path="cho-game" element={<MarketplaceRoute />} />
                <Route path="scratch" element={<ScratchRoute />} />
                <Route path="bang-vang" element={<LeaderboardRoute />} />
                <Route path="vi-xu" element={<WalletRoute />} />
                <Route path="ho-so" element={<ProfileRoute />} />
                <Route path="studio" element={<StudioRoute />} />
                <Route path="choi/:gameId" element={<PlayGameRoute />} />

                <Route path="admin" element={<AdminCmsPage />} />
                <Route path="admin/nguoi-dung" element={<AdminCmsPage />} />
                <Route path="admin/kho-game" element={<AdminCmsPage />} />
                <Route path="admin/thiet-ke-man" element={<AdminCmsPage />} />
                <Route path="admin/scratch" element={<AdminCmsPage />} />
                <Route path="admin/the-loai" element={<AdminCmsPage />} />

                {/* Legacy one-page aliases */}
                <Route path="marketplace" element={<Navigate to={paths.marketplace} replace />} />
                <Route path="leaderboard" element={<Navigate to={paths.leaderboard} replace />} />
                <Route path="wallet" element={<Navigate to={paths.wallet} replace />} />
                <Route path="profile" element={<Navigate to={paths.profile} replace />} />
                <Route path="*" element={<Navigate to={paths.home} replace />} />
              </Route>
            </Routes>
          </Suspense>
        </SoundProvider>
      </AuthProvider>
    </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
