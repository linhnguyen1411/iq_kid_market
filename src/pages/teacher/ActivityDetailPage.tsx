import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Copy, Check, RefreshCw, Trophy, Users,
  CheckCircle2, Clock, Play, Lock, ExternalLink
} from 'lucide-react';
import { ClassroomActivityDetail, ActivityParticipant } from '../../types';
import { api } from '../../services/api';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const ActivityDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [data, setData] = useState<ClassroomActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchDetail = async (isManualRefresh = false) => {
    if (!id) return;
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);

      const res = await api.teacher.getActivity(id);
      setData(res);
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
        <p className="text-xs text-slate-500 font-bold">Đang tải kết quả bài tập của học sinh...</p>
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
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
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

  const completedCount = participants.filter((p) => p.status === 'completed').length;
  const inProgressCount = participants.filter((p) => p.status === 'in_progress').length;
  const avgScore = participants.length > 0
    ? Math.round(participants.reduce((sum, p) => sum + (p.score || 0), 0) / participants.length)
    : 0;

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6 text-left pb-12">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacherClassDetail(activity.classroom_id))}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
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
              activity.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}>
              {activity.status === 'active' ? '🟢 Đang mở nhận bài' : '🔒 Đã đóng'}
            </span>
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
            <span>🔒 Snapshot Version: {activity.snapshot_version_id ? 'Đã khóa cố định' : 'Mặc định'}</span>
          </div>
        </div>

        {/* Share & Actions Box */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col gap-2.5 min-w-[260px] w-full md:w-auto">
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
              className="px-2.5 py-1 rounded-xl bg-white text-indigo-700 hover:bg-indigo-100 text-xs font-bold border border-indigo-200 flex items-center gap-1 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCode ? 'Đã chép' : 'Chép mã'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Đã chép link' : 'Sao chép link làm bài'}</span>
          </button>

          {activity.status === 'active' && (
            <button
              type="button"
              onClick={handleCloseActivity}
              className="w-full py-1.5 bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Đóng bài tập này
            </button>
          )}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Học Sinh Tham Gia</span>
            <span className="text-2xl font-black text-slate-800">{participants.length} Em</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Đã Hoàn Thành</span>
            <span className="text-2xl font-black text-emerald-600">{completedCount} Em</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Điểm Trung Bình</span>
            <span className="text-2xl font-black text-amber-600">{avgScore} Điểm</span>
          </div>
        </div>
      </div>

      {/* Results Table Section */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-800">Tiến Độ & Điểm Số Từng Học Sinh</h2>
            <p className="text-xs text-slate-500">Dữ liệu chấm điểm tự động từ máy chủ</p>
          </div>
          <button
            type="button"
            onClick={() => fetchDetail(true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Làm mới kết quả</span>
          </button>
        </div>

        {participants.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center text-xl mx-auto mb-2">
              ⏳
            </div>
            <p className="text-sm font-bold text-slate-700">Chưa có học sinh nào nộp bài</p>
            <p className="text-xs text-slate-400 mt-1">
              Hãy gửi link hoặc mã <b>{activity.activity_code}</b> cho học sinh để bắt đầu nhé!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">STT</th>
                  <th className="py-3 px-4">Họ và tên</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Điểm số</th>
                  <th className="py-3 px-4 text-center">Số lượt làm</th>
                  <th className="py-3 px-4">Lần nộp gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {participants.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{p.display_name}</span>
                        {p.is_guest && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold">
                            Khách
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {p.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Đã hoàn thành</span>
                        </span>
                      ) : p.status === 'in_progress' ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" />
                          <span>Đang làm bài</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 font-bold">Chưa nộp</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-black text-slate-900 text-sm">
                      {p.score > 0 ? (
                        <span className="text-indigo-600">{p.score} ⭐</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                      {p.attempt_count}
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {p.last_attempt_at
                        ? new Date(p.last_attempt_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(p.last_attempt_at).toLocaleDateString('vi-VN')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
export default ActivityDetailPage;
