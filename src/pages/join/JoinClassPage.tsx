import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Users, Sparkles, CheckCircle2, ArrowRight, LogIn, UserCheck } from 'lucide-react';
import { JoinClassPreview } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const JoinClassPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, loginAsGuest, openAuthModal } = useAuth();

  const [preview, setPreview] = useState<JoinClassPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Guest onboarding state
  const [displayName, setDisplayName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinedSuccess, setJoinedSuccess] = useState(false);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    api.join.previewClass(code)
      .then((data) => {
        setPreview(data);
        setError(null);
      })
      .catch((err) => {
        console.error('Lỗi khi xem trước lớp học:', err);
        setError(err.message || 'Mã lớp không tồn tại hoặc đã hết hạn.');
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleJoinLoggedIn = async () => {
    if (!code) return;
    setJoining(true);
    try {
      await api.join.joinClass(code, { display_name: user?.name });
      playSynthSound('victory');
      setJoinedSuccess(true);
    } catch (err: any) {
      playSynthSound('incorrect');
      alert(err.message || 'Lỗi khi tham gia lớp học.');
    } finally {
      setJoining(false);
    }
  };

  const handleJoinGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !code) return;

    setJoining(true);
    try {
      // 1. Tạo tài khoản Guest 1-click
      await loginAsGuest(displayName.trim());
      // 2. Ghi danh vào lớp học
      await api.join.joinClass(code, { display_name: displayName.trim() });
      playSynthSound('victory');
      setJoinedSuccess(true);
    } catch (err: any) {
      playSynthSound('incorrect');
      alert(err.message || 'Lỗi khi tham gia lớp học bằng tài khoản Khách.');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang kiểm tra mã lớp học...</p>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-xl mx-auto mb-3">
          ❌
        </div>
        <h3 className="text-base font-black text-slate-900">Không tìm thấy lớp học</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{error || 'Mã lớp không hợp lệ.'}</p>
        <button
          type="button"
          onClick={() => navigate(paths.home)}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
        >
          Về trang chủ
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto my-8 p-6 sm:p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xl text-center relative overflow-hidden">
      {/* Decorative ornament */}
      <div className="w-16 h-16 rounded-3xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-4 shadow-xs">
        🏫
      </div>

      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-extrabold mb-2">
        <span>Mã lớp: {code?.toUpperCase()}</span>
      </div>

      <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
        {preview.class_name}
      </h1>
      <p className="text-xs text-slate-500 mt-1">
        Giáo viên phụ trách: <span className="font-bold text-slate-700">{preview.teacher_name}</span>
        {preview.grade ? ` • Khối ${preview.grade}` : ''}
      </p>

      {preview.description && (
        <p className="text-xs text-slate-600 bg-slate-50 rounded-2xl p-3 my-4 text-left border border-slate-100">
          {preview.description}
        </p>
      )}

      {joinedSuccess ? (
        <div className="mt-6 p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center animate-in zoom-in-95 duration-200">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
          <h3 className="text-base font-black text-emerald-900">Tham gia lớp học thành công!</h3>
          <p className="text-xs text-emerald-700 mt-1 mb-4">
            Em đã chính thức có tên trong danh sách lớp của thầy cô.
          </p>
          <button
            type="button"
            onClick={() => navigate(paths.marketplace)}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            Khám phá trò chơi ngay
          </button>
        </div>
      ) : user ? (
        /* User is already logged in */
        <div className="mt-6 pt-6 border-t border-slate-100 flex flex-col gap-3">
          <div className="p-3 rounded-2xl bg-indigo-50/50 border border-indigo-100 flex items-center gap-3 text-left">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              {user.name.charAt(0)}
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold block">Tài khoản hiện tại</span>
              <span className="text-xs font-black text-slate-800">{user.name}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleJoinLoggedIn}
            disabled={joining}
            className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-black text-xs sm:text-sm rounded-2xl transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            <span>{joining ? 'Đang ghi danh...' : 'Vào lớp ngay'}</span>
          </button>
        </div>
      ) : (
        /* User is not logged in: Fast 1-Click Guest or Login */
        <div className="mt-6 pt-6 border-t border-slate-100 text-left">
          <form onSubmit={handleJoinGuest} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nhập họ và tên của bé <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ví dụ: Bé Minh Khang"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={joining}
              className="w-full mt-1 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-black text-xs sm:text-sm rounded-2xl transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{joining ? 'Đang vào lớp...' : 'Vào lớp ngay (1-Click)'}</span>
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="text-xs font-bold text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đã có tài khoản? Đăng nhập</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export default JoinClassPage;
