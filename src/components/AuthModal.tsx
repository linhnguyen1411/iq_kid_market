import React, { useEffect, useState } from 'react';
import {
  X, Sparkles, User, Lock, Eye, EyeOff, CheckCircle2, AlertCircle,
  GraduationCap, BookOpen, ArrowRight, ShieldCheck, Mail, Phone, KeyRound,
} from 'lucide-react';
import { playSynthSound } from './game-engines/soundUtils';
import { trackEvent } from '../services/analytics';
import { api } from '../services/api';
import type { ChildProfile, SessionFeatures } from '../types';

export interface AuthSuccessPayload {
  access_token: string;
  token_type: string;
  user: {
    id: string;
    username: string;
    name: string;
    role: string;
    grade: number | null;
    avatar: string;
    xp: number;
    level: number;
    streak: number;
  };
  wallet: {
    balance: number;
    transactions: any[];
  };
  purchases: string[];
  children?: ChildProfile[];
  features?: SessionFeatures;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (data: AuthSuccessPayload) => void;
  initialMode?: 'login' | 'register';
}

const AVATARS = [
  { id: 'smile_tiger', label: 'Hổ Trí Tuệ', emoji: '🐯', bg: 'bg-amber-100 border-amber-300 text-amber-600' },
  { id: 'logic_owl', label: 'Cú Logic', emoji: '🦉', bg: 'bg-blue-100 border-blue-300 text-blue-600' },
  { id: 'cool_fox', label: 'Cáo Nhanh Trí', emoji: '🦊', bg: 'bg-orange-100 border-orange-300 text-orange-600' },
  { id: 'smart_panda', label: 'Gấu Panda', emoji: '🐼', bg: 'bg-emerald-100 border-emerald-300 text-emerald-600' },
  { id: 'quick_rabbit', label: 'Thỏ Siêu Phàm', emoji: '🐰', bg: 'bg-pink-100 border-pink-300 text-pink-600' },
  { id: 'brave_dragon', label: 'Rồng Dũng Cảm', emoji: '🐲', bg: 'bg-purple-100 border-purple-300 text-purple-600' },
];

const ROLES = [
  {
    id: 'student',
    title: 'Bé Học Sinh',
    icon: GraduationCap,
    desc: 'Giải Game IQ, học lập trình và lưu tiến độ học',
    badge: 'Học miễn phí',
    activeBorder: 'border-blue-500 bg-blue-50/70 text-blue-700',
  },
  {
    id: 'teacher',
    title: 'Thầy Cô / Sáng tạo',
    icon: BookOpen,
    desc: 'Sáng tạo nội dung học tập và quản lý lớp học',
    badge: 'Dành cho giáo viên',
    activeBorder: 'border-purple-500 bg-purple-50/70 text-purple-700',
  },
];

