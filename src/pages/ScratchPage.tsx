import React, { useState, useEffect, useRef } from 'react';
import { 
  Code, Lock, CheckCircle2, Play, 
  Sparkles, Coins, ArrowLeft, Trophy,
  Compass, Bot, Layers, BookOpen, Rocket, Check, Flame,
  Folder, Plus, Trash2, Copy, Download, Upload, Clock, FileCode2,
  X, AlertCircle, ShoppingCart, Loader2
} from 'lucide-react';
import { ScratchCourse, ScratchLesson, ScratchProjectSummary } from '../types';
import { Mascot, PixelIcon, PixelBackground } from '@ngochoinct/ui-builder/react';
import UnifiedExerciseRenderer from '../components/exercise-engine/UnifiedExerciseRenderer';
import ScratchStudioEngine from '../components/scratch-studio/ScratchStudioEngine';
import ScratchAnalyticsWidget from '../components/scratch-studio/ScratchAnalyticsWidget';
import { PlayModeShell, PlayFullscreenButton } from '../components/play/PlayModeShell';
import MazeLevelCreatorModal from '../components/game-engines/MazeLevelCreatorModal';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SeoHead } from '../components/common/SeoHead';

export const ScratchPage: React.FC = () => {
  const { user, wallet, updateUserStats, updateUserWallet, openAuthModal } = useAuth();

  // Active Pedagogical Track: 'algorithm_maze' (Lớp 1-3) | 'scratch_studio' (Lớp 3-9)
  const [activeTrack, setActiveTrack] = useState<'algorithm_maze' | 'scratch_studio'>('algorithm_maze');
  const [isFreeStudioOpen, setIsFreeStudioOpen] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [initialProjectData, setInitialProjectData] = useState<any>(null);
  const [isUploadingSb3, setIsUploadingSb3] = useState(false);
  const [isCreatorModalOpen, setIsCreatorModalOpen] = useState(false);

  // Quản lý mua khóa học Scratch
  const [purchasingCourse, setPurchasingCourse] = useState<ScratchCourse | null>(null);
  const [purchasingLoading, setPurchasingLoading] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // Quản lý dự án của bé (Phase 6)
  const [userProjects, setUserProjects] = useState<ScratchProjectSummary[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);

  // BUG-05: Mẹo xoay ngang điện thoại khi ở màn hình dọc <= 767px
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.matchMedia('(max-width: 767px) and (orientation: portrait)').matches;
    } catch {
      return false;
    }
  });
  const [isDismissed, setIsDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('iqkids_hide_scratch_portrait_hint') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px) and (orientation: portrait)');
    const handler = (e: MediaQueryListEvent) => {
      setIsPortraitMobile(e.matches);
    };
    if (mq.addEventListener) {
      mq.addEventListener('change', handler);
    } else {
      (mq as any).addListener(handler);
    }
    return () => {
      if (mq.removeEventListener) {
        mq.removeEventListener('change', handler);
      } else {
        (mq as any).removeListener(handler);
      }
    };
  }, []);

  const handleDismissHint = () => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem('iqkids_hide_scratch_portrait_hint', 'true');
    } catch {}
  };

  const showPortraitBanner = isPortraitMobile && !isDismissed;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('resize'));
    }
  }, [showPortraitBanner]);

  const portraitBannerNode = showPortraitBanner ? (
    <div
      role="status"
      aria-live="polite"
      className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-3.5 py-2.5 text-xs font-bold shadow-md flex items-center justify-between gap-2 z-40 rounded-2xl mb-3 shrink-0 select-none animate-in fade-in"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-base shrink-0">📱🔄</span>
        <span className="truncate">
          Mẹo: xoay ngang điện thoại để ghép khối Scratch dễ hơn nhé!
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismissHint}
        className="min-w-[44px] min-h-[44px] -my-1 px-2.5 flex items-center justify-center bg-white/20 hover:bg-white/30 active:bg-white/40 rounded-xl text-[11px] font-black tracking-wide shrink-0 transition-colors cursor-pointer"
        aria-label="Ẩn thông báo xoay ngang"
      >
        Ẩn
      </button>
    </div>
  ) : null;

  const [courses, setCourses] = useState<ScratchCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<ScratchCourse | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<ScratchLesson | null>(null);
  const [lessonFeedback, setLessonFeedback] = useState<{
    success: boolean;
    message: string;
    xpAwarded?: number;
    coinAwarded?: number;
    hint?: string;
  } | null>(null);

  const fetchCourses = async () => {
    setLoading(true);
    try {
      const data = await api.scratch.getCourses(user?.id);
      setCourses(data);
      if (data.length > 0 && !selectedCourse) {
        setSelectedCourse(data[0]);
      }
    } catch (err) {
      console.warn('Lỗi khi tải danh sách khóa học từ backend:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchUserProjects = async () => {
    if (!user) return;
    setLoadingProjects(true);
    try {
      const projs = await api.scratch.getProjects();
      setUserProjects(projs);
    } catch (err) {
      console.error('Lỗi khi tải danh sách dự án:', err);
    } finally {
      setLoadingProjects(false);
    }
  };

  useEffect(() => {
    fetchCourses();
    fetchUserProjects();
  }, [user?.id]);

  const handleCreateNewProject = () => {
    setCurrentProjectId(null);
    setInitialProjectData(null);
    setIsFreeStudioOpen(true);
  };

  const handleOpenProject = (projectId: string) => {
    setCurrentProjectId(projectId);
    setInitialProjectData(null);
    setIsFreeStudioOpen(true);
  };

  const handleDuplicateProject = async (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    try {
      await api.scratch.duplicateProject(projectId);
      await fetchUserProjects();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi nhân bản dự án!');
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, projectId: string, title: string) => {
    e.stopPropagation();
    if (!window.confirm(`Bé có chắc chắn muốn xóa dự án "${title}" không?`)) return;
    try {
      await api.scratch.deleteProject(projectId);
      await fetchUserProjects();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa dự án!');
    }
  };

  const handleQuickExportSb3 = async (e: React.MouseEvent, projectId: string, title: string) => {
    e.stopPropagation();
    try {
      const blob = await api.scratch.exportSb3({ title, project_data: {} }, projectId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = title.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF]/g, '_') || 'du_an_scratch';
      a.download = `${safeTitle}.sb3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi tải xuống file .sb3!');
    }
  };

  const handleUploadSb3File = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.sb3')) {
      alert('Vui lòng chọn tệp tin Scratch 3 có định dạng .sb3!');
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingSb3(true);
    try {
      const res = await api.scratch.importSb3(file, true);
      if (res.project) {
        setInitialProjectData(res.project);
        setCurrentProjectId(res.saved_project_id || null);
        setIsFreeStudioOpen(true);
        if (res.saved_project_id) {
          fetchUserProjects();
        }
      } else {
        alert('Không thể đọc dữ liệu dự án từ file .sb3 này!');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi khi đọc file .sb3!');
    } finally {
      setIsUploadingSb3(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleConfirmPurchaseCourse = async () => {
    if (!purchasingCourse) return;
    if (!user) {
      openAuthModal('login');
      return;
    }

    const price = purchasingCourse.price || 0;
    const userBalance = Number(wallet?.balance || 0);
    if (userBalance < price) {
      setPurchaseError(`Số dư ví (${userBalance.toLocaleString()} Sao IQ) không đủ để mua khóa học này (${price.toLocaleString()} Sao IQ). Bé hãy nhờ phụ huynh nạp thêm Sao IQ nhé!`);
      return;
    }

    setPurchasingLoading(true);
    setPurchaseError(null);
    try {
      const res = await api.scratch.purchaseCourse(purchasingCourse.id);
      if (res.success) {
        playSynthSound('victory');
        const nextBal = Number(res.balance ?? res.newBalance);
        if (Number.isFinite(nextBal)) {
          updateUserWallet(nextBal);
        }
        await fetchCourses();
        setPurchasingCourse(null);
      }
    } catch (err: any) {
      playSynthSound('incorrect');
      setPurchaseError(err.message || 'Lỗi khi thanh toán khóa học!');
    } finally {
      setPurchasingLoading(false);
    }
  };

  const handleSelectLesson = async (course: ScratchCourse, lesson: ScratchLesson) => {
    if (lesson.isLocked) {
      if (lesson.lockReason === 'need_purchase') {
        setPurchasingCourse(course);
      } else if (lesson.lockReason === 'need_previous') {
        alert(`Bé hãy hoàn thành Bài ${lesson.lesson_num - 1} trước để mở khóa bài học này nhé! 🐒🚀`);
      }
      return;
    }
    setSelectedCourse(course);
    try {
      const detail = await api.scratch.getLessonDetail(course.id, lesson.lesson_num, user?.id);
      setSelectedLesson(detail);
      setLessonFeedback(null);
    } catch (err) {
      console.error('Lỗi khi tải chi tiết bài học:', err);
      setSelectedLesson(lesson);
    }
  };

  const handleLessonSubmit = async (submittedBlocks: any) => {
    if (!selectedCourse || !selectedLesson) return;

    try {
      let res: any = null;
      if (user) {
        res = await api.scratch.submitLesson({
          userId: user.id,
          courseId: selectedCourse.id,
          lessonNum: selectedLesson.lesson_num,
          submittedSequence: submittedBlocks,
        });
      } else {
        // Chế độ khách/chưa đăng nhập: thưởng mặc định và cho phép chuyển màn
        res = {
          success: true,
          message: 'Chúc mừng bé đã vượt qua màn chơi xuất sắc!',
          xpAwarded: selectedLesson.xp_reward || 100,
          coinAwarded: 10,
          nextLessonNum: selectedLesson.lesson_num + 1,
        };
      }

      setLessonFeedback({
        success: res.success,
        message: res.message,
        xpAwarded: res.xpAwarded,
        coinAwarded: res.coinAwarded,
        hint: res.hint,
      });

      if (res.success) {
        if (user) {
          updateUserStats(res.xpAwarded, res.newLevel);
          if (res.coinAwarded && res.coinAwarded > 0 && wallet) {
            updateUserWallet((wallet.balance || 0) + res.coinAwarded);
          }
        }

        // Tải danh sách khóa học mới nhất để lấy bài học tiếp theo đã mở khóa
        let latestCourses = courses;
        try {
          latestCourses = await api.scratch.getCourses(user?.id);
          setCourses(latestCourses);
        } catch (e) {
          console.warn('Lỗi refresh courses:', e);
        }

        const activeCourse = latestCourses.find((c) => c.id === selectedCourse.id) || selectedCourse;
        setSelectedCourse(activeCourse);

        // TỰ ĐỘNG CHUYỂN MÀN TIẾP THEO (Auto-Advance to next level)
        const currentNum = selectedLesson.lesson_num;
        const nextNum = res.nextLessonNum ?? (currentNum + 1);
        const nextLessonSummary = activeCourse.lessons?.find((l) => l.lesson_num === nextNum);

        if (nextLessonSummary) {
          setTimeout(async () => {
            try {
              const detail = await api.scratch.getLessonDetail(activeCourse.id, nextLessonSummary.lesson_num, user?.id);
              setSelectedLesson({ ...detail, isLocked: false });
              setLessonFeedback(null);
            } catch (err) {
              console.error('Lỗi khi tải chi tiết bài học tiếp theo:', err);
              setSelectedLesson({ ...nextLessonSummary, isLocked: false });
              setLessonFeedback(null);
            }
          }, 800);
        } else {
          // Bé đã hoàn thành màn cuối cùng của khóa học
          setTimeout(() => {
            alert(`🎉 Chúc mừng bé! Đã xuất sắc vượt qua toàn bộ các màn chơi trong "${activeCourse.title}"! 🏆`);
            setSelectedLesson(null);
            setLessonFeedback(null);
          }, 1200);
        }
      }
    } catch (err: any) {
      console.error('Lỗi khi nộp bài học:', err);
      alert('Không thể lưu kết quả bài học do lỗi kết nối. Bé vui lòng thử lại nhé!');
      // KHÔNG tự động tăng XP hay chuyển màn khi API gặp sự cố
    }
  };

  // Filter courses for active track
  const filteredCourses = courses.filter((c) => {
    if (activeTrack === 'algorithm_maze') {
      return !c.course_type || c.course_type === 'algorithm_maze';
    }
    return c.course_type === 'scratch_studio';
  });

  const renderCourseThumbnail = (course: ScratchCourse) => {
    const thumb = course.thumbnail;
    const isUrl = thumb && (thumb.startsWith('http://') || thumb.startsWith('https://') || thumb.startsWith('/'));
    if (isUrl) {
      return (
        <img
          src={thumb}
          alt={course.title}
          className="w-8 h-8 object-contain"
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
      );
    }
    if (course.id === 'sc1' || course.title.includes('Tinh Vân') || course.title.includes('Vũ trụ')) {
      return <Mascot pose="superhero" size={36} />;
    }
    if (course.id === 'sc2' || course.title.includes('Mê Cung')) {
      return <PixelIcon name="brain-pink" size={32} />;
    }
    if (course.id === 'sc3' || course.title.includes('Khối Lệnh')) {
      return <PixelIcon name="trophy-gold" size={32} />;
    }
    if (course.id === 'sc4' || course.title.includes('Scratch Studio') || course.course_type === 'scratch_studio') {
      return <Mascot pose="laptop" size={36} />;
    }
    return <PixelIcon name="book-open" size={32} />;
  };

  const getEngineBadge = (engineType?: string) => {
    switch (engineType) {
      case 'scratch_studio':
        return <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200">🚀 Scratch Studio</span>;
      case 'block_sequence':
        return <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-black border border-amber-500/40">🧩 Sắp xếp</span>;
      case 'block_quiz':
        return <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-300 text-black border border-sky-400/40">❓ Trắc nghiệm</span>;
      case 'block_predict':
        return <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-300 text-black border border-purple-400/40">🔮 Đoán mã</span>;
      case 'block_debug':
        return <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-300 text-black border border-rose-400/40">🐞 Gỡ lỗi</span>;
      case 'algorithm_maze':
      default:
        return <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-400 text-black border border-emerald-500/40">🧭 Mê cung</span>;
    }
  };

  // Render Free Scratch Studio Sandbox or Project Editor
  if (isFreeStudioOpen) {
    return (
      <PlayModeShell className="bg-slate-950 lg:bg-slate-100">
        <div className="flex-1 w-full flex flex-col gap-3 sm:gap-6 text-left min-h-0">
          {portraitBannerNode}
          <ScratchStudioEngine
            isSandboxMode
            initialProjectId={currentProjectId}
            initialProjectData={initialProjectData}
            onBack={() => {
              setIsFreeStudioOpen(false);
              setCurrentProjectId(null);
              setInitialProjectData(null);
              fetchUserProjects();
            }}
          />
        </div>
      </PlayModeShell>
    );
  }

  // Render Lesson Player
  if (selectedLesson && selectedCourse) {
    return (
      <PlayModeShell className="bg-slate-950 lg:bg-slate-100" contentClassName="gap-3 sm:gap-6">
        <div className="flex-1 w-full flex flex-col gap-3 sm:gap-4 text-left min-w-0">
        {portraitBannerNode}
        {/* Top bar inside player - Chỉ hiện trên Desktop vì mobile đã có Mini Header cố định */}
        <div className="hidden lg:flex items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <button
            onClick={() => {
              setSelectedLesson(null);
              setLessonFeedback(null);
            }}
            className="flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về Danh Sách Bài</span>
          </button>

          <div className="text-center min-w-0 flex-1">
            <h2 className="text-sm font-black text-slate-800 truncate">{selectedCourse.title}</h2>
            <span className="block text-[10px] font-mono font-bold text-indigo-600 truncate">
              Bài {selectedLesson.lesson_num}: {selectedLesson.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 min-h-[44px] text-xs font-black text-black bg-amber-400 px-3 py-1.5 rounded-xl border border-amber-500 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-black" />
              <span>+{selectedLesson.xp_reward || 100} XP</span>
            </div>
            <PlayFullscreenButton />
          </div>
        </div>

        {/* Feedback Alert if any */}
        {lessonFeedback && (
          <div
            className={`hidden lg:block p-4 rounded-2xl border text-xs font-medium ${
              lessonFeedback.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <p className="font-bold">{lessonFeedback.message}</p>
            {lessonFeedback.hint && (
              <p className="mt-1 text-slate-600">💡 Gợi ý: {lessonFeedback.hint}</p>
            )}
          </div>
        )}

        {/* Unified Exercise Player */}
        <UnifiedExerciseRenderer
          lesson={selectedLesson}
          onLessonComplete={(submitted) => {
            handleLessonSubmit(submitted);
          }}
          onBack={() => {
            setSelectedLesson(null);
            setLessonFeedback(null);
          }}
        />
        </div>
      </PlayModeShell>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-left">
      <SeoHead
        title="Học Lập Trình Scratch & Tư Duy Thuật Toán"
        description="Khóa học lập trình khối kéo thả Scratch chuẩn MIT và giải mã mê cung thuật toán tương tác dành cho học sinh từ 6 - 15 tuổi."
        ogType="website"
      />
      {portraitBannerNode}
      {/* 1. Header Banner */}
      <PixelBackground
        name="bg-10"
        fit="cover"
        overlay="linear-gradient(135deg, rgba(255, 251, 235, 0.94) 0%, rgba(254, 243, 199, 0.92) 50%, rgba(253, 230, 138, 0.94) 100%)"
        style={{ minHeight: '180px' }}
        className="rounded-3xl p-6 md:p-8 text-black shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 border-2 border-amber-200/80"
      >
        <div className="max-w-xl z-10 bg-white/85 backdrop-blur-md p-5 sm:p-6 rounded-2xl border border-amber-300/60 shadow-sm">
          <span className="inline-flex items-center gap-1.5 bg-amber-400 text-[10px] font-black text-black px-3 py-1 rounded-full mb-2 uppercase tracking-wider border border-amber-500 shadow-2xs">
            <PixelIcon name="code-bracket-left" size={14} />
            HỌC VIỆN LẬP TRÌNH & THUẬT TOÁN CHO BÉ
            <PixelIcon name="code-bracket-right" size={14} />
          </span>
          <h2 className="text-2xl md:text-3xl font-black mb-2 text-slate-900">
            Rèn Luyện Tư Duy Thuật Toán & Lập Trình
          </h2>
          <p className="text-xs md:text-sm text-slate-800 font-bold leading-relaxed">
            Học lập trình theo lộ trình sư phạm chuẩn quốc tế: Khởi đầu với Mê Cung Thuật Toán trực quan cho bé nhỏ, tiến tới Scratch Studio sáng tạo game và phim hoạt hình cho bé lớn.
          </p>
        </div>

        <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl bg-black/5 backdrop-blur-md border border-black/15 flex items-center justify-center shrink-0 shadow-lg p-2 z-10" title="Linh vật IQKids">
          <Mascot pose="laptop" size={80} />
        </div>
      </PixelBackground>

      {/* Admin & Teacher Bypass Banner */}
      {(user?.role === 'admin' || user?.role === 'teacher') && (
        <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 rounded-2xl p-3 px-4 flex flex-wrap items-center justify-between gap-3 text-purple-900 text-xs font-bold shadow-2xs">
          <div className="flex items-center gap-2.5">
            <PixelIcon name="crown-gold" size={24} />
            <div>
              <span className="font-black text-purple-950">Chế độ {user.role === 'admin' ? 'Quản Trị Viên' : 'Giáo Viên'}:</span>
              <span className="ml-1 text-purple-800 font-normal">Toàn bộ bài học đã được mở khóa tự động để kiểm thử và giảng dạy!</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCreatorModalOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer hover:scale-102 active:scale-98"
              title="Mở giao diện trực quan thiết kế màn chơi mê cung mới"
            >
              <Plus className="w-3.5 h-3.5 text-black stroke-[3]" />
              <span>Soạn Màn Mê Cung Mới</span>
            </button>
            <span className="px-2.5 py-1 rounded-full bg-amber-300 text-black text-[10px] font-mono font-black">
              Bypass Lock Active
            </span>
          </div>
        </div>
      )}

      {/* 2. Pedagogical Track Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <button
            onClick={() => setActiveTrack('algorithm_maze')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl font-black text-xs md:text-sm transition-all cursor-pointer ${
              activeTrack === 'algorithm_maze'
                ? 'bg-amber-400 text-black shadow-md shadow-amber-300/40'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Mascot pose="banana" size={24} />
            <span>Tư Duy Thuật Toán (Mê Cung Chú Khỉ)</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-300 text-black">
              Lớp 1 - 3
            </span>
          </button>

          <button
            onClick={() => setActiveTrack('scratch_studio')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl font-black text-xs md:text-sm transition-all cursor-pointer ${
              activeTrack === 'scratch_studio'
                ? 'bg-amber-400 text-black shadow-md shadow-amber-300/40'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Mascot pose="superhero" size={24} />
            <span>Scratch Studio (MIT Chuẩn)</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-300 text-black">
              Lớp 3 - 9
            </span>
          </button>
        </div>

        {/* Quick Soạn Bài button for Admin & Teacher */}
        {(user?.role === 'admin' || user?.role === 'teacher') && activeTrack === 'algorithm_maze' && (
          <button
            onClick={() => setIsCreatorModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-600" />
            <span>+ Tạo Màn Chơi</span>
          </button>
        )}
      </div>

      {/* 3. Track Content */}
      {activeTrack === 'algorithm_maze' ? (
        /* Track 1: Algorithm Maze Courses */
        loading ? (
          <div className="text-center py-16 text-slate-400 text-xs font-medium">
            Đang tải lộ trình bài học Mê Cung Thuật Toán...
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {filteredCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center border border-indigo-100 p-1 shrink-0">
                      {renderCourseThumbnail(course)}
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900">{course.title}</h3>
                      <p className="text-xs text-slate-700 font-medium">{course.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-slate-200 text-slate-900 text-[10px] font-mono font-black">
                      Độ khó: {course.difficulty || 'Cơ bản'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-black">
                      {course.lessons?.length || 0} Bài Học
                    </span>
                  </div>
                </div>

                {/* Lessons Road Map */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {(course.lessons || []).map((lesson) => {
                    const isLocked = lesson.isLocked;
                    const isCompleted = lesson.completed;

                    return (
                      <div
                        key={lesson.id}
                        onClick={() => handleSelectLesson(course, lesson)}
                        className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between ${
                          isLocked
                            ? 'bg-slate-100/70 border-slate-300/60 opacity-60 cursor-not-allowed'
                            : 'bg-white border-slate-200 hover:border-indigo-400 hover:shadow-md cursor-pointer transform hover:-translate-y-0.5'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-mono font-black text-slate-600 uppercase">
                                Bài {lesson.lesson_num}
                              </span>
                              {getEngineBadge(lesson.engine_type)}
                            </div>
                            {isCompleted ? (
                              <span className="flex items-center gap-1 text-[10px] font-black text-black bg-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500">
                                <CheckCircle2 className="w-3 h-3 text-black stroke-[3]" />
                                <span>Hoàn thành</span>
                              </span>
                            ) : isLocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <span className="text-[10px] font-black text-black bg-sky-300 px-2 py-0.5 rounded-full border border-sky-400">
                                Sẵn sàng
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm font-black text-slate-900 mb-1 line-clamp-1">
                            {lesson.title}
                          </h4>
                          <p className="text-xs text-slate-700 font-medium line-clamp-2 leading-relaxed mb-4">
                            {lesson.content || lesson.description || 'Giải thuật toán điều khiển qua lưới'}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1 text-black font-black text-[10px] bg-amber-400 px-2 py-0.5 rounded-md">
                            <Sparkles className="w-3 h-3 text-black" />
                            <span>+{lesson.xp_reward || 100} XP</span>
                          </div>

                          {isLocked ? (
                            <span className="text-slate-600 font-bold text-[10px] flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-500" />
                              <span>Làm Bài {lesson.lesson_num - 1} trước</span>
                            </span>
                          ) : (
                            <span className="text-indigo-700 font-black text-[11px] flex items-center gap-1">
                              <span>Làm bài</span>
                              <Play className="w-3 h-3 fill-indigo-700" />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Track 2: Scratch Studio (Blockly - MIT Standard) */
        <div className="flex flex-col gap-6">
          {/* 1. Hero Banner with Sandbox Launcher */}
          <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200/80 shadow-xs flex flex-col gap-6">
            <PixelBackground
              name="bg-01-skyday"
              fit="cover"
              overlay="linear-gradient(135deg, rgba(255, 247, 237, 0.94) 0%, rgba(254, 237, 213, 0.92) 50%, rgba(253, 216, 177, 0.94) 100%)"
              className="flex flex-col md:flex-row items-center justify-between gap-6 rounded-2xl p-6 text-black shadow-lg border-2 border-orange-200/80"
            >
              <div className="max-w-xl z-10 bg-white/85 backdrop-blur-md p-5 sm:p-6 rounded-2xl border border-orange-300/60 shadow-sm">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="bg-slate-900 text-[10px] font-black text-white px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 shadow-2xs">
                    <PixelIcon name="crown-gold" size={14} />
                    CHÍNH THỨC RA MẮT • PHASE 4
                  </span>
                  <span className="bg-amber-400 text-black text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 border border-amber-500 shadow-2xs">
                    <PixelIcon name="trophy-gold" size={12} />
                    MIT Scratch 3.0 Standard
                  </span>
                </div>
                <h3 className="text-xl md:text-2xl font-black mb-2 text-slate-900">
                  Scratch Studio — Lập Trình Kéo Thả Khối Thực Thụ
                </h3>
                <p className="text-xs md:text-sm text-slate-800 font-bold leading-relaxed mb-4">
                  Môi trường lập trình hoàn chỉnh ứng dụng công nghệ Google Blockly: Kéo thả 6 nhóm khối lệnh, điều khiển Sprite Chú Khỉ Thông Thái trên Sân Khấu 480x360 theo thời gian thực!
                </p>

                <button
                  onClick={() => setIsFreeStudioOpen(true)}
                  className="flex items-center gap-2.5 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs md:text-sm transition-all shadow-md cursor-pointer hover:scale-105 active:scale-95 border border-amber-500/40"
                >
                  <Mascot pose="cheer" size={24} />
                  <span>Mở Phòng Sáng Tạo Scratch Studio (Free Sandbox)</span>
                  <Rocket className="w-4 h-4 text-black" />
                </button>
              </div>

              <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl bg-black/5 backdrop-blur-md border border-black/15 flex items-center justify-center shrink-0 shadow-lg select-none p-2 z-10" title="Linh vật Khỉ Thông Thái">
                <Mascot pose="excited" size={84} />
              </div>
            </PixelBackground>

            {/* 4 Feature Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 flex flex-col justify-between">
                <div className="w-10 h-10 mb-2 flex items-center justify-center">
                  <Mascot pose="run" size={38} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-blue-950 uppercase tracking-wider mb-1">Chuyển Động & Tọa Độ</h4>
                  <p className="text-xs text-slate-800 font-bold leading-relaxed">Điều khiển Chú Khỉ di chuyển theo trục X/Y (-240 đến 240, -180 đến 180) và quay góc.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 flex flex-col justify-between">
                <div className="w-10 h-10 mb-2 flex items-center justify-center">
                  <PixelIcon name="chat-bubble" category="ui" size={36} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-purple-950 uppercase tracking-wider mb-1">Bong Bóng Thoại & Ngoại Hình</h4>
                  <p className="text-xs text-slate-800 font-bold leading-relaxed">Nói bong bóng thoại, thay đổi kích thước % và hiện/ẩn nhân vật.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between">
                <div className="w-10 h-10 mb-2 flex items-center justify-center">
                  <PixelIcon name="question-block" category="obstacles" size={36} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider mb-1">Sự Kiện Cờ Xanh ⛳</h4>
                  <p className="text-xs text-slate-800 font-bold leading-relaxed">Bắt đầu kịch bản khi bấm Cờ Xanh hoặc nhấp chuột trực tiếp vào Sprite.</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200 flex flex-col justify-between">
                <div className="w-10 h-10 mb-2 flex items-center justify-center">
                  <PixelIcon name="brain-pink" size={36} />
                </div>
                <div>
                  <h4 className="text-xs font-black text-orange-950 uppercase tracking-wider mb-1">Vòng Lặp & Điều Khiển</h4>
                  <p className="text-xs text-slate-800 font-bold leading-relaxed">Lặp lại N lần, vòng lặp liên tục và lệnh chờ thời gian giây.</p>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Báo Cáo Năng Lực & Kỹ Năng Lập Trình (Phase 8 Analytics) */}
          <ScratchAnalyticsWidget />

          {/* 3. Project Library: Dự Án Scratch Của Bé */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center border border-amber-200 shadow-2xs">
                  <PixelIcon name="book-open" size={26} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Dự Án Scratch Của Bé</h3>
                  <p className="text-xs text-slate-700 font-medium">
                    Tự động lưu trữ và đồng bộ kịch bản sáng tạo của bé trên mây
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileUploadInputRef}
                  accept=".sb3"
                  onChange={handleUploadSb3File}
                  className="hidden"
                />
                <button
                  onClick={() => fileUploadInputRef.current?.click()}
                  disabled={isUploadingSb3}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 font-black text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  title="Tải file .sb3 từ máy tính lên"
                >
                  {isUploadingSb3 ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-black stroke-[2.5]" />
                  )}
                  <span>{isUploadingSb3 ? 'Đang đọc .sb3...' : 'Tải Lên .sb3'}</span>
                </button>

                <button
                  onClick={handleCreateNewProject}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs transition-all shadow-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-black stroke-[3]" />
                  <span>Tạo Dự Án Mới</span>
                </button>
              </div>
            </div>

            {/* Danh sách thẻ dự án */}
            {loadingProjects ? (
              <div className="text-center py-8 text-xs text-slate-600 font-bold">
                Đang tải danh sách dự án của bé...
              </div>
            ) : userProjects.length === 0 ? (
              <div className="py-10 px-4 text-center flex flex-col items-center justify-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3 border border-amber-100">
                  <Mascot pose="backpack" size={54} />
                </div>
                <h4 className="text-sm font-black text-slate-900 mb-1">Bé chưa có dự án Scratch nào</h4>
                <p className="text-xs text-slate-700 font-medium max-w-md mb-4">
                  Hãy bấm nút <strong>"Tạo Dự Án Mới"</strong> hoặc mở <strong>"Phòng Sáng Tạo"</strong> để thỏa sức kéo thả khối lệnh và tạo ra câu chuyện của riêng mình!
                </p>
                <button
                  onClick={handleCreateNewProject}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-xs transition-all cursor-pointer shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5 text-black stroke-[3]" />
                  <span>Bắt Đầu Tạo Dự Án Ngay</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {userProjects.map((p) => {
                  const updatedDateStr = p.updated_at
                    ? new Date(p.updated_at).toLocaleDateString('vi-VN', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Gần đây';

                  return (
                    <div
                      key={p.id}
                      onClick={() => handleOpenProject(p.id)}
                      className="group bg-slate-50/70 hover:bg-white p-4 rounded-2xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between text-left"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shadow-xs overflow-hidden">
                            <Mascot pose="laptop" size={32} />
                          </div>
                          <span className="text-[10px] font-mono font-black text-slate-700 bg-slate-200 px-2 py-0.5 rounded-full border border-slate-300">
                            Scratch 3.0
                          </span>
                        </div>

                        <h4 className="text-sm font-black text-slate-900 line-clamp-1 group-hover:text-amber-700 transition-colors mb-1">
                          {p.title}
                        </h4>
                        <p className="text-xs text-slate-700 font-medium line-clamp-2 leading-relaxed mb-3">
                          {p.description || 'Dự án Scratch sáng tạo kéo thả khối lệnh của học sinh'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1 text-[10px] text-slate-600 font-bold">
                          <Clock className="w-3 h-3 text-slate-500" />
                          <span>{updatedDateStr}</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => handleDuplicateProject(e, p.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                            title="Nhân bản dự án"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleQuickExportSb3(e, p.id, p.title)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                            title="Tải file .sb3 về máy"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={(e) => handleDeleteProject(e, p.id, p.title)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Xóa dự án"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Scratch Studio Courses List */}
          {filteredCourses.length > 0 && (
            <div className="flex flex-col gap-8">
              <div className="flex items-center gap-2 px-1">
                <BookOpen className="w-4 h-4 text-orange-600" />
                <h3 className="text-base font-black text-slate-800">Khóa Học & Thử Thách Lập Trình Scratch</h3>
              </div>

              {filteredCourses.map((course) => (
                <div
                  key={course.id}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-orange-50 flex items-center justify-center border border-orange-100 p-1 shrink-0">
                        {renderCourseThumbnail(course)}
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-800">{course.title}</h3>
                        <p className="text-xs text-slate-500">{course.description}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-mono font-bold">
                        Độ khó: {course.difficulty || 'Trung bình'}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-[10px] font-bold">
                        {course.lessons?.length || 0} Bài Học
                      </span>
                      {(course.price || 0) > 0 && (
                        course.isPurchased ? (
                          <span className="px-3 py-1 rounded-full bg-emerald-400 text-black text-[11px] font-black border border-emerald-500 flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-black stroke-[3]" />
                            <span>Đã sở hữu</span>
                          </span>
                        ) : (
                          <button
                            onClick={() => setPurchasingCourse(course)}
                            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-[11px] font-black shadow-xs flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 border border-amber-500/40"
                          >
                            <PixelIcon name="coin-gold" size={16} />
                            <span>Mở Khóa ({course.price?.toLocaleString()} Xu)</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Lessons Road Map */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {(course.lessons || []).map((lesson) => {
                      const isLocked = lesson.isLocked;
                      const isCompleted = lesson.completed;

                      return (
                        <div
                          key={lesson.id}
                          onClick={() => handleSelectLesson(course, lesson)}
                          className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between ${
                            isLocked
                              ? 'bg-slate-50/70 border-slate-200/70 cursor-not-allowed opacity-75'
                              : 'bg-white border-slate-200/80 hover:border-orange-300 hover:shadow-md cursor-pointer'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-mono font-bold text-orange-600">
                                  Bài {lesson.lesson_num}
                                </span>
                                {getEngineBadge(lesson.engine_type)}
                              </div>

                              {isCompleted ? (
                                <span className="flex items-center gap-1 text-[10px] font-black text-black bg-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500">
                                  <CheckCircle2 className="w-3 h-3 text-black stroke-[3]" />
                                  <span>Đã xong</span>
                                </span>
                              ) : isLocked ? (
                                lesson.lockReason === 'need_purchase' ? (
                                  <span className="flex items-center gap-1 text-[10px] font-black text-black bg-amber-300 px-2 py-0.5 rounded-full border border-amber-400">
                                    <Lock className="w-3 h-3 text-black" />
                                    <span>Cần mở khóa</span>
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                                    <Lock className="w-3 h-3 text-slate-400" />
                                    <span>Chưa mở</span>
                                  </span>
                                )
                              ) : lesson.lesson_num === 1 && !course.isPurchased && (course.price || 0) > 0 ? (
                                <span className="text-[10px] font-black text-black bg-emerald-300 px-2 py-0.5 rounded-full border border-emerald-400">
                                  Học thử
                                </span>
                              ) : (
                                <span className="text-[10px] font-black text-black bg-amber-300 px-2 py-0.5 rounded-full border border-amber-400">
                                  Sẵn sàng
                                </span>
                              )}
                            </div>

                            <h4 className="text-xs font-black text-slate-800 line-clamp-1 mb-1">
                              {lesson.title}
                            </h4>
                            <p className="text-[11px] text-slate-500 line-clamp-2 mb-3">
                              {lesson.content}
                            </p>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px]">
                            <div className="flex items-center gap-1 font-bold text-amber-600">
                              <Sparkles className="w-3 h-3 text-amber-500" />
                              <span>+{lesson.xp_reward || 100} XP</span>
                            </div>

                            {isLocked ? (
                              lesson.lockReason === 'need_purchase' ? (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPurchasingCourse(course);
                                  }}
                                  className="text-amber-600 hover:text-amber-700 font-black text-[11px] flex items-center gap-1 underline cursor-pointer"
                                >
                                  <span>Mở khóa ngay</span>
                                  <Coins className="w-3 h-3 text-amber-500" />
                                </button>
                              ) : (
                                <span className="text-slate-400 text-[10px] italic flex items-center gap-1">
                                  <Lock className="w-3 h-3 text-slate-400" />
                                  <span>Làm Bài {lesson.lesson_num - 1} trước</span>
                                </span>
                              )
                            ) : (
                              <span className="text-orange-600 font-black text-[11px] flex items-center gap-1">
                                <span>Vào học</span>
                                <Play className="w-3 h-3 fill-orange-600" />
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Mua Khóa Học Scratch */}
      {purchasingCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 relative text-left overflow-hidden">
            <button
              onClick={() => {
                setPurchasingCourse(null);
                setPurchaseError(null);
              }}
              className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-orange-600 bg-orange-50 px-3 py-1 rounded-full border border-orange-100 inline-block mb-3">
              MỞ KHÓA TOÀN BỘ KHÓA HỌC SCRATCH
            </span>

            <div className="flex items-center gap-3.5 my-3 p-3.5 bg-orange-50/50 rounded-2xl border border-orange-100">
              <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-2xs shrink-0 border border-orange-100 overflow-hidden">
                <Mascot pose="trophy" size={42} />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-black text-slate-800 line-clamp-1">{purchasingCourse.title}</h4>
                <span className="text-xs text-slate-500 block">
                  {purchasingCourse.lessons?.length || 11} cấp độ chuẩn CSTA/MIT quốc tế
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Bé đã sẵn sàng khám phá thế giới lập trình đỉnh cao? Mở khóa để truy cập trọn bộ {purchasingCourse.lessons?.length || 11} bài học, thử thách game và mở khóa các danh hiệu độc quyền!
            </p>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2 mb-4">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-medium">Giá khóa học:</span>
                <span className="font-black text-amber-600 flex items-center gap-1.5">
                  <PixelIcon name="coin-gold" size={16} />
                  {(purchasingCourse.price || 0).toLocaleString()} Xu
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 font-medium">Số dư ví của bé:</span>
                <span className="font-black text-slate-800 flex items-center gap-1.5">
                  <PixelIcon name="coin-gold" size={16} />
                  {Number(wallet?.balance || 0).toLocaleString()} Xu
                </span>
              </div>
              <div className="border-t border-slate-200/80 pt-2 flex justify-between items-center text-xs font-bold">
                <span className="text-slate-700">Số dư còn lại:</span>
                <span className={Number(wallet?.balance || 0) >= (purchasingCourse.price || 0) ? 'text-emerald-600' : 'text-rose-600'}>
                  {(Number(wallet?.balance || 0) - (purchasingCourse.price || 0)).toLocaleString()} Xu
                </span>
              </div>
            </div>

            {purchaseError && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{purchaseError}</span>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setPurchasingCourse(null);
                  setPurchaseError(null);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>

              {Number(wallet?.balance || 0) >= (purchasingCourse.price || 0) ? (
                <button
                  onClick={handleConfirmPurchaseCourse}
                  disabled={purchasingLoading}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{purchasingLoading ? 'Đang xử lý...' : 'Mở Khóa Ngay'}</span>
                </button>
              ) : (
                <a
                  href="/wallet"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
                >
                  <Coins className="w-4 h-4" />
                  <span>Nạp Thêm Xu</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Visual Level Creator Modal for Teachers & Admins */}
      <MazeLevelCreatorModal
        isOpen={isCreatorModalOpen}
        onClose={() => setIsCreatorModalOpen(false)}
        courses={courses.filter((c) => !c.course_type || c.course_type === 'algorithm_maze')}
        onLessonCreated={() => {
          fetchCourses();
        }}
      />
    </div>
  );
};

export default ScratchPage;
