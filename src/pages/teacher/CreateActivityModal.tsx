import React, { useState, useEffect } from 'react';
import { X, Sparkles, Copy, Check } from 'lucide-react';
import { Classroom, ClassroomActivity, Game } from '../../types';
import { api } from '../../services/api';
import { playSynthSound } from '../../components/game-engines/soundUtils';

interface CreateActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (activity: ClassroomActivity) => void;
  classrooms: Classroom[];
  games: Game[];
  preselectedClassId?: string;
  preselectedGameId?: string;
}

export const CreateActivityModal: React.FC<CreateActivityModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  classrooms,
  games,
  preselectedClassId,
  preselectedGameId,
}) => {
  const [selectedClassId, setSelectedClassId] = useState(preselectedClassId || classrooms[0]?.id || '');
  const [selectedGameId, setSelectedGameId] = useState(preselectedGameId || games[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [allowGuest, setAllowGuest] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Success state for displaying code & share link
  const [createdActivity, setCreatedActivity] = useState<ClassroomActivity | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (preselectedClassId) setSelectedClassId(preselectedClassId);
    if (preselectedGameId) setSelectedGameId(preselectedGameId);
  }, [preselectedClassId, preselectedGameId]);

  useEffect(() => {
    const game = games.find((g) => g.id === selectedGameId);
    if (game && !title) {
      setTitle(`Bài tập: ${game.title}`);
    }
  }, [selectedGameId, games, title]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !selectedGameId || !title.trim()) {
      setError('Vui lòng chọn lớp, chọn game và nhập tiêu đề bài tập.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const act = await api.teacher.createActivity(selectedClassId, {
        source_type: 'game',
        source_id: selectedGameId,
        title: title.trim(),
        description: description.trim() || undefined,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        allow_guest: allowGuest,
        max_attempts: maxAttempts,
      });

      playSynthSound('victory');
      setCreatedActivity(act);
      onSuccess(act);
    } catch (err: any) {
      playSynthSound('incorrect');
      setError(err.message || 'Lỗi khi giao bài tập cho lớp.');
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = createdActivity
    ? `${window.location.origin}/join/activity/${createdActivity.activity_code}`
    : '';

  const handleCopyLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    if (!createdActivity) return;
    navigator.clipboard.writeText(createdActivity.activity_code);
    setCopiedCode(true);
    playSynthSound('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative overflow-hidden">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {createdActivity ? (
          /* Success Screen with Link & Code */
          <div className="text-center py-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto mb-4 shadow-sm animate-bounce">
              🎉
            </div>
            <h3 className="text-xl font-black text-slate-900">Giao bài tập thành công!</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Bài tập đã được khóa cố định theo phiên bản game hiện tại và sẵn sàng cho học sinh làm.
            </p>

            {/* Activity Code Box */}
            <div className="my-6 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col items-center">
              <span className="text-[10px] uppercase font-extrabold tracking-wider text-indigo-500 mb-1">
                Mã bài tập (Activity Code)
              </span>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-black font-mono tracking-widest text-indigo-900">
                  {createdActivity.activity_code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                  title="Sao chép mã"
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Share URL Box */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-left mb-6">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Đường dẫn tham gia trực tiếp (Học sinh click làm ngay)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-mono select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-black transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Đã chép' : 'Sao chép link'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl transition-all shadow-md shadow-indigo-200 cursor-pointer text-sm"
            >
              Hoàn tất
            </button>
          </div>
        ) : (
          /* Assignment Creation Form (3 Clicks Rule) */
          <div>
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-lg">
                📋
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">Giao bài tập cho học sinh</h3>
                <p className="text-xs text-slate-500">3 bước đơn giản: Chọn lớp → Chọn game → Nhận link</p>
              </div>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-600">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* 1. Chọn Lớp */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Chọn Lớp Học <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  required
                >
                  <option value="" disabled>-- Chọn lớp học --</option>
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.grade ? `(Khối ${c.grade})` : ''} — Mã: {c.class_code}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Chọn Game */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Chọn Game Trí Tuệ <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedGameId}
                  onChange={(e) => {
                    setSelectedGameId(e.target.value);
                    const g = games.find((x) => x.id === e.target.value);
                    if (g) setTitle(`Bài tập: ${g.title}`);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  required
                >
                  <option value="" disabled>-- Chọn trò chơi --</option>
                  {games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.thumbnail || '🎮'} {g.title} ({g.levels?.length || 5} màn)
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Tiêu đề bài tập */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  3. Tiêu đề bài tập <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Ôn tập ghép cặp tuần 3"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Tuỳ chọn mở rộng: Hạn nộp & Khách */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Hạn nộp (tuỳ chọn)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Số lần làm tối đa</label>
                  <select
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value={1}>1 lần duy nhất</option>
                    <option value={3}>3 lần thử</option>
                    <option value={5}>5 lần thử</option>
                    <option value={0}>Không giới hạn</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="allowGuest"
                  checked={allowGuest}
                  onChange={(e) => setAllowGuest(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="allowGuest" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Cho phép học sinh làm bài ngay với tài khoản Khách (1-click)
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold rounded-2xl transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{loading ? 'Đang tạo hoạt động...' : 'Giao bài tập ngay (≤ 1 phút)'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
export default CreateActivityModal;