const fieldClass =
  'block w-full min-w-0 max-w-full box-border min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base sm:text-sm font-semibold text-slate-800 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  initialMode = 'login',
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [errorField, setErrorField] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'parent' | 'student' | 'teacher'>('student');
  const [grade, setGrade] = useState('2');
  const [avatar, setAvatar] = useState('smile_tiger');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [guardianConsentAccepted, setGuardianConsentAccepted] = useState(false);
  const [childNickname, setChildNickname] = useState('');
  const [childGrade, setChildGrade] = useState('2');
  const [childAvatar, setChildAvatar] = useState('smile_tiger');

  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [devResetToken, setDevResetToken] = useState('');
  const [devExpiresMinutes, setDevExpiresMinutes] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg('');
      setErrorField(null);
      setSuccessMsg('');
      setResetRequested(false);
      setDevResetToken('');
      setDevExpiresMinutes(null);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return { text: '', color: 'bg-transparent', width: '0%' };
    if (pwd.length < 4) return { text: 'Quá ngắn (ít nhất 4 ký tự) ❌', color: 'bg-rose-500', width: '25%' };
    if (pwd.length < 6) return { text: 'Tạm được ⚠️', color: 'bg-amber-500', width: '50%' };
    if (pwd.length < 8) return { text: 'Khá mạnh 👍', color: 'bg-blue-500', width: '75%' };
    return { text: 'Siêu cấp bảo mật! 🔥', color: 'bg-emerald-500', width: '100%' };
  };

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setErrorMsg('');
    setErrorField(null);
    setSuccessMsg('');
    if (nextMode !== 'forgot') {
      setResetRequested(false);
      setDevResetToken('');
    }
    playSynthSound('click');
  };

  const showFieldError = (field: string, message: string) => {
    setErrorMsg(message);
    setErrorField(field);
  };

  const renderFieldError = (field: string) =>
    errorMsg && errorField === field ? (
      <p role="alert" className="mt-1 flex items-start gap-1 text-xs font-bold text-rose-600">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">{errorMsg}</span>
      </p>
    ) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorField(null);
    setSuccessMsg('');

    if (mode === 'register') {
      if (!name.trim()) {
        showFieldError('name', 'Vui lòng nhập tên hiển thị.');
        return;
      }
      if (role === 'parent' && !email.trim()) {
        showFieldError('email', 'Phụ huynh cần nhập email để khôi phục tài khoản khi cần.');
        return;
      }
      if (role !== 'parent' && !username.trim()) {
        showFieldError('username', 'Vui lòng nhập tên đăng nhập.');
        return;
      }
      if (password.length < 6) {
        showFieldError('password', 'Mật khẩu cần có ít nhất 6 ký tự.');
        return;
      }
      if (!consentAccepted) {
        showFieldError('consent', 'Vui lòng đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư.');
        return;
      }
      if (role === 'student' && !guardianConsentAccepted) {
        showFieldError('guardian', 'Cần xác nhận của cha/mẹ hoặc người giám hộ hợp pháp trước khi tạo tài khoản học sinh.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        if (!username.trim()) {
          showFieldError('username', 'Vui lòng nhập tên đăng nhập hoặc email.');
          setLoading(false);
          return;
        }
        if (!password) {
          showFieldError('password', 'Vui lòng nhập mật khẩu.');
          setLoading(false);
          return;
        }
        const data = await api.auth.login({ username: username.trim(), password });
        playSynthSound('victory');
        setSuccessMsg(`Chào mừng bạn trở lại, ${data.user?.name || username}! 🎉`);
        setTimeout(() => {
          onAuthSuccess(data as unknown as AuthSuccessPayload);
          onClose();
        }, 500);
      } else {
        const payload = {
          password,
          name: name.trim(),
          role,
          username: username.trim(),
          grade: role === 'student' ? Number(grade) : undefined,
          avatar,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          consent_accepted: consentAccepted,
          guardian_consent_accepted: role === 'student' ? guardianConsentAccepted : undefined,
        };
        const data = await api.auth.register(payload);
        playSynthSound('victory');
        setSuccessMsg('Đăng ký thành công! Chào mừng bạn đến với IQ Kids!');
        trackEvent('signup', { screen: 'auth_register', metadata: { method: 'password', role } });
        setTimeout(() => {
          onAuthSuccess(data as unknown as AuthSuccessPayload);
          onClose();
        }, 600);
      }
    } catch (err: unknown) {
      playSynthSound('incorrect');
      setErrorMsg(err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorField(null);
    setSuccessMsg('');
    if (!forgotIdentifier.trim()) {
      showFieldError('forgot', 'Vui lòng nhập tên đăng nhập hoặc email đã đăng ký.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.auth.forgotPassword(forgotIdentifier.trim());
      setResetRequested(true);
      setSuccessMsg(res.message || 'Nếu tài khoản tồn tại, hướng dẫn đặt lại mật khẩu đã được tạo.');
      if (res.dev_reset_token) {
        setDevResetToken(res.dev_reset_token);
        setResetToken(res.dev_reset_token);
        setDevExpiresMinutes(res.expires_in_minutes ?? 15);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi yêu cầu đặt lại mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setErrorField(null);
    setSuccessMsg('');
    if (!resetToken.trim()) {
      showFieldError('resetToken', 'Vui lòng nhập mã đặt lại mật khẩu.');
      return;
    }
    if (newPassword.length < 6) {
      showFieldError('resetPassword', 'Mật khẩu mới cần có ít nhất 6 ký tự.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.auth.resetPasswordWithToken({ token: resetToken.trim(), new_password: newPassword });
      setSuccessMsg(res.message || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.');
      setResetRequested(false);
      setDevResetToken('');
      setNewPassword('');
      setForgotIdentifier('');
      setTimeout(() => {
        setMode('login');
        setErrorMsg('');
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Mã đặt lại không hợp lệ hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  const strength = getPasswordStrength(password);
  const modalWidth = mode === 'register' ? 'max-w-xl' : 'max-w-md';
  const isParent = role === 'parent';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-md" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className={`relative flex w-full ${modalWidth} max-h-[92vh] flex-col overflow-hidden rounded-3xl border border-white/80 bg-white shadow-2xl`}
        style={{ boxShadow: '0 25px 50px -12px rgba(99, 102, 241, 0.25)' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-3 right-3 z-10 min-h-[48px] min-w-[48px] rounded-full bg-white/90 p-2 text-slate-600 shadow-sm transition-all hover:bg-slate-100 hover:text-slate-800 flex items-center justify-center"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-6 pt-6 pb-4 text-center text-white">
          <div className="pointer-events-none absolute -top-6 -left-6 h-24 w-24 rounded-full bg-white/10 blur-xl" />
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-32 w-32 rounded-full bg-yellow-400/20 blur-xl" />

          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-bold text-yellow-300 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" /> IQ Kids
          </div>

          <h2 id="auth-modal-title" className="font-display text-xl font-black tracking-wide text-white drop-shadow-sm md:text-2xl">
            {mode === 'login'
              ? 'ĐĂNG NHẬP IQ KIDS 🚀'
              : mode === 'register'
              ? `TẠO TÀI KHOẢN ${isParent ? 'PHỤ HUYNH' : ''} ✨`
              : 'KHÔI PHỤC MẬT KHẨU 🔑'}
          </h2>
          <p className="mt-1 text-xs text-blue-100 opacity-90 md:text-sm">
            {mode === 'login'
              ? 'Đăng nhập để lưu tiến độ học tập của bé'
              : mode === 'register'
              ? 'Giai đoạn học miễn phí — phụ huynh là chủ tài khoản gia đình'
              : 'Nhập tên đăng nhập hoặc email để nhận hướng dẫn đặt lại mật khẩu'}
          </p>

          {mode !== 'forgot' && (
            <div className="mx-auto mt-4 flex max-w-xs rounded-2xl border border-white/10 bg-black/20 p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`min-h-[48px] flex-1 rounded-xl py-1.5 text-xs font-bold transition-all ${
                  mode === 'login'
                    ? 'bg-white font-extrabold text-slate-800 shadow-md'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Đăng Nhập
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`min-h-[48px] flex-1 rounded-xl py-1.5 text-xs font-bold transition-all ${
                  mode === 'register'
                    ? 'bg-white font-extrabold text-slate-800 shadow-md'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                Đăng Ký Mới ✨
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-left sm:p-6">
          {errorMsg && !errorField && (
            <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div role="status" className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{successMsg}</span>
            </div>
          )}

          {mode === 'forgot' ? (
            <div className="space-y-4">
              {!resetRequested ? (
                <form onSubmit={handleForgotRequest} noValidate className="w-full min-w-0 space-y-4">
                  <div className="min-w-0">
                    <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> Tên đăng nhập hoặc Email
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="VD: ph_mehoa hoặc mehoa@email.com"
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      className={fieldClass}
                    />
                    {renderFieldError('forgot')}
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-3 text-sm font-extrabold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    ) : (
                      <>
                        <span>GỬI YÊU CẦU ĐẶT LẠI</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full min-h-[48px] text-xs font-bold text-indigo-600 hover:underline"
                  >
                    Quay lại đăng nhập
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} noValidate className="w-full min-w-0 space-y-4">
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-3 text-xs font-semibold text-blue-900">
                    {devResetToken
                      ? `Môi trường thử nghiệm chưa gửi email thật. Mã đặt lại dùng một lần đã được điền sẵn (hết hạn sau ${devExpiresMinutes ?? 15} phút).`
                      : 'Vui lòng kiểm tra email để lấy mã đặt lại mật khẩu, sau đó nhập mã bên dưới.'}
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                      <KeyRound className="h-3.5 w-3.5 text-slate-400" /> Mã đặt lại mật khẩu
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="one-time-code"
                      placeholder="Nhập mã đặt lại"
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className={fieldClass}
                    />
                    {renderFieldError('resetToken')}
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                      <Lock className="h-3.5 w-3.5 text-slate-400" /> Mật khẩu mới
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Ít nhất 6 ký tự"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={fieldClass}
                    />
                    {renderFieldError('resetPassword')}
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-3 text-sm font-extrabold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? (
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    ) : (
                      <span>ĐẶT LẠI MẬT KHẨU</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetRequested(false)}
                    className="w-full min-h-[48px] text-xs font-bold text-indigo-600 hover:underline"
                  >
                    Gửi lại yêu cầu khác
                  </button>
                </form>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                Tài khoản của bé do phụ huynh quản lý không cần email riêng. Phụ huynh hãy đăng nhập bằng tài khoản
                phụ huynh để khôi phục hoặc quản lý hồ sơ bé.
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="w-full min-w-0 space-y-4">
              {mode === 'register' && (
                <>
                  <div className="min-w-0">
                    <div className="mb-1.5 text-xs font-extrabold uppercase text-slate-600">
                      1. Bạn Là Ai? (Chọn Vai Trò)
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {ROLES.map((r) => {
                        const isSelected = role === r.id;
                        const IconComponent = r.icon;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setRole(r.id as 'parent' | 'student' | 'teacher');
                              setErrorMsg('');
                              setErrorField(null);
                              playSynthSound('click');
                            }}
                            className={`relative flex min-w-0 flex-col justify-between rounded-2xl border-2 p-3 text-left transition-all min-h-[88px] ${
                              isSelected
                                ? `${r.activeBorder} shadow-sm ring-2 ring-blue-300 ring-offset-1`
                                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div className="mb-1 flex items-center justify-between gap-1">
                                <span className="text-xs font-extrabold">{r.title}</span>
                                <IconComponent className="h-4 w-4 shrink-0 opacity-80" />
                              </div>
                              <p className="line-clamp-2 text-[10px] opacity-75">{r.desc}</p>
                            </div>
                            <span className="mt-2 inline-block rounded-md bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">
                              {r.badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {role !== 'parent' && (
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center gap-2 text-xs font-extrabold uppercase text-slate-600">
                        <span>2. Chọn Linh Vật Của Bạn</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {AVATARS.map((av) => {
                          const isSelected = avatar === av.id;
                          return (
                            <button
                              key={av.id}
                              type="button"
                              onClick={() => {
                                setAvatar(av.id);
                                playSynthSound('click');
                              }}
                              className={`flex min-w-0 flex-col items-center rounded-2xl border-2 p-2 transition-all min-h-[64px] ${
                                isSelected
                                  ? `${av.bg} scale-105 shadow-md ring-2 ring-purple-400`
                                  : 'border-slate-100 bg-slate-50 opacity-70 hover:bg-slate-100 hover:opacity-100'
                              }`}
                            >
                              <span className="text-2xl">{av.emoji}</span>
                              <span className="mt-1 w-full truncate text-center text-[10px] font-bold text-slate-700">
                                {av.label.split(' ')[0]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isParent && (
                    <div className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3">
                      <div className="text-xs font-extrabold uppercase text-emerald-800">
                        Hồ sơ bé (không bắt buộc)
                      </div>
                      <p className="text-[11px] leading-relaxed text-emerald-900/80">
                        Chỉ dùng biệt danh thân thiện cho bé, không nhập họ tên thật hay thông tin liên hệ của trẻ.
                        Bạn có thể thêm hoặc sửa hồ sơ bé sau trong trang Hồ sơ phụ huynh.
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="min-w-0">
                          <label htmlFor="child-nickname" className="mb-1 block text-xs font-bold text-slate-700">
                            Biệt danh của bé
                          </label>
                          <input
                            id="child-nickname"
                            type="text"
                            maxLength={30}
                            placeholder="VD: Bé Mèo, Sóc Nhỏ..."
                            value={childNickname}
                            onChange={(e) => setChildNickname(e.target.value)}
                            className={fieldClass}
                          />
                        </div>
                        <div className="min-w-0">
                          <label htmlFor="child-grade" className="mb-1 block text-xs font-bold text-slate-700">
                            Lớp của bé
                          </label>
                          <select
                            id="child-grade"
                            value={childGrade}
                            onChange={(e) => setChildGrade(e.target.value)}
                            className={fieldClass}
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                              <option key={g} value={g}>Lớp {g}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {childNickname.trim() && (
                        <div>
                          <div className="mb-1 text-xs font-bold text-slate-700">Linh vật của bé</div>
                          <div className="flex flex-wrap gap-2">
                            {AVATARS.map((av) => (
                              <button
                                key={av.id}
                                type="button"
                                aria-label={av.label}
                                aria-pressed={childAvatar === av.id}
                                onClick={() => setChildAvatar(av.id)}
                                className={`min-h-[48px] min-w-[48px] rounded-xl border-2 text-xl flex items-center justify-center transition-all ${
                                  childAvatar === av.id
                                    ? `${av.bg} ring-2 ring-purple-400`
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                {av.emoji}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <label htmlFor="auth-name" className="mb-1 block text-xs font-bold text-slate-700">
                      {isParent ? 'Tên hiển thị của phụ huynh' : 'Biệt danh / Tên hiển thị'}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      placeholder={isParent ? 'VD: Chị Hoa (mẹ của bé)' : 'VD: Sóc Nhỏ'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={fieldClass}
                    />
                    {renderFieldError('name')}
                  </div>
                </>
              )}

              {mode === 'register' && (
                <>
                  <div className="min-w-0">
                    <label htmlFor="auth-email" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> Email {isParent ? '(bắt buộc)' : '(không bắt buộc)'}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required={isParent}
                      autoComplete="email"
                      placeholder="VD: phuhuynh@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={fieldClass}
                    />
                    {renderFieldError('email')}
                    {isParent && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Dùng để khôi phục tài khoản và liên hệ khi cần thiết. Không dùng email của trẻ.
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="auth-phone" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-slate-400" /> Số điện thoại (không bắt buộc)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="VD: 09xx xxx xxx"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </>
              )}

              <div className="min-w-0">
                <label htmlFor="auth-username" className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                  <User className="h-3.5 w-3.5 text-slate-400" />{' '}
                  {mode === 'login' ? 'Tên đăng nhập hoặc Email' : isParent ? 'Tên đăng nhập (không bắt buộc)' : 'Tên đăng nhập'}
                </label>
                <input
                  id="auth-username"
                  type="text"
                  required={mode === 'login' || !isParent}
                  autoComplete="username"
                  placeholder={mode === 'login' ? 'VD: ph_mehoa hoặc mehoa@email.com' : 'VD: mehoa_2026'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={fieldClass}
                />
                {renderFieldError('username')}
                {mode === 'register' && isParent && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Nếu để trống, hệ thống tự tạo tên đăng nhập từ email của bạn.
                  </p>
                )}
              </div>

              {mode === 'register' && role === 'student' && (
                <div className="flex flex-col gap-2 rounded-2xl border border-blue-100 bg-blue-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <label htmlFor="auth-grade" className="text-xs font-bold text-blue-900">
                    Chọn lớp học tập của bé:
                  </label>
                  <select
                    id="auth-grade"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-base sm:text-xs font-extrabold text-blue-700 shadow-sm outline-none sm:w-auto"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                      <option key={g} value={g}>Lớp {g}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="min-w-0">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="flex items-center gap-1 text-xs font-bold text-slate-700">
                    <Lock className="h-3.5 w-3.5 text-slate-400" /> Mật Khẩu
                  </label>
                  {mode === 'register' && strength.text && (
                    <span className="text-[10px] font-bold text-slate-500">{strength.text}</span>
                  )}
                </div>
                <div className="relative min-w-0">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'register' ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu...'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${fieldClass} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute top-1/2 right-1 -translate-y-1/2 min-h-[48px] min-w-[48px] flex items-center justify-center text-slate-500 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {renderFieldError('password')}

                {mode === 'register' && password && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full transition-all duration-300 ${strength.color}`}
                      style={{ width: strength.width }}
                    />
                  </div>
                )}
              </div>

              {mode === 'register' && (
                <div className="space-y-2.5">
                  <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      required
                      className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600"
                    />
                    <span className="min-w-0 leading-relaxed">
                      Tôi đồng ý với{' '}
                      <a href="/dieu-khoan" target="_blank" rel="noreferrer" className="font-bold text-indigo-600 underline">
                        Điều khoản sử dụng
                      </a>{' '}
                      và{' '}
                      <a href="/quyen-rieng-tu" target="_blank" rel="noreferrer" className="font-bold text-indigo-600 underline">
                        Chính sách quyền riêng tư
                      </a>
                      .
                    </span>
                  </label>
                  {renderFieldError('consent')}
                  {role === 'student' && (
                    <>
                    <label className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={guardianConsentAccepted}
                        onChange={(e) => setGuardianConsentAccepted(e.target.checked)}
                        required
                        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                      />
                      <span className="min-w-0 leading-relaxed">
                        Tôi xác nhận cha/mẹ hoặc người giám hộ hợp pháp của bé đã đọc và đồng ý cho bé sử dụng tài khoản
                        theo Điều khoản sử dụng và Chính sách quyền riêng tư của IQ Kids.
                      </span>
                    </label>
                    {renderFieldError('guardian')}
                    </>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <>
                    <span>{mode === 'login' ? 'ĐĂNG NHẬP NGAY' : 'HOÀN TẤT ĐĂNG KÝ'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="w-full min-h-[48px] text-xs font-bold text-indigo-600 hover:underline"
                >
                  Quên mật khẩu?
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
