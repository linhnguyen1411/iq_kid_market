import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Sparkles, LogIn, Lock, ArrowRight } from 'lucide-react';
import { JoinActivityPreview } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const JoinActivityPage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { user, loginAsGuest, openAuthModal } = useAuth();

  const [preview, setPreview] = useState<JoinActivityPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Guest onboarding
  const [displayName, setDisplayName] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!code) return;
    setLoading(true);
    api.join.previewActivity(code)
      .then((data) => {
        setPreview(data);
        setError(null);
      })
      .catch((err) => {
        console.error('Lỗi khi xem trước bài tập:', err);
        setError(err.message || 'Mã bài tập không tồn tại hoặc đã hết hạn.');
      })
      .finally(() => setLoading(false));
  }, [code]);

  const handleStartLoggedIn = async () => {
    if (!code) return;
    setStarting(true);
    try {
      const res = await api.join.joinActivity(code);
      playSynthSound('powerup');
      navigate(`/choi/${encodeURIComponent(res.source_id)}?activityId=${encodeURIComponent(res.activity_id)}`);
    } catch (err: any) {
      playSynthSound('incorrect');
      alert(err.message || 'Lỗi khi tham gia bài tập.');
    } finally {
      setStarting(false);
    }
  };

  const handleStartGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !code) return;

    setStarting(true);
    try {
      // 1. Tạo tài khoản Guest 1-click
      await loginAsGuest(displayName.trim());
      // 2. Tham gia bài tập
      const res = await api.join.joinActivity(code);
      playSynthSound('powerup');
      navigate(`/choi/${encodeURIComponent(res.source_id)}?activityId=${encodeURIComponent(res.activity_id)}`);
    } catch (err: any) {
      playSynthSound('incorrect');
      alert(err.message || 'Lỗi khi bắt đầu làm bài bằng tài khoản Khách.');
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang nạp bài tập của thầy cô...</p>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-xl mx-auto mb-3">
          ❌
        </div>
        <h3 className="text-base font-black text-slate-900">Không tìm thấy bài tập</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{error || 'Mã bài tập không hợp lệ.'}</p>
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

  const isClosed = preview.status !== 'active';

  return (
    <div className="max-w-md mx-auto my-8 p-6 sm:p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xl text-center relative overflow-hidden">
      {/* Game Thumbnail */}
      <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center text-4xl mx-auto mb-4 shadow-md shadow-indigo-100">
        {preview.game_thumbnail || '🎮'}
      </div>

      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-extrabold mb-2">
        <span>Bài tập lớp: {preview.class_name}</span>
      </div>

      <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
        {preview.activity_title}
      </h1>
      <p className="text-xs text-slate-500 mt-1">
        Trò chơi: <span className="font-bold text-slate-700">{preview.game_title}</span> • Thầy cô: <span className="font-bold text-slate-700">{preview.teacher_name}</span>
      </p>

      {isClosed ? (
        <div className="mt-6 p-5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
          <Lock className="w-8 h-8 text-amber-600 mx-auto mb-2" />
          <h3 className="text-sm font-black text-amber-900">Bài tập đã đóng</h3>
          <p className="text-xs text-amber-700 mt-1 mb-3">
            Giáo viên đã kết thúc lượt nhận bài cho bài tập này.
          </p>
          <button
            type="button"
            onClick={() => navigate(paths.marketplace)}
            className="w-full py-2 bg-amber-600 text-white text-xs font-bold rounded-xl hover:bg-amber-700 cursor-pointer"
          >
            Chơi game tự do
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
              <span className="text-[10px] text-slate-400 font-bold block">Đang làm bài với tên</span>
              <span className="text-xs font-black text-slate-800">{user.name}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartLoggedIn}
            disabled={starting}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm rounded-2xl transition-all shadow-md shadow-emerald-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>{starting ? 'Đang nạp thử thách...' : 'Bắt đầu làm bài ngay'}</span>
          </button>
        </div>
      ) : (
        /* User is not logged in: Fast 1-Click Guest or Login */
        <div className="mt-6 pt-6 border-t border-slate-100 text-left">
          <form onSubmit={handleStartGuest} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Họ và tên của bé <span className="text-rose-500">*</span>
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
              disabled={starting}
              className="w-full mt-1 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm rounded-2xl transition-all shadow-md shadow-emerald-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{starting ? 'Đang chuẩn bị...' : 'Vào làm bài ngay (1-Click)'}</span>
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
export default JoinActivityPage;
