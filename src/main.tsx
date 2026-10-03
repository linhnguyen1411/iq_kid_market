import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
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
const TeacherDashboardPage = lazy(() => import('./pages/teacher/TeacherDashboardPage'));
const ClassroomDetailPage = lazy(() => import('./pages/teacher/ClassroomDetailPage'));
const ActivityDetailPage = lazy(() => import('./pages/teacher/ActivityDetailPage'));
const JoinClassPage = lazy(() => import('./pages/join/JoinClassPage'));
const JoinActivityPage = lazy(() => import('./pages/join/JoinActivityPage'));
const JoinCodeInputPage = lazy(() => import('./pages/join/JoinCodeInputPage'));
const LiveTeacherRoomPage = lazy(() => import('./pages/teacher/LiveTeacherRoomPage'));
const LiveStudentRoomPage = lazy(() => import('./pages/live/LiveStudentRoomPage'));


const JoinCodeResolver = () => {
  const { code } = useParams<{ code: string }>();
  const cleanCode = (code || '').trim().toUpperCase();
  if (cleanCode.startsWith('ACT')) {
    return <Navigate to={paths.joinActivity(cleanCode)} replace />;
  }
  return <Navigate to={paths.joinClass(cleanCode)} replace />;
};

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
                <Route path="game/:gameId" element={<PlayGameRoute />} />

                {/* Teacher & Classroom routes */}
                <Route path="teacher" element={<TeacherDashboardPage />} />
                <Route path="teacher/classes/:id" element={<ClassroomDetailPage />} />
                <Route path="teacher/classroom/:id" element={<ClassroomDetailPage />} />
                <Route path="teacher/activities/:id" element={<ActivityDetailPage />} />
                <Route path="teacher/activity/:id" element={<ActivityDetailPage />} />
                <Route path="teacher/live/:sessionId" element={<LiveTeacherRoomPage />} />
                <Route path="live/:sessionId" element={<LiveStudentRoomPage />} />

                {/* Student Fast Join routes */}

                <Route path="join" element={<JoinCodeInputPage />} />
                <Route path="join/:code" element={<JoinCodeResolver />} />
                <Route path="join/class/:code" element={<JoinClassPage />} />
                <Route path="join/activity/:code" element={<JoinActivityPage />} />

                <Route path="admin" element={<AdminCmsPage />} />
                <Route path="admin/nguoi-dung" element={<AdminCmsPage />} />
                <Route path="admin/kho-game" element={<AdminCmsPage />} />
                <Route path="admin/thiet-ke-man" element={<AdminCmsPage />} />
                <Route path="admin/scratch" element={<AdminCmsPage />} />
                <Route path="admin/the-loai" element={<AdminCmsPage />} />

                {/* Legacy aliases */}
                <Route path="my" element={<Navigate to={paths.profile} replace />} />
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
