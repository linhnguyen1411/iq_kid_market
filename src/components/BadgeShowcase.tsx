import React, { useState, useEffect } from 'react';
import { Trophy, Lock, Sparkles, CheckCircle2, LogIn, UserPlus } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Achievement } from '../types';

export const BadgeShowcase: React.FC = () => {
  const { user, openAuthModal } = useAuth();
  const [badges, setBadges] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchBadges = async () => {
    if (!user) {
      setBadges([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.scores.getUserAchievements(user.id);
      setBadges(data || []);
    } catch (err) {
      console.error('Lỗi tải danh sách huy hiệu:', err);
      setLoadError('Chưa tải được danh sách huy hiệu. Bé hãy thử lại sau nhé.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBadges();
  }, [user?.id]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  if (!user) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500">
          <Trophy className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-black text-slate-800">Đăng nhập để xem kho huy hiệu của bé</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Huy hiệu thành tích được lưu theo tài khoản phụ huynh và hồ sơ của bé. Phụ huynh tạo tài khoản miễn phí để đồng hành cùng bé.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tạo tài khoản phụ huynh</span>
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="min-h-[44px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Đăng nhập</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-left animate-in fade-in duration-200">
      <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-pink-500 rounded-3xl p-6 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md text-[10px] font-bold px-3 py-1 rounded-full mb-2 uppercase tracking-wider">
            <Trophy className="w-3.5 h-3.5" />
            BỘ SƯU TẬP DANH HIỆU & HUY CHƯƠNG
          </span>
          <h3 className="text-xl md:text-2xl font-black">Kho Huy Hiệu Thành Tích Của Bé</h3>
          <p className="text-xs text-white/90 mt-1">
            Hoàn thành các thử thách trong trò chơi và bài học để mở khóa huy hiệu.
          </p>
        </div>

        {badges.length > 0 && (
          <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl px-5 py-3 text-center">
            <span className="text-xs text-white/85 block font-bold">ĐÃ MỞ KHÓA</span>
            <span className="text-2xl font-black font-mono">
              {unlockedCount} / {badges.length}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-slate-100 rounded-3xl animate-pulse" />
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-3">
          <p className="text-sm text-slate-600 font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={fetchBadges}
            className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : badges.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-700">Chưa có huy hiệu nào được hiển thị</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Hãy hoàn thành các màn chơi hoặc bài học đầu tiên để mở khóa huy hiệu thành tích đầu tiên của bé.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {badges.map((badge) => {
            const isUnlocked = Boolean(badge.unlocked);
            const progress = Math.max(0, Math.min(100, badge.progress_percent || 0));

            return (
              <div
                key={badge.id}
                className={`p-5 rounded-3xl border transition-all duration-300 flex flex-col justify-between relative overflow-hidden ${
                  isUnlocked
                    ? 'bg-gradient-to-b from-amber-50/80 to-white border-amber-300 shadow-md ring-1 ring-amber-200'
                    : 'bg-slate-50/80 border-slate-200'
                }`}
              >
                {isUnlocked && (
                  <div className="absolute top-0 right-0 w-24 h-24 bg-amber-400/10 rounded-bl-full pointer-events-none" />
                )}

                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div
                      className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl transition-transform ${
                        isUnlocked
                          ? 'bg-gradient-to-tr from-amber-100 to-yellow-100 border-2 border-amber-300'
                          : 'bg-slate-200/80 border border-slate-300 grayscale'
                      }`}
                    >
                      {badge.icon || '🏅'}
                    </div>

                    <div>
                      {isUnlocked ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100/80 px-2.5 py-1 rounded-full border border-amber-300">
                          <CheckCircle2 className="w-3 h-3 text-amber-600" />
                          <span>ĐÃ ĐẠT</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-200 px-2.5 py-1 rounded-full">
                          <Lock className="w-3 h-3 text-slate-400" />
                          <span>CHƯA MỞ</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <h4 className={`text-sm font-black mb-1 ${isUnlocked ? 'text-slate-800' : 'text-slate-600'}`}>
                    {badge.title}
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed mb-3">{badge.description}</p>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  {isUnlocked ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-amber-600 font-bold">
                      {typeof badge.xp_bonus === 'number' && badge.xp_bonus > 0 ? (
                        <span className="flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>+{badge.xp_bonus} XP thưởng</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Đã mở khóa</span>
                        </span>
                      )}
                      <span className="text-slate-400 font-normal">
                        {badge.unlocked_at ? new Date(badge.unlocked_at).toLocaleDateString('vi-VN') : ''}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold mb-1">
                        <span>Tiến độ mở khóa</span>
                        <span className="font-mono">{progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-pink-500 rounded-full transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BadgeShowcase;
