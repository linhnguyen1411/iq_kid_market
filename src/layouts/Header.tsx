import React, { useState, useRef, useEffect } from 'react';
import {
  Brain, Sparkles, Star, LogOut, User as UserIcon,
  Trophy, CreditCard, ChevronDown,
  LogIn, UserPlus, Volume2, VolumeX, ShieldCheck,
  GraduationCap, KeyRound, Bell, CheckCheck,
} from 'lucide-react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../context/SoundContext';
import { paths } from '../routes/paths';
import { api } from '../services/api';

export const Header: React.FC = () => {
  const { user, wallet, authToken, logout, openAuthModal, loadingSession, storeEnabled, isActiveChild, activeChildName, exitChild } = useAuth();
  const { isSoundEnabled, toggleSound } = useSound();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const [isBellOpen, setIsBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    link?: string | null;
    is_read: boolean;
    created_at?: string | null;
  }>>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const isLoggedIn = Boolean(authToken && user);
  const showAuthSkeleton = loadingSession && !isLoggedIn;
  const isStudent = user?.role === 'student';
  const isParent = user?.role === 'parent';
  const isAdmin = user?.role === 'admin';
  const canReceiveNotifications =
    isLoggedIn && (user?.role === 'teacher' || user?.role === 'creator' || user?.role === 'admin');

  const loadNotifications = React.useCallback(async () => {
    if (!canReceiveNotifications) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const data = await api.notifications.list(30);
      setNotifications(data.items || []);
      setUnreadCount(Number(data.unread_count) || 0);
    } catch {
      // Bỏ qua lỗi mạng: chuông thông báo không được làm gián đoạn trải nghiệm
    }
  }, [canReceiveNotifications]);

  useEffect(() => {
    void loadNotifications();
    if (!canReceiveNotifications) return;
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [loadNotifications, canReceiveNotifications, location.pathname]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        setIsProfileDropdownOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(target)) {
        setIsBellOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOpenNotification = async (n: (typeof notifications)[number]) => {
    if (!n.is_read) {
      try {
        const res = await api.notifications.markRead(n.id);
        setUnreadCount(Number(res.unread_count) || 0);
        setNotifications((prev) => prev.map((it) => (it.id === n.id ? { ...it, is_read: true } : it)));
      } catch {
        // Không chặn điều hướng nếu đánh dấu đã đọc thất bại
      }
    }
    setIsBellOpen(false);
    if (n.link) navigate(n.link);
  };

  const handleMarkAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((it) => ({ ...it, is_read: true })));
    } catch {
      // Bỏ qua
    }
  };

  const roleLabel =
    isActiveChild ? 'Hồ sơ bé' :
    user?.role === 'parent' ? 'Phụ huynh' :
    user?.role === 'student' ? 'Học sinh' :
    user?.role === 'teacher' ? 'Giáo viên' :
    user?.role === 'creator' ? 'Giáo viên sáng tạo' :
    user?.role === 'admin' ? 'Quản trị' :
    'Thành viên';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-indigo-100 shadow-sm transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[72px] flex items-center justify-between">
        <Link to={paths.home} className="flex items-center gap-2 sm:gap-3 min-h-[48px] cursor-pointer group select-none">
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-md shadow-indigo-200 group-hover:scale-105 transition-transform shrink-0">
            <Brain className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className="font-extrabold text-base sm:text-xl bg-gradient-to-r from-indigo-700 via-purple-700 to-pink-600 bg-clip-text text-transparent tracking-tight">
                IQ Kids
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-500 font-medium hidden sm:block">
              Học vui qua trò chơi trí tuệ & lập trình
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-4">
          {isLoggedIn && (
            <>
              {!isAdminRoute && (
                <>
                  <div
                    title="Chuỗi ngày học liên tục"
                    className="hidden sm:flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-orange-50 border border-orange-200/80 text-orange-700 text-[11px] sm:text-xs font-bold shadow-xs hover:bg-orange-100 transition-colors"
                  >
                    <span className="text-xs sm:text-sm">🔥</span>
                    <span>{user!.streak || 0}<span className="hidden xs:inline"> ngày</span></span>
                  </div>

                  <Link
                    to={paths.leaderboard}
                    title={`Kinh nghiệm: ${user!.xp || 0} XP`}
                    className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-bold shadow-xs hover:bg-indigo-100 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Cấp {user!.level || 1}</span>
                    <span className="text-[10px] text-indigo-400 font-normal">({user!.xp || 0} XP)</span>
                  </Link>
                </>
              )}

              {(isStudent || (isParent && !isActiveChild)) && storeEnabled && (
                <Link
                  to={paths.wallet}
                  title={isParent ? 'Ví Sao IQ gia đình' : 'Ví Sao IQ của bạn'}
                  className="min-h-[48px] flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] sm:text-xs font-extrabold shadow-xs hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                  <span>{(wallet?.balance || 0).toLocaleString('vi-VN')}<span className="hidden xs:inline"> Sao IQ</span></span>
                </Link>
              )}

              {isActiveChild && (
                <button
                  type="button"
                  onClick={() => {
                    void exitChild();
                    navigate(paths.profile);
                  }}
                  title="Quay lại tài khoản phụ huynh"
                  className="min-h-[48px] flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] sm:text-xs font-bold hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Thoát hồ sơ bé</span>
                  <span className="sm:hidden">Thoát</span>
                </button>
              )}
            </>
          )}

          {user?.role !== 'teacher' && (
            <Link
              to={paths.join}
              title="Nhập mã vào lớp hoặc làm bài tập"
              className="hidden sm:flex items-center min-h-[48px] gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-700 text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
              <span>Vào lớp</span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleSound}
            title={isSoundEnabled ? 'Bấm để tắt hiệu ứng âm thanh' : 'Bấm để bật hiệu ứng âm thanh'}
            aria-label={isSoundEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
            aria-pressed={isSoundEnabled}
            className={`min-w-[48px] min-h-[48px] px-2 lg:px-3 rounded-full border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs ${
              isSoundEnabled
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700 hover:bg-indigo-100'
                : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-800'
            }`}
          >
            {isSoundEnabled ? <Volume2 className="w-5 h-5 shrink-0" /> : <VolumeX className="w-5 h-5 shrink-0" />}
            <span className="hidden lg:inline text-xs font-bold">{isSoundEnabled ? 'Âm thanh' : 'Tắt tiếng'}</span>
          </button>

          {canReceiveNotifications && (
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !isBellOpen;
                  setIsBellOpen(nextOpen);
                  if (nextOpen) void loadNotifications();
                }}
                title="Thông báo"
                aria-label="Thông báo"
                className="relative min-w-[48px] min-h-[48px] rounded-full border-2 border-slate-300 bg-white text-slate-700 hover:text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50 transition-all cursor-pointer flex items-center justify-center shadow-xs"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
              {isBellOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-xl border border-slate-100 z-50 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/60">
                    <p className="text-xs font-black text-slate-800">Thông báo</p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Đã đọc tất cả
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-400">Chưa có thông báo nào.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void handleOpenNotification(n)}
                          className={`w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-indigo-50/60 transition-colors cursor-pointer ${
                            n.is_read ? 'bg-white' : 'bg-indigo-50/40'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {!n.is_read && <span className="mt-1.5 w-2 h-2 rounded-full bg-indigo-500 shrink-0" />}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800">{n.title}</p>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed break-words">{n.message}</p>
                              {n.created_at && (
                                <p className="text-[10px] text-slate-400 mt-1">
                                  {new Date(n.created_at).toLocaleString('vi-VN')}
                                </p>
                              )}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {isLoggedIn ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
                className="flex items-center gap-2 min-h-[48px] p-1.5 pl-2 rounded-full border-2 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 transition-all bg-white shadow-xs"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-pink-500 text-white flex items-center justify-center text-sm font-bold shadow-xs">
                  {user!.name.charAt(0)}
                </div>
                <div className="text-left hidden md:block pr-1">
                  <div className="flex items-center gap-1">
                    <p className="text-xs font-bold text-slate-800 line-clamp-1 max-w-[100px]">
                      {user!.name}
                    </p>
                    {user?.is_guest && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                        Khách
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 capitalize">{roleLabel}</p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {isProfileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
                    <p className="text-sm font-bold text-slate-800">{activeChildName || user!.name}</p>
                    <p className="text-xs text-slate-500 font-mono">{isActiveChild ? `Hồ sơ bé · Phụ huynh: ${localStorage.getItem('iqkids_parent_name') || ''}` : `@${user!.username}`}</p>
                    {user?.is_guest && (
                      <Link
                        to={paths.profile}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="mt-2 inline-block px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold hover:bg-amber-600 transition-colors"
                      >
                        ⚠️ Hoàn thiện tài khoản ngay
                      </Link>
                    )}
                  </div>

                  <div className="p-1">
                    <Link
                      to={paths.profile}
                      onClick={() => setIsProfileDropdownOpen(false)}
                      className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      <span>{user?.role === 'parent' ? 'Hồ sơ phụ huynh & Quản lý bé' : 'Hồ sơ cá nhân & Đổi mật khẩu'}</span>
                    </Link>

                    {user?.role === 'teacher' && (
                      <Link
                        to={paths.teacher}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors font-bold"
                      >
                        <GraduationCap className="w-4 h-4 text-indigo-500" />
                        <span>Lớp học & Giao bài tập</span>
                      </Link>
                    )}

                    {isStudent && (
                      <Link
                        to={paths.studentClasses}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors font-bold"
                      >
                        <GraduationCap className="w-4 h-4 text-indigo-500" />
                        <span>Lớp học & Bài tập của em</span>
                      </Link>
                    )}

                    {user?.role !== 'teacher' && (
                      <Link
                        to={paths.join}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        <KeyRound className="w-4 h-4 text-slate-400" />
                        <span>Vào lớp bằng mã</span>
                      </Link>
                    )}

                    {(isStudent || isParent) && storeEnabled && (
                      <Link
                        to={paths.wallet}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                      >
                        <CreditCard className="w-4 h-4 text-slate-400" />
                        <span>{isParent ? 'Ví gia đình & Nạp Sao IQ' : 'Ví Sao IQ & Lịch sử giao dịch'}</span>
                      </Link>
                    )}

                    {isAdmin && (
                      <Link
                        to={paths.admin.root}
                        onClick={() => setIsProfileDropdownOpen(false)}
                        className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors font-bold"
                      >
                        <ShieldCheck className="w-4 h-4 text-indigo-500" />
                        <span>CMS Quản trị hệ thống</span>
                      </Link>
                    )}

                    <Link
                      to={paths.leaderboard}
                      onClick={() => setIsProfileDropdownOpen(false)}
                      className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                    >
                      <Trophy className="w-4 h-4 text-slate-400" />
                      <span>Bảng vàng & Huy hiệu</span>
                    </Link>
                  </div>

                  <div className="p-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setIsProfileDropdownOpen(false);
                        navigate(paths.home);
                      }}
                      className="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-xl transition-colors font-medium"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : showAuthSkeleton ? (
            <div
              className="h-11 w-[128px] sm:w-[150px] rounded-xl bg-slate-100 border border-slate-200 animate-pulse"
              role="status"
              aria-label="Đang kiểm tra đăng nhập"
            />
          ) : (
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="min-h-[48px] flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 rounded-xl border-2 border-indigo-300 bg-white text-indigo-800 text-[11px] sm:text-xs font-bold hover:bg-indigo-50 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[48px] flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-[11px] sm:text-xs font-bold hover:opacity-95 transition-opacity shadow-xs"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Đăng ký</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
