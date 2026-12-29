import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Lock, CheckCircle2, Play,
  Sparkles, ArrowLeft, Plus, ArrowRight,
  AlertCircle, RotateCcw, ShieldCheck, BookOpen, Star,
} from 'lucide-react';
import { ScratchCourse, ScratchLesson } from '../types';
import { Mascot, PixelIcon, PixelBackground } from '@ngochoinct/ui-builder/react';
import UnifiedExerciseRenderer from '../components/exercise-engine/UnifiedExerciseRenderer';
import { PlayModeShell, PlayFullscreenButton } from '../components/play/PlayModeShell';
import MazeLevelCreatorModal from '../components/game-engines/MazeLevelCreatorModal';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SeoHead } from '../components/common/SeoHead';
import {
  getGuestCompletedCount,
  isGuestLessonCompleted,
  markGuestLessonCompleted,
} from '../components/scratch-stage/stageStorage';

interface LessonResult {
  success: boolean;
  message: string;
  hint?: string;
  xpAwarded: number;
  starBonus?: number;
  alreadyRewarded?: boolean;
  nextLessonNum?: number | null;
  isGuest?: boolean;
  savedLocally?: boolean;
  courseId: string;
  lessonNum: number;
  lessonTitle: string;
}

export const ScratchPage: React.FC = () => {
  const { user, wallet, updateUserStats, updateUserWallet, openAuthModal } = useAuth();
  const outlet = useOutletContext<{ setHideChrome?: (v: boolean) => void } | null>();

  const [isCreatorModalOpen, setIsCreatorModalOpen] = useState(false);
  const [courses, setCourses] = useState<ScratchCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<ScratchCourse | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<ScratchLesson | null>(null);
  const [lessonResult, setLessonResult] = useState<LessonResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attemptSeed, setAttemptSeed] = useState(0);

  useEffect(() => {
    const inPlayer = Boolean(selectedLesson && selectedCourse);
    outlet?.setHideChrome?.(inPlayer);
    return () => outlet?.setHideChrome?.(false);
  }, [outlet, selectedLesson, selectedCourse]);

  // Mẹo xoay ngang điện thoại khi ở màn hình dọc <= 767px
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
        <span className="break-words leading-snug">
          Mẹo: xoay ngang điện thoại để ghép khối lệnh dễ hơn nhé!
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismissHint}
        className="min-w-[48px] min-h-[48px] -my-1 px-2.5 flex items-center justify-center bg-white/20 hover:bg-white/30 active:bg-white/40 rounded-xl text-xs font-black tracking-wide shrink-0 transition-colors cursor-pointer"
        aria-label="Ẩn thông báo xoay ngang"
      >
        Ẩn
      </button>
    </div>
  ) : null;

  const fetchCourses = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.scratch.getCourses(user?.id);
      setCourses(data);
    } catch (err: any) {
      console.warn('Lỗi khi tải danh sách khóa học từ backend:', err);
      setLoadError(err?.message || 'Không thể tải lộ trình bài học. Bé hãy thử lại nhé!');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, [user?.id]);

  // Chỉ hiển thị các khóa học đã sẵn sàng chơi (ẩn Scratch Studio chưa hoàn thiện)
  const visibleCourses = courses.filter((c) => {
    const lessons = c.lessons || [];
    if (lessons.length === 0) return false;
    return lessons.some((l) => (l.engine_type || 'algorithm_maze') !== 'scratch_studio');
  });

  const exitLessonToList = () => {
    setSelectedLesson(null);
    setLessonResult(null);
    setIsSubmitting(false);
    fetchCourses();
  };

  const openLesson = async (course: ScratchCourse, lessonNum: number) => {
    setLessonResult(null);
    setIsSubmitting(false);
    setSelectedCourse(course);
    try {
      const detail = await api.scratch.getLessonDetail(course.id, lessonNum, user?.id);
      setSelectedLesson({ ...detail, course_id: detail.course_id || course.id });
      setAttemptSeed((s) => s + 1);
    } catch (err: any) {
      console.error('Lỗi khi tải chi tiết bài học:', err);
      setSelectedLesson(null);
      setSelectedCourse(null);
      setLoadError(err?.message || `Không thể tải Bài ${lessonNum}. Bé hãy thử lại nhé!`);
    }
  };

  const handleSelectLesson = (course: ScratchCourse, lesson: ScratchLesson) => {
    if (user && lesson.isLocked) return;
    void openLesson(course, lesson.lesson_num);
  };

  const handleLessonSubmit = async (submittedBlocks: any) => {
    if (!selectedCourse || !selectedLesson || isSubmitting) return;
    const course = selectedCourse;
    const lesson = selectedLesson;
    const lessonNum = lesson.lesson_num;
    const lessonTitle = lesson.title;

    if (!user) {
      if ((lesson.engine_type || 'algorithm_maze') === 'stage_story') {
        markGuestLessonCompleted(course.id, lessonNum);
      }
      const next = (course.lessons || []).find((l) => l.lesson_num === lessonNum + 1);
      playSynthSound('victory');
      setLessonResult({
        success: true,
        message: 'Bé đã hoàn thành bài học!',
        xpAwarded: 0,
        nextLessonNum: next ? next.lesson_num : null,
        isGuest: true,
        savedLocally: (lesson.engine_type || 'algorithm_maze') === 'stage_story',
        courseId: course.id,
        lessonNum,
        lessonTitle,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.scratch.submitLesson({
        userId: user.id,
        courseId: course.id,
        lessonNum,
        submittedSequence: submittedBlocks,
      });

      if (res.success) {
        playSynthSound('victory');
        updateUserStats(res.xpAwarded, res.newLevel);
        const starBonus = Number(res.starBonus) || 0;
        const newBalance = Number(res.newBalance);
        if (Number.isFinite(newBalance) && res.newBalance !== undefined && res.newBalance !== null) {
          updateUserWallet(newBalance);
        } else if (starBonus > 0 && wallet && Number.isFinite(Number(wallet.balance))) {
          updateUserWallet(Number(wallet.balance) + starBonus);
        }

        let latestCourses = courses;
        try {
          latestCourses = await api.scratch.getCourses(user.id);
          setCourses(latestCourses);
        } catch (e) {
          console.warn('Lỗi khi làm mới danh sách bài học:', e);
        }
        const activeCourse = latestCourses.find((c) => c.id === course.id) || course;
        setSelectedCourse(activeCourse);
        const nextSummary = (activeCourse.lessons || []).find((l) => l.lesson_num === lessonNum + 1);

        setLessonResult({
          success: true,
          message: res.message || 'Bé đã hoàn thành bài học!',
          xpAwarded: res.xpAwarded || 0,
          starBonus,
          alreadyRewarded: res.alreadyRewarded,
          nextLessonNum: nextSummary ? nextSummary.lesson_num : null,
          courseId: course.id,
          lessonNum,
          lessonTitle,
        });
      } else {
        playSynthSound('incorrect');
        setLessonResult({
          success: false,
          message: res.message || 'Chưa đúng rồi! Bé hãy xem gợi ý và thử lại nhé.',
          hint: res.hint,
          xpAwarded: 0,
          courseId: course.id,
          lessonNum,
          lessonTitle,
        });
      }
    } catch (err: any) {
      console.error('Lỗi khi nộp bài học:', err);
      playSynthSound('incorrect');
      setLessonResult({
        success: false,
        message: 'Không thể lưu kết quả bài học do lỗi kết nối. Bé vui lòng thử lại nhé!',
        xpAwarded: 0,
        courseId: course.id,
        lessonNum,
        lessonTitle,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryLesson = () => {
    if (!selectedCourse || !selectedLesson) return;
    const course = selectedCourse;
    const lessonNum = selectedLesson.lesson_num;
    setLessonResult(null);
    void openLesson(course, lessonNum);
  };

  const handleGoNextLesson = () => {
    if (!lessonResult?.nextLessonNum) return;
    const course = courses.find((c) => c.id === lessonResult.courseId) || selectedCourse;
    if (!course) return;
    if (user) {
      const nextSummary = (course.lessons || []).find((l) => l.lesson_num === lessonResult.nextLessonNum);
      if (nextSummary?.isLocked) return;
    }
    void openLesson(course, lessonResult.nextLessonNum);
  };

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
    return <PixelIcon name="book-open" size={32} />;
  };

  const getEngineBadge = (engineType?: string) => {
    switch (engineType) {
      case 'block_sequence':
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">🧩 Sắp xếp khối</span>;
      case 'block_quiz':
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-300">❓ Trắc nghiệm</span>;
      case 'block_predict':
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-300">🔮 Đoán mã</span>;
      case 'block_debug':
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300">🐞 Gỡ lỗi</span>;
      case 'algorithm_maze':
      default:
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">🧭 Mê cung</span>;
      case 'stage_story':
        return <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-fuchsia-100 text-fuchsia-900 border border-fuchsia-300">🎭 Sân khấu</span>;
    }
  };

  // Lesson Player & Result Screen
  if (selectedLesson && selectedCourse) {
    const result = lessonResult;
    const nextLesson = result?.nextLessonNum
      ? (selectedCourse.lessons || []).find((l) => l.lesson_num === result.nextLessonNum)
      : null;

    return (
      <PlayModeShell className="bg-slate-950 lg:bg-slate-100" contentClassName="gap-3 sm:gap-6">
        <div className="flex-1 w-full flex flex-col gap-3 sm:gap-4 text-left min-w-0">
          {portraitBannerNode}
          {/* Top bar inside player - chỉ dùng cho màn kết quả (engine đã có thanh điều hướng riêng) */}
          {result && (
          <div className="hidden lg:flex items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <button
              type="button"
              onClick={exitLessonToList}
              className="flex items-center gap-2 min-h-[48px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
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
              {user ? (
                <div className="flex items-center gap-2 min-h-[48px] text-xs font-black text-black bg-amber-400 px-3 py-1.5 rounded-xl border border-amber-500 shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-black" />
                  <span>+{selectedLesson.xp_reward || 30} XP</span>
                </div>
              ) : (
                <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-3 py-2 rounded-xl border border-slate-200">
                  Chế độ khách · lưu tạm trên thiết bị
                </span>
              )}
              <PlayFullscreenButton />
            </div>
          </div>
          )}

          {result ? (
            <div className="mx-auto w-full max-w-2xl my-auto bg-white rounded-3xl border border-slate-200/80 shadow-xl p-5 sm:p-8 text-left">
              {result.success ? (
                <>
                  <div className="flex flex-col items-center text-center">
                    <div className="w-20 h-20 rounded-3xl bg-amber-50 border border-amber-200 flex items-center justify-center mb-3">
                      <Mascot pose="trophy" size={64} />
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase tracking-wider mb-2">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Hoàn thành bài học
                    </span>
                    <h2 className="text-lg sm:text-2xl font-black text-slate-900">
                      Chúc mừng bé đã hoàn thành Bài {result.lessonNum}!
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                      {result.lessonTitle}
                    </p>
                  </div>

                  {result.isGuest ? (
                    <div className="mt-5 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
                      <p className="text-xs sm:text-sm font-bold text-indigo-950">
                        {result.savedLocally
                          ? 'Bé đang học ở chế độ khách: tiến độ bài này được lưu tạm trên thiết bị này.'
                          : 'Kết quả này chưa được lưu lại vì bé đang học ở chế độ khách.'}
                      </p>
                      <p className="text-xs text-indigo-800 mt-1 leading-relaxed">
                        Nhờ bố mẹ tạo tài khoản phụ huynh (miễn phí) để lưu tiến độ học tập của bé và xem lại các bài đã hoàn thành trên mọi thiết bị.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => openAuthModal('register')}
                          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer transition-colors"
                        >
                          Tạo tài khoản phụ huynh
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuthModal('login')}
                          className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-700 text-xs font-black cursor-pointer transition-colors"
                        >
                          Đã có tài khoản? Đăng nhập
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                      {result.xpAwarded > 0 ? (
                        <p className="text-sm font-black text-emerald-800 flex items-center justify-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-emerald-600" />
                          <span>Bé nhận được +{result.xpAwarded} XP cho lần hoàn thành đầu tiên!</span>
                        </p>
                      ) : (
                        <p className="text-sm font-black text-emerald-800">
                          Bé đã hoàn thành bài này trước đó — luyện tập lại giúp bé nhớ lâu hơn!
                        </p>
                      )}
                      {result.message && (
                        <p className="text-xs text-emerald-700 font-medium mt-1">{result.message}</p>
                      )}
                      {Boolean(result.starBonus) && (
                        <p className="mt-2 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-black text-amber-800 bg-amber-100 border border-amber-300 rounded-xl px-3 py-1.5">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                          <span>Ví Sao được cộng thêm +{result.starBonus} Sao thưởng!</span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-5 flex flex-col sm:flex-row gap-2">
                    {nextLesson ? (
                      <button
                        type="button"
                        onClick={handleGoNextLesson}
                        className="flex-1 min-h-[52px] px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        <span>Bài tiếp theo: Bài {nextLesson.lesson_num}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Bé đã hoàn thành bài cuối của khóa!</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleRetryLesson}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Làm lại bài này</span>
                    </button>
                    <button
                      type="button"
                      onClick={exitLessonToList}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Danh sách bài</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col items-center text-center">
                    <div className="w-20 h-20 rounded-3xl bg-rose-50 border border-rose-200 flex items-center justify-center mb-3">
                      <Mascot pose="cry" size={64} />
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-slate-900">
                      Chưa đúng rồi! Bé hãy thử lại nhé
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium mt-2">
                      {result.message}
                    </p>
                    {result.hint && (
                      <p className="mt-3 w-full rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs sm:text-sm text-amber-900 font-bold text-left">
                        💡 Gợi ý: {result.hint}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={handleRetryLesson}
                      className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs sm:text-sm font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Thử lại bài này</span>
                    </button>
                    <button
                      type="button"
                      onClick={exitLessonToList}
                      className="min-h-[48px] px-4 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Danh sách bài</span>
                    </button>
                  </div>
                </>
              )}

            </div>
          ) : (
            <div className="flex-1 w-full min-w-0">
              <React.Fragment key={`${selectedLesson.course_id || selectedCourse.id}-${selectedLesson.lesson_num}-${attemptSeed}`}>
                <UnifiedExerciseRenderer
                  lesson={selectedLesson}
                  guestMode={!user}
                  onLessonComplete={handleLessonSubmit}
                  onBack={exitLessonToList}
                />
              </React.Fragment>
            </div>
          )}
        </div>
      </PlayModeShell>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-left">
      <SeoHead
        title="Học Lập Trình & Tư Duy Thuật Toán"
        description="Lộ trình mê cung thuật toán và thử thách khối lệnh tương tác giúp học sinh tiểu học rèn tư duy logic, giải quyết vấn đề theo từng bước."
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
            HỌC LẬP TRÌNH & TƯ DUY THUẬT TOÁN
            <PixelIcon name="code-bracket-right" size={14} />
          </span>
          <h2 className="text-2xl md:text-3xl font-black mb-2 text-slate-900">
            Rèn Luyện Tư Duy Thuật Toán
          </h2>
          <p className="text-xs md:text-sm text-slate-800 font-bold leading-relaxed">
            Khởi đầu với Mê Cung Thuật Toán trực quan và các thử thách khối lệnh giúp bé rèn tư duy logic, giải quyết vấn đề theo từng bước. Toàn bộ bài học miễn phí trong giai đoạn học thử.
          </p>
        </div>

        <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl bg-black/5 backdrop-blur-md border border-black/15 flex items-center justify-center shrink-0 shadow-lg p-2 z-10" title="Linh vật IQ Kids">
          <Mascot pose="laptop" size={80} />
        </div>
      </PixelBackground>

      {/* Guest notice */}
      {!user && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-black text-indigo-950">Bé đang học ở chế độ khách</p>
              <p className="text-[11px] sm:text-xs text-indigo-800 font-medium">
                Tiến độ học tạm thời được lưu trên thiết bị này. Nhờ bố mẹ tạo tài khoản phụ huynh (miễn phí) để lưu XP và tiến độ học tập của bé theo tài khoản trên mọi thiết bị.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="flex-1 sm:flex-initial min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer transition-colors"
            >
              Tạo tài khoản phụ huynh
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex-1 sm:flex-initial min-h-[48px] px-4 py-2 rounded-xl bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-700 text-xs font-black cursor-pointer transition-colors"
            >
              Đăng nhập
            </button>
          </div>
        </div>
      )}

      {/* Load error */}
      {loadError && !loading && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              fetchCourses();
            }}
            className="min-h-[48px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Admin & Teacher tools */}
      {(user?.role === 'admin' || user?.role === 'teacher') && (
        <div className="bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200/80 rounded-2xl p-3 px-4 flex flex-wrap items-center justify-between gap-3 text-purple-900 text-xs font-bold shadow-2xs">
          <div className="flex items-center gap-2.5">
            <PixelIcon name="crown-gold" size={24} />
            <div>
              <span className="font-black text-purple-950">Chế độ {user.role === 'admin' ? 'Quản Trị Viên' : 'Giáo Viên'}:</span>
              <span className="ml-1 text-purple-800 font-normal">Toàn bộ bài học đã được mở khóa để kiểm thử và giảng dạy.</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCreatorModalOpen(true)}
            className="min-h-[48px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            title="Mở giao diện trực quan thiết kế màn chơi mê cung mới"
          >
            <Plus className="w-3.5 h-3.5 text-black stroke-[3]" />
            <span>Soạn Màn Mê Cung Mới</span>
          </button>
        </div>
      )}

      {/* 2. Courses & Lessons */}
      {loading ? (
        <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xs text-center">
          <p className="text-slate-500 text-xs font-bold">Đang tải lộ trình bài học...</p>
        </div>
      ) : visibleCourses.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xs text-center">
          <div className="text-4xl mb-2">🧩</div>
          <h3 className="text-sm font-black text-slate-800 mb-1">Lộ trình bài học đang được chuẩn bị</h3>
          <p className="text-xs text-slate-500 font-medium">
            Bé hãy quay lại sau hoặc khám phá các trò chơi trí tuệ khác trong kho game nhé!
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {visibleCourses.map((course) => {
            const lessons = course.lessons || [];
            const completedCount = user
              ? lessons.filter((l) => Boolean(l.completed)).length
              : getGuestCompletedCount(course.id, lessons);

            return (
              <div
                key={course.id}
                className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/80 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center border border-indigo-100 p-1 shrink-0">
                      {renderCourseThumbnail(course)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-slate-900">{course.title}</h3>
                      <p className="text-xs text-slate-700 font-medium">{course.description}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-[10px] font-mono font-black border border-slate-200">
                      Độ khó: {course.difficulty || 'Cơ bản'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-900 text-[10px] font-black">
                      {lessons.length} bài học
                    </span>
                    {completedCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black border border-emerald-300">
                        Đã xong {completedCount}/{lessons.length}
                      </span>
                    )}
                  </div>
                </div>

                {/* Lessons Road Map */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {lessons.map((lesson) => {
                    const isLocked = Boolean(user) && Boolean(lesson.isLocked);
                    const isCompleted = user
                      ? Boolean(lesson.completed)
                      : isGuestLessonCompleted(course.id, lesson.lesson_num);

                    return (
                      <button
                        type="button"
                        key={`${course.id}-${lesson.lesson_num}`}
                        onClick={() => handleSelectLesson(course, lesson)}
                        disabled={isLocked}
                        aria-disabled={isLocked}
                        className={`p-4 rounded-2xl border transition-all text-left flex flex-col justify-between min-h-[48px] ${
                          isLocked
                            ? 'bg-slate-100/70 border-slate-300/60 opacity-70 cursor-not-allowed'
                            : 'bg-white border-slate-200 hover:border-indigo-400 hover:shadow-md cursor-pointer hover:-translate-y-0.5 active:scale-[0.99]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono font-black text-slate-600 uppercase">
                                Bài {lesson.lesson_num}
                              </span>
                              {getEngineBadge(lesson.engine_type)}
                            </div>
                            {isCompleted ? (
                              <span className="flex items-center gap-1 text-[10px] font-black text-black bg-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500 shrink-0">
                                <CheckCircle2 className="w-3 h-3 text-black stroke-[3]" />
                                <span>Hoàn thành</span>
                              </span>
                            ) : isLocked ? (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-200 px-2 py-0.5 rounded-full shrink-0">
                                <Lock className="w-3 h-3 text-slate-500" />
                                <span>Chưa mở</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-black text-black bg-sky-300 px-2 py-0.5 rounded-full border border-sky-400 shrink-0">
                                Sẵn sàng
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm font-black text-slate-900 mb-1 line-clamp-1">
                            {lesson.title}
                          </h4>
                          <p className="text-xs text-slate-700 font-medium line-clamp-2 leading-relaxed mb-4">
                            {lesson.engine_type === 'stage_story'
                              ? lesson.description ||
                                lesson.goal ||
                                lesson.content ||
                                'Kể chuyện bằng sân khấu sự kiện'
                              : lesson.content ||
                                lesson.description ||
                                lesson.mission_prompt ||
                                'Giải thuật toán điều khiển qua lưới'}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                          {user ? (
                            <div className="flex items-center gap-1 text-black font-black text-[10px] bg-amber-400 px-2 py-0.5 rounded-md">
                              <Sparkles className="w-3 h-3 text-black" />
                              <span>+{lesson.xp_reward || 30} XP</span>
                            </div>
                          ) : (
                            <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                              Miễn phí
                            </span>
                          )}

                          {isLocked ? (
                            <span className="text-slate-600 font-bold text-[10px] flex items-center gap-1 truncate">
                              <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="truncate">
                                {lesson.lesson_num > 1 ? `Làm Bài ${lesson.lesson_num - 1} trước` : 'Chưa mở'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-indigo-700 font-black text-xs flex items-center gap-1 shrink-0">
                              <span>Vào học</span>
                              <Play className="w-3.5 h-3.5 fill-indigo-700" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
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
