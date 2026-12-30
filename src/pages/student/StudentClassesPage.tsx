import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap, BookOpen, Clock, CheckCircle2, AlertCircle,
  Plus, ExternalLink, Sparkles, MessageSquare, ArrowRight,
  Search, RefreshCw, KeyRound, Award
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';

interface StudentClassroom {
  classroom_id: string;
  class_name: string;
  description?: string;
  grade?: number;
  class_code: string;
  teacher_name: string;
  joined_at: string;
  active_activities_count: number;
}

interface StudentActivity {
  activity_id: string;
  activity_code: string;
  title: string;
  description?: string;
  source_type: string;
  source_id: string;
  classroom_id: string;
  classroom_name: string;
  teacher_name: string;
  status: string;
  end_at?: string | null;
  my_status: 'not_started' | 'in_progress' | 'completed';
  my_score: number;
  my_attempt_count: number;
  max_attempts?: number | null;
  completed_at?: string | null;
  teacher_feedback?: string | null;
  teacher_graded_at?: string | null;
  exam_id?: string | null;
  exam_question_count?: number | null;
  exam_duration_minutes?: number | null;
  exam_best_score?: number | null;
  exam_latest_score?: number | null;
}

export const StudentClassesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, authToken, openAuthModal } = useAuth();

  const [activeTab, setActiveTab] = useState<'classes' | 'activities'>('classes');
  const [classrooms, setClassrooms] = useState<StudentClassroom[]>([]);
  const [activities, setActivities] = useState<StudentActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Join Code Modal
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [inputCode, setInputCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'not_started' | 'completed'>('all');

  const fetchData = async () => {
    try {
      const [classList, actList] = await Promise.all([
        api.student.myClassrooms(),
        api.student.myActivities(),
      ]);
      setClassrooms(classList || []);
      setActivities(actList || []);
      setError(null);
    } catch (err: any) {
      console.error('Lỗi khi tải dữ liệu lớp học sinh:', err);
      setError(err.message || 'Không thể tải danh sách lớp học của em.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (authToken) {
      setLoading(true);
      fetchData();
    } else {
      setLoading(false);
    }
  }, [authToken]);

  const handleRefresh = () => {
    setRefreshing(true);
    playSynthSound('click');
    fetchData();
  };

  const handleQuickJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = inputCode.trim().toUpperCase();
    if (!cleanCode) return;

    if (cleanCode.startsWith('ACT')) {
      setIsJoinModalOpen(false);
      navigate(paths.joinActivity(cleanCode));
      return;
    }

    setJoining(true);
    setJoinError(null);
    try {
      await api.join.joinClass(cleanCode, { display_name: user?.name });
      playSynthSound('victory');
      setIsJoinModalOpen(false);
      setInputCode('');
      await fetchData();
    } catch (err: any) {
      playSynthSound('incorrect');
      setJoinError(err.message || 'Mã lớp không hợp lệ hoặc đã hết hạn.');
    } finally {
      setJoining(false);
    }
  };

  if (!authToken || !user) {
    return (
      <div className="max-w-lg mx-auto my-14 p-8 rounded-3xl bg-white border border-indigo-100 text-center shadow-lg">
        <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-4">
          🎒
        </div>
        <h2 className="text-xl font-black text-slate-800">Đăng nhập để xem Lớp Của Em</h2>
        <p className="text-xs text-slate-500 mt-2 mb-6">
          Em cần đăng nhập hoặc tạo tài khoản để xem danh sách các lớp học và bài tập được thầy cô giao nhé!
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-black text-xs sm:text-sm shadow-md shadow-indigo-200 cursor-pointer"
        >
          Đăng nhập ngay 🚀
        </button>
      </div>
    );
  }

  // Filtered lists
  const filteredClassrooms = classrooms.filter((c) =>
    c.class_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.teacher_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.class_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredActivities = activities.filter((act) => {
    const matchesSearch = act.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      act.classroom_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      act.teacher_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === 'all' ? true :
      statusFilter === 'completed' ? act.my_status === 'completed' :
      act.my_status !== 'completed';
    return matchesSearch && matchesStatus;
  });

  const completedActivitiesCount = activities.filter((a) => a.my_status === 'completed').length;
  const pendingActivitiesCount = activities.filter((a) => a.my_status !== 'completed').length;

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 text-left pb-16">
      {/* 1. Header Banner */}
      <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-white/20">
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white font-extrabold text-xs uppercase tracking-wider mb-2 backdrop-blur-xs">
            <span>🎒 Không Gian Học Tập</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Lớp Học & Bài Tập Của Em
          </h1>
          <p className="text-xs sm:text-sm text-white/90 mt-1">
            Chào mừng <b>{user.name}</b>! Hãy cùng làm bài tập, tích lũy điểm thưởng và nhận lời khen từ thầy cô nhé.
          </p>
        </div>

        <div className="flex items-center gap-2.5 z-10 w-full md:w-auto">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-3 bg-white/20 hover:bg-white/30 text-white rounded-2xl transition-all cursor-pointer backdrop-blur-xs"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsJoinModalOpen(true);
              setJoinError(null);
              setInputCode('');
              playSynthSound('click');
            }}
            className="flex-1 md:flex-none px-5 py-3 rounded-2xl bg-white hover:bg-slate-50 text-indigo-700 font-black text-xs sm:text-sm transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 text-indigo-600" />
            <span>Vào Lớp Mới Bằng Mã</span>
          </button>
        </div>
      </div>

      {/* 2. KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl shrink-0">
            🏫
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Lớp đã tham gia</span>
            <span className="text-lg font-black text-slate-800">{classrooms.length} lớp</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center text-xl shrink-0">
            📝
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Tổng bài tập</span>
            <span className="text-lg font-black text-slate-800">{activities.length} bài</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-xl shrink-0">
            ⏳
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Cần làm</span>
            <span className="text-lg font-black text-amber-600">{pendingActivitiesCount} bài</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl shrink-0">
            🎯
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 block uppercase">Đã hoàn thành</span>
            <span className="text-lg font-black text-emerald-600">{completedActivitiesCount} bài</span>
          </div>
        </div>
      </div>

      {/* 3. Navigation Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-2.5 rounded-3xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('classes');
              playSynthSound('click');
            }}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'classes'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Lớp Học Của Em ({classrooms.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('activities');
              playSynthSound('click');
            }}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'activities'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Bài Tập Từ Thầy Cô ({activities.length})</span>
            {pendingActivitiesCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-400 text-slate-950 font-black text-[9px] rounded-full">
                {pendingActivitiesCount}
              </span>
            )}
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'classes' ? 'Tìm lớp hoặc tên giáo viên...' : 'Tìm bài tập...'}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* 4. Tab 1: Danh Sách Lớp Học Đã Tham Gia */}
      {activeTab === 'classes' && (
        <div>
          {loading ? (
            <div className="py-20 text-center">
              <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-slate-500 font-bold">Đang nạp danh sách lớp của em...</p>
            </div>
          ) : filteredClassrooms.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/90 shadow-xs">
              <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-3">
                🎒
              </div>
              <h3 className="text-base font-black text-slate-900">
                {searchQuery ? 'Không tìm thấy lớp học phù hợp' : 'Bé chưa tham gia lớp học nào'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto mb-5">
                {searchQuery
                  ? 'Hãy thử tìm kiếm với từ khóa khác nhé.'
                  : 'Hãy hỏi thầy cô giáo mã lớp gồm 6 ký tự để tham gia và nhận bài tập làm ngay nhé!'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsJoinModalOpen(true);
                  setJoinError(null);
                  setInputCode('');
                }}
                className="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nhập mã vào lớp ngay</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClassrooms.map((c) => (
                <div
                  key={c.classroom_id}
                  className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[11px] font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                        MÃ: {c.class_code}
                      </span>
                      {c.grade && (
                        <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                          Khối {c.grade}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-black text-slate-900 line-clamp-1">{c.class_name}</h3>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <span>👩‍🏫 Giáo viên:</span>
                      <b className="text-slate-700">{c.teacher_name}</b>
                    </p>

                    {c.description && (
                      <p className="text-xs text-slate-400 line-clamp-2 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {c.description}
                      </p>
                    )}

                    <div className="mt-4 p-3 rounded-2xl bg-indigo-50/60 border border-indigo-100 flex items-center justify-between text-xs">
                      <span className="text-slate-600 font-bold">Bài tập đang mở:</span>
                      <span className="font-black text-indigo-700">{c.active_activities_count} bài tập</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 font-medium">
                      Tham gia: {c.joined_at ? new Date(c.joined_at).toLocaleDateString('vi-VN') : 'Mới đây'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('activities');
                        setSearchQuery(c.class_name);
                        playSynthSound('click');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <span>Xem bài tập</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Tab 2: Danh Sách Bài Tập Từ Thầy Cô */}
      {activeTab === 'activities' && (
        <div className="space-y-4">
          {/* Status filter chips */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Tất cả ({activities.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('not_started')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === 'not_started'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Chưa hoàn thành ({pendingActivitiesCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === 'completed'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Đã nộp bài ({completedActivitiesCount})
            </button>
          </div>

          {loading ? (
            <div className="py-20 text-center">
              <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-slate-500 font-bold">Đang nạp bài tập từ thầy cô...</p>
            </div>
          ) : filteredActivities.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/90 shadow-xs">
              <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-3">
                📝
              </div>
              <h3 className="text-base font-black text-slate-900">Không có bài tập nào</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Hiện tại các lớp học của em chưa có bài tập mới nào cần làm. Hãy thường xuyên kiểm tra nhé!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredActivities.map((act) => {
                const isCompleted = act.my_status === 'completed';
                const isPending = !isCompleted;
                const isExam = act.source_type === 'exam';
                const examBestScore =
                  isExam && act.exam_best_score !== null && act.exam_best_score !== undefined
                    ? Number(act.exam_best_score)
                    : null;
                const scoreText = isExam
                  ? `${examBestScore !== null ? examBestScore.toFixed(1) : act.my_score}/10`
                  : `${act.my_score}đ`;

                return (
                  <div
                    key={act.activity_id}
                    className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-[11px] font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {act.activity_code}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {isCompleted ? `🟢 Đã nộp (${scoreText})` : '🟠 Chưa nộp'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {isExam && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                            📝 Đề ôn thi • {act.exam_question_count ?? 30} câu • {act.exam_duration_minutes ?? 25} phút
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-black text-slate-900 line-clamp-1">{act.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lớp: <b className="text-slate-700">{act.classroom_name}</b> • GV: <b className="text-slate-700">{act.teacher_name}</b>
                      </p>

                      {act.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          {act.description}
                        </p>
                      )}

                      {/* Teacher Feedback Banner if available */}
                      {act.teacher_feedback && (
                        <div className="mt-3 p-3 rounded-2xl bg-pink-50 border border-pink-100 text-xs text-pink-900">
                          <span className="font-extrabold flex items-center gap-1 text-pink-700 mb-0.5">
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Lời nhận xét từ thầy cô:</span>
                          </span>
                          <p className="italic">"{act.teacher_feedback}"</p>
                        </div>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold block uppercase">Số lần làm</span>
                          <span className="font-black text-slate-800">
                            {act.my_attempt_count} / {act.max_attempts ? `${act.max_attempts} lần` : 'Vô hạn'}
                          </span>
                        </div>
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold block uppercase">Điểm cao nhất</span>
                          <span className="font-black text-emerald-600">
                            {isExam
                              ? (examBestScore !== null ? `${examBestScore.toFixed(1)}/10` : '—')
                              : (act.my_score > 0 ? `${act.my_score} đ` : '—')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400 font-medium">
                        {act.end_at ? `Hạn: ${new Date(act.end_at).toLocaleDateString('vi-VN')}` : 'Không giới hạn thời gian'}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          playSynthSound('click');
                          if (isExam) {
                            navigate(paths.examTake(act.activity_id));
                            return;
                          }
                          navigate(paths.joinActivity(act.activity_code));
                        }}
                        className={`px-4 py-2 rounded-xl font-black text-xs transition-all shadow-xs cursor-pointer flex items-center gap-1.5 ${
                          isCompleted
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                            : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200'
                        }`}
                      >
                        <span>{isExam ? (isCompleted ? 'Làm lại' : 'Vào làm bài') : (isCompleted ? 'Làm lại bài' : 'Làm bài ngay')}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. Quick Join Classroom Modal */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-2xl mx-auto mb-3">
              🔑
            </div>
            <h3 className="text-base font-black text-slate-900 text-center mb-1">
              Vào Lớp Học Bằng Mã
            </h3>
            <p className="text-xs text-slate-500 text-center mb-4">
              Nhập mã 6 ký tự do thầy cô cung cấp để tham gia lớp hoặc làm bài tập ngay.
            </p>

            {joinError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-600 text-center">
                {joinError}
              </div>
            )}

            <form onSubmit={handleQuickJoinSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                placeholder="Ví dụ: TOAN3A hoặc ACT001"
                maxLength={10}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-black text-center text-slate-900 tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500 min-h-[44px]"
                autoFocus
                required
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsJoinModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={joining || !inputCode.trim()}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{joining ? 'Đang vào lớp...' : 'Xác nhận vào lớp'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentClassesPage;
