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
  TeacherRoute,
} from './pages/routePages';
import { paths } from './routes/paths';
import { registerSW } from 'virtual:pwa-register';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

const AdminCmsPage = lazy(() => import('./pages/admin-cms/AdminCmsPage'));
const PlayGameRoute = lazy(() => import('./pages/PlayGameRoute'));
const TeacherDashboardPage = lazy(() => import('./pages/teacher/TeacherDashboardPage'));
const ClassroomDetailPage = lazy(() => import('./pages/teacher/ClassroomDetailPage'));
const ActivityDetailPage = lazy(() => import('./pages/teacher/ActivityDetailPage'));
const ExamManagerPage = lazy(() => import('./pages/teacher/ExamManagerPage'));
const ExamTakePage = lazy(() => import('./pages/exam/ExamTakePage'));
const JoinClassPage = lazy(() => import('./pages/join/JoinClassPage'));
const JoinActivityPage = lazy(() => import('./pages/join/JoinActivityPage'));
const JoinCodeInputPage = lazy(() => import('./pages/join/JoinCodeInputPage'));
const LiveTeacherRoomPage = lazy(() => import('./pages/teacher/LiveTeacherRoomPage'));
const LiveStudentRoomPage = lazy(() => import('./pages/live/LiveStudentRoomPage'));
const StudentClassesPage = lazy(() => import('./pages/student/StudentClassesPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));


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

                {/* Teacher & Classroom routes - Strictly protected for teacher role */}
                <Route path="teacher" element={<TeacherRoute><TeacherDashboardPage /></TeacherRoute>} />
                <Route path="teacher/classes/:id" element={<TeacherRoute><ClassroomDetailPage /></TeacherRoute>} />
                <Route path="teacher/classroom/:id" element={<TeacherRoute><ClassroomDetailPage /></TeacherRoute>} />
                <Route path="teacher/activities/:id" element={<TeacherRoute><ActivityDetailPage /></TeacherRoute>} />
                <Route path="teacher/activity/:id" element={<TeacherRoute><ActivityDetailPage /></TeacherRoute>} />
                <Route path="teacher/live/:sessionId" element={<TeacherRoute><LiveTeacherRoomPage /></TeacherRoute>} />
                <Route path="teacher/de-on-thi" element={<TeacherRoute><ExamManagerPage /></TeacherRoute>} />
                <Route path="live/:sessionId" element={<LiveStudentRoomPage />} />

                {/* Exam review (Ôn thi) */}
                <Route path="on-thi/:activityId" element={<ExamTakePage />} />

                {/* Student Classroom & Homework Hub */}
                <Route path="lop-hoc" element={<StudentClassesPage />} />
                <Route path="student/classes" element={<StudentClassesPage />} />
                <Route path="classes" element={<StudentClassesPage />} />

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
                <Route path="admin/nap-vi" element={<AdminCmsPage />} />
                <Route path="admin/on-thi" element={<AdminCmsPage />} />

                {/* Legal pages */}
                <Route path="dieu-khoan" element={<LegalPage kind="terms" />} />
                <Route path="quyen-rieng-tu" element={<LegalPage kind="privacy" />} />
                <Route path="chinh-sach-hoan-tien" element={<LegalPage kind="refund" />} />

                {/* Legacy aliases */}
                <Route path="my" element={<Navigate to={paths.profile} replace />} />
                <Route path="marketplace" element={<Navigate to={paths.marketplace} replace />} />
                <Route path="leaderboard" element={<Navigate to={paths.leaderboard} replace />} />
                <Route path="wallet" element={<Navigate to={paths.wallet} replace />} />
                <Route path="profile" element={<Navigate to={paths.profile} replace />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </SoundProvider>
      </AuthProvider>
    </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
