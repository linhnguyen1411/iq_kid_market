import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, BookOpen, Plus, Sparkles, Copy, Check,
  ExternalLink, Settings, Layers, Trophy, Clock, FileText
} from 'lucide-react';
import { Classroom, ClassroomActivity, Game } from '../../types';
import { api } from '../../services/api';
import { useAppData } from '../../layouts/AppShell';
import { useAuth } from '../../context/AuthContext';
import { paths } from '../../routes/paths';
import { CreateActivityModal } from './CreateActivityModal';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const TeacherDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { games } = useAppData();
  const { user } = useAuth();

  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals state
  const [isCreateClassOpen, setIsCreateClassOpen] = useState(false);
  const [isCreateActivityOpen, setIsCreateActivityOpen] = useState(false);
  const [preselectedClassId, setPreselectedClassId] = useState<string | undefined>(undefined);

  // New class form
  const [className, setClassName] = useState('');
  const [classGrade, setClassGrade] = useState<number>(3);
  const [classDesc, setClassDesc] = useState('');
  const [creatingClass, setCreatingClass] = useState(false);

  // Copied code feedback
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const fetchClasses = async () => {
    try {
      setLoading(true);
      const data = await api.teacher.listClasses();
      setClasses(data || []);
      setError(null);
    } catch (err: any) {
      console.error('Lỗi khi tải danh sách lớp học:', err);
      setError(err.message || 'Không thể tải danh sách lớp học.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClasses();
  }, []);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;

    setCreatingClass(true);
    try {
      const newClass = await api.teacher.createClass({
        name: className.trim(),
        grade: classGrade,
        description: classDesc.trim() || undefined,
      });
      playSynthSound('victory');
      setIsCreateClassOpen(false);
      setClassName('');
      setClassDesc('');
      await fetchClasses();
    } catch (err: any) {
      playSynthSound('incorrect');
      alert(err.message || 'Lỗi khi tạo lớp học.');
    } finally {
      setCreatingClass(false);
    }
  };

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    playSynthSound('click');
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const totalMembers = classes.reduce((sum, c) => sum + (c.member_count || 0), 0);
  const totalActiveActivities = classes.reduce((sum, c) => sum + (c.active_activities_count || 0), 0);

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 text-left pb-12">
      {/* 1. Header Banner */}
      <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-white/10">
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white font-extrabold text-xs uppercase tracking-wider mb-2">
            <span>👩‍🏫 Không Gian Giáo Viên</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Quản Lý Lớp Học & Giao Bài Tập
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 mt-1">
            Giao game trí tuệ cho học sinh chỉ với 3 thao tác (≤ 1 phút). Học sinh tham gia nhanh không cần đăng ký phức tạp.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3 w-full md:w-auto">
          <button
            type="button"
            onClick={() => {
              setPreselectedClassId(classes[0]?.id);
              setIsCreateActivityOpen(true);
            }}
            disabled={classes.length === 0}
            className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4" />
            <span>Giao bài tập mới</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateClassOpen(true)}
            className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 font-black text-xs sm:text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo lớp học</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(paths.studio)}
            className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm transition-all border border-white/20 flex items-center justify-center gap-2 cursor-pointer"
            title="Mở Studio sáng tạo game mới"
          >
            <Settings className="w-4 h-4" />
            <span>Studio Game</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(paths.teacherExams)}
            className="flex-1 md:flex-initial px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm transition-all border border-white/20 flex items-center justify-center gap-2 cursor-pointer"
            title="Tạo đề ôn thi 30 câu - 25 phút cho lớp"
          >
            <FileText className="w-4 h-4" />
            <span>Đề ôn thi</span>
          </button>
        </div>

        {/* Glow decoration */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-yellow-400/20 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* 2. Quick Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Lớp Đang Quản Lý</span>
            <span className="text-2xl font-black text-slate-800">{classes.length} Lớp</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Học Sinh Tham Gia</span>
            <span className="text-2xl font-black text-slate-800">{totalMembers} Em</span>
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">Bài Đang Giao</span>
            <span className="text-2xl font-black text-slate-800">{totalActiveActivities} Bài</span>
          </div>
        </div>
      </div>

      {/* 3. Classrooms Section */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800">Danh Sách Lớp Học</h2>
            <p className="text-xs text-slate-500">Mỗi lớp có 1 mã tham gia duy nhất và an toàn</p>
          </div>
          <button
            type="button"
            onClick={() => setIsCreateClassOpen(true)}
            className="px-3.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm lớp</span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-500 font-bold">Đang tải danh sách lớp học...</p>
          </div>
        ) : classes.length === 0 ? (
          <div className="p-8 rounded-3xl border-2 border-dashed border-slate-200 bg-white text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center text-2xl mx-auto mb-3">
              🏫
            </div>
            <h3 className="text-sm font-black text-slate-800">Thầy cô chưa tạo lớp học nào</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Hãy tạo lớp học đầu tiên để lấy mã lớp hoặc giao bài tập cho các em học sinh làm bài ngay nhé!
            </p>
            <button
              type="button"
              onClick={() => setIsCreateClassOpen(true)}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white font-bold text-xs rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              + Tạo Lớp Học Đầu Tiên
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className="p-5 rounded-3xl bg-white border border-slate-200/80 shadow-xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-indigo-700">
                      {cls.grade ? `Khối ${cls.grade}` : 'Mầm non - Tiểu học'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {cls.status === 'active' ? '🟢 Đang hoạt động' : 'Đã đóng'}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-slate-900 line-clamp-1">{cls.name}</h3>
                  {cls.description && (
                    <p className="text-xs text-slate-500 line-clamp-2 mt-1">{cls.description}</p>
                  )}

                  {/* Class Code Pill */}
                  <div className="mt-4 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                    <div>
                      <span className="text-[9px] uppercase font-bold text-slate-400 block">Mã vào lớp</span>
                      <span className="text-sm font-black font-mono text-indigo-900 tracking-wider">
                        {cls.class_code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(cls.class_code, cls.id)}
                      className="px-2.5 py-1 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copiedCodeId === cls.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCodeId === cls.id ? 'Đã chép' : 'Chép mã'}</span>
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <span>👥 {cls.member_count || 0} học sinh</span>
                    <span>📋 {cls.active_activities_count || 0} bài tập</span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreselectedClassId(cls.id);
                      setIsCreateActivityOpen(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors cursor-pointer text-center"
                  >
                    Giao bài
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(paths.teacherClassDetail(cls.id))}
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer text-center flex items-center justify-center gap-1"
                  >
                    <span>Xem lớp</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Modal: Tạo Lớp Học */}
      {isCreateClassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <h3 className="text-lg font-black text-slate-900 mb-1">Tạo Lớp Học Mới</h3>
            <p className="text-xs text-slate-500 mb-4">Mã lớp học an toàn 6 ký tự sẽ được tạo tự động</p>

            <form onSubmit={handleCreateClass} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tên lớp học <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Ví dụ: Lớp 3A Toán Trí Tuệ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Khối lớp</label>
                <select
                  value={classGrade}
                  onChange={(e) => setClassGrade(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value={1}>Lớp 1</option>
                  <option value={2}>Lớp 2</option>
                  <option value={3}>Lớp 3</option>
                  <option value={4}>Lớp 4</option>
                  <option value={5}>Lớp 5</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả (tuỳ chọn)</label>
                <textarea
                  value={classDesc}
                  onChange={(e) => setClassDesc(e.target.value)}
                  placeholder="Ví dụ: Lớp rèn luyện phản xạ và tư duy logic năm học 2026..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none h-20"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateClassOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={creatingClass}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {creatingClass ? 'Đang tạo...' : 'Tạo lớp ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal: Giao Bài Tập */}
      <CreateActivityModal
        isOpen={isCreateActivityOpen}
        onClose={() => setIsCreateActivityOpen(false)}
        onSuccess={() => {
          fetchClasses();
        }}
        classrooms={classes}
        games={games}
        preselectedClassId={preselectedClassId}
      />
    </div>
  );
};
export default TeacherDashboardPage;
