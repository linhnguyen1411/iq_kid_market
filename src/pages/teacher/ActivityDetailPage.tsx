import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Copy, Check, RefreshCw, Trophy, Users,
  CheckCircle2, Clock, Play, Lock, ExternalLink, Archive,
  AlertCircle, HelpCircle, Radio
} from 'lucide-react';

import { ClassroomActivityDetail, ActivityParticipant, ActivityProgressMatrix, ExamActivityResults } from '../../types';
import { api } from '../../services/api';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';
import { ExamActivityResultsPanel } from '../../components/exams/ExamActivityResultsPanel';

export const ActivityDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<ClassroomActivityDetail | null>(null);
  const [matrix, setMatrix] = useState<ActivityProgressMatrix | null>(null);
  const [examResults, setExamResults] = useState<ExamActivityResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED'>('ALL');

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchDetail = async (isManualRefresh = false) => {
    if (!id) return;
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      const resDetail = await api.teacher.getActivity(id);

      if (resDetail.activity.source_type === 'exam') {
        const resExam = await api.exams.activityResults(id).catch(err => {
          console.warn('Could not fetch exam results:', err);
          return null;
        });
        setData(resDetail);
        setExamResults(resExam);
        setMatrix(null);
      } else {
        const resMatrix = await api.teacher.getProgressMatrix(id).catch(err => {
          console.warn('Could not fetch progress matrix:', err);
          return null;
        });
        setData(resDetail);
        setMatrix(resMatrix);
        setExamResults(null);
      }
      setError(null);
    } catch (err: any) {
      console.error('Lỗi khi tải kết quả hoạt động:', err);
      setError(err.message || 'Không thể tải kết quả hoạt động.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang tải ma trận tiến độ học sinh...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-xl mx-auto mb-3">
          ⚠️
        </div>
        <h3 className="text-base font-black text-slate-900">Không thể xem bài tập</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{error || 'Bài tập không tồn tại hoặc bạn không có quyền truy cập.'}</p>
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
        >
          Về trang giáo viên
        </button>
      </div>
    );
  }

  const { activity, participants } = data;
  const shareUrl = `${window.location.origin}/join/activity/${activity.activity_code}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activity.activity_code);
    setCopiedCode(true);
    playSynthSound('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCloseActivity = async () => {
    if (!window.confirm('Bạn có chắc muốn đóng bài tập này? Học sinh sẽ không thể làm bài thêm.')) return;
    try {
      await api.teacher.closeActivity(activity.id);
      playSynthSound('click');
      await fetchDetail(true);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi đóng bài tập.');
    }
  };

  const handleReopenActivity = async () => {
    try {
      await api.teacher.reopenActivity(activity.id);
      playSynthSound('celebrate');
      await fetchDetail(true);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi mở lại bài tập.');
    }
  };

  const handleArchiveActivity = async () => {
    if (!window.confirm('Lưu trữ bài tập sẽ chuyển vào chế độ chỉ đọc. Bạn có chắc chắn?')) return;
    try {
      await api.teacher.archiveActivity(activity.id);
      playSynthSound('click');
      await fetchDetail(true);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu trữ bài tập.');
    }
  };

  const handleStartLive = async () => {
    try {
      playSynthSound('click');
      const liveSession = await api.live.createOrGetSession(activity.id);
      navigate(paths.teacherLiveRoom(liveSession.id));
    } catch (err: any) {
      alert(err.message || 'Lỗi khi mở phiên trực tiếp.');
    }
  };

  // Matrix items & metrics
  const isExam = activity.source_type === 'exam';

  const totalStudents = isExam && examResults
    ? examResults.total_students
    : (matrix ? matrix.total_students : participants.length);
  const completedCount = isExam && examResults
    ? examResults.submitted_count
    : (matrix ? matrix.completed_count : participants.filter(p => p.status === 'completed').length);
  const inProgressCount = isExam && examResults
    ? examResults.in_progress_count
    : (matrix ? matrix.in_progress_count : participants.filter(p => p.status === 'in_progress').length);
  const notStartedCount = isExam && examResults
    ? examResults.not_started_count
    : (matrix ? matrix.not_started_count : 0);
  const avgScore = isExam && examResults
    ? examResults.average_best_score
    : (matrix ? matrix.average_score : (participants.length > 0
      ? Math.round(participants.reduce((sum, p) => sum + (p.score || 0), 0) / participants.length)
      : 0));

  const displayItems = matrix ? matrix.items.filter(item => {
    if (filterStatus === 'ALL') return true;
    return item.status === filterStatus;
  }) : participants.map(p => ({
    user_id: p.user_id,
    display_name: p.display_name,
    username: null,
    is_guest: !!p.is_guest,
    status: p.status === 'completed' ? 'COMPLETED' : (p.status === 'in_progress' ? 'IN_PROGRESS' : 'NOT_STARTED'),
    best_score: p.best_score ?? p.score,
    latest_score: p.latest_score ?? p.score,
    attempt_count: p.attempt_count,
    first_attempt_at: p.first_attempt_at,
    last_attempt_at: p.last_attempt_at,
    completed_at: p.completed_at,
  }));

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6 text-left pb-12">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacherClassDetail(activity.classroom_id))}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về trang lớp học</span>
        </button>
      </div>

      {/* Activity Header Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono font-extrabold px-3 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
              {activity.activity_code}
            </span>
            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
              activity.status === 'active'
                ? 'bg-emerald-50 text-emerald-700'
                : activity.status === 'closed'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-500'
            }`}>
              {activity.status === 'active' && '🟢 Đang mở nhận bài'}
              {activity.status === 'closed' && '🔒 Đã đóng'}
              {activity.status === 'archived' && '📦 Đã lưu trữ'}
            </span>
            {isExam && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                📝 Đề ôn thi • {examResults?.question_count ?? 30} câu • {examResults?.duration_minutes ?? 25} phút
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {activity.title}
          </h1>
          {activity.description && (
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">{activity.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-500">
            <span>📅 Tạo lúc: {new Date(activity.created_at).toLocaleDateString('vi-VN')}</span>
            {activity.due_date && (
              <span>⏰ Hạn nộp: {new Date(activity.due_date).toLocaleDateString('vi-VN')}</span>
            )}
            <span>🔄 Giới hạn: {activity.max_attempts ? `${activity.max_attempts} lượt/học sinh` : 'Không giới hạn'}</span>
          </div>
        </div>

        {/* Share & Actions Box */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col gap-2.5 min-w-[280px] w-full md:w-auto">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase font-bold text-indigo-500 block">Mã bài tập</span>
              <span className="text-lg font-black font-mono tracking-widest text-indigo-900">
                {activity.activity_code}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[44px] px-3 py-1 rounded-xl bg-white text-indigo-700 hover:bg-indigo-100 text-xs font-bold border border-indigo-200 flex items-center gap-1 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Đã chép' : 'Chép mã'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[44px] w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Đã chép link' : 'Sao chép link làm bài'}</span>
          </button>

          {activity.status === 'active' && !isExam && (
            <button
              type="button"
              onClick={handleStartLive}
              className="min-h-[44px] w-full py-2 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Radio className="w-4 h-4 animate-pulse" />
              <span>Bắt đầu Live trên lớp 🔴</span>
            </button>
          )}


          {activity.status === 'active' && (
            <button
              type="button"
              onClick={handleCloseActivity}
              className="min-h-[44px] w-full py-2 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Đóng bài tập này
            </button>
          )}

          {activity.status === 'closed' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReopenActivity}
                className="min-h-[44px] flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Mở lại bài</span>
              </button>
              <button
                type="button"
                onClick={handleArchiveActivity}
                className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Lưu trữ</span>
              </button>
            </div>
          )}

          {activity.status === 'archived' && (
            <button
              type="button"
              onClick={handleReopenActivity}
              className="min-h-[44px] w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Mở lại bài tập</span>
            </button>
          )}
        </div>
      </div>

      {/* Metrics Row (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Tổng Sĩ Số</span>
            <span className="text-xl sm:text-2xl font-black text-slate-800">{totalStudents} Em</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Đã Xong</span>
            <span className="text-xl sm:text-2xl font-black text-emerald-600">{completedCount} Em</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Đang Làm</span>
            <span className="text-xl sm:text-2xl font-black text-amber-600">{inProgressCount} Em</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Điểm TB</span>
            <span className="text-xl sm:text-2xl font-black text-purple-600">
              {isExam ? `${Number(avgScore || 0).toFixed(1)}/10` : `${avgScore} ⭐`}
            </span>
          </div>
        </div>
      </div>

      {/* Exam results or game progress matrix */}
      {isExam ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs">
          <ExamActivityResultsPanel activityId={activity.id} />
        </div>
      ) : (
      <>
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-800">Ma Trận Tiến Độ Toàn Bộ Lớp</h2>
            <p className="text-xs text-slate-500">
              Theo dõi trạng thái hoàn thành, Điểm Cao Nhất (Best Score) và Điểm Gần Nhất (Latest Score)
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchDetail(true)}
            disabled={refreshing}
            className="min-h-[44px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Làm mới bảng</span>
          </button>
        </div>

        {/* Filter Badges */}
        <div className="px-5 py-3 bg-slate-50/60 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterStatus('ALL')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterStatus === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Tất cả ({totalStudents})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('COMPLETED')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterStatus === 'COMPLETED'
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            Đã hoàn thành ({completedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('IN_PROGRESS')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterStatus === 'IN_PROGRESS'
                ? 'bg-amber-600 text-white'
                : 'bg-white border border-slate-200 text-amber-700 hover:bg-amber-50'
            }`}
          >
            Đang làm ({inProgressCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('NOT_STARTED')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterStatus === 'NOT_STARTED'
                ? 'bg-slate-600 text-white'
                : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-100'
            }`}
          >
            Chưa bắt đầu ({notStartedCount})
          </button>
        </div>

        {displayItems.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-bold text-slate-700">Không có học sinh nào phù hợp bộ lọc</p>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="py-3.5 px-4">STT</th>
                    <th className="py-3.5 px-4">Họ và tên</th>
                    <th className="py-3.5 px-4">Trạng thái</th>
                    <th className="py-3.5 px-4 text-center">Điểm cao nhất</th>
                    <th className="py-3.5 px-4 text-center">Điểm lần cuối</th>
                    <th className="py-3.5 px-4 text-center">Số lượt làm</th>
                    <th className="py-3.5 px-4">Lần nộp gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {displayItems.map((item, idx) => (
                    <tr key={item.user_id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{item.display_name}</span>
                          {item.is_guest && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">
                              Khách
                            </span>
                          )}
                        </div>
                        {item.username && (
                          <span className="text-[10px] font-mono text-slate-400 block">{item.username}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 font-bold bg-emerald-50 px-2.5 py-1 rounded-full text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Đã hoàn thành</span>
                          </span>
                        ) : item.status === 'IN_PROGRESS' ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 font-bold bg-amber-50 px-2.5 py-1 rounded-full text-[11px]">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Đang làm bài</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400 font-bold bg-slate-100 px-2.5 py-1 rounded-full text-[11px]">
                            <span>Chưa bắt đầu</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center font-black text-slate-900 text-sm">
                        {item.best_score !== null && item.best_score !== undefined ? (
                          <span className="text-indigo-600">{item.best_score} ⭐</span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center font-bold text-slate-600 text-xs">
                        {item.latest_score !== null && item.latest_score !== undefined ? (
                          <span>{item.latest_score}</span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-700">
                        {item.attempt_count > 0 ? item.attempt_count : <span className="text-slate-300 font-normal">0</span>}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-xs">
                        {item.last_attempt_at
                          ? new Date(item.last_attempt_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(item.last_attempt_at).toLocaleDateString('vi-VN')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View (< 640px) */}
            <div className="block md:hidden divide-y divide-slate-100">
              {displayItems.map((item, idx) => (
                <div key={item.user_id} className="p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-400 text-xs">#{idx + 1}</span>
                      <span className="font-bold text-slate-900 text-sm">{item.display_name}</span>
                      {item.is_guest && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">
                          Khách
                        </span>
                      )}
                    </div>
                    {item.status === 'COMPLETED' ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        Đã xong
                      </span>
                    ) : item.status === 'IN_PROGRESS' ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                        Đang làm
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">
                        Chưa làm
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl text-center text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Điểm cao nhất</span>
                      <span className="font-black text-indigo-600 text-sm">
                        {item.best_score !== null && item.best_score !== undefined ? `${item.best_score} ⭐` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Lần cuối</span>
                      <span className="font-bold text-slate-700 text-sm">
                        {item.latest_score !== null && item.latest_score !== undefined ? item.latest_score : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Số lượt</span>
                      <span className="font-mono font-bold text-slate-700 text-sm">{item.attempt_count}</span>
                    </div>
                  </div>

                  {item.last_attempt_at && (
                    <div className="text-[11px] text-slate-400 text-right">
                      Lần nộp cuối: {new Date(item.last_attempt_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(item.last_attempt_at).toLocaleDateString('vi-VN')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      </>
      )}
    </div>
  );
};
export default ActivityDetailPage;
