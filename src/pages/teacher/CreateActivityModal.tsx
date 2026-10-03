import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Sparkles, Copy, Check, ArrowRight, ArrowLeft, Search,
  Play, BookOpen, Layers, CheckCircle2, AlertCircle, Info, Filter, ExternalLink
} from 'lucide-react';
import { Classroom, ClassroomActivity, Game, Level } from '../../types';
import { api } from '../../services/api';
import { playSynthSound } from '../../components/game-engines/soundUtils';
import QuestionRenderer from '../../components/QuestionRenderer';
import { useAuth } from '../../context/AuthContext';

interface CreateActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (activity: ClassroomActivity) => void;
  classrooms: Classroom[];
  games: Game[];
  preselectedClassId?: string;
  preselectedGameId?: string;
}

// 10 Base Game Engine Vietnamese labels
const ENGINE_LABELS: Record<string, string> = {
  quiz: 'Trắc nghiệm thông minh',
  matching: 'Ghép cặp đôi tương ứng',
  sequence: 'Dãy số & Quy luật logic',
  memory: 'Luyện trí nhớ lật thẻ',
  flashcard: 'Thẻ ghi nhớ siêu tốc',
  language: 'Ngôn ngữ & Ghép từ vựng',
  observation: 'Quan sát & Tìm điểm khác',
  sorting: 'Phân loại & Sắp xếp',
  math: 'Toán học tư duy',
  logic_grid: 'Ma trận suy luận logic',
  logic: 'Ma trận suy luận logic',
};

type Step = 'select_game' | 'preview' | 'settings' | 'review' | 'success';

