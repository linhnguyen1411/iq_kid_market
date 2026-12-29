import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User as UserIcon, KeyRound, Save, Sparkles, ShieldCheck, CheckCircle2,
  History, Trophy, Play, ArrowRight, Eye, EyeOff, GraduationCap,
  Plus, Trash2, LogIn, Users, Pencil, Star, AlertCircle,
} from 'lucide-react';
import { Game, ChildProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { paths } from '../routes/paths';
import { playSynthSound } from '../components/game-engines/soundUtils';
import { SeoHead } from '../components/common/SeoHead';

// Đồng bộ với backend (daily_quests.XP_PER_LEVEL)
const XP_PER_LEVEL = 250;

const AVATAR_LIST = [
  { id: 'smile_tiger', emoji: '🐯', label: 'Hổ Trí Tuệ' },
  { id: 'logic_owl', emoji: '🦉', label: 'Cú Logic' },
  { id: 'cool_fox', emoji: '🦊', label: 'Cáo Nhanh Trí' },
  { id: 'smart_panda', emoji: '🐼', label: 'Gấu Panda' },
  { id: 'quick_rabbit', emoji: '🐰', label: 'Thỏ Siêu Phàm' },
  { id: 'brave_dragon', emoji: '🐲', label: 'Rồng Dũng Cảm' },
];

const avatarEmoji = (id?: string | null) => AVATAR_LIST.find((a) => a.id === id)?.emoji || '🙂';

interface ProfilePageProps {
  games?: Game[];
  onPlayGame?: (game: Game, levelNum?: number) => void;
  onNavigateToWallet?: () => void;
}

type Notice = { type: 'success' | 'error'; message: string };

export const ProfilePage: React.FC<ProfilePageProps> = ({
  games = [],
  onPlayGame,
}) => {
  const navigate = useNavigate();
  const {
    user, authToken, refreshSession, openAuthModal, completeAccount,
    children, isActiveChild, activeChildName, enterChild, exitChild,
    storeEnabled, logout, purchases,
  } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [grade, setGrade] = useState<number>(user?.grade || 2);
  const [avatar, setAvatar] = useState(user?.avatar || 'smile_tiger');
  const [profileMsg, setProfileMsg] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(false);

  const [studentClasses, setStudentClasses] = useState<any[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Guest upgrade
  const [guestUsername, setGuestUsername] = useState('');
  const [guestPassword, setGuestPassword] = useState('');
  const [guestConfirmPassword, setGuestConfirmPassword] = useState('');
  const [guestName, setGuestName] = useState(user?.name || '');
  const [guestMsg, setGuestMsg] = useState<Notice | null>(null);
  const [guestErrorField, setGuestErrorField] = useState<string | null>(null);
  const [guestLoading, setGuestLoading] = useState(false);

  // Change password
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState<Notice | null>(null);
  const [pwErrorField, setPwErrorField] = useState<string | null>(null);

  // Parent: children management
  const [kids, setKids] = useState<ChildProfile[]>(children || []);
  const [kidsLoading, setKidsLoading] = useState(false);
  const [kidMsg, setKidMsg] = useState<Notice | null>(null);
  const [showAddChild, setShowAddChild] = useState(false);
  const [newChildNickname, setNewChildNickname] = useState('');
  const [newChildGrade, setNewChildGrade] = useState(2);
  const [newChildAvatar, setNewChildAvatar] = useState('smile_tiger');
  const [newChildOptIn, setNewChildOptIn] = useState(false);
  const [newChildPublicName, setNewChildPublicName] = useState('');
  const [addingChild, setAddingChild] = useState(false);

  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [editChildNickname, setEditChildNickname] = useState('');
  const [editChildGrade, setEditChildGrade] = useState(2);
  const [editChildAvatar, setEditChildAvatar] = useState('smile_tiger');
  const [childPublicNames, setChildPublicNames] = useState<Record<string, string>>({});
  const [childBusyId, setChildBusyId] = useState<string | null>(null);
  const [deletingChildId, setDeletingChildId] = useState<string | null>(null);

  // Student own privacy
  const [myOptIn, setMyOptIn] = useState(Boolean(user?.leaderboard_opt_in));
  const [myPublicName, setMyPublicName] = useState(user?.leaderboard_nickname || '');
  const [privacyMsg, setPrivacyMsg] = useState<Notice | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);

  // Delete account
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteAgree, setDeleteAgree] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<Notice | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setGrade(user?.grade || 2);
    setAvatar(user?.avatar || 'smile_tiger');
    setGuestName(user?.name || '');
  }, [user?.id, user?.name, user?.grade, user?.avatar]);

  useEffect(() => {
    setKids(children || []);
  }, [children]);

  useEffect(() => {
    setMyOptIn(Boolean(user?.leaderboard_opt_in));
    setMyPublicName(user?.leaderboard_nickname || '');
  }, [user?.id, user?.leaderboard_opt_in, user?.leaderboard_nickname]);

  const loadChildren = useCallback(async () => {
    if (user?.role !== 'parent') return;
    setKidsLoading(true);
    try {
      const data = await api.parent.listChildren();
      setKids(data || []);
    } catch (err) {
      console.warn('Lỗi tải danh sách hồ sơ bé:', err);
    } finally {
      setKidsLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role === 'parent') {
      void loadChildren();
    }
  }, [user?.role, loadChildren]);

  useEffect(() => {
    if (user?.id) {
      setLoadingHistory(true);
      api.attempts.getHistory(user.id)
        .then((data) => setHistoryList(data || []))
        .catch((err) => console.warn('Lỗi tải lịch sử chơi:', err))
        .finally(() => setLoadingHistory(false));
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.role === 'student') {
      setLoadingClasses(true);
      api.student.myClassrooms()
        .then((data) => setStudentClasses(data || []))
        .catch((err) => console.warn('Lỗi tải lớp học sinh:', err))
        .finally(() => setLoadingClasses(false));
    }
  }, [user?.role]);

  if (!authToken || !user) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-indigo-100 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-3xl">👤</div>
        <h2 className="mb-2 text-xl font-black text-slate-800">Đăng nhập để xem hồ sơ</h2>
        <p className="mb-5 text-sm text-slate-500">
          Đăng nhập để quản lý hồ sơ học tập và cài đặt quyền riêng tư.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="min-h-[52px] rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-3 text-sm font-bold text-white"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  const isParent = user.role === 'parent';
  const roleLabel =
    isActiveChild ? 'Hồ sơ bé' :
    user.role === 'parent' ? 'Phụ huynh' :
    user.role === 'student' ? 'Học sinh' :
    user.role === 'teacher' ? 'Giáo viên' :
    user.role === 'creator' ? 'Giáo viên sáng tạo' :
    user.role === 'admin' ? 'Quản trị viên' : 'Thành viên';

  const getPasswordStrength = () => {
    if (!newPassword) return { score: 0, text: '', color: '' };
    if (newPassword.length < 4) return { score: 1, text: 'Quá ngắn (ít nhất 4 ký tự) ❌', color: 'bg-rose-500 text-rose-600' };
    if (newPassword.length < 6) return { score: 2, text: 'Tạm được ⚠️', color: 'bg-amber-500 text-amber-600' };
    if (newPassword.length >= 8 && /\d/.test(newPassword)) {
      return { score: 4, text: 'Rất an toàn 🔥', color: 'bg-emerald-500 text-emerald-600' };
    }
    return { score: 3, text: 'Mạnh mẽ ⚡', color: 'bg-blue-500 text-blue-600' };
  };

  const strength = getPasswordStrength();

  const myPurchasedGames = storeEnabled ? games.filter((g) => purchases.includes(g.id)) : [];
  const currentXp = user.xp || 0;
  const currentLevel = user.level || 1;
  const xpInLevel = currentXp % XP_PER_LEVEL;
  const xpProgressPercent = Math.min(100, Math.round((xpInLevel / XP_PER_LEVEL) * 100));
  const completedCount = historyList.filter((item) => item.completed !== false).length;

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setProfileMsg(null);
    try {
      const res = await api.auth.updateProfile({
        userId: user.id,
        name,
        ...(isParent ? {} : { grade, avatar }),
      });
      if (res.success) {
        playSynthSound('victory');
        setProfileMsg({ type: 'success', message: 'Cập nhật hồ sơ thành công! 🎉' });
        await refreshSession();
      }
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setProfileMsg({ type: 'error', message: err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ' });
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErrorField(null);
    if (!oldPassword) {
      playSynthSound('incorrect');
      setPwMsg({ type: 'error', message: 'Vui lòng nhập mật khẩu hiện tại.' });
      setPwErrorField('old-password');
      return;
    }
    if (newPassword.length < 6) {
      playSynthSound('incorrect');
      setPwMsg({ type: 'error', message: 'Mật khẩu mới cần có ít nhất 6 ký tự!' });
      setPwErrorField('new-password');
      return;
    }
    if (newPassword !== confirmPassword) {
      playSynthSound('incorrect');
      setPwMsg({ type: 'error', message: 'Mật khẩu xác nhận không khớp!' });
      setPwErrorField('confirm-password');
      return;
    }
    setLoading(true);
    try {
      const res = await api.auth.changePassword({
        userId: user.id,
        old_password: oldPassword,
        new_password: newPassword,
      });
      if (res.success) {
        playSynthSound('victory');
        setPwMsg({ type: 'success', message: 'Đổi mật khẩu thành công! 🎉' });
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setPwMsg({ type: 'error', message: err instanceof Error ? err.message : 'Lỗi khi đổi mật khẩu' });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuestMsg(null);
    setGuestErrorField(null);
    if (!guestUsername.trim()) {
      setGuestMsg({ type: 'error', message: 'Vui lòng nhập tên đăng nhập.' });
      setGuestErrorField('guest-username');
      return;
    }
    if (guestUsername.trim().length < 3) {
      setGuestMsg({ type: 'error', message: 'Tên đăng nhập phải có ít nhất 3 ký tự!' });
      setGuestErrorField('guest-username');
      return;
    }
    if (!guestPassword) {
      setGuestMsg({ type: 'error', message: 'Vui lòng nhập mật khẩu.' });
      setGuestErrorField('guest-password');
      return;
    }
    if (guestPassword.length < 6) {
      setGuestMsg({ type: 'error', message: 'Mật khẩu phải có ít nhất 6 ký tự!' });
      setGuestErrorField('guest-password');
      return;
    }
    if (guestPassword !== guestConfirmPassword) {
      playSynthSound('incorrect');
      setGuestMsg({ type: 'error', message: 'Mật khẩu xác nhận không khớp!' });
      setGuestErrorField('guest-confirm');
      return;
    }
    setGuestLoading(true);
    try {
      await completeAccount({
        username: guestUsername.trim(),
        password: guestPassword,
        name: guestName.trim() || user.name || 'Bạn nhỏ',
      });
      playSynthSound('victory');
      setGuestMsg({
        type: 'success',
        message: 'Tài khoản đã được lưu chính thức! Tiến độ học tập của bé vẫn được giữ nguyên.',
      });
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setGuestMsg({ type: 'error', message: err instanceof Error ? err.message : 'Lỗi khi lưu tài khoản.' });
    } finally {
      setGuestLoading(false);
    }
  };

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setKidMsg(null);
    if (!newChildNickname.trim()) {
      setKidMsg({ type: 'error', message: 'Vui lòng nhập biệt danh cho bé.' });
      return;
    }
    if (newChildOptIn && newChildPublicName.trim().length < 2) {
      setKidMsg({ type: 'error', message: 'Cần biệt danh công khai từ 2-30 ký tự khi bật Bảng vàng.' });
      return;
    }
    setAddingChild(true);
    try {
      await api.parent.addChild({
        nickname: newChildNickname.trim(),
        grade: newChildGrade,
        avatar: newChildAvatar,
        leaderboard_opt_in: newChildOptIn,
        leaderboard_nickname: newChildOptIn ? newChildPublicName.trim() : undefined,
      });
      await refreshSession();
      playSynthSound('victory');
      setKidMsg({ type: 'success', message: 'Đã thêm hồ sơ bé.' });
      setNewChildNickname('');
      setNewChildGrade(2);
      setNewChildAvatar('smile_tiger');
      setNewChildOptIn(false);
      setNewChildPublicName('');
      setShowAddChild(false);
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể thêm hồ sơ bé.' });
    } finally {
      setAddingChild(false);
    }
  };

  const startEditChild = (child: ChildProfile) => {
    setEditingChildId(child.id);
    setEditChildNickname(child.nickname || '');
    setEditChildGrade(child.grade || 1);
    setEditChildAvatar(child.avatar || 'smile_tiger');
    setKidMsg(null);
  };

  const handleSaveChild = async (childId: string) => {
    setKidMsg(null);
    if (!editChildNickname.trim()) {
      setKidMsg({ type: 'error', message: 'Biệt danh không được để trống.' });
      return;
    }
    setChildBusyId(childId);
    try {
      await api.parent.updateChild(childId, {
        nickname: editChildNickname.trim(),
        grade: editChildGrade,
        avatar: editChildAvatar,
      });
      await refreshSession();
      playSynthSound('victory');
      setKidMsg({ type: 'success', message: 'Đã cập nhật hồ sơ bé.' });
      setEditingChildId(null);
      await loadChildren();
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ bé.' });
    } finally {
      setChildBusyId(null);
    }
  };

  const handleToggleChildPublic = async (child: ChildProfile, nextOptIn: boolean) => {
    setKidMsg(null);
    if (nextOptIn) {
      const nick = (childPublicNames[child.id] || child.leaderboard_nickname || child.nickname || '').trim();
      if (nick.length < 2) {
        setKidMsg({ type: 'error', message: 'Cần biệt danh công khai từ 2-30 ký tự khi bật Bảng vàng.' });
        return;
      }
      setChildBusyId(child.id);
      try {
        await api.parent.updateChild(child.id, { leaderboard_opt_in: true, leaderboard_nickname: nick });
        await refreshSession();
        await loadChildren();
        setKidMsg({ type: 'success', message: 'Đã bật hiển thị biệt danh của bé trên Bảng vàng.' });
      } catch (err: unknown) {
        setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể cập nhật cài đặt.' });
      } finally {
        setChildBusyId(null);
      }
      return;
    }
    setChildBusyId(child.id);
    try {
      await api.parent.updateChild(child.id, { leaderboard_opt_in: false });
      await refreshSession();
      await loadChildren();
      setKidMsg({ type: 'success', message: 'Đã ẩn bé khỏi Bảng vàng ngay lập tức.' });
    } catch (err: unknown) {
      setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể cập nhật cài đặt.' });
    } finally {
      setChildBusyId(null);
    }
  };

  const handleDeleteChild = async (child: ChildProfile) => {
    setKidMsg(null);
    setDeletingChildId(child.id);
    try {
      await api.parent.deleteChild(child.id);
      await refreshSession();
      await loadChildren();
      setKidMsg({ type: 'success', message: `Đã xóa hồ sơ bé ${child.nickname} và toàn bộ dữ liệu học tập.` });
    } catch (err: unknown) {
      setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể xóa hồ sơ bé.' });
    } finally {
      setDeletingChildId(null);
    }
  };

  const handleEnterChild = async (child: ChildProfile) => {
    setKidMsg(null);
    setChildBusyId(child.id);
    try {
      await enterChild(child.id);
      playSynthSound('victory');
      navigate(paths.home);
    } catch (err: unknown) {
      setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể vào hồ sơ bé.' });
    } finally {
      setChildBusyId(null);
    }
  };

  const handleSaveMyPrivacy = async (nextOptIn: boolean) => {
    setPrivacyMsg(null);
    if (nextOptIn && myPublicName.trim().length < 2) {
      setPrivacyMsg({ type: 'error', message: 'Cần biệt danh công khai từ 2-30 ký tự (không dùng tên thật).' });
      return;
    }
    setPrivacyBusy(true);
    try {
      await api.auth.updatePrivacySettings({
        leaderboard_opt_in: nextOptIn,
        leaderboard_nickname: nextOptIn ? myPublicName.trim() : null,
      });
      await refreshSession();
      setMyOptIn(nextOptIn);
      if (!nextOptIn) setMyPublicName('');
      setPrivacyMsg({
        type: 'success',
        message: nextOptIn ? 'Đã bật hiển thị biệt danh trên Bảng vàng.' : 'Đã ẩn khỏi Bảng vàng ngay lập tức.',
      });
    } catch (err: unknown) {
      setPrivacyMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể cập nhật cài đặt.' });
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteMsg(null);
    if (!deleteAgree) {
      setDeleteMsg({ type: 'error', message: 'Vui lòng xác nhận bạn hiểu dữ liệu sẽ bị xóa vĩnh viễn.' });
      return;
    }
    if (!user.is_guest && !deletePassword) {
      setDeleteMsg({ type: 'error', message: 'Vui lòng nhập mật khẩu để xác nhận xóa tài khoản.' });
      return;
    }
    setDeletingAccount(true);
    try {
      await api.auth.deleteAccount({ password: deletePassword || undefined });
      playSynthSound('victory');
      logout();
      navigate(paths.home);
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setDeleteMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể xóa tài khoản.' });
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-8 text-left">
      <SeoHead title={isParent ? 'Hồ sơ phụ huynh' : 'Hồ sơ cá nhân'} />

      {/* Active child banner */}
      {isActiveChild && (
        <div className="rounded-3xl border border-indigo-200 bg-indigo-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-bold text-indigo-900">
            Bạn đang xem và học dưới hồ sơ bé <span className="text-indigo-700">{activeChildName}</span>.
          </p>
          <button
            type="button"
            onClick={() => { void exitChild(); }}
            className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <LogIn className="w-4 h-4" />
            <span>Quay lại tài khoản phụ huynh</span>
          </button>
        </div>
      )}

      {/* Guest Account Upgrade Banner */}
      {user.is_guest && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white font-extrabold text-xs uppercase tracking-wider mb-2">
            <span>⚠️ Tài Khoản Tạm (Khách)</span>
          </div>
          <h3 className="text-xl font-black">Lưu lại tiến độ học tập của bé!</h3>
          <p className="text-sm text-white/90 mt-1 max-w-xl">
            Bạn đang chơi với tư cách khách. Hãy tạo tên đăng nhập và mật khẩu để giữ tiến độ khi đổi máy hoặc xóa lịch sử trình duyệt.
          </p>

          <form onSubmit={handleCompleteAccount} noValidate className="mt-4 pt-4 border-t border-white/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="guest-name" className="block text-[11px] font-bold text-white/90 mb-1">Biệt danh của bé</label>
              <input
                id="guest-name"
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="VD: Bé Sóc Nhỏ"
                className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-white text-slate-800 text-base sm:text-sm font-bold border border-white/40 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
            </div>
            <div>
              <label htmlFor="guest-username" className="block text-[11px] font-bold text-white/90 mb-1">Tên đăng nhập mới</label>
              <input
                id="guest-username"
                type="text"
                value={guestUsername}
                onChange={(e) => setGuestUsername(e.target.value)}
                placeholder="VD: be_soc_nho"
                aria-invalid={guestErrorField === 'guest-username'}
                className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-white text-slate-800 text-base sm:text-sm font-bold border border-white/40 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              {guestErrorField === 'guest-username' && (
                <p role="alert" className="mt-1 px-2 py-1 rounded-lg bg-red-900/85 text-white text-[11px] font-bold leading-snug">
                  {guestMsg?.message}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="guest-password" className="block text-[11px] font-bold text-white/90 mb-1">Mật khẩu mới (≥6 ký tự)</label>
              <input
                id="guest-password"
                type="password"
                value={guestPassword}
                onChange={(e) => setGuestPassword(e.target.value)}
                placeholder="••••••••"
                aria-invalid={guestErrorField === 'guest-password'}
                className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-white text-slate-800 text-base sm:text-sm font-bold border border-white/40 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              {guestErrorField === 'guest-password' && (
                <p role="alert" className="mt-1 px-2 py-1 rounded-lg bg-red-900/85 text-white text-[11px] font-bold leading-snug">
                  {guestMsg?.message}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="guest-confirm-password" className="block text-[11px] font-bold text-white/90 mb-1">Xác nhận mật khẩu</label>
              <div className="flex gap-2">
                <input
                  id="guest-confirm-password"
                  type="password"
                  value={guestConfirmPassword}
                  onChange={(e) => setGuestConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  aria-invalid={guestErrorField === 'guest-confirm'}
                  className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-white text-slate-800 text-base sm:text-sm font-bold border border-white/40 focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
                <button
                  type="submit"
                  disabled={guestLoading}
                  className="min-h-[52px] px-4 py-2 bg-slate-900 text-white font-black text-xs rounded-xl hover:bg-black transition-all shrink-0 cursor-pointer shadow-md disabled:opacity-50"
                >
                  {guestLoading ? 'Đang lưu...' : 'Lưu tài khoản'}
                </button>
              </div>
              {guestErrorField === 'guest-confirm' && (
                <p role="alert" className="mt-1 px-2 py-1 rounded-lg bg-red-900/85 text-white text-[11px] font-bold leading-snug">
                  {guestMsg?.message}
                </p>
              )}
            </div>
          </form>

          {guestMsg && !guestErrorField && (
            <div role="status" className={`mt-3 p-3 rounded-xl text-xs font-bold ${guestMsg.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-900/80 text-white'}`}>
              {guestMsg.message}
            </div>
          )}
        </div>
      )}

      {/* 1. Profile Header Card */}
      <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-pink-600 rounded-3xl p-6 md:p-8 text-white shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center gap-6 border border-white/20">
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-yellow-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-pink-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white/20 backdrop-blur-md border-2 border-white/40 flex items-center justify-center text-5xl sm:text-6xl shrink-0 shadow-xl">
            {isParent ? '👨‍👩‍👧' : avatarEmoji(user.avatar)}
          </div>
          {!isParent && (
            <span className="absolute -bottom-2 -right-2 bg-amber-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full border border-white shadow-xs">
              Lv.{currentLevel}
            </span>
          )}
        </div>

        <div className="flex-1 text-center md:text-left z-10 min-w-0">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-1.5">
            <h1 className="text-2xl md:text-3xl font-black tracking-tight break-words">{user.name}</h1>
            <span className="px-3 py-0.5 rounded-full text-[10px] font-extrabold bg-white/20 uppercase tracking-widest border border-white/30 backdrop-blur-xs">
              {roleLabel}
            </span>
          </div>

          <p className="text-xs text-white/80 font-mono mb-4 break-words">
            @{user.username}
            {isParent && user.email && <> • {user.email}</>}
            {!isParent && user.grade && <> • Lớp {user.grade}</>}
          </p>

          {!isParent && (
            <div className="max-w-md w-full mb-2">
              <div className="flex justify-between text-xs font-bold text-white/90 mb-1 font-mono">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Cấp {currentLevel}</span>
                </span>
                <span>{xpInLevel}/{XP_PER_LEVEL} XP</span>
              </div>
              <div className="h-2.5 w-full bg-black/20 rounded-full overflow-hidden p-0.5 border border-white/20">
                <div
                  className="h-full bg-gradient-to-r from-amber-300 via-yellow-400 to-emerald-400 rounded-full transition-all duration-500 shadow-xs"
                  style={{ width: `${xpProgressPercent}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-white/80">
                Tổng {currentXp} XP • Mỗi màn hoàn thành nhận 20 XP
              </p>
            </div>
          )}

          {isParent && (
            <p className="text-xs text-white/85 leading-relaxed max-w-lg">
              Tài khoản phụ huynh là chủ sở hữu các hồ sơ bé. Bạn có thể thêm bé bằng biệt danh, bật/tắt hiển thị
              Bảng vàng và xóa dữ liệu bất cứ lúc nào.
            </p>
          )}
        </div>

        {!isParent && (
          <div className="flex md:flex-col items-center justify-center gap-3 z-10">
            <div className="px-4 py-2 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 text-center min-w-[110px]">
              <span className="text-[10px] text-orange-200 font-bold block uppercase tracking-wider">Chuỗi ngày 🔥</span>
              <span className="text-lg font-black text-white font-mono">{user.streak || 0} Ngày</span>
            </div>
            <div className="px-4 py-2 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 text-center min-w-[110px]">
              <span className="text-[10px] text-amber-200 font-bold block uppercase tracking-wider">Tổng XP</span>
              <span className="text-lg font-black text-amber-300 font-mono">{currentXp}</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Parent Dashboard */}
      {isParent && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-600" />
                  <span>HỒ SƠ CÁC BÉ ({kids.length})</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mỗi bé chỉ cần biệt danh thân thiện — không nhập họ tên thật hay thông tin liên hệ của trẻ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddChild((v) => !v)}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{showAddChild ? 'Đóng form thêm bé' : 'Thêm hồ sơ bé'}</span>
              </button>
            </div>

            {kidMsg && (
              <div
                role={kidMsg.type === 'error' ? 'alert' : 'status'}
                className={`mb-4 p-3 rounded-xl text-xs font-bold flex items-start gap-2 ${
                  kidMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {kidMsg.type === 'error' ? <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
                <span className="min-w-0 break-words">{kidMsg.message}</span>
              </div>
            )}

            {showAddChild && (
              <form onSubmit={handleAddChild} className="mb-5 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Biệt danh của bé *</label>
                    <input
                      type="text"
                      maxLength={30}
                      value={newChildNickname}
                      onChange={(e) => setNewChildNickname(e.target.value)}
                      placeholder="VD: Bé Mèo, Sóc Nhỏ..."
                      className="w-full min-h-[48px] bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Lớp của bé</label>
                    <select
                      value={newChildGrade}
                      onChange={(e) => setNewChildGrade(parseInt(e.target.value, 10))}
                      className="w-full min-h-[48px] bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                        <option key={g} value={g}>Lớp {g}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700 mb-1.5">Linh vật của bé</span>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_LIST.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        aria-label={av.label}
                        aria-pressed={newChildAvatar === av.id}
                        onClick={() => setNewChildAvatar(av.id)}
                        className={`relative w-12 h-12 min-h-[48px] min-w-[48px] rounded-xl border-2 text-xl flex items-center justify-center transition-all ${
                          newChildAvatar === av.id ? 'border-indigo-600 bg-indigo-600 shadow-md ring-2 ring-indigo-200' : 'border-slate-200 bg-white'
                        }`}
                      >
                        {av.emoji}
                        {newChildAvatar === av.id && (
                          <span aria-hidden="true" className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white text-indigo-700 text-[10px] font-black flex items-center justify-center shadow">
                            ✓
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-3">
                  <label className="flex items-start gap-2.5 min-h-[48px] text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newChildOptIn}
                      onChange={(e) => setNewChildOptIn(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-indigo-600"
                    />
                    <span>Cho phép hiển thị bé trên Bảng vàng công khai bằng biệt danh</span>
                  </label>
                  {newChildOptIn && (
                    <div className="mt-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">Biệt danh công khai (2-30 ký tự)</label>
                      <input
                        type="text"
                        maxLength={30}
                        value={newChildPublicName}
                        onChange={(e) => setNewChildPublicName(e.target.value)}
                        placeholder="VD: Sóc Nhỏ"
                        className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Không dùng họ tên thật của trẻ. Bạn có thể tắt hiển thị bất cứ lúc nào.
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={addingChild}
                  className="w-full min-h-[52px] py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-black text-xs shadow-md disabled:opacity-50"
                >
                  {addingChild ? 'Đang lưu...' : 'LƯU HỒ SƠ BÉ'}
                </button>
              </form>
            )}

            {kidsLoading && kids.length === 0 ? (
              <p className="text-center py-6 text-xs text-slate-400">Đang tải danh sách hồ sơ bé...</p>
            ) : kids.length === 0 ? (
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                <p className="text-sm font-bold text-slate-600">Chưa có hồ sơ bé nào.</p>
                <p className="text-xs text-slate-500 mt-1">
                  Bấm "Thêm hồ sơ bé" để tạo hồ sơ bằng biệt danh, sau đó vào học cùng bé ngay.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {kids.map((child) => {
                  const isEditing = editingChildId === child.id;
                  const busy = childBusyId === child.id;
                  return (
                    <div key={child.id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-2xl shrink-0">
                            {avatarEmoji(child.avatar)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-black text-slate-800 truncate">{child.nickname}</h3>
                            <p className="text-[11px] text-slate-500">
                              Lớp {child.grade || 1} • Cấp {child.level || 1} • {child.xp || 0} XP • Chuỗi {child.streak || 0} ngày
                            </p>
                          </div>
                        </div>
                        <span className={`shrink-0 text-[10px] font-bold px-2 py-1 rounded-full border ${
                          child.leaderboard_opt_in
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {child.leaderboard_opt_in ? 'Đang hiện Bảng vàng' : 'Đang ẩn'}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="space-y-3 rounded-xl bg-white border border-slate-200 p-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">Biệt danh</label>
                              <input
                                type="text"
                                maxLength={30}
                                value={editChildNickname}
                                onChange={(e) => setEditChildNickname(e.target.value)}
                                className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">Lớp</label>
                              <select
                                value={editChildGrade}
                                onChange={(e) => setEditChildGrade(parseInt(e.target.value, 10))}
                                className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                              >
                                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                                  <option key={g} value={g}>Lớp {g}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div>
                            <span className="block text-[11px] font-bold text-slate-700 mb-1">Linh vật</span>
                            <div className="flex flex-wrap gap-2">
                              {AVATAR_LIST.map((av) => (
                                <button
                                  key={av.id}
                                  type="button"
                                  aria-label={av.label}
                                  aria-pressed={editChildAvatar === av.id}
                                  onClick={() => setEditChildAvatar(av.id)}
                                  className={`relative min-h-[48px] min-w-[48px] w-12 rounded-xl border-2 text-xl flex items-center justify-center ${
                                    editChildAvatar === av.id ? 'border-indigo-600 bg-indigo-600 shadow-md' : 'border-slate-200 bg-white'
                                  }`}
                                >
                                  {av.emoji}
                                  {editChildAvatar === av.id && (
                                    <span aria-hidden="true" className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-white text-indigo-700 text-[10px] font-black flex items-center justify-center shadow">
                                      ✓
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveChild(child.id)}
                              className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"
                            >
                              {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingChildId(null)}
                              className="min-h-[48px] px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-white border border-slate-200 p-3">
                          <label className="flex items-start gap-2.5 min-h-[48px] text-xs font-bold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(child.leaderboard_opt_in)}
                              disabled={busy}
                              onChange={(e) => void handleToggleChildPublic(child, e.target.checked)}
                              className="mt-0.5 h-4 w-4 accent-indigo-600"
                            />
                            <span>
                              Hiển thị trên Bảng vàng công khai (chỉ biệt danh)
                            </span>
                          </label>
                          <input
                            type="text"
                            maxLength={30}
                            value={childPublicNames[child.id] ?? child.leaderboard_nickname ?? child.nickname ?? ''}
                            disabled={!child.leaderboard_opt_in}
                            onChange={(e) => setChildPublicNames((prev) => ({ ...prev, [child.id]: e.target.value }))}
                            placeholder="Biệt danh công khai"
                            className="mt-2 w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500 disabled:opacity-60"
                          />
                          {child.leaderboard_opt_in && !isEditing && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                void (async () => {
                                  setKidMsg(null);
                                  const nextPublicName = (childPublicNames[child.id] ?? child.leaderboard_nickname ?? child.nickname ?? '').trim();
                                  if (nextPublicName.length < 2) {
                                    setKidMsg({ type: 'error', message: 'Biệt danh công khai cần từ 2-30 ký tự.' });
                                    return;
                                  }
                                  setChildBusyId(child.id);
                                  try {
                                    await api.parent.updateChild(child.id, {
                                      leaderboard_opt_in: true,
                                      leaderboard_nickname: nextPublicName,
                                    });
                                    await refreshSession();
                                    await loadChildren();
                                    setKidMsg({ type: 'success', message: 'Đã cập nhật biệt danh công khai.' });
                                  } catch (err: unknown) {
                                    setKidMsg({ type: 'error', message: err instanceof Error ? err.message : 'Không thể cập nhật.' });
                                  } finally {
                                    setChildBusyId(null);
                                  }
                                })();
                              }}
                              className="mt-2 min-h-[48px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-50"
                            >
                              Lưu biệt danh công khai
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleEnterChild(child)}
                          className="flex-1 min-h-[52px] px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" />
                          <span>Vào học cùng bé</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingChildId(null) : startEditChild(child))}
                          className="min-h-[48px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Đóng' : 'Sửa'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingChildId === child.id || busy}
                          onClick={() => {
                            if (window.confirm(`Xóa hồ sơ bé "${child.nickname}" và toàn bộ dữ liệu học tập? Thao tác này không thể hoàn tác.`)) {
                              void handleDeleteChild(child);
                            }
                          }}
                          className="min-h-[48px] px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-rose-100 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{deletingChildId === child.id ? 'Đang xóa...' : 'Xóa'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="mt-4 text-[11px] text-slate-500 leading-relaxed">
              Mặc định mọi hồ sơ trẻ đều được ẩn khỏi Bảng vàng. Chỉ khi phụ huynh chủ động bật và đặt biệt danh
              công khai thì bé mới xuất hiện, và có thể ẩn ngay lập tức bằng cách bỏ chọn.
            </p>
          </div>

          {/* Consent info */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2 mb-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>SỰ ĐỒNG Ý & QUYỀN RIÊNG TƯ CỦA GIA ĐÌNH</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tài khoản phụ huynh được tạo với sự đồng ý của người giám hộ. Hệ thống chỉ lưu biệt danh và tiến độ học
              tập của bé, không yêu cầu họ tên thật, trường học hay thông tin liên hệ của trẻ.
              {user.consent_accepted_at && (
                <> Thời điểm xác nhận đồng ý: {new Date(user.consent_accepted_at).toLocaleString('vi-VN')}.</>
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
              <a href="/dieu-khoan" className="min-h-[48px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center">
                Điều khoản sử dụng
              </a>
              <a href="/quyen-rieng-tu" className="min-h-[48px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center">
                Chính sách quyền riêng tư
              </a>
              <a href="/chinh-sach-hoan-tien" className="min-h-[48px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center">
                Chính sách hoàn tiền
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 2b. Student stats */}
      {!isParent && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-xl shrink-0">🏆</div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Màn Đã Hoàn Thành</span>
              <span className="text-xl font-black text-slate-800 font-mono">{completedCount}</span>
            </div>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center text-xl shrink-0">🔥</div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Chuỗi Học Tập</span>
              <span className="text-xl font-black text-orange-600 font-mono">{user.streak || 0} Ngày</span>
            </div>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center text-xl shrink-0">✨</div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Kinh Nghiệm</span>
              <span className="text-xl font-black text-purple-700 font-mono">{currentXp} XP</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Forms: Edit Profile & Change Password */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-black text-slate-800 mb-1 flex items-center gap-2">
            <UserIcon className="w-5 h-5 text-indigo-600" />
            <span>{isParent ? 'THÔNG TIN PHỤ HUYNH' : 'CHỈNH SỬA HỒ SƠ'}</span>
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            {isParent ? 'Tên hiển thị của phụ huynh (không dùng tên thật của trẻ)' : 'Thay đổi biệt danh, khối lớp và linh vật đại diện'}
          </p>

          {profileMsg && (
            <div role={profileMsg.type === 'error' ? 'alert' : 'status'} className={`p-3 mb-4 rounded-xl text-xs font-bold ${
              profileMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}>
              {profileMsg.message}
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div>
              <label htmlFor="profile-name" className="text-xs font-bold text-slate-700 block mb-1">
                {isParent ? 'Tên hiển thị' : 'Biệt danh / Tên hiển thị'}
              </label>
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
              />
            </div>

            {!isParent && (
              <>
                <div>
                  <label htmlFor="profile-grade" className="text-xs font-bold text-slate-700 block mb-1">Khối lớp học tập</label>
                  <select
                    id="profile-grade"
                    value={grade}
                    onChange={(e) => setGrade(parseInt(e.target.value, 10))}
                    className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                      <option key={g} value={g}>Khối Lớp {g}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-xs font-bold text-slate-700 block mb-2">Chọn linh vật đại diện</span>
                  <div className="grid grid-cols-3 gap-2">
                    {AVATAR_LIST.map((av) => (
                      <button
                        type="button"
                        key={av.id}
                        onClick={() => {
                          setAvatar(av.id);
                          playSynthSound('click');
                        }}
                        className={`relative min-h-[64px] p-2.5 rounded-2xl border-2 text-center transition-all cursor-pointer ${
                          avatar === av.id
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow-md'
                            : 'bg-slate-50 border-slate-200/60 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-2xl block mb-1">{av.emoji}</span>
                        <span className={`text-[10px] font-bold block line-clamp-1 ${avatar === av.id ? 'text-white' : 'text-slate-700'}`}>{av.label}</span>
                        {avatar === av.id && (
                          <span aria-hidden="true" className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-indigo-700 text-[10px] font-black flex items-center justify-center shadow">
                            ✓
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[52px] py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white rounded-xl font-black text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{loading ? 'Đang lưu...' : 'LƯU THAY ĐỔI HỒ SƠ'}</span>
            </button>
          </form>
        </div>

        {!isActiveChild && (
          <div className="bg-white rounded-3xl p-6 md:p-7 border border-slate-200/80 shadow-xs">
            <h2 className="text-base font-black text-slate-800 mb-1 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-indigo-600" />
              <span>ĐỔI MẬT KHẨU</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5">Bảo vệ an toàn cho tài khoản của gia đình</p>

            {pwMsg && !pwErrorField && (
              <div role={pwMsg.type === 'error' ? 'alert' : 'status'} className={`p-3 mb-4 rounded-xl text-xs font-bold ${
                pwMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                {pwMsg.message}
              </div>
            )}

            <form onSubmit={handleChangePassword} noValidate className="space-y-4">
              <div>
                <label htmlFor="old-password" className="text-xs font-bold text-slate-700 block mb-1">Mật khẩu hiện tại</label>
                <input
                  id="old-password"
                  type={showPw ? 'text' : 'password'}
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  aria-invalid={pwErrorField === 'old-password'}
                  className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                />
                {pwErrorField === 'old-password' && (
                  <p role="alert" className="mt-1 text-xs font-bold text-rose-600 flex items-start gap-1">
                    <AlertCircle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                    <span>{pwMsg?.message}</span>
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="new-password" className="text-xs font-bold text-slate-700">Mật khẩu mới (≥6 ký tự)</label>
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="min-h-[48px] px-2 text-[11px] text-slate-500 hover:text-slate-700 font-bold flex items-center gap-1"
                  >
                    {showPw ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showPw ? 'Ẩn' : 'Hiện'}</span>
                  </button>
                </div>
                <input
                  id="new-password"
                  type={showPw ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  aria-invalid={pwErrorField === 'new-password'}
                  className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                />
                {pwErrorField === 'new-password' && (
                  <p role="alert" className="mt-1 text-xs font-bold text-rose-600 flex items-start gap-1">
                    <AlertCircle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                    <span>{pwMsg?.message}</span>
                  </p>
                )}

                {newPassword && (
                  <div className="mt-2">
                    <div className="flex justify-between text-[10px] font-bold mb-1">
                      <span className="text-slate-400">Độ an toàn:</span>
                      <span className={strength.color.split(' ')[1]}>{strength.text}</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex gap-1">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`h-full flex-1 transition-all duration-300 ${
                            step <= strength.score ? strength.color.split(' ')[0] : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="confirm-password" className="text-xs font-bold text-slate-700 block mb-1">Xác nhận mật khẩu mới</label>
                <input
                  id="confirm-password"
                  type={showPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={pwErrorField === 'confirm-password'}
                  className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                />
                {pwErrorField === 'confirm-password' && (
                  <p role="alert" className="mt-1 text-xs font-bold text-rose-600 flex items-start gap-1">
                    <AlertCircle className="mt-0.5 w-3.5 h-3.5 shrink-0" />
                    <span>{pwMsg?.message}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[52px] py-3 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-black text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loading ? 'Đang cập nhật...' : 'CẬP NHẬT MẬT KHẨU MỚI'}</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* 3.5. Student privacy (own leaderboard opt-in) */}
      {!isParent && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-black text-slate-800 flex items-center gap-2 mb-1">
            <Star className="w-5 h-5 text-amber-500" />
            <span>HIỂN THỊ TRÊN BẢNG VÀNG</span>
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Mặc định tài khoản được ẩn khỏi Bảng vàng. Nếu muốn xuất hiện, hãy bật và dùng biệt danh thân thiện,
            không dùng họ tên thật. Bạn có thể tắt bất cứ lúc nào.
          </p>
          {privacyMsg && (
            <div role={privacyMsg.type === 'error' ? 'alert' : 'status'} className={`p-3 mb-4 rounded-xl text-xs font-bold ${
              privacyMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}>
              {privacyMsg.message}
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <label className="flex items-start gap-2.5 min-h-[48px] text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={myOptIn}
                disabled={privacyBusy}
                onChange={(e) => {
                  const next = e.target.checked;
                  if (!next) {
                    void handleSaveMyPrivacy(false);
                  } else {
                    setMyOptIn(true);
                  }
                }}
                className="mt-0.5 h-4 w-4 accent-indigo-600"
              />
              <span>Cho phép hiển thị biệt danh của tôi trên Bảng vàng công khai</span>
            </label>
            {myOptIn && (
              <>
                <input
                  type="text"
                  maxLength={30}
                  value={myPublicName}
                  onChange={(e) => setMyPublicName(e.target.value)}
                  placeholder="Biệt danh công khai (2-30 ký tự)"
                  className="w-full min-h-[48px] bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={privacyBusy}
                  onClick={() => void handleSaveMyPrivacy(true)}
                  className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50"
                >
                  {privacyBusy ? 'Đang lưu...' : 'Lưu cài đặt Bảng vàng'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3.6. Student joined classrooms */}
      {user.role === 'student' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-indigo-600" />
                <span>LỚP HỌC CỦA EM ({studentClasses.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Các lớp học bé đã tham gia cùng thầy cô và bạn bè</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(paths.studentClasses)}
              className="min-h-[48px] px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
            >
              <span>Xem tất cả bài tập</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loadingClasses ? (
            <div className="text-center py-6 text-slate-400 text-xs">Đang tải danh sách lớp...</div>
          ) : studentClasses.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {studentClasses.map((c: any) => (
                <div
                  key={c.classroom_id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:border-indigo-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                        MÃ: {c.class_code}
                      </span>
                      {c.grade && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">
                          Khối {c.grade}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-slate-900 line-clamp-1">{c.class_name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Giáo viên: <b className="text-slate-700">{c.teacher_name}</b>
                    </p>
                    <div className="mt-3 text-xs font-bold text-indigo-700 flex items-center justify-between">
                      <span>Bài tập đang mở:</span>
                      <span className="font-black px-2 py-0.5 rounded-lg bg-indigo-100">{c.active_activities_count} bài</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(paths.studentClasses)}
                    className="mt-3 w-full min-h-[48px] py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <span>Vào làm bài tập</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-center">
              <p className="text-xs font-bold text-slate-600">Bé chưa tham gia lớp học nào.</p>
              <p className="text-[11px] text-slate-500 mt-0.5 mb-3">Nhập mã do thầy cô cung cấp để tham gia lớp học.</p>
              <button
                type="button"
                onClick={() => navigate(paths.join)}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <span>Nhập mã vào lớp</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4. Purchased games (only when payments enabled) */}
      {myPurchasedGames.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <h2 className="text-base font-black text-slate-800 mb-1 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-pink-600" />
            <span>TRÒ CHƠI ĐÃ MỞ ({myPurchasedGames.length})</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {myPurchasedGames.map((game) => (
              <div key={game.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-2xl">{game.thumbnail || '🎮'}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Đã mở
                    </span>
                  </div>
                  <h3 className="text-sm font-black text-slate-800 mb-1">{game.title}</h3>
                  <p className="text-xs text-slate-500 line-clamp-2 mb-3">{game.description}</p>
                </div>
                {onPlayGame && (
                  <button
                    type="button"
                    onClick={() => onPlayGame(game, 1)}
                    className="w-full min-h-[52px] py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>CHƠI NGAY</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Attempt history */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-base font-black text-slate-800 mb-1 flex items-center gap-2">
          <History className="w-5 h-5 text-indigo-600" />
          <span>LỊCH SỬ HỌC TẬP</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">Các lượt chơi gần đây của tài khoản này</p>

        {loadingHistory ? (
          <div className="text-center py-8 text-slate-400 text-xs">Đang tải lịch sử...</div>
        ) : historyList.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3">Trò chơi / Màn</th>
                  <th className="py-2.5 px-3">Điểm số</th>
                  <th className="py-2.5 px-3">Thời gian</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {historyList.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-800 block">{item.gameId || item.game_id}</span>
                      <span className="text-[10px] text-slate-400 font-mono">Màn {item.levelNum || item.level_num}</span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-indigo-600">{item.score} điểm</td>
                    <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                      {item.createdAt || item.created_at
                        ? new Date(item.createdAt || item.created_at).toLocaleString('vi-VN')
                        : 'Vừa xong'}
                    </td>
                    <td className="py-3 px-3">
                      {item.completed !== false ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Hoàn thành</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <span>Chưa hoàn thành</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-slate-500 text-xs font-medium">
            Chưa có lịch sử làm bài nào. Hãy vào Kho Game để bắt đầu học nhé!
          </div>
        )}
      </div>

      {/* 6. Delete account & data */}
      {!isActiveChild && (
        <div className="bg-white rounded-3xl p-6 border border-rose-200 shadow-xs">
          <h2 className="text-base font-black text-rose-700 flex items-center gap-2 mb-1">
            <Trash2 className="w-5 h-5" />
            <span>XÓA TÀI KHOẢN & DỮ LIỆU</span>
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed mb-4">
            {isParent
              ? 'Khi xóa tài khoản phụ huynh, toàn bộ hồ sơ bé, tiến độ học tập, bài làm và cài đặt của gia đình sẽ bị xóa vĩnh viễn và không thể khôi phục.'
              : 'Khi xóa tài khoản, toàn bộ tiến độ học tập, bài làm và dữ liệu cá nhân sẽ bị xóa vĩnh viễn và không thể khôi phục.'}
          </p>

          {deleteMsg && (
            <div role={deleteMsg.type === 'error' ? 'alert' : 'status'} className="p-3 mb-4 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
              {deleteMsg.message}
            </div>
          )}

          <form onSubmit={handleDeleteAccount} className="space-y-3">
            {!user.is_guest && (
              <div>
                <label htmlFor="delete-password" className="block text-xs font-bold text-slate-700 mb-1">
                  Nhập mật khẩu để xác nhận
                </label>
                <input
                  id="delete-password"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại"
                  className="w-full min-h-[48px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-base sm:text-xs font-semibold outline-none focus:border-rose-500"
                />
              </div>
            )}
            <label className="flex items-start gap-2.5 min-h-[48px] text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteAgree}
                onChange={(e) => setDeleteAgree(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-rose-600"
              />
              <span>Tôi hiểu dữ liệu sẽ bị xóa vĩnh viễn và không thể khôi phục.</span>
            </label>
            <button
              type="submit"
              disabled={deletingAccount}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deletingAccount ? 'Đang xóa...' : 'XÓA TÀI KHOẢN VĨNH VIỄN'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
