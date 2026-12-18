import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Award, Flame, ShieldCheck, Settings2 } from 'lucide-react';
import { LeaderboardItem } from '../types';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { BadgeShowcase } from '../components/BadgeShowcase';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { SeoHead } from '../components/common/SeoHead';
import { paths } from '../routes/paths';

export const LeaderboardPage: React.FC = () => {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'leaderboard' | 'badges'>('leaderboard');
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [timeframe, setTimeframe] = useState<string>('all_time');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchLeaderboardData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const lbData = await api.scores.getLeaderboard({
        timeframe: timeframe !== 'all_time' ? timeframe : undefined,
      });
      setLeaderboard(lbData || []);
    } catch (err) {
      console.error('Lỗi khi tải bảng xếp hạng:', err);
      setLoadError('Chưa tải được bảng vàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboardData();
  }, [timeframe, user?.id]);

  const top3 = leaderboard.slice(0, 3);
  const remainingList = leaderboard.slice(3);

  const renderAvatarEmoji = (avatarCode?: string) => {
    switch (avatarCode) {
      case 'smile_tiger': return '🐯';
      case 'smart_owl': return '🦉';
      case 'cool_fox': return '🦊';
      case 'happy_panda': return '🐼';
      case 'super_rabbit': return '🐰';
      case 'brave_dragon': return '🐲';
      default: return '🎓';
    }
  };

  const isCurrentNickname = (item: LeaderboardItem) => {
    if (!user?.leaderboard_opt_in || !user.leaderboard_nickname) return false;
    return item.name === user.leaderboard_nickname;
  };

  return (
    <div className="flex flex-col gap-6 text-left">
      <SeoHead
        title="Bảng Vàng Thi Đua"
        description="Bảng vinh danh học sinh tích cực học tập trên IQ Kids. Chỉ hiển thị biệt danh của các bé khi phụ huynh chủ động đồng ý."
        ogType="website"
      />

      {/* 1. Header Banner */}
      <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 rounded-3xl p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md text-[10px] font-bold px-3 py-1 rounded-full mb-2 uppercase tracking-wider">
            <Trophy className="w-3.5 h-3.5 text-yellow-200" />
            BẢNG VÀNG THI ĐUA
          </span>
          <h2 className="text-2xl md:text-3xl font-black mb-2">Bảng Vàng Vinh Danh</h2>
          <p className="text-xs md:text-sm text-white/90 leading-relaxed max-w-xl">
            Ghi nhận nỗ lực học tập mỗi ngày của các bé. Bảng vàng chỉ hiển thị biệt danh khi phụ huynh đồng ý; phụ huynh có thể bật hoặc tắt hiển thị bất cứ lúc nào trong Hồ sơ.
          </p>
        </div>

        {/* Tab Toggle Navigation */}
        <div className="bg-black/20 backdrop-blur-md p-1.5 rounded-2xl border border-white/20 flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('leaderboard');
              playSynthSound('click');
            }}
            aria-pressed={activeTab === 'leaderboard'}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'leaderboard'
                ? 'bg-white text-orange-600 shadow-md'
                : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Bảng Vàng Thi Đua</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('badges');
              playSynthSound('click');
            }}
            aria-pressed={activeTab === 'badges'}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'badges'
                ? 'bg-white text-orange-600 shadow-md'
                : 'text-white/85 hover:bg-white/10'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Kho Huy Hiệu</span>
          </button>
        </div>
      </div>

      {activeTab === 'badges' ? (
        <BadgeShowcase />
      ) : (
        <div className="space-y-6">
          {/* Privacy notice */}
          <div className="bg-indigo-50/70 border border-indigo-200/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <p className="text-xs text-indigo-900 leading-relaxed">
                Bảng vàng mặc định ẩn thông tin trẻ. Chỉ những hồ sơ được phụ huynh chủ động bật hiển thị bằng biệt danh mới xuất hiện tại đây.
              </p>
            </div>
            <Link
              to={paths.profile}
              className="shrink-0 min-h-[44px] px-4 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-50"
            >
              <Settings2 className="w-4 h-4" />
              <span>Quản lý trong Hồ sơ</span>
            </Link>
          </div>

          {/* Timeframe filter */}
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-bold text-slate-500">Khoảng thời gian:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { code: 'all_time', label: 'Toàn thời gian' },
                { code: 'weekly', label: 'Tuần này' },
                { code: 'daily', label: 'Hôm nay' },
              ].map((tf) => (
                <button
                  key={tf.code}
                  type="button"
                  onClick={() => {
                    setTimeframe(tf.code);
                    playSynthSound('click');
                  }}
                  aria-pressed={timeframe === tf.code}
                  className={`min-h-[44px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    timeframe === tf.code
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200/80 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-14 bg-slate-50 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200/80 text-center space-y-3">
              <p className="text-sm text-slate-600 font-semibold">{loadError}</p>
              <button
                type="button"
                onClick={fetchLeaderboardData}
                className="min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 shadow-xs border border-slate-200/80 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-500">
                <Trophy className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-black text-slate-800">Bảng vàng đang trống</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Chưa có bạn nhỏ nào bật hiển thị biệt danh. Phụ huynh có thể bật hiển thị trong Hồ sơ để bé cùng tham gia bảng vàng.
              </p>
            </div>
          ) : (
            <>
              {/* Top 3 Podium */}
              {top3.length > 0 && (
                <div className="bg-gradient-to-b from-slate-900 to-indigo-950 rounded-3xl p-6 md:p-8 text-white shadow-xl border border-indigo-900/50">
                  <div className="text-center mb-4">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400">
                      TOP 3 HỌC SINH TÍCH CỰC NHẤT
                    </span>
                  </div>

                  <div className="flex justify-center items-end gap-1.5 sm:gap-4 md:gap-8 pt-4 sm:pt-6 pb-2">
                    {/* Hạng 2 */}
                    {top3[1] && (
                      <div className="flex flex-col items-center flex-1 max-w-[95px] sm:max-w-[140px]">
                        <div className="text-xl sm:text-2xl mb-1" aria-hidden="true">🥈</div>
                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-slate-200 to-slate-100 text-2xl sm:text-3xl flex items-center justify-center border-2 sm:border-3 border-slate-300 shadow-md">
                          {renderAvatarEmoji(top3[1].avatar)}
                        </div>
                        <p className="font-black text-[11px] sm:text-xs text-slate-200 mt-1.5 line-clamp-1 text-center">
                          {top3[1].name || 'Bạn nhỏ'}
                        </p>
                        <span className="text-[10px] sm:text-xs font-mono font-bold text-slate-400">
                          {top3[1].score.toLocaleString('vi-VN')} XP
                        </span>
                        <div className="w-full h-16 sm:h-24 bg-gradient-to-t from-slate-700 to-slate-500 rounded-t-2xl mt-2 flex items-center justify-center font-black text-slate-200 text-lg sm:text-2xl shadow-lg border-t-2 border-slate-300">
                          2
                        </div>
                      </div>
                    )}

                    {/* Hạng 1 */}
                    {top3[0] && (
                      <div className="flex flex-col items-center flex-1 max-w-[110px] sm:max-w-[160px] -mt-4 sm:-mt-6">
                        <div className="text-3xl sm:text-4xl mb-1 motion-safe:animate-bounce" aria-hidden="true">👑</div>
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-amber-300 to-yellow-100 text-3xl sm:text-4xl flex items-center justify-center border-3 sm:border-4 border-amber-400 shadow-2xl ring-2 sm:ring-4 ring-amber-400/40">
                          {renderAvatarEmoji(top3[0].avatar)}
                        </div>
                        <p className="font-black text-xs sm:text-sm text-yellow-300 mt-1.5 line-clamp-1 text-center">
                          {top3[0].name || 'Bạn nhỏ'}
                        </p>
                        <span className="text-[10px] sm:text-xs font-mono font-black text-amber-400">
                          {top3[0].score.toLocaleString('vi-VN')} XP
                        </span>
                        <div className="w-full h-24 sm:h-36 bg-gradient-to-t from-amber-500 to-yellow-400 rounded-t-2xl mt-2 flex items-center justify-center font-black text-amber-950 text-2xl sm:text-4xl shadow-xl border-t-2 border-yellow-200">
                          1
                        </div>
                      </div>
                    )}

                    {/* Hạng 3 */}
                    {top3[2] && (
                      <div className="flex flex-col items-center flex-1 max-w-[95px] sm:max-w-[140px]">
                        <div className="text-xl sm:text-2xl mb-1" aria-hidden="true">🥉</div>
                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-amber-700 to-amber-600 text-2xl sm:text-3xl flex items-center justify-center border-2 sm:border-3 border-amber-600 shadow-md">
                          {renderAvatarEmoji(top3[2].avatar)}
                        </div>
                        <p className="font-black text-[11px] sm:text-xs text-amber-200 mt-1.5 line-clamp-1 text-center">
                          {top3[2].name || 'Bạn nhỏ'}
                        </p>
                        <span className="text-[10px] sm:text-xs font-mono font-bold text-amber-300">
                          {top3[2].score.toLocaleString('vi-VN')} XP
                        </span>
                        <div className="w-full h-12 sm:h-[72px] bg-gradient-to-t from-amber-800 to-amber-600 rounded-t-2xl mt-2 flex items-center justify-center font-black text-amber-100 text-base sm:text-2xl shadow-lg border-t-2 border-amber-500">
                          3
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Remaining ranks */}
              {remainingList.length > 0 && (
                <div className="bg-white rounded-3xl p-5 shadow-xs border border-slate-200/80">
                  <h3 className="text-sm font-black text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-indigo-600" />
                    <span>BẢNG XẾP HẠNG THÀNH TÍCH (HẠNG 4 TRỞ ĐI)</span>
                  </h3>

                  <div className="space-y-2">
                    {remainingList.map((item, index) => {
                      const rank = index + 4;
                      const isCurrentUser = isCurrentNickname(item);

                      return (
                        <div
                          key={item.userId || index}
                          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 transition-all ${
                            isCurrentUser
                              ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-200 shadow-xs'
                              : 'bg-slate-50/60 border-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 shrink-0 rounded-xl bg-slate-200 text-slate-700 font-mono font-black text-xs flex items-center justify-center">
                              {rank}
                            </span>

                            <div className="w-10 h-10 shrink-0 rounded-xl bg-white flex items-center justify-center text-2xl border border-slate-200 shadow-2xs">
                              {renderAvatarEmoji(item.avatar)}
                            </div>

                            <div className="min-w-0">
                              <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                                <span className="truncate">{item.name || 'Bạn nhỏ'}</span>
                                {isCurrentUser && (
                                  <span className="shrink-0 text-[10px] font-bold text-amber-600 bg-amber-100 px-2 py-0.5 rounded-md">
                                    (Bé nhà bạn)
                                  </span>
                                )}
                              </h4>
                              <span className="text-[10px] text-slate-400 font-mono">
                                Cấp độ {item.level || 1}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                            {item.streak > 0 && (
                              <span className="text-xs font-bold text-orange-500 bg-orange-50 px-2.5 py-1 rounded-xl border border-orange-200 hidden sm:flex items-center gap-1">
                                <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" />
                                <span>{item.streak} ngày</span>
                              </span>
                            )}

                            <span className="text-xs font-mono font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-xl border border-indigo-100 whitespace-nowrap">
                              {item.score.toLocaleString('vi-VN')} XP
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default LeaderboardPage;
