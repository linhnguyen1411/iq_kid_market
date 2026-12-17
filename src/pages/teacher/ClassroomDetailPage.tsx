import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users, BookOpen, Sparkles, Copy, Check, ArrowLeft,
  Calendar, Clock, ExternalLink, ShieldAlert, Plus, CheckCircle2,
  Settings, Download, Search, Filter, Award, TrendingUp,
  MessageSquare, Edit3, X, HelpCircle, AlertCircle, BarChart3,
  RefreshCw, CheckSquare, Trash2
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
  const [matrixData, setMatrixData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tabs: 'activities' | 'members' | 'matrix' | 'grading' | 'stats'
  const [activeTab, setActiveTab] = useState<'activities' | 'members' | 'matrix' | 'grading' | 'stats'>('activities');

  // Modals & Popups
  const [isCreateActivityOpen, setIsCreateActivityOpen] = useState(false);
  const [isEditClassOpen, setIsEditClassOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Search & Filters in Activities tab
  const [activitySearch, setActivitySearch] = useState('');
  const [activityStatusFilter, setActivityStatusFilter] = useState<'all' | 'active' | 'closed'>('all');

  // Search in Members tab
  const [memberSearch, setMemberSearch] = useState('');

  // Edit Classroom Form state
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState<number | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [savingClass, setSavingClass] = useState(false);

  // Fast Grading Modal / Drawer
  const [gradingItem, setGradingItem] = useState<{
    activityId: string;
    activityTitle: string;
    userId: string;
    studentName: string;
    currentScore: number;
    currentFeedback: string;
  } | null>(null);
  const [inputScore, setInputScore] = useState<number>(100);
  const [inputFeedback, setInputFeedback] = useState<string>('');
  const [savingGrade, setSavingGrade] = useState(false);

  // Member management state
  const [editingMember, setEditingMember] = useState<{ userId: string; currentName: string } | null>(null);
  const [newNameInput, setNewNameInput] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const data = await api.teacher.getClass(id);
      setClassroom(data);
      const c = (data as any).classroom || data;
      setEditName(c.name || '');
      setEditGrade(c.grade || null);
      setEditDescription(c.description || '');
      setEditStatus(c.status || 'active');
      setError(null);
    } catch (err: any) {
      console.error('Lỗi khi tải chi tiết lớp học:', err);
      setError(err.message || 'Không thể tải chi tiết lớp học.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMatrix = async () => {
    if (!id) return;
    try {
      setLoadingMatrix(true);
      const mData = await api.teacher.getClassMatrix(id);
      setMatrixData(mData);
    } catch (err) {
      console.error('Lỗi khi nạp ma trận sổ điểm:', err);
    } finally {
      setLoadingMatrix(false);
    }
  };

  useEffect(() => {
    fetchDetail();
    fetchMatrix();
  }, [id]);

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang tải trung tâm quản lý lớp học...</p>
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

  const joinUrl = `${window.location.origin}/join/class/${classroom.classroom.class_code}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(joinUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(classroom.classroom.class_code);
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
      await fetchMatrix();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi đóng bài tập.');
    }
  };

  const handleReopenActivity = async (activityId: string) => {
    try {
      await api.teacher.reopenActivity(activityId);
      playSynthSound('click');
      await fetchDetail();
      await fetchMatrix();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi mở lại bài tập.');
    }
  };

  const handleSaveClassEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingClass(true);
    try {
      await api.teacher.updateClass(classroom.classroom.id, {
        name: editName.trim(),
        grade: editGrade,
        description: editDescription.trim() || undefined,
        status: editStatus,
      });
      playSynthSound('victory');
      setIsEditClassOpen(false);
      await fetchDetail();
      await fetchMatrix();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật lớp học.');
    } finally {
      setSavingClass(false);
    }
  };

  const handleOpenGrading = (activityId: string, activityTitle: string, userId: string, studentName: string, score: number, feedback?: string) => {
    setGradingItem({
      activityId,
      activityTitle,
      userId,
      studentName,
      currentScore: score,
      currentFeedback: feedback || '',
    });
    setInputScore(score || 100);
    setInputFeedback(feedback || 'Con làm bài rất tốt, tiếp tục phát huy nhé!');
  };

  const handleSubmitGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingItem) return;
    setSavingGrade(true);
    try {
      await api.teacher.gradeParticipant(gradingItem.activityId, gradingItem.userId, {
        score: inputScore,
        teacher_feedback: inputFeedback.trim(),
      });
      playSynthSound('victory');
      setGradingItem(null);
      await fetchMatrix();
      await fetchDetail();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật điểm.');
    } finally {
      setSavingGrade(false);
    }
  };

  const handleRemoveMember = async (userId: string, name: string) => {
    if (!classroom) return;
    if (!window.confirm(`Bạn có chắc muốn xóa học sinh "${name}" khỏi lớp học? Học sinh này sẽ không thể vào lớp hay làm bài tập nữa.`)) {
      return;
    }
    try {
      setActionLoading(true);
      await api.teacher.removeMember(classroom.classroom.id, userId);
      playSynthSound('click');
      await fetchDetail();
      await fetchMatrix();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa học sinh.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveDisplayName = async () => {
    if (!classroom || !editingMember || !newNameInput.trim()) return;
    try {
      setActionLoading(true);
      await api.teacher.updateMemberDisplayName(classroom.classroom.id, editingMember.userId, newNameInput.trim());
      playSynthSound('click');
      setEditingMember(null);
      await fetchDetail();
      await fetchMatrix();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật tên học sinh.');
    } finally {
      setActionLoading(false);
    }
  };

  // Filtered activities
  const filteredActivities = (classroom.activities || []).filter((act) => {
    const matchesSearch = act.title.toLowerCase().includes(activitySearch.toLowerCase()) ||
      act.activity_code.toLowerCase().includes(activitySearch.toLowerCase());
    const matchesStatus = activityStatusFilter === 'all' ? true : act.status === activityStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered members
  const filteredMembers = (classroom.members || []).filter((m) =>
    m.display_name.toLowerCase().includes(memberSearch.toLowerCase()) ||
    m.user_id.toLowerCase().includes(memberSearch.toLowerCase())
  );

  // Quick stats derived from matrixData or fallback
  const totalStudents = matrixData?.summary?.total_students ?? classroom.members?.length ?? 0;
  const totalActivities = matrixData?.summary?.total_activities ?? classroom.activities?.length ?? 0;
  const completionRate = matrixData?.summary?.overall_completion_rate ?? 0;
  const averageClassScore = matrixData?.summary?.overall_average_score ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-6 text-left pb-16">
      {/* Top Breadcrumb & Controls */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về danh sách lớp học</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditClassOpen(true)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Cài đặt lớp</span>
          </button>

          <a
            href={api.teacher.exportClassMatrixCsvUrl(classroom.classroom.id)}
            download
            className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Xuất bảng điểm ra file Excel/CSV tiếng Việt"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất sổ điểm Excel</span>
          </a>
        </div>
      </div>

      {/* Classroom Hero Card (Thực thể Lớp học Độc Lập) */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/90 shadow-2xs relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-3 py-0.5 rounded-full text-xs font-extrabold bg-indigo-100 text-indigo-700">
                {classroom.classroom.grade ? `Khối ${classroom.classroom.grade} Tiểu học` : 'Mầm non - Tiểu học'}
              </span>
              <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                classroom.classroom.status === 'active'
                  ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                  : 'text-slate-500 bg-slate-100'
              }`}>
                {classroom.classroom.status === 'active' ? '🟢 Đang hoạt động' : '📁 Đã lưu trữ'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>{classroom.classroom.name}</span>
            </h1>

            {classroom.classroom.description && (
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">{classroom.classroom.description}</p>
            )}

            {/* Sĩ số và ngày tạo */}
            <div className="flex flex-wrap items-center gap-2.5 mt-3 text-xs font-bold text-slate-600">
              <span className="bg-slate-100 px-2.5 py-1 rounded-xl">👥 {totalStudents} học sinh</span>
              <span className="bg-slate-100 px-2.5 py-1 rounded-xl">📋 {totalActivities} bài tập</span>
              <span className="bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-xl">
                📅 Tạo: {new Date(classroom.classroom.created_at).toLocaleDateString('vi-VN')}
              </span>
            </div>
          </div>

          {/* Quick Invite & Class Code Widget */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col gap-2 min-w-[260px] w-full md:w-auto shadow-2xs">
            <span className="text-[10px] uppercase font-black text-indigo-500 tracking-wider">
              Mã vào lớp (Chia sẻ cho học sinh)
            </span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-2xl font-black font-mono tracking-widest text-indigo-900 bg-white px-3 py-1 rounded-xl border border-indigo-100">
                {classroom.classroom.class_code}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3 py-1.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-100 text-xs font-bold border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Đã chép' : 'Chép mã'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Đã sao chép link' : 'Sao chép link mời'}</span>
            </button>
          </div>
        </div>

        {/* 4 Thẻ KPI Chỉ Số Học Tập Của Lớp */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-150">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Sĩ số lớp</div>
            <div className="text-xl sm:text-2xl font-black text-slate-900">
              {totalStudents} <span className="text-xs font-medium text-slate-400">em</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Đã tham gia lớp học</div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-150">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Bài tập đã giao</div>
            <div className="text-xl sm:text-2xl font-black text-slate-900">
              {totalActivities} <span className="text-xs font-medium text-slate-400">bài</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {classroom.activities?.filter((a) => a.status === 'active').length || 0} đang mở làm bài
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-150">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Tỷ lệ hoàn thành</div>
            <div className="text-xl sm:text-2xl font-black text-indigo-600">
              {completionRate}%
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Tiến độ nộp bài cả lớp</div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-150">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">Điểm TB toàn lớp</div>
            <div className="text-xl sm:text-2xl font-black text-emerald-600">
              {averageClassScore} <span className="text-xs font-medium text-slate-400">/ 100</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              {averageClassScore >= 80 ? 'Học lực Xuất sắc 🌟' : averageClassScore >= 65 ? 'Học lực Khá Giỏi' : 'Cần bồi dưỡng thêm'}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 2-COLUMN LAYOUT: LEFT MENU + WORKSPACE ==================== */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT MENU SIDEBAR */}
        <aside className="w-full lg:w-72 xl:w-80 shrink-0 flex flex-col gap-4 lg:sticky lg:top-20">
          {/* Nút Hành Động Chính: Giao Bài Tập Mới */}
          <button
            type="button"
            onClick={() => setIsCreateActivityOpen(true)}
            className="w-full py-3.5 px-4 bg-gradient-to-r from-amber-400 via-amber-350 to-amber-400 hover:from-amber-300 hover:to-amber-350 text-slate-950 font-black text-sm rounded-2xl shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer border border-amber-300"
          >
            <Sparkles className="w-4 h-4 text-amber-900" />
            <span>+ Giao bài tập mới</span>
          </button>

          {/* Left Navigation Menu Card */}
          <div className="bg-white rounded-3xl p-3 border border-slate-200/90 shadow-2xs">
            <div className="hidden lg:block px-3 py-2 text-[11px] font-black uppercase tracking-wider text-slate-400">
              Menu Quản Lý Lớp
            </div>

            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
              {/* 1. Giao bài tập & Hoạt động */}
              <button
                type="button"
                onClick={() => setActiveTab('activities')}
                className={`w-auto min-w-[130px] max-w-[200px] shrink-0 lg:w-full lg:max-w-none text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                  activeTab === 'activities'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeTab === 'activities' ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-600'
                  }`}>
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-xs">Giao bài tập & Hoạt động</div>
                    <div className={`text-[10px] hidden lg:block ${activeTab === 'activities' ? 'text-indigo-100' : 'text-slate-400'}`}>
                      Quản lý bài giao & hạn nộp
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-black shrink-0 ${
                  activeTab === 'activities' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {classroom.activities?.length || 0}
                </span>
              </button>

              {/* 2. Danh sách Học sinh */}
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className={`w-auto min-w-[130px] max-w-[200px] shrink-0 lg:w-full lg:max-w-none text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                  activeTab === 'members'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeTab === 'members' ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-600'
                  }`}>
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-xs">Danh sách Học sinh</div>
                    <div className={`text-[10px] hidden lg:block ${activeTab === 'members' ? 'text-indigo-100' : 'text-slate-400'}`}>
                      Sĩ số, đổi tên & xóa học sinh
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-black shrink-0 ${
                  activeTab === 'members' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  {classroom.members?.length || 0}
                </span>
              </button>

              {/* 3. Ma trận tiến độ */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('matrix');
                  fetchMatrix();
                }}
                className={`w-auto min-w-[130px] max-w-[200px] shrink-0 lg:w-full lg:max-w-none text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                  activeTab === 'matrix'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeTab === 'matrix' ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-600'
                  }`}>
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-xs">Ma trận tiến độ</div>
                    <div className={`text-[10px] hidden lg:block ${activeTab === 'matrix' ? 'text-indigo-100' : 'text-slate-400'}`}>
                      Sổ điểm lớp học tổng thể
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  activeTab === 'matrix' ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-700'
                }`}>
                  Sổ điểm
                </span>
              </button>

              {/* 4. Chấm bài & Nhận xét */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('grading');
                  fetchMatrix();
                }}
                className={`w-auto min-w-[130px] max-w-[200px] shrink-0 lg:w-full lg:max-w-none text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                  activeTab === 'grading'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeTab === 'grading' ? 'bg-white/20 text-white' : 'bg-purple-50 text-purple-600'
                  }`}>
                    <Edit3 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-xs">Chấm bài & Nhận xét</div>
                    <div className={`text-[10px] hidden lg:block ${activeTab === 'grading' ? 'text-indigo-100' : 'text-slate-400'}`}>
                      Nhập điểm & gửi lời phê
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  activeTab === 'grading' ? 'bg-white/20 text-white' : 'bg-purple-50 text-purple-700'
                }`}>
                  Chấm bài
                </span>
              </button>

              {/* 5. Thống kê & Báo cáo */}
              <button
                type="button"
                onClick={() => setActiveTab('stats')}
                className={`w-auto min-w-[130px] max-w-[200px] shrink-0 lg:w-full lg:max-w-none text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                  activeTab === 'stats'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    activeTab === 'stats' ? 'bg-white/20 text-white' : 'bg-sky-50 text-sky-600'
                  }`}>
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-black text-xs">Thống kê & Báo cáo</div>
                    <div className={`text-[10px] hidden lg:block ${activeTab === 'stats' ? 'text-indigo-100' : 'text-slate-400'}`}>
                      Phân tích học lực & nộp bài
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  activeTab === 'stats' ? 'bg-white/20 text-white' : 'bg-sky-50 text-sky-700'
                }`}>
                  Báo cáo
                </span>
              </button>
            </nav>
          </div>
        </aside>

        {/* RIGHT WORKSPACE */}
        <main className="flex-1 min-w-0 w-full space-y-4">
          {/* Active Section Header */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg">
                  {activeTab === 'activities' && '📋'}
                  {activeTab === 'members' && '👥'}
                  {activeTab === 'matrix' && '📊'}
                  {activeTab === 'grading' && '✍️'}
                  {activeTab === 'stats' && '📈'}
                </span>
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  {activeTab === 'activities' && 'Giao Bài Tập & Hoạt Động'}
                  {activeTab === 'members' && 'Danh Sách Học Sinh'}
                  {activeTab === 'matrix' && 'Ma Trận Tiến Độ (Sổ Điểm)'}
                  {activeTab === 'grading' && 'Chấm Bài & Nhận Xét'}
                  {activeTab === 'stats' && 'Thống Kê & Báo Cáo'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTab === 'activities' && 'Quản lý toàn bộ bài học đã giao, theo dõi hạn nộp và mở/đóng bài tập.'}
                {activeTab === 'members' && 'Danh sách học sinh trong lớp, cập nhật tên hiển thị hoặc xóa khỏi lớp học.'}
                {activeTab === 'matrix' && 'Sổ điểm toàn diện, tổng hợp điểm số và tiến độ nộp bài của từng học sinh.'}
                {activeTab === 'grading' && 'Chấm điểm nhanh, gửi nhận xét và lời khen ngợi cho học sinh theo từng bài tập.'}
                {activeTab === 'stats' && 'Phân tích học lực, tỷ lệ tham gia và học sinh nổi bật trong lớp.'}
              </p>
            </div>

            {activeTab === 'activities' && (
              <button
                type="button"
                onClick={() => setIsCreateActivityOpen(true)}
                className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Giao bài tập mới</span>
              </button>
            )}

            {activeTab === 'matrix' && (
              <a
                href={api.teacher.exportClassMatrixCsvUrl(classroom.classroom.id)}
                download
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải Sổ Điểm Excel</span>
              </a>
            )}
          </div>

      {/* ==================== TAB 1: BÀI TẬP & HOẠT ĐỘNG (ACTIVITIES) ==================== */}
      {activeTab === 'activities' && (
        <div className="space-y-4">
          {/* Controls filter & search */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Tìm bài tập theo tên hoặc mã..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-[11px] font-bold text-slate-500">Trạng thái:</span>
              <select
                value={activityStatusFilter}
                onChange={(e: any) => setActivityStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-bold rounded-xl border border-slate-200 bg-slate-50 text-slate-700"
              >
                <option value="all">Tất cả bài tập</option>
                <option value="active">Đang mở làm bài</option>
                <option value="closed">Đã đóng bài</option>
              </select>
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white border border-slate-200 text-center">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl mx-auto mb-2">
                📝
              </div>
              <p className="text-sm font-black text-slate-800">Chưa có bài tập nào phù hợp</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Hãy bấm vào nút "Giao bài tập mới" ở góc phải để soạn bài tập Toán, Tiếng Việt, Tiếng Anh hoặc Logic cho học sinh.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredActivities.map((act) => {
                const actUrl = `${window.location.origin}/join/activity/${act.activity_code}`;
                return (
                  <div
                    key={act.id}
                    className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-[11px] font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {act.activity_code}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                          act.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {act.status === 'active' ? '🟢 Đang mở' : 'Đã đóng'}
                        </span>
                      </div>

                      <h3 className="text-base font-black text-slate-900 line-clamp-1">{act.title}</h3>
                      {act.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1">{act.description}</p>
                      )}

                      <div className="mt-4 grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                        <div>
                          <div className="text-[10px] text-slate-400 font-bold uppercase">Đã nộp</div>
                          <div className="text-xs font-black text-slate-800">
                            {act.completed_count || 0} / {totalStudents}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-bold uppercase">Điểm TB</div>
                          <div className="text-xs font-black text-emerald-600">{act.average_score || 0} đ</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-bold uppercase">Lần thử</div>
                          <div className="text-xs font-black text-slate-800">
                            {act.max_attempts ? `${act.max_attempts} lần` : 'Vô hạn'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(paths.teacherActivityDetail(act.id))}
                        className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                      >
                        <span>Chi tiết & Chấm điểm</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(actUrl);
                          playSynthSound('click');
                          alert(`Đã sao chép link làm bài: ${actUrl}`);
                        }}
                        className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                        title="Sao chép link làm bài trực tiếp"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Link</span>
                      </button>

                      {act.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleCloseActivity(act.id)}
                          className="py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
                          title="Đóng bài tập, không cho nộp thêm"
                        >
                          Đóng
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleReopenActivity(act.id)}
                          className="py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
                          title="Mở lại bài tập cho học sinh làm tiếp"
                        >
                          Mở lại
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: DANH SÁCH HỌC SINH (MEMBERS) ==================== */}
      {activeTab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Tìm học sinh theo tên..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <span className="text-xs font-bold text-slate-500 self-end sm:self-auto">
              Hiển thị {filteredMembers.length} / {totalStudents} học sinh
            </span>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            {filteredMembers.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-slate-600">Không tìm thấy học sinh nào.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Chia sẻ mã lớp <b>{classroom.classroom.class_code}</b> để học sinh tham gia nhé!
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider">
                      <th className="py-3.5 px-4">STT</th>
                      <th className="py-3.5 px-4">Họ và tên</th>
                      <th className="py-3.5 px-4">Tài khoản</th>
                      <th className="py-3.5 px-4">Tiến độ nộp bài</th>
                      <th className="py-3.5 px-4">Điểm TB</th>
                      <th className="py-3.5 px-4">Đánh giá học lực</th>
                      <th className="py-3.5 px-4">Ngày gia nhập</th>
                      <th className="py-3.5 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredMembers.map((m, idx) => {
                      const studentMatrix = matrixData?.students?.find((s: any) => s.user_id === m.user_id);
                      const completedCount = studentMatrix?.completed_count || 0;
                      const avgScore = studentMatrix?.average_score || 0;
                      const perf = studentMatrix?.performance_label || 'Chưa làm bài';

                      return (
                        <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-slate-400">{idx + 1}</td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-[10px] font-black">
                              {m.display_name.charAt(0)}
                            </span>
                            <span>{m.display_name}</span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-500">
                            {m.user?.username || m.user_id}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800">
                                {completedCount} / {totalActivities}
                              </span>
                              <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="bg-indigo-600 h-1.5 rounded-full"
                                  style={{
                                    width: `${totalActivities > 0 ? (completedCount / totalActivities) * 100 : 0}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`font-black ${avgScore >= 80 ? 'text-emerald-600' : avgScore >= 50 ? 'text-indigo-600' : 'text-slate-500'}`}>
                              {avgScore > 0 ? `${avgScore} đ` : '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              perf === 'Xuất sắc' ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                              perf === 'Giỏi' ? 'bg-emerald-100 text-emerald-800' :
                              perf === 'Khá' ? 'bg-indigo-50 text-indigo-700' :
                              perf === 'Cần cố gắng' ? 'bg-rose-50 text-rose-700' :
                              'bg-slate-100 text-slate-500'
                            }`}>
                              {perf}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-400">
                            {new Date(m.joined_at).toLocaleDateString('vi-VN')}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMember({ userId: m.user_id, currentName: m.display_name });
                                  setNewNameInput(m.display_name);
                                }}
                                title="Đổi tên hiển thị"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m.user_id, m.display_name)}
                                title="Xóa khỏi lớp"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: MA TRẬN TIẾN ĐỘ & SỔ ĐIỂM (PROGRESS MATRIX) ==================== */}
      {activeTab === 'matrix' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <span>Sổ Điểm & Bảng Ma Trận Học Tập Lớp {classroom.classroom.name}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Chuẩn GDPT 2018
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Bảng 2 chiều theo dõi từng học sinh và từng bài tập đã giao. Bấm vào ô điểm để xem chi tiết hoặc sửa điểm.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchMatrix}
                disabled={loadingMatrix}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Làm mới ma trận điểm"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMatrix ? 'animate-spin' : ''}`} />
                <span>Làm mới</span>
              </button>

              <a
                href={api.teacher.exportClassMatrixCsvUrl(classroom.classroom.id)}
                download
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải Sổ Điểm Excel (CSV)</span>
              </a>
            </div>
          </div>

          {/* Matrix Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            {matrixData?.students?.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-slate-600">Lớp chưa có học sinh để hiển thị sổ điểm.</p>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[600px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-800 text-white font-extrabold text-[11px]">
                      <th className="py-3 px-3 w-12 text-center border-r border-slate-700">STT</th>
                      <th className="py-3 px-4 min-w-[160px] border-r border-slate-700">Họ và tên học sinh</th>
                      <th className="py-3 px-3 min-w-[90px] text-center border-r border-slate-700">Đã nộp</th>
                      <th className="py-3 px-3 min-w-[90px] text-center border-r border-slate-700">Điểm TB</th>
                      <th className="py-3 px-3 min-w-[100px] text-center border-r border-slate-700">Xếp loại</th>
                      {matrixData?.activities?.map((a: any, aIdx: number) => (
                        <th
                          key={a.id}
                          className="py-3 px-3 min-w-[130px] max-w-[160px] text-center border-r border-slate-700 last:border-r-0"
                          title={a.title}
                        >
                          <div className="line-clamp-1">{a.title}</div>
                          <div className="text-[9px] font-mono text-slate-300 font-normal">
                            Mã: {a.activity_code}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {matrixData?.students?.map((s: any, idx: number) => (
                      <tr key={s.user_id} className="hover:bg-indigo-50/30 transition-colors">
                        <td className="py-3 px-3 text-center font-mono text-slate-400 border-r border-slate-100">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 border-r border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <span>{s.display_name}</span>
                            {s.is_guest && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-normal">
                                Khách
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold border-r border-slate-100">
                          {s.completed_count} / {s.total_activities}
                        </td>
                        <td className="py-3 px-3 text-center font-black border-r border-slate-100">
                          <span className={s.average_score >= 80 ? 'text-emerald-600' : s.average_score >= 50 ? 'text-indigo-600' : 'text-slate-400'}>
                            {s.average_score > 0 ? `${s.average_score} đ` : '—'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center border-r border-slate-100">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            s.performance_label === 'Xuất sắc' ? 'bg-amber-100 text-amber-800' :
                            s.performance_label === 'Giỏi' ? 'bg-emerald-100 text-emerald-800' :
                            s.performance_label === 'Khá' ? 'bg-indigo-50 text-indigo-700' :
                            s.performance_label === 'Cần cố gắng' ? 'bg-rose-50 text-rose-700' :
                            'bg-slate-100 text-slate-400'
                          }`}>
                            {s.performance_label}
                          </span>
                        </td>

                        {/* Điểm từng bài tập */}
                        {matrixData?.activities?.map((a: any) => {
                          const grade = s.grades[a.id];
                          const isDone = grade && grade.status === 'completed';
                          const isInProg = grade && grade.status === 'in_progress';
                          const score = grade ? grade.score : 0;

                          return (
                            <td
                              key={a.id}
                              onClick={() => handleOpenGrading(a.id, a.title, s.user_id, s.display_name, score, grade?.teacher_feedback)}
                              className="py-2.5 px-3 text-center border-r border-slate-100 last:border-r-0 cursor-pointer hover:bg-indigo-100/50 transition-colors"
                              title="Bấm để chấm bài hoặc sửa nhận xét"
                            >
                              {isDone ? (
                                <div className="inline-flex flex-col items-center">
                                  <span className={`px-2 py-0.5 rounded-lg font-black text-xs ${
                                    score >= 80 ? 'bg-emerald-100 text-emerald-800' :
                                    score >= 50 ? 'bg-blue-100 text-blue-800' :
                                    'bg-rose-100 text-rose-800'
                                  }`}>
                                    {score} đ
                                  </span>
                                  {grade.teacher_feedback && (
                                    <span className="text-[9px] text-indigo-600 font-bold mt-0.5">💬 Có lời khen</span>
                                  )}
                                </div>
                              ) : isInProg ? (
                                <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Đang làm
                                </span>
                              ) : (
                                <span className="text-slate-300 font-bold text-sm">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: CHẤM BÀI & NHẬN XÉT (GRADING) ==================== */}
      {activeTab === 'grading' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-3xl border border-slate-200">
            <h3 className="text-sm font-black text-slate-900 mb-1">
              Trung tâm chấm bài & gửi phản hồi cho học sinh
            </h3>
            <p className="text-xs text-slate-500">
              Chọn bất kỳ học sinh nào bên dưới để chỉnh sửa điểm số hoặc gửi lời nhận xét/khen ngợi trực tiếp vào bài làm của các con.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {matrixData?.students?.map((s: any) => (
              <div key={s.user_id} className="p-5 bg-white rounded-3xl border border-slate-200 shadow-2xs space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-black text-xs">
                      {s.display_name.charAt(0)}
                    </span>
                    <div>
                      <div className="text-sm font-black text-slate-900">{s.display_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{s.username}</div>
                    </div>
                  </div>
                  <span className="text-xs font-black text-indigo-600">
                    Điểm TB: {s.average_score} đ
                  </span>
                </div>

                {/* Danh sách bài tập của học sinh */}
                <div className="space-y-2">
                  {matrixData?.activities?.map((a: any) => {
                    const grade = s.grades[a.id];
                    const isDone = grade && grade.status === 'completed';
                    const score = grade ? grade.score : 0;

                    return (
                      <div
                        key={a.id}
                        className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex-1">
                          <div className="font-bold text-slate-800 line-clamp-1">{a.title}</div>
                          {grade?.teacher_feedback ? (
                            <div className="text-[11px] text-indigo-600 font-medium italic mt-0.5">
                              "{grade.teacher_feedback}"
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {isDone ? 'Chưa có lời nhận xét' : 'Chưa nộp bài'}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isDone ? (
                            <span className="font-black text-xs text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-lg">
                              {score} đ
                            </span>
                          ) : (
                            <span className="text-slate-400 font-bold">Chưa nộp</span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenGrading(a.id, a.title, s.user_id, s.display_name, score, grade?.teacher_feedback)}
                            className="px-2.5 py-1 bg-white hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
                          >
                            Chấm bài
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 5: THỐNG KÊ & BÁO CÁO (STATS) ==================== */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          {/* Phân bố học lực */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 mb-4 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span>Phân Bố Học Lực Của Lớp {classroom.classroom.name}</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                <div className="text-2xl mb-1">🌟</div>
                <div className="text-xl font-black text-amber-900">
                  {matrixData?.summary?.performance_distribution?.excellent || 0}
                </div>
                <div className="text-xs font-bold text-amber-700 mt-0.5">Xuất sắc (≥90đ)</div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <div className="text-2xl mb-1">🥇</div>
                <div className="text-xl font-black text-emerald-900">
                  {matrixData?.summary?.performance_distribution?.good || 0}
                </div>
                <div className="text-xs font-bold text-emerald-700 mt-0.5">Giỏi (75-89đ)</div>
              </div>

              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-center">
                <div className="text-2xl mb-1">🥈</div>
                <div className="text-xl font-black text-indigo-900">
                  {matrixData?.summary?.performance_distribution?.average || 0}
                </div>
                <div className="text-xs font-bold text-indigo-700 mt-0.5">Khá (50-74đ)</div>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-center">
                <div className="text-2xl mb-1">🥉</div>
                <div className="text-xl font-black text-rose-900">
                  {matrixData?.summary?.performance_distribution?.poor || 0}
                </div>
                <div className="text-xs font-bold text-rose-700 mt-0.5">Cần cố gắng (&lt;50đ)</div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <div className="text-2xl mb-1">⏳</div>
                <div className="text-xl font-black text-slate-800">
                  {matrixData?.summary?.performance_distribution?.not_started || 0}
                </div>
                <div className="text-xs font-bold text-slate-500 mt-0.5">Chưa làm bài nào</div>
              </div>
            </div>
          </div>

          {/* Bảng Vàng Vinh Danh Top Học Sinh */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 mb-3 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <span>Bảng Vàng Vinh Danh Top Học Sinh Xuất Sắc Nhất Lớp</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(matrixData?.summary?.top_students || []).slice(0, 3).map((st: any, rank: number) => (
                <div
                  key={st.user_id}
                  className={`p-4 rounded-2xl border flex items-center gap-3 ${
                    rank === 0
                      ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-200'
                      : rank === 1
                      ? 'bg-slate-50 border-slate-300'
                      : 'bg-orange-50/50 border-orange-200'
                  }`}
                >
                  <div className="text-3xl">
                    {rank === 0 ? '👑' : rank === 1 ? '🥈' : '🥉'}
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-black text-slate-900">{st.display_name}</div>
                    <div className="text-[11px] font-bold text-emerald-700">
                      Điểm TB: {st.average_score} đ
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Hoàn thành {st.completed_count}/{st.total_activities} bài tập
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
        </main>
      </div>

      {/* ==================== MODAL: GIAO BÀI TẬP ==================== */}
      <CreateActivityModal
        isOpen={isCreateActivityOpen}
        onClose={() => setIsCreateActivityOpen(false)}
        onSuccess={() => {
          fetchDetail();
          fetchMatrix();
        }}
        classrooms={[classroom.classroom as any]}
        games={games}
        preselectedClassId={classroom.classroom.id}
      />

      {/* ==================== MODAL: CÀI ĐẶT / SỬA THÔNG TIN LỚP HỌC ==================== */}
      {isEditClassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-left relative">
            <button
              type="button"
              onClick={() => setIsEditClassOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-black text-slate-900 mb-1">Cài đặt thông tin lớp học</h3>
            <p className="text-xs text-slate-500 mb-4">Quản lý thực thể lớp học và trạng thái hoạt động</p>

            <form onSubmit={handleSaveClassEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tên lớp học <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Khối lớp</label>
                <select
                  value={editGrade || ''}
                  onChange={(e) => setEditGrade(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="">Mầm non / Khác</option>
                  <option value={1}>Khối 1 (Lớp 1)</option>
                  <option value={2}>Khối 2 (Lớp 2)</option>
                  <option value={3}>Khối 3 (Lớp 3)</option>
                  <option value={4}>Khối 4 (Lớp 4)</option>
                  <option value={5}>Khối 5 (Lớp 5)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả / Lời chào lớp học</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Trạng thái lớp</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="active">🟢 Đang hoạt động (Active)</option>
                  <option value="archived">📁 Lưu trữ / Đã bế giảng (Archived)</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditClassOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  {savingClass ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CHẤM BÀI & NHẬN XÉT ==================== */}
      {gradingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 text-left relative">
            <button
              type="button"
              onClick={() => setGradingItem(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-base font-black text-slate-900 mb-1">Chấm bài & Nhận xét</h3>
            <div className="text-xs text-slate-500 mb-4">
              Học sinh: <span className="font-bold text-slate-800">{gradingItem.studentName}</span>
              <br />
              Bài tập: <span className="font-bold text-indigo-700">{gradingItem.activityTitle}</span>
            </div>

            <form onSubmit={handleSubmitGrade} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Điểm số (Thang điểm 100) <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={inputScore}
                    onChange={(e) => setInputScore(Number(e.target.value))}
                    className="w-24 px-3 py-2 text-sm font-black text-center rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                  <span className="text-xs font-bold text-slate-500">điểm / 100</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Lời nhận xét / Khen ngợi của giáo viên:
                </label>
                <textarea
                  value={inputFeedback}
                  onChange={(e) => setInputFeedback(e.target.value)}
                  placeholder="Ví dụ: Con làm bài rất chuẩn xác, phép tính cẩn thận..."
                  rows={3}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGradingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingGrade}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  {savingGrade ? 'Đang lưu...' : 'Lưu điểm & Gửi lời khen'}
                </button>
              </div>
            </form>
          </div>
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
    </div>
  );
};

export default ClassroomDetailPage;