export const CreateActivityModal: React.FC<CreateActivityModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  classrooms,
  games,
  preselectedClassId,
  preselectedGameId,
}) => {
  const { user } = useAuth();

  // Navigation state
  const [currentStep, setCurrentStep] = useState<Step>('select_game');

  // Form selection state
  const [selectedClassId, setSelectedClassId] = useState(preselectedClassId || classrooms[0]?.id || '');
  const [selectedGameId, setSelectedGameId] = useState(preselectedGameId || games[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [allowGuest, setAllowGuest] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter & Search states
  const [gameTab, setGameTab] = useState<'all' | 'mine'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Preview full game state
  const [fullGameData, setFullGameData] = useState<Game | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewLevelIndex, setPreviewLevelIndex] = useState(0);

  // Success state for displaying code & share link
  const [createdActivity, setCreatedActivity] = useState<ClassroomActivity | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Preselected props synchronization
  useEffect(() => {
    if (preselectedClassId) setSelectedClassId(preselectedClassId);
    if (preselectedGameId) setSelectedGameId(preselectedGameId);
  }, [preselectedClassId, preselectedGameId]);

  // Reset or initialize title based on selected game
  useEffect(() => {
    const game = games.find((g) => g.id === selectedGameId);
    if (game) {
      setTitle((prev) => (prev.startsWith('Bài tập: ') || !prev ? `Bài tập: ${game.title}` : prev));
    }
  }, [selectedGameId, games]);

  // Load detailed game data when entering preview or when selectedGameId changes
  useEffect(() => {
    if (!selectedGameId) return;
    let isCancelled = false;
    setLoadingPreview(true);
    api.games
      .getGameById(selectedGameId)
      .then((data) => {
        if (!isCancelled) {
          setFullGameData(data);
          setPreviewLevelIndex(0);
        }
      })
      .catch((err) => {
        console.error('Không thể nạp chi tiết game để xem trước:', err);
      })
      .finally(() => {
        if (!isCancelled) setLoadingPreview(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedGameId]);

  // Available games filtering (Filter out Scratch / Coding engines to adhere strictly to 10 Base Engines)
  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      // Bắt buộc loại trừ scratch và coding khỏi các bài tập dạng 10 base engine
      if (g.category === 'scratch' || g.template_code === 'scratch' || g.template_code === 'coding') {
        return false;
      }
      if (gameTab === 'mine' && user) {
        if (g.creator_id !== user.id) return false;
      }
      if (categoryFilter !== 'all' && g.category !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = g.title.toLowerCase().includes(q);
        const matchesDesc = (g.description || '').toLowerCase().includes(q);
        const engineLabel = (ENGINE_LABELS[g.template_code] || '').toLowerCase();
        if (!matchesTitle && !matchesDesc && !engineLabel.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [games, gameTab, categoryFilter, searchQuery, user]);

  const selectedGame = useMemo(() => {
    return games.find((g) => g.id === selectedGameId) || fullGameData || null;
  }, [games, selectedGameId, fullGameData]);

  const selectedClass = useMemo(() => {
    return classrooms.find((c) => c.id === selectedClassId) || null;
  }, [classrooms, selectedClassId]);

  if (!isOpen) return null;

  // Final submission to create activity
  const handleFinalSubmit = async () => {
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
      setCurrentStep('success');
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

  const copyToClipboard = (text: string, isCode: boolean) => {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        if (isCode) {
          setCopiedCode(true);
          setTimeout(() => setCopiedCode(false), 2000);
        } else {
          setCopiedLink(true);
          setTimeout(() => setCopiedLink(false), 2000);
        }
        playSynthSound('click');
      }).catch(() => {
        fallbackCopyTextToClipboard(text, isCode);
      });
    } else {
      fallbackCopyTextToClipboard(text, isCode);
    }
  };

  const fallbackCopyTextToClipboard = (text: string, isCode: boolean) => {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      if (isCode) {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
      playSynthSound('click');
    } catch (err) {
      console.error('Không thể sao chép văn bản:', err);
    }
    document.body.removeChild(textArea);
  };

  // Preview level question formulation
  const previewLevels: Level[] = fullGameData?.levels || selectedGame?.levels || [];
  const currentPreviewLevel = previewLevels[previewLevelIndex] || previewLevels[0];
  const previewQuestion = currentPreviewLevel?.questions?.[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl border border-slate-100 relative flex flex-col max-h-[92vh] overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-lg font-bold">
              ✨
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                Giao Bài Tập Cho Lớp (Golden Path)
              </h3>
              <p className="text-[11px] text-slate-500">
                Thao tác nhanh gọn ≤ 1 phút • Khóa bản chụp phiên bản tự động
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
            title="Đóng cửa sổ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper Progress Bar (Only visible when not on success screen) */}
        {currentStep !== 'success' && (
          <div className="py-3 border-b border-slate-100 shrink-0">
            <div className="flex items-center justify-between max-w-md mx-auto relative px-2">
              <div
                className={`flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  currentStep === 'select_game' ? 'text-indigo-600 font-black' : 'text-slate-400'
                }`}
                onClick={() => setCurrentStep('select_game')}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    currentStep === 'select_game'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  1
                </div>
                <span className="text-[10px]">Chọn Game</span>
              </div>

              <div className="h-0.5 w-10 sm:w-16 bg-slate-200" />

              <div
                className={`flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  currentStep === 'preview' ? 'text-indigo-600 font-black' : 'text-slate-400'
                }`}
                onClick={() => selectedGameId && setCurrentStep('preview')}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    currentStep === 'preview'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  2
                </div>
                <span className="text-[10px]">Xem Trước</span>
              </div>

              <div className="h-0.5 w-10 sm:w-16 bg-slate-200" />

              <div
                className={`flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  currentStep === 'settings' ? 'text-indigo-600 font-black' : 'text-slate-400'
                }`}
                onClick={() => selectedGameId && setCurrentStep('settings')}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    currentStep === 'settings'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  3
                </div>
                <span className="text-[10px]">Thiết Lập</span>
              </div>

              <div className="h-0.5 w-10 sm:w-16 bg-slate-200" />

              <div
                className={`flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  currentStep === 'review' ? 'text-indigo-600 font-black' : 'text-slate-400'
                }`}
                onClick={() => selectedGameId && selectedClassId && setCurrentStep('review')}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    currentStep === 'review'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  4
                </div>
                <span className="text-[10px]">Xác Nhận</span>
              </div>
            </div>
          </div>
        )}

        {/* Global Error Banner */}
        {error && (
          <div className="mt-3 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Main Step Content Container */}
        <div className="flex-1 overflow-y-auto py-4 pr-1 text-left">
          {/* ==================== STEP 1: SELECT GAME ==================== */}
          {currentStep === 'select_game' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl w-fit">
                  <button
                    type="button"
                    onClick={() => setGameTab('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      gameTab === 'all'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tất Cả Game ({games.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameTab('mine')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      gameTab === 'mine'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Game Của Tôi
                  </button>
                </div>

                {/* Search Bar */}
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên game..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              {/* Games Grid List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[360px] overflow-y-auto pr-1">
                {filteredGames.length === 0 ? (
                  <div className="col-span-full py-12 text-center text-slate-400 text-xs">
                    Không tìm thấy trò chơi nào phù hợp với bộ lọc.
                  </div>
                ) : (
                  filteredGames.map((g) => {
                    const isSelected = g.id === selectedGameId;
                    const engineLabel = ENGINE_LABELS[g.template_code] || g.template_code;
                    const levelCount = g.levels?.length || 5;

                    return (
                      <div
                        key={g.id}
                        onClick={() => {
                          setSelectedGameId(g.id);
                          playSynthSound('click');
                        }}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 relative ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20 shadow-xs'
                            : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center text-2xl shrink-0 shadow-xs">
                          {g.thumbnail || '🎮'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <h4 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                              {g.title}
                            </h4>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {g.description || 'Trò chơi rèn luyện trí thông minh cho học sinh'}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-extrabold text-[10px]">
                              {levelCount} màn chơi
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px] truncate max-w-[140px]">
                              {engineLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ==================== STEP 2: PREVIEW GAME ==================== */}
          {currentStep === 'preview' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{selectedGame?.thumbnail || '🎮'}</span>
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-slate-900">
                      {selectedGame?.title}
                    </h4>
                    <span className="text-[10px] text-slate-500">
                      Động cơ: {ENGINE_LABELS[selectedGame?.template_code || ''] || selectedGame?.template_code} • {previewLevels.length} màn chơi
                    </span>
                  </div>
                </div>

                {/* Level Stepper Buttons */}
                {previewLevels.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-600 mr-1">
                      Màn {previewLevelIndex + 1}/{previewLevels.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewLevelIndex((i) => Math.max(0, i - 1))}
                      disabled={previewLevelIndex === 0}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewLevelIndex((i) => Math.min(previewLevels.length - 1, i + 1))}
                      disabled={previewLevelIndex >= previewLevels.length - 1}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* In-Modal Real Engine Interactive Preview */}
              <div className="border border-slate-200 rounded-3xl p-3 sm:p-5 bg-white shadow-xs min-h-[300px] flex flex-col justify-center">
                {loadingPreview ? (
                  <div className="py-16 text-center">
                    <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <p className="text-xs text-slate-500 font-bold">Đang nạp màn chơi xem trước...</p>
                  </div>
                ) : previewQuestion ? (
                  <div className="scale-95 sm:scale-100 origin-top">
                    <QuestionRenderer
                      key={`preview-${selectedGameId}-${previewLevelIndex}`}
                      question={{
                        ...previewQuestion,
                        points: previewQuestion.points ?? 25,
                      }}
                      levelNum={previewLevelIndex + 1}
                      xpReward={0}
                      coinReward={0}
                      showLocalRewardScreen={true}
                      onSuccess={() => {
                        playSynthSound('victory');
                      }}
                      onBack={() => {
                        // Reset preview or no-op in modal
                      }}
                    />
                  </div>
                ) : (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    Game này chưa có câu hỏi mẫu để xem trước. Thầy cô vẫn có thể giao bài bình thường.
                  </div>
                )}
              </div>

              <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Chế độ Xem Trước giúp thầy cô kiểm tra tương tác thực tế của học sinh. Toàn bộ các màn chơi sẽ được khóa phiên bản bất biến khi bài tập được tạo.
                </span>
              </div>
            </div>
          )}

          {/* ==================== STEP 3: SETTINGS ==================== */}
          {currentStep === 'settings' && (
            <div className="space-y-4">
              {/* Chọn Lớp Học */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Giao Vào Lớp Học <span className="text-rose-500">*</span>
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
                      {c.name} {c.grade ? `(Khối ${c.grade})` : ''} — Mã lớp: {c.class_code} ({c.member_count || 0} học sinh)
                    </option>
                  ))}
                </select>
              </div>

              {/* Tiêu Đề Bài Tập */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Tiêu Đề Bài Tập <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Ôn tập quy luật toán tuần 3"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Ghi Chú / Lời Dặn Của Giáo Viên */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  3. Lời Dặn Dò / Ghi Chú (Tùy chọn)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Nhập hướng dẫn làm bài cho các em (ví dụ: Các con chú ý đọc kỹ câu hỏi trước khi chọn)..."
                  rows={2}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              {/* Hạn Nộp & Lượt Làm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Hạn Nộp Bài (Tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Số Lần Làm Tối Đa
                  </label>
                  <select
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value={1}>1 lần duy nhất (Kiểm tra)</option>
                    <option value={3}>3 lần thử (Luyện tập)</option>
                    <option value={5}>5 lần thử</option>
                    <option value={0}>Không giới hạn</option>
                  </select>
                </div>
              </div>

              {/* Cho Phép Học Sinh Khách */}
              <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-2xl flex items-center gap-3">
                <input
                  type="checkbox"
                  id="allowGuest"
                  checked={allowGuest}
                  onChange={(e) => setAllowGuest(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="allowGuest" className="text-xs font-bold text-slate-800 cursor-pointer">
                  Cho phép học sinh làm bài ngay với tài khoản Khách (1-click onboarding)
                  <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                    Học sinh không cần đăng ký tài khoản trước, chỉ cần nhập tên là có thể làm bài và lưu điểm số.
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* ==================== STEP 4: REVIEW & CONFIRM ==================== */}
          {currentStep === 'review' && (
            <div className="space-y-4">
              <div className="p-4 rounded-3xl bg-indigo-50/80 border border-indigo-100 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-indigo-700">
                  Thông Tin Bài Tập Chuẩn Bị Giao
                </h4>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Lớp nhận bài:</span>
                    <span className="font-extrabold text-slate-800">{selectedClass?.name || 'Chưa chọn'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Trò chơi:</span>
                    <span className="font-extrabold text-slate-800">{selectedGame?.title || 'Chưa chọn'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Tiêu đề:</span>
                    <span className="font-extrabold text-slate-800">{title}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Số lượng màn:</span>
                    <span className="font-extrabold text-slate-800">{previewLevels.length || 5} màn chơi</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Lượt làm tối đa:</span>
                    <span className="font-extrabold text-slate-800">
                      {maxAttempts === 0 ? 'Không giới hạn' : `${maxAttempts} lần`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Tài khoản khách:</span>
                    <span className="font-extrabold text-emerald-700">
                      {allowGuest ? 'Được phép (1-Click)' : 'Yêu cầu tài khoản chính thức'}
                    </span>
                  </div>
                  {dueDate && (
                    <div className="col-span-2">
                      <span className="text-[10px] text-slate-400 block uppercase font-bold">Hạn nộp bài:</span>
                      <span className="font-extrabold text-rose-600">{new Date(dueDate).toLocaleDateString('vi-VN')}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Bản chụp nội dung (GameVersion snapshot) sẽ được tạo bất biến ngay sau khi bấm Xác nhận.
                </span>
              </div>
            </div>
          )}

          {/* ==================== STEP 5: SUCCESS & SHARE ==================== */}
          {currentStep === 'success' && createdActivity && (
            <div className="text-center py-2 space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto shadow-sm animate-bounce">
                🎉
              </div>
              <h3 className="text-xl font-black text-slate-900">Giao bài tập thành công!</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Bài tập đã được khóa cố định theo bản chụp và sẵn sàng để gửi cho các em học sinh.
              </p>

              {/* Activity Code Box */}
              <div className="p-4 rounded-3xl bg-indigo-50/70 border border-indigo-100 flex flex-col items-center max-w-sm mx-auto">
                <span className="text-[10px] uppercase font-extrabold tracking-wider text-indigo-500 mb-1">
                  Mã bài tập (Activity Code)
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-3xl font-black font-mono tracking-widest text-indigo-900 select-all">
                    {createdActivity.activity_code}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdActivity.activity_code, true)}
                    className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                    title="Sao chép mã bài tập"
                  >
                    {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Direct Share Link Box */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-left max-w-md mx-auto">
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
                    onClick={() => copyToClipboard(shareUrl, false)}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-black transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Đã chép' : 'Sao chép link'}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2 max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl transition-all shadow-md shadow-indigo-200 cursor-pointer text-xs"
                >
                  Xong & Quay lại lớp
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Navigation Buttons */}
        {currentStep !== 'success' && (
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
            {currentStep === 'select_game' ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (currentStep === 'preview') setCurrentStep('select_game');
                  if (currentStep === 'settings') setCurrentStep('preview');
                  if (currentStep === 'review') setCurrentStep('settings');
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại</span>
              </button>
            )}

            {currentStep === 'select_game' && (
              <button
                type="button"
                disabled={!selectedGameId}
                onClick={() => setCurrentStep('preview')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Xem trước game</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {currentStep === 'preview' && (
              <button
                type="button"
                onClick={() => setCurrentStep('settings')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>Tiếp tục: Thiết lập bài</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {currentStep === 'settings' && (
              <button
                type="button"
                disabled={!selectedClassId || !title.trim()}
                onClick={() => setCurrentStep('review')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Xem lại & Xác nhận</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {currentStep === 'review' && (
              <button
                type="button"
                disabled={loading}
                onClick={handleFinalSubmit}
                className="px-6 py-2.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{loading ? 'Đang giao bài...' : 'Giao bài tập ngay (≤ 1 phút)'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateActivityModal;
