import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users, BookOpen, Sparkles, Copy, Check, ArrowLeft,
  Calendar, Clock, ExternalLink, ShieldAlert, Plus, CheckCircle2
} from 'lucide-react';
import { ClassroomDetail, ClassroomActivity, Game } from '../../types';
import { api } from '../../services/api';
import { useAppData } from '../../layouts/AppShell';
import { paths } from '../../routes/paths';
import { CreateActivityModal } from './CreateActivityModal';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const ClassroomDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { games } = useAppData();

  const [classroom, setClassroom] = useState<ClassroomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'activities' | 'members'>('activities');

  const [isCreateActivityOpen, setIsCreateActivityOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const fetchDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await api.teacher.getClass(id);
      setClassroom(data);
      setError(null);
    } catch (err: any) {
      console.error('Lỗi khi tải chi tiết lớp học:', err);
      setError(err.message || 'Không thể tải chi tiết lớp học.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang tải thông tin lớp học...</p>
      </div>
    );
  }

  if (error || !classroom) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-xl mx-auto mb-3">
          ⚠️
        </div>
        <h3 className="text-base font-black text-slate-900">Không thể xem lớp học</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{error || 'Lớp học không tồn tại hoặc bạn không có quyền truy cập.'}</p>
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
        >
          Về danh sách lớp
        </button>
      </div>
    );
  }

  const joinUrl = `${window.location.origin}/join/class/${classroom.class_code}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(joinUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(classroom.class_code);
    setCopiedCode(true);
    playSynthSound('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCloseActivity = async (activityId: string) => {
    if (!window.confirm('Bạn có chắc muốn đóng bài tập này? Học sinh sẽ không thể nộp thêm lượt mới.')) return;
    try {
      await api.teacher.closeActivity(activityId);
      playSynthSound('click');
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi đóng bài tập.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6 text-left pb-12">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về danh sách lớp học</span>
        </button>
      </div>

      {/* Classroom Hero Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-0.5 rounded-full text-xs font-extrabold bg-indigo-100 text-indigo-700">
              {classroom.grade ? `Khối ${classroom.grade}` : 'Mầm non - Tiểu học'}
            </span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-0.5 rounded-full">
              {classroom.status === 'active' ? 'Đang hoạt động' : 'Đã đóng'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {classroom.name}
          </h1>
          {classroom.description && (
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">{classroom.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs font-bold text-slate-600">
            <span>👥 {classroom.members?.length || 0} học sinh</span>
            <span>📋 {classroom.activities?.length || 0} hoạt động</span>
          </div>
        </div>

        {/* Share Link & Class Code Box */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col gap-3 min-w-[260px] w-full md:w-auto">
          <div>
            <span className="text-[10px] uppercase font-bold text-indigo-500 block mb-0.5">Mã lớp vào học</span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xl font-black font-mono tracking-widest text-indigo-900">
                {classroom.class_code}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-2.5 py-1 rounded-xl bg-white text-indigo-700 hover:bg-indigo-100 text-xs font-bold border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Đã chép' : 'Chép mã'}</span>
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-indigo-100">
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Đã sao chép link' : 'Sao chép link mời lớp'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabs Row + Action Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'activities'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            📋 Bài Tập & Hoạt Động ({classroom.activities?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'members'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            👥 Danh Sách Học Sinh ({classroom.members?.length || 0})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateActivityOpen(true)}
          className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Giao bài cho lớp này</span>
        </button>
      </div>

      {/* Tab 1: Activities */}
      {activeTab === 'activities' && (
        <div>
          {classroom.activities?.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl mx-auto mb-2">
                📝
              </div>
              <p className="text-sm font-black text-slate-800">Chưa có bài tập nào được giao cho lớp</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Bấm vào nút "Giao bài cho lớp này" ở trên để chọn một trò chơi trí tuệ và giao bài trong 1 phút.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {classroom.activities.map((act) => (
                <div
                  key={act.id}
                  className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {act.activity_code}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        act.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {act.status === 'active' ? '🟢 Đang mở' : 'Đã đóng'}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900 line-clamp-1">{act.title}</h3>
                    {act.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">{act.description}</p>
                    )}

                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                      <span>👥 {act.participant_count || 0} lượt nộp</span>
                      <span>🔄 Tối đa {act.max_attempts ? `${act.max_attempts} lần` : 'Vô hạn'}</span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(paths.teacherActivityDetail(act.id))}
                      className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                    >
                      <span>Xem kết quả</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                    {act.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleCloseActivity(act.id)}
                        className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Đóng bài
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Members Roster */}
      {activeTab === 'members' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          {classroom.members?.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-bold text-slate-600">Lớp chưa có học sinh nào tham gia.</p>
              <p className="text-xs text-slate-400 mt-1">
                Hãy chia sẻ mã lớp <b>{classroom.class_code}</b> cho phụ huynh hoặc học sinh nhé!
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">STT</th>
                    <th className="py-3 px-4">Họ và tên</th>
                    <th className="py-3 px-4">Tài khoản</th>
                    <th className="py-3 px-4">Loại tài khoản</th>
                    <th className="py-3 px-4">Ngày tham gia</th>
                    <th className="py-3 px-4">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {classroom.members.map((m, idx) => (
                    <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{m.display_name}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {m.user?.username || m.user_id}
                      </td>
                      <td className="py-3 px-4">
                        {m.user?.is_guest ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Tài khoản Khách
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            Chính thức
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {new Date(m.joined_at).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Đang học</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Giao Bài Tập */}
      <CreateActivityModal
        isOpen={isCreateActivityOpen}
        onClose={() => setIsCreateActivityOpen(false)}
        onSuccess={() => {
          fetchDetail();
        }}
        classrooms={[classroom]}
        games={games}
        preselectedClassId={classroom.id}
      />
    </div>
  );
};
export default ClassroomDetailPage;
