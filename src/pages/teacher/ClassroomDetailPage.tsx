import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users, BookOpen, Sparkles, Copy, Check, ArrowLeft,
  Calendar, Clock, ExternalLink, ShieldAlert, Plus, CheckCircle2,
  RefreshCw, Trash2, Edit3, Archive, Play, AlertCircle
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
  const [activityFilter, setActivityFilter] = useState<'all' | 'active' | 'closed' | 'archived'>('all');

  const [isCreateActivityOpen, setIsCreateActivityOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Edit student display name modal state
  const [editingMember, setEditingMember] = useState<{ userId: string; currentName: string } | null>(null);
  const [newNameInput, setNewNameInput] = useState('');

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
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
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

  const handleRegenerateCode = async () => {
    if (!window.confirm('Tạo lại mã lớp sẽ vô hiệu hóa mã cũ. Những học sinh đã vào lớp sẽ không bị ảnh hưởng. Bạn có chắc muốn tạo lại mã?')) {
      return;
    }
    try {
      setActionLoading(true);
      const res = await api.teacher.regenerateClassCode(classroom.id);
      playSynthSound('celebrate');
      setClassroom(prev => prev ? { ...prev, class_code: res.class_code } : null);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi tạo lại mã lớp.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async (userId: string, name: string) => {
    if (!window.confirm(`Bạn có chắc muốn xóa học sinh "${name}" khỏi lớp học? Học sinh này sẽ không thể vào lớp hay làm bài tập nữa.`)) {
      return;
    }
    try {
      setActionLoading(true);
      await api.teacher.removeMember(classroom.id, userId);
      playSynthSound('click');
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa học sinh.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveDisplayName = async () => {
    if (!editingMember || !newNameInput.trim()) return;
    try {
      setActionLoading(true);
      await api.teacher.updateMemberDisplayName(classroom.id, editingMember.userId, newNameInput.trim());
      playSynthSound('click');
      setEditingMember(null);
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật tên học sinh.');
    } finally {
      setActionLoading(false);
    }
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

  const handleReopenActivity = async (activityId: string) => {
    try {
      await api.teacher.reopenActivity(activityId);
      playSynthSound('celebrate');
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi mở lại bài tập.');
    }
  };

  const handleArchiveActivity = async (activityId: string) => {
    if (!window.confirm('Lưu trữ bài tập sẽ chuyển vào chế độ chỉ đọc lịch sử. Bạn có chắc chắn?')) return;
    try {
      await api.teacher.archiveActivity(activityId);
      playSynthSound('click');
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu trữ bài tập.');
    }
  };

  // Filter members (hide soft-removed by default or count active)
  const activeMembers = (classroom.members || []).filter(m => m.status === 'active');
  const removedMembers = (classroom.members || []).filter(m => m.status === 'removed');

  // Filter activities
  const filteredActivities = (classroom.activities || []).filter(a => {
    if (activityFilter === 'all') return true;
    return a.status === activityFilter;
  });

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6 text-left pb-12">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer min-h-[44px]"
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
              {classroom.status === 'active' ? 'Đang hoạt động' : 'Đã lưu trữ'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {classroom.name}
          </h1>
          {classroom.description && (
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">{classroom.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-4 mt-4 text-xs font-bold text-slate-600">
            <span>👥 {activeMembers.length} học sinh</span>
            <span>📋 {classroom.activities?.length || 0} bài tập</span>
          </div>
        </div>

        {/* Share Link & Class Code Box */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col gap-3 min-w-[280px] w-full md:w-auto">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] uppercase font-bold text-indigo-500">Mã lớp vào học</span>
              <button
                type="button"
                onClick={handleRegenerateCode}
                disabled={actionLoading}
                title="Tạo lại mã lớp mới"
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer py-1 px-1.5 rounded-md hover:bg-indigo-100/60 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${actionLoading ? 'animate-spin' : ''}`} />
                <span>Đổi mã</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xl font-black font-mono tracking-widest text-indigo-900">
                {classroom.class_code}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="min-h-[44px] px-3 py-1 rounded-xl bg-white text-indigo-700 hover:bg-indigo-100 text-xs font-bold border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer"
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
              className="min-h-[44px] w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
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
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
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
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'members'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            👥 Danh Sách Học Sinh ({activeMembers.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateActivityOpen(true)}
          className="min-h-[44px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Giao bài cho lớp này</span>
        </button>
      </div>

      {/* Tab 1: Activities */}
      {activeTab === 'activities' && (
        <div className="flex flex-col gap-4">
          {/* Sub-filters for activities */}
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'active', 'closed', 'archived'] as const).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setActivityFilter(f)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  activityFilter === f
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f === 'all' && `Tất cả (${classroom.activities?.length || 0})`}
                {f === 'active' && `Đang mở (${classroom.activities?.filter(a => a.status === 'active').length || 0})`}
                {f === 'closed' && `Đã đóng (${classroom.activities?.filter(a => a.status === 'closed').length || 0})`}
                {f === 'archived' && `Lưu trữ (${classroom.activities?.filter(a => a.status === 'archived').length || 0})`}
              </button>
            ))}
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl mx-auto mb-2">
                📝
              </div>
              <p className="text-sm font-black text-slate-800">Không có bài tập nào phù hợp bộ lọc</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Bấm vào nút "Giao bài cho lớp này" ở trên để tạo bài tập mới cho học sinh.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredActivities.map((act) => (
                <div
                  key={act.id}
                  className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {act.activity_code}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        act.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : act.status === 'closed'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>
                        {act.status === 'active' && '🟢 Đang mở'}
                        {act.status === 'closed' && '🔒 Đã đóng'}
                        {act.status === 'archived' && '📦 Đã lưu trữ'}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900 line-clamp-1">{act.title}</h3>
                    {act.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">{act.description}</p>
                    )}

                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                      <span>👥 {act.participant_count || 0} học sinh</span>
                      <span>🔄 Tối đa {act.max_attempts ? `${act.max_attempts} lần` : 'Vô hạn'}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(paths.teacherActivityDetail(act.id))}
                      className="min-h-[44px] flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                    >
                      <span>Xem kết quả & Ma trận</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    {act.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleCloseActivity(act.id)}
                        className="min-h-[44px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Đóng bài
                      </button>
                    )}
                    {act.status === 'closed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReopenActivity(act.id)}
                          className="min-h-[44px] py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Mở lại</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveActivity(act.id)}
                          className="min-h-[44px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Lưu trữ</span>
                        </button>
                      </>
                    )}
                    {act.status === 'archived' && (
                      <button
                        type="button"
                        onClick={() => handleReopenActivity(act.id)}
                        className="min-h-[44px] py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Mở lại hoạt động</span>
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
        <div className="flex flex-col gap-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            {activeMembers.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-slate-600">Lớp chưa có học sinh nào tham gia.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Hãy chia sẻ mã lớp <b>{classroom.class_code}</b> cho phụ huynh hoặc học sinh nhé!
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider">
                        <th className="py-3.5 px-4">STT</th>
                        <th className="py-3.5 px-4">Họ và tên</th>
                        <th className="py-3.5 px-4">Tài khoản</th>
                        <th className="py-3.5 px-4">Loại tài khoản</th>
                        <th className="py-3.5 px-4">Ngày tham gia</th>
                        <th className="py-3.5 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                      {activeMembers.map((m, idx) => (
                        <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">{m.display_name}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMember({ userId: m.user_id, currentName: m.display_name });
                                  setNewNameInput(m.display_name);
                                }}
                                title="Đổi tên hiển thị"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-500">
                            {m.username || (m.user?.username) || m.user_id}
                          </td>
                          <td className="py-3.5 px-4">
                            {m.is_guest || m.user?.is_guest ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Khách vãng lai
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                Chính thức
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500">
                            {new Date(m.joined_at).toLocaleDateString('vi-VN')}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.user_id, m.display_name)}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3 py-1.5 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 mr-1" />
                              <span>Xóa</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View (< 640px) */}
                <div className="block md:hidden divide-y divide-slate-100">
                  {activeMembers.map((m, idx) => (
                    <div key={m.id} className="p-4 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-slate-400 text-xs">#{idx + 1}</span>
                          <span className="font-bold text-slate-900 text-sm">{m.display_name}</span>
                        </div>
                        {m.is_guest || m.user?.is_guest ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Khách
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                            Chính thức
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono">{m.username || (m.user?.username) || m.user_id}</span>
                        <span>Tham gia: {new Date(m.joined_at).toLocaleDateString('vi-VN')}</span>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-50">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMember({ userId: m.user_id, currentName: m.display_name });
                            setNewNameInput(m.display_name);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Đổi tên</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.user_id, m.display_name)}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold flex items-center gap-1 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa khỏi lớp</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Soft-removed members accordion if any */}
          {removedMembers.length > 0 && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-500">
              <span className="font-bold text-slate-700">Lịch sử: {removedMembers.length} học sinh đã rời hoặc bị xóa khỏi lớp.</span>
              <p className="mt-0.5">Dữ liệu bài nộp và điểm số lịch sử của những học sinh này vẫn được lưu trữ an toàn trong báo cáo hoạt động.</p>
            </div>
          )}
        </div>
      )}

      {/* Edit Student Display Name Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-base font-black text-slate-900 mb-1">Đổi tên hiển thị trong lớp</h3>
            <p className="text-xs text-slate-500 mb-4">
              Tên này sẽ hiển thị riêng trong sổ điểm và báo cáo của lớp học này.
            </p>

            <div className="flex flex-col gap-3">
              <input
                type="text"
                value={newNameInput}
                onChange={e => setNewNameInput(e.target.value)}
                placeholder="Nhập tên học sinh..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-hidden focus:border-indigo-600 min-h-[44px]"
                autoFocus
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleSaveDisplayName}
                  disabled={actionLoading || !newNameInput.trim()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {actionLoading ? 'Đang lưu...' : 'Lưu tên mới'}
                </button>
              </div>
            </div>
          </div>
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
