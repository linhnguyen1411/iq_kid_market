import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText, Plus, Pencil, Trash2, Send, RefreshCw, Search, Shuffle,
  Database, Check, X, Users, ChevronDown, ChevronUp, Copy, AlertCircle,
  Lock, Clock, Eye,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  Exam, ExamDetail, ExamBankItem, ExamQuestionInput, ExamSlotDraft,
  ExamClassroom, ExamAssignment, ExamAssignOut,
} from '../../types';
import { ExamActivityResultsPanel } from './ExamActivityResultsPanel';

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];
const REQUIRED_QUESTIONS = 30;

const SUBJECT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Không chọn môn' },
  { value: 'toan', label: 'Toán' },
  { value: 'tieng_viet', label: 'Tiếng Việt' },
  { value: 'tieng_anh', label: 'Tiếng Anh' },
  { value: 'iq', label: 'Tư duy IQ' },
  { value: 'khoa_hoc', label: 'Khoa học' },
];

const subjectLabel = (value?: string | null) =>
  SUBJECT_OPTIONS.find((s) => s.value === value)?.label || (value ? value : 'Chưa chọn môn');

let slotSeq = 0;
const nextSlotKey = () => `slot_${Date.now()}_${++slotSeq}`;

const isSlotComplete = (s: ExamSlotDraft): boolean => {
  if (s.kind === 'bank') return true;
  return (
    Boolean(s.prompt.trim()) &&
    s.options.length >= 2 &&
    s.options.every((o) => o.trim().length > 0) &&
    s.answerIndex !== null &&
    s.answerIndex >= 0 &&
    s.answerIndex < s.options.length
  );
};

interface ExamManagerProps {
  role: 'teacher' | 'admin';
}

export const ExamManager: React.FC<ExamManagerProps> = ({ role }) => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // ===== Editor modal state =====
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formGrade, setFormGrade] = useState<number | ''>('');
  const [saveToBank, setSaveToBank] = useState(false);
  const [slots, setSlots] = useState<ExamSlotDraft[]>([]);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [questionsLocked, setQuestionsLocked] = useState(false);

  // ===== Bank picker modal state =====
  const [bankOpen, setBankOpen] = useState(false);
  const [bankItems, setBankItems] = useState<ExamBankItem[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankSearch, setBankSearch] = useState('');
  const [bankSelected, setBankSelected] = useState<Record<string, boolean>>({});

  // ===== Random pick modal state =====
  const [randomOpen, setRandomOpen] = useState(false);
  const [randomCount, setRandomCount] = useState<number>(1);
  const [randomGrade, setRandomGrade] = useState<number | ''>('');
  const [randomSubject, setRandomSubject] = useState('');
  const [randomLoading, setRandomLoading] = useState(false);
  const [randomError, setRandomError] = useState<string | null>(null);

  // ===== Assign modal state =====
  const [assignExam, setAssignExam] = useState<Exam | null>(null);
  const [classrooms, setClassrooms] = useState<ExamClassroom[]>([]);
  const [classroomsLoading, setClassroomsLoading] = useState(false);
  const [classroomFilter, setClassroomFilter] = useState('');
  const [assignClassId, setAssignClassId] = useState('');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignAllowGuest, setAssignAllowGuest] = useState(true);
  const [assignMaxAttempts, setAssignMaxAttempts] = useState<number | ''>(0);
  const [assignEndAt, setAssignEndAt] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignResult, setAssignResult] = useState<ExamAssignOut | null>(null);
  const [copiedAssign, setCopiedAssign] = useState(false);

  // ===== Assignments / Results state =====
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);
  const [assignmentsMap, setAssignmentsMap] = useState<Record<string, ExamAssignment[]>>({});
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [resultsActivityId, setResultsActivityId] = useState<string | null>(null);

  const loadExams = useCallback(async () => {
    try {
      setLoading(true);
      const list = await api.exams.list();
      setExams(list || []);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Không thể tải danh sách đề ôn thi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 6000);
    return () => clearTimeout(t);
  }, [msg]);

  const resetEditor = () => {
    setEditingId(null);
    setFormTitle('');
    setFormDesc('');
    setFormSubject('');
    setFormGrade('');
    setSaveToBank(false);
    setSlots([]);
    setSelectedSlotKey(null);
    setEditorError(null);
    setQuestionsLocked(false);
  };

  const openCreateEditor = () => {
    resetEditor();
    setEditorOpen(true);
  };

  const openEditEditor = async (exam: Exam) => {
    resetEditor();
    setEditingId(exam.id);
    setFormTitle(exam.title);
    setFormDesc(exam.description || '');
    setFormSubject(exam.subject || '');
    setFormGrade(exam.grade ?? '');
    setEditorOpen(true);
    setLoadingEdit(true);
    try {
      const detail: ExamDetail = await api.exams.get(exam.id);
      setFormTitle(detail.title);
      setFormDesc(detail.description || '');
      setFormSubject(detail.subject || '');
      setFormGrade(detail.grade ?? '');
      const mapped: ExamSlotDraft[] = detail.questions.map((q) =>
        q.source === 'bank' && q.bank_question_id
          ? {
              key: nextSlotKey(),
              kind: 'bank',
              bankId: q.bank_question_id,
              prompt: q.prompt,
              options: q.options,
              answerIndex: q.answer_index,
              explanation: q.explanation || '',
            }
          : {
              key: nextSlotKey(),
              kind: 'manual',
              prompt: q.prompt,
              options: q.options.length >= 2 ? q.options : [...q.options, ''],
              answerIndex: q.answer_index,
              explanation: q.explanation || '',
            },
      );
      setSlots(mapped);
      setSelectedSlotKey(mapped[0]?.key ?? null);
    } catch (err: any) {
      setEditorError(err.message || 'Không thể tải chi tiết đề ôn thi.');
    } finally {
      setLoadingEdit(false);
    }
  };

  // ===== Slot operations =====
  const addManualSlot = () => {
    if (slots.length >= REQUIRED_QUESTIONS) {
      setEditorError('Đề ôn thi chỉ gồm đúng 30 câu hỏi.');
      return;
    }
    const slot: ExamSlotDraft = {
      key: nextSlotKey(),
      kind: 'manual',
      prompt: '',
      options: ['', '', '', ''],
      answerIndex: null,
      explanation: '',
    };
    setSlots((prev) => [...prev, slot]);
    setSelectedSlotKey(slot.key);
    setEditorError(null);
  };

  const removeSlot = (key: string) => {
    setSlots((prev) => {
      const idx = prev.findIndex((s) => s.key === key);
      const next = prev.filter((s) => s.key !== key);
      if (selectedSlotKey === key) {
        const fallback = next[Math.min(idx, next.length - 1)];
        setSelectedSlotKey(fallback?.key ?? null);
      }
      return next;
    });
  };

  const updateManualSlot = (key: string, patch: Partial<Extract<ExamSlotDraft, { kind: 'manual' }>>) => {
    setSlots((prev) =>
      prev.map((s) => (s.key === key && s.kind === 'manual' ? { ...s, ...patch } : s)),
    );
  };

  const existingBankIds = useMemo(
    () => new Set(slots.filter((s) => s.kind === 'bank').map((s) => (s as Extract<ExamSlotDraft, { kind: 'bank' }>).bankId)),
    [slots],
  );

  const remainingSlots = REQUIRED_QUESTIONS - slots.length;

  // ===== Bank picker =====
  const openBankPicker = async () => {
    if (remainingSlots <= 0) {
      setEditorError('Đề đã đủ 30 câu hỏi.');
      return;
    }
    setBankOpen(true);
    setBankSelected({});
    setBankSearch('');
    setBankError(null);
    setBankLoading(true);
    try {
      const res = await api.exams.bank({ limit: 500 });
      setBankItems(res.items || []);
    } catch (err: any) {
      setBankError(err.message || 'Không thể tải ngân hàng câu hỏi.');
    } finally {
      setBankLoading(false);
    }
  };

  const bankCandidates = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bankItems.filter((item) => {
      if (existingBankIds.has(item.id)) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        (item.topic || '').toLowerCase().includes(q) ||
        (item.subject || '').toLowerCase().includes(q)
      );
    });
  }, [bankItems, bankSearch, existingBankIds]);

  const selectedBankCount = Object.values(bankSelected).filter(Boolean).length;

  const toggleBankPick = (id: string) => {
    setBankSelected((prev) => {
      const isOn = !!prev[id];
      if (!isOn && selectedBankCount >= remainingSlots) return prev;
      return { ...prev, [id]: !isOn };
    });
  };

  const confirmBankPick = () => {
    const chosen = bankCandidates.filter((item) => bankSelected[item.id]);
    if (chosen.length === 0) {
      setBankError('Hãy chọn ít nhất 1 câu hỏi từ ngân hàng.');
      return;
    }
    if (chosen.length > remainingSlots) {
      setBankError(`Đề chỉ còn ${remainingSlots} vị trí trống.`);
      return;
    }
    const additions: ExamSlotDraft[] = chosen.map((item) => ({
      key: nextSlotKey(),
      kind: 'bank',
      bankId: item.id,
      prompt: item.prompt,
      options: item.options,
      answerIndex: item.answer_index,
      explanation: item.explanation || '',
    }));
    setSlots((prev) => [...prev, ...additions]);
    setBankOpen(false);
    setEditorError(null);
    setMsg({ type: 'ok', text: `Đã thêm ${additions.length} câu hỏi từ ngân hàng vào đề.` });
  };

  // ===== Random bank pick =====
  const openRandomPicker = () => {
    if (remainingSlots <= 0) {
      setEditorError('Đề đã đủ 30 câu hỏi.');
      return;
    }
    setRandomCount(remainingSlots);
    setRandomError(null);
    setRandomOpen(true);
  };

  const runRandomPick = async () => {
    const count = Math.max(1, Math.min(remainingSlots, Number(randomCount) || 1));
    setRandomLoading(true);
    setRandomError(null);
    try {
      const res = await api.exams.randomBank({
        count,
        grade: randomGrade === '' ? undefined : Number(randomGrade),
        subject: randomSubject || undefined,
        exclude_ids: Array.from(existingBankIds),
      });
      const items = res.items || [];
      if (items.length === 0) {
        setRandomError('Ngân hàng câu hỏi chưa có câu trắc nghiệm phù hợp với bộ lọc này.');
        return;
      }
      const additions: ExamSlotDraft[] = items.map((item) => ({
        key: nextSlotKey(),
        kind: 'bank',
        bankId: item.id,
        prompt: item.prompt,
        options: item.options,
        answerIndex: item.answer_index,
        explanation: item.explanation || '',
      }));
      setSlots((prev) => [...prev, ...additions]);
      setRandomOpen(false);
      setMsg({
        type: 'ok',
        text:
          items.length < count
            ? `Ngân hàng chỉ có ${items.length} câu phù hợp — đã thêm ${items.length} câu.`
            : `Đã bốc ngẫu nhiên ${items.length} câu từ ngân hàng vào đề.`,
      });
    } catch (err: any) {
      setRandomError(err.message || 'Lỗi khi bốc câu hỏi ngẫu nhiên.');
    } finally {
      setRandomLoading(false);
    }
  };

  // ===== Save exam =====
  const handleSaveExam = async () => {
    setEditorError(null);
    const title = formTitle.trim();
    if (!title) {
      setEditorError('Vui lòng nhập tiêu đề đề ôn thi.');
      return;
    }

    const metaPayload = {
      title,
      description: formDesc.trim() || null,
      subject: formSubject || null,
      grade: formGrade === '' ? null : Number(formGrade),
    };

    setSaving(true);
    try {
      if (editingId) {
        if (questionsLocked) {
          const updated = await api.exams.update(editingId, metaPayload);
          setMsg({ type: 'ok', text: `Đã cập nhật thông tin đề "${updated.title}".` });
        } else {
          if (slots.length !== REQUIRED_QUESTIONS) {
            setEditorError(`Đề ôn thi phải có đúng 30 câu hỏi (hiện có ${slots.length} câu).`);
            setSaving(false);
            return;
          }
          const incompleteIdx = slots.findIndex((s) => !isSlotComplete(s));
          if (incompleteIdx >= 0) {
            setSelectedSlotKey(slots[incompleteIdx].key);
            setEditorError(`Câu ${incompleteIdx + 1} chưa đầy đủ nội dung hoặc chưa chọn đáp án đúng.`);
            setSaving(false);
            return;
          }
          const questions = buildQuestionsPayload();
          try {
            const updated = await api.exams.update(editingId, { ...metaPayload, questions, save_to_bank: saveToBank });
            setMsg({ type: 'ok', text: `Đã cập nhật đề "${updated.title}".` });
          } catch (err: any) {
            const text = String(err?.message || '');
            if (text.includes('không thể thay đổi câu hỏi')) {
              setQuestionsLocked(true);
              setEditorError(
                'Đề đã có học sinh làm bài nên không thể thay đổi câu hỏi. Bấm "Lưu đề" lần nữa để chỉ cập nhật tiêu đề / mô tả.',
              );
              setSaving(false);
              return;
            }
            throw err;
          }
        }
      } else {
        if (slots.length !== REQUIRED_QUESTIONS) {
          setEditorError(`Đề ôn thi phải có đúng 30 câu hỏi (hiện có ${slots.length} câu).`);
          setSaving(false);
          return;
        }
        const incompleteIdx = slots.findIndex((s) => !isSlotComplete(s));
        if (incompleteIdx >= 0) {
          setSelectedSlotKey(slots[incompleteIdx].key);
          setEditorError(`Câu ${incompleteIdx + 1} chưa đầy đủ nội dung hoặc chưa chọn đáp án đúng.`);
          setSaving(false);
          return;
        }
        const questions = buildQuestionsPayload();
        const created = await api.exams.create({ ...metaPayload, questions, save_to_bank: saveToBank });
        setMsg({ type: 'ok', text: `Đã tạo đề ôn thi "${created.title}" gồm 30 câu, 25 phút.` });
      }
      setEditorOpen(false);
      resetEditor();
      await loadExams();
    } catch (err: any) {
      setEditorError(err.message || 'Không thể lưu đề ôn thi.');
    } finally {
      setSaving(false);
    }
  };

  const buildQuestionsPayload = (): ExamQuestionInput[] =>
    slots.map((s) => {
      if (s.kind === 'bank') return { bank_question_id: s.bankId };
      return {
        prompt: s.prompt.trim(),
        options: s.options.map((o) => o.trim()),
        answer_index: s.answerIndex as number,
        explanation: s.explanation.trim() || null,
        points: 1,
      };
    });

  // ===== Delete =====
  const handleDeleteExam = async (exam: Exam) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa đề "${exam.title}"?\nĐề đã giao cho lớp sẽ được lưu trữ (không xóa cứng) để giữ kết quả học sinh.`,
      )
    ) {
      return;
    }
    try {
      const res = await api.exams.remove(exam.id);
      setMsg({
        type: 'ok',
        text: res.status === 'archived' ? res.message : `Đã xóa đề "${exam.title}".`,
      });
      await loadExams();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Không thể xóa đề ôn thi.' });
    }
  };

  // ===== Assign =====
  const openAssignModal = async (exam: Exam) => {
    setAssignExam(exam);
    setAssignTitle(exam.title);
    setAssignAllowGuest(true);
    setAssignMaxAttempts(0);
    setAssignEndAt('');
    setAssignClassId('');
    setClassroomFilter('');
    setAssignError(null);
    setAssignResult(null);
    setCopiedAssign(false);
    setClassroomsLoading(true);
    try {
      const rooms = await api.exams.classrooms();
      setClassrooms(rooms || []);
    } catch (err: any) {
      setAssignError(err.message || 'Không thể tải danh sách lớp học.');
    } finally {
      setClassroomsLoading(false);
    }
  };

  const filteredClassrooms = useMemo(() => {
    const q = classroomFilter.trim().toLowerCase();
    if (!q) return classrooms;
    return classrooms.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.class_code.toLowerCase().includes(q) ||
        (c.teacher_name || '').toLowerCase().includes(q),
    );
  }, [classrooms, classroomFilter]);

  const handleAssign = async () => {
    if (!assignExam) return;
    setAssignError(null);
    if (!assignClassId) {
      setAssignError('Vui lòng chọn lớp học để giao đề.');
      return;
    }
    if (!assignTitle.trim()) {
      setAssignError('Tiêu đề hoạt động không được để trống.');
      return;
    }
    setAssigning(true);
    try {
      const res = await api.exams.assign(assignExam.id, {
        classroom_id: assignClassId,
        title: assignTitle.trim(),
        allow_guest: assignAllowGuest,
        max_attempts: Number(assignMaxAttempts) || 0,
        end_at: assignEndAt ? new Date(assignEndAt).toISOString() : null,
      });
      setAssignResult(res);
      setMsg({
        type: 'ok',
        text: `Đã giao đề "${res.title}" cho lớp ${res.classroom_name} — mã hoạt động ${res.activity_code}.`,
      });
      setAssignmentsMap((prev) => {
        const copy = { ...prev };
        delete copy[assignExam.id];
        return copy;
      });
      await loadExams();
    } catch (err: any) {
      setAssignError(err.message || 'Không thể giao đề cho lớp.');
    } finally {
      setAssigning(false);
    }
  };

  const toggleAssignments = async (examId: string) => {
    if (expandedExamId === examId) {
      setExpandedExamId(null);
      return;
    }
    setExpandedExamId(examId);
    if (!assignmentsMap[examId]) {
      setAssignmentsLoading(true);
      try {
        const list = await api.exams.assignments(examId);
        setAssignmentsMap((prev) => ({ ...prev, [examId]: list || [] }));
      } catch (err: any) {
        setMsg({ type: 'err', text: err.message || 'Không thể tải danh sách lớp đã giao.' });
      } finally {
        setAssignmentsLoading(false);
      }
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAssign(true);
      setTimeout(() => setCopiedAssign(false), 2000);
    } catch {
      // bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  // ===== Render helpers =====
  const selectedSlot = slots.find((s) => s.key === selectedSlotKey) || null;
  const completedSlots = slots.filter(isSlotComplete).length;

  return (
    <div className="flex flex-col gap-5 text-left">
      {msg && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-900 p-5 sm:p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-[11px] font-extrabold uppercase tracking-wider mb-2">
            <FileText className="w-3.5 h-3.5" />
            <span>Ôn thi trắc nghiệm</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black">Quản lý đề ôn thi</h2>
          <p className="text-xs sm:text-sm text-indigo-100 mt-1 max-w-2xl">
            Mỗi đề gồm đúng <b>30 câu trắc nghiệm</b>, thời gian làm bài <b>25 phút</b>, học sinh làm xong nhận tổng kết và
            điểm thang 10. {role === 'admin' ? 'Admin lấy câu hỏi từ ngân hàng toàn hệ thống.' : 'Giáo viên lấy câu hỏi từ ngân hàng cá nhân.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadExams()}
            disabled={loading}
            className="min-h-[44px] min-w-[44px] px-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/20 flex items-center justify-center cursor-pointer disabled:opacity-50"
            title="Làm mới danh sách đề"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreateEditor}
            className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer shadow-md"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đề ôn thi</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Exam list */}
      {loading ? (
        <div className="py-16 text-center">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-bold text-slate-500">Đang tải danh sách đề ôn thi...</p>
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-3">
            📝
          </div>
          <h3 className="text-base font-black text-slate-900">Chưa có đề ôn thi nào</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Tạo đề đầu tiên gồm 30 câu hỏi (tự soạn hoặc lấy ngẫu nhiên từ ngân hàng câu hỏi).
          </p>
          <button
            type="button"
            onClick={openCreateEditor}
            className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đề ôn thi đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {exams.map((exam) => {
            const isExpanded = expandedExamId === exam.id;
            const assignmentList = assignmentsMap[exam.id] || [];
            return (
              <div key={exam.id} className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <h3 className="text-sm sm:text-base font-black text-slate-900">{exam.title}</h3>
                      {exam.status === 'archived' && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                          Lưu trữ
                        </span>
                      )}
                      {exam.assigned_count > 0 && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Đã giao {exam.assigned_count} lớp
                        </span>
                      )}
                    </div>
                    {exam.description && (
                      <p className="text-xs text-slate-500 line-clamp-2 mb-1.5">{exam.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>📚 {subjectLabel(exam.subject)}</span>
                      {exam.grade && <span>🎓 Khối {exam.grade}</span>}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {exam.duration_minutes} phút
                      </span>
                      <span>❓ {exam.question_count} câu</span>
                      {role === 'admin' && exam.creator_name && <span>👤 {exam.creator_name}</span>}
                      <span>
                        Tạo: {exam.created_at ? new Date(exam.created_at).toLocaleDateString('vi-VN') : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditEditor(exam)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sửa đề</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAssignModal(exam)}
                      disabled={exam.status === 'archived'}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Giao cho lớp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAssignments(exam.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Theo dõi lớp</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExam(exam)}
                      className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-500 flex items-center justify-center cursor-pointer"
                      title="Xóa / lưu trữ đề"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5">
                    {assignmentsLoading && !assignmentsMap[exam.id] ? (
                      <p className="text-xs font-bold text-slate-500">Đang tải danh sách lớp đã giao...</p>
                    ) : assignmentList.length === 0 ? (
                      <p className="text-xs font-bold text-slate-500">
                        Đề này chưa được giao cho lớp nào. Bấm "Giao cho lớp" để tạo hoạt động ôn thi.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {assignmentList.map((a) => (
                          <div
                            key={a.activity_id}
                            className="p-3.5 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-slate-900 truncate">{a.classroom_name}</span>
                                <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                                  {a.activity_code}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Đã nộp <b className="text-emerald-700">{a.submitted_count}</b>/{a.total_students} học sinh
                                {a.status !== 'active' && ' • Đã đóng'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setResultsActivityId(a.activity_id)}
                              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shrink-0 cursor-pointer"
                            >
                              Xem kết quả
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ===== Editor Modal ===== */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-5xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 my-4">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  {editingId ? 'Sửa đề ôn thi' : 'Tạo đề ôn thi mới'}
                </h3>
                <p className="text-xs text-slate-500">Đề gồm đúng 30 câu trắc nghiệm • Thời gian làm bài 25 phút</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditorOpen(false);
                  resetEditor();
                }}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingEdit ? (
              <div className="py-16 text-center">
                <div className="w-9 h-9 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-xs font-bold text-slate-500">Đang tải đề ôn thi...</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {editorError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{editorError}</span>
                  </div>
                )}

                {/* Meta fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Tiêu đề đề ôn thi <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="Ví dụ: Đề ôn tập Toán cuối kỳ 1 - Lớp 3"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Môn học</label>
                    <select
                      value={formSubject}
                      onChange={(e) => setFormSubject(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      {SUBJECT_OPTIONS.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Khối lớp</label>
                    <select
                      value={formGrade === '' ? '' : String(formGrade)}
                      onChange={(e) => setFormGrade(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                    >
                      <option value="">Không chọn khối</option>
                      {[1, 2, 3, 4, 5].map((g) => (
                        <option key={g} value={g}>Lớp {g}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả (tùy chọn)</label>
                    <textarea
                      value={formDesc}
                      onChange={(e) => setFormDesc(e.target.value)}
                      placeholder="Hướng dẫn hoặc ghi chú cho học sinh trước khi làm bài..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none h-16"
                    />
                  </div>
                </div>

                {questionsLocked && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Đề đã có học sinh làm bài — câu hỏi bị khóa, chỉ có thể cập nhật tiêu đề / mô tả.</span>
                  </div>
                )}

                {/* Builder */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <div>
                      <h4 className="text-sm font-black text-slate-900">
                        Danh sách câu hỏi: <span className={slots.length === REQUIRED_QUESTIONS ? 'text-emerald-600' : 'text-indigo-700'}>{slots.length}/30 câu</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {completedSlots}/{slots.length || 0} câu đã đầy đủ. {role === 'admin' ? 'Lấy câu từ ngân hàng toàn hệ thống.' : 'Lấy câu từ ngân hàng cá nhân của bạn.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={addManualSlot}
                        disabled={questionsLocked || slots.length >= REQUIRED_QUESTIONS}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tự soạn câu</span>
                      </button>
                      <button
                        type="button"
                        onClick={openBankPicker}
                        disabled={questionsLocked || slots.length >= REQUIRED_QUESTIONS}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Database className="w-3.5 h-3.5" />
                        <span>Lấy từ ngân hàng</span>
                      </button>
                      <button
                        type="button"
                        onClick={openRandomPicker}
                        disabled={questionsLocked || slots.length >= REQUIRED_QUESTIONS}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-purple-200 hover:bg-purple-50 text-purple-700 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Bốc ngẫu nhiên</span>
                      </button>
                    </div>
                  </div>

                  {slots.length === 0 ? (
                    <div className="p-8 text-center rounded-2xl bg-white border border-dashed border-slate-300">
                      <p className="text-sm font-black text-slate-700">Chưa có câu hỏi nào trong đề</p>
                      <p className="text-xs text-slate-500 mt-1">
                        Thêm câu tự soạn, chọn từ ngân hàng hoặc bốc ngẫu nhiên cho đủ 30 câu.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
                      {/* Slot list */}
                      <div className="lg:col-span-2 max-h-[420px] overflow-y-auto flex flex-col gap-1.5 pr-1">
                        {slots.map((slot, idx) => {
                          const complete = isSlotComplete(slot);
                          const isSelected = slot.key === selectedSlotKey;
                          return (
                            <button
                              key={slot.key}
                              type="button"
                              onClick={() => setSelectedSlotKey(slot.key)}
                              className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2 ${
                                isSelected
                                  ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-300'
                                  : 'bg-white border-slate-200 hover:border-indigo-200'
                              }`}
                            >
                              <span className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                                complete ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-600'
                              }`}>
                                {idx + 1}
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className="flex items-center gap-1.5">
                                  <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                    slot.kind === 'bank'
                                      ? 'bg-purple-100 text-purple-700'
                                      : 'bg-sky-100 text-sky-700'
                                  }`}>
                                    {slot.kind === 'bank' ? 'Ngân hàng' : 'Tự soạn'}
                                  </span>
                                  {!complete && <span className="text-[9px] font-black text-rose-600">Thiếu</span>}
                                </span>
                                <span className="block text-xs font-semibold text-slate-700 truncate mt-0.5">
                                  {slot.prompt || '(Chưa nhập nội dung câu hỏi)'}
                                </span>
                              </span>
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeSlot(slot.key);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    removeSlot(slot.key);
                                  }
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                                title="Xóa câu khỏi đề"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected slot editor */}
                      <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 min-h-[220px]">
                        {!selectedSlot ? (
                          <p className="text-xs font-bold text-slate-500">Chọn một câu ở danh sách bên trái để xem / sửa.</p>
                        ) : selectedSlot.kind === 'bank' ? (
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-purple-100 text-purple-700">
                                Câu {slots.findIndex((s) => s.key === selectedSlot.key) + 1} • Lấy từ ngân hàng
                              </span>
                              <span className="text-[10px] text-slate-400">Bản chép cố định khi lưu đề</span>
                            </div>
                            <p className="text-sm font-bold text-slate-900 whitespace-pre-wrap">{selectedSlot.prompt}</p>
                            <div className="flex flex-col gap-1.5">
                              {selectedSlot.options.map((opt, i) => (
                                <div
                                  key={i}
                                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                                    i === selectedSlot.answerIndex
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                      : 'border-slate-200 bg-slate-50 text-slate-700'
                                  }`}
                                >
                                  <span className="w-5 h-5 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[10px] font-black">
                                    {OPTION_LABELS[i] || i + 1}
                                  </span>
                                  <span>{opt}</span>
                                  {i === selectedSlot.answerIndex && (
                                    <span className="ml-auto text-[10px] font-black uppercase">Đáp án đúng</span>
                                  )}
                                </div>
                              ))}
                            </div>
                            {selectedSlot.explanation && (
                              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900">
                                <b>Giải thích:</b> {selectedSlot.explanation}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-sky-100 text-sky-700">
                                Câu {slots.findIndex((s) => s.key === selectedSlot.key) + 1} • Tự soạn
                              </span>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Nội dung câu hỏi <span className="text-rose-500">*</span>
                              </label>
                              <textarea
                                value={selectedSlot.prompt}
                                disabled={questionsLocked}
                                onChange={(e) => updateManualSlot(selectedSlot.key, { prompt: e.target.value })}
                                placeholder="Nhập câu hỏi..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none h-20 disabled:bg-slate-50 disabled:text-slate-500"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                Các lựa chọn (chọn ô tròn để đánh dấu đáp án đúng) <span className="text-rose-500">*</span>
                              </label>
                              <div className="flex flex-col gap-2">
                                {selectedSlot.options.map((opt, optIdx) => (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <input
                                      type="radio"
                                      name={`answer_${selectedSlot.key}`}
                                      checked={selectedSlot.answerIndex === optIdx}
                                      disabled={questionsLocked}
                                      onChange={() => updateManualSlot(selectedSlot.key, { answerIndex: optIdx })}
                                      className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                                      title="Đáp án đúng"
                                    />
                                    <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-black text-slate-600 shrink-0">
                                      {OPTION_LABELS[optIdx] || optIdx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={opt}
                                      disabled={questionsLocked}
                                      onChange={(e) => {
                                        const nextOptions = selectedSlot.options.map((o, i) => (i === optIdx ? e.target.value : o));
                                        updateManualSlot(selectedSlot.key, { options: nextOptions });
                                      }}
                                      placeholder={`Lựa chọn ${OPTION_LABELS[optIdx] || optIdx + 1}`}
                                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                                    />
                                    <button
                                      type="button"
                                      disabled={questionsLocked || selectedSlot.options.length <= 2}
                                      onClick={() => {
                                        const nextOptions = selectedSlot.options.filter((_, i) => i !== optIdx);
                                        let nextAnswer = selectedSlot.answerIndex;
                                        if (nextAnswer === optIdx) nextAnswer = null;
                                        else if (nextAnswer !== null && nextAnswer > optIdx) nextAnswer -= 1;
                                        updateManualSlot(selectedSlot.key, { options: nextOptions, answerIndex: nextAnswer });
                                      }}
                                      className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                      title="Xóa lựa chọn"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                              {selectedSlot.options.length < 6 && (
                                <button
                                  type="button"
                                  disabled={questionsLocked}
                                  onClick={() =>
                                    updateManualSlot(selectedSlot.key, { options: [...selectedSlot.options, ''] })
                                  }
                                  className="mt-2 min-h-[40px] px-3 py-1.5 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-40"
                                >
                                  + Thêm lựa chọn
                                </button>
                              )}
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Giải thích (tùy chọn)</label>
                              <input
                                type="text"
                                value={selectedSlot.explanation}
                                disabled={questionsLocked}
                                onChange={(e) => updateManualSlot(selectedSlot.key, { explanation: e.target.value })}
                                placeholder="Giải thích đáp án để học sinh xem lại sau khi nộp bài..."
                                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Save to bank + actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveToBank}
                      onChange={(e) => setSaveToBank(e.target.checked)}
                      disabled={questionsLocked}
                      className="mt-0.5 w-4 h-4 accent-indigo-600"
                    />
                    <span>
                      Lưu các câu <b>tự soạn</b> vào ngân hàng câu hỏi{' '}
                      {role === 'admin' ? '(toàn hệ thống)' : '(cá nhân của tôi)'} để tái sử dụng
                    </span>
                  </label>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorOpen(false);
                        resetEditor();
                      }}
                      className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveExam}
                      disabled={saving}
                      className="min-h-[48px] px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>{saving ? 'Đang lưu...' : editingId ? 'Lưu đề' : 'Tạo đề ôn thi'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== Bank picker modal ===== */}
      {bankOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 my-4 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Lấy câu hỏi từ ngân hàng</h3>
                <p className="text-xs text-slate-500">
                  {role === 'admin' ? 'Ngân hàng toàn hệ thống' : 'Ngân hàng cá nhân của bạn'} • Còn {remainingSlots} vị trí trống trong đề
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBankOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Tìm theo nội dung câu hỏi, chủ đề, môn..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {bankError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                {bankError}
              </div>
            )}

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {bankLoading ? (
                <div className="py-12 text-center">
                  <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-500">Đang tải ngân hàng câu hỏi...</p>
                </div>
              ) : bankCandidates.length === 0 ? (
                <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-sm font-bold text-slate-700">Không có câu hỏi trắc nghiệm phù hợp</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {bankItems.length === 0
                      ? 'Ngân hàng câu hỏi chưa có câu trắc nghiệm nào. Hãy tự soạn câu hỏi hoặc lưu từ đề đã tạo.'
                      : 'Tất cả câu phù hợp đã được thêm vào đề hoặc không khớp từ khóa tìm kiếm.'}
                  </p>
                </div>
              ) : (
                bankCandidates.map((item) => {
                  const checked = !!bankSelected[item.id];
                  const limitReached = !checked && selectedBankCount >= remainingSlots;
                  return (
                    <label
                      key={item.id}
                      className={`p-3.5 rounded-2xl border flex items-start gap-3 transition-colors ${
                        checked ? 'border-indigo-400 bg-indigo-50/70' : 'border-slate-200 bg-white'
                      } ${limitReached ? 'opacity-50' : 'cursor-pointer hover:border-indigo-200'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={limitReached}
                        onChange={() => toggleBankPick(item.id)}
                        className="mt-1 w-4 h-4 accent-indigo-600 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 whitespace-pre-wrap">{item.prompt}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {item.options.map((opt, i) => (
                            <span
                              key={i}
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${
                                i === item.answer_index
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {OPTION_LABELS[i] || i + 1}. {opt}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-slate-400 font-bold">
                          {item.grade && <span>Khối {item.grade}</span>}
                          {item.subject && <span>Môn: {subjectLabel(item.subject)}</span>}
                          {item.topic && <span>Chủ đề: {item.topic}</span>}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-600">Đã chọn: {selectedBankCount}/{remainingSlots}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBankOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={confirmBankPick}
                  disabled={selectedBankCount === 0}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  Thêm {selectedBankCount > 0 ? `${selectedBankCount} câu` : 'câu'} vào đề
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== Random pick modal ===== */}
      {randomOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Bốc ngẫu nhiên từ ngân hàng</h3>
                <p className="text-xs text-slate-500">
                  {role === 'admin' ? 'Toàn hệ thống' : 'Ngân hàng cá nhân'} • Còn {remainingSlots} vị trí trống
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRandomOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {randomError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                {randomError}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Số câu cần bốc</label>
                <input
                  type="number"
                  min={1}
                  max={remainingSlots}
                  value={randomCount}
                  onChange={(e) => setRandomCount(Math.max(1, Math.min(remainingSlots, Number(e.target.value) || 1)))}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lọc theo khối</label>
                  <select
                    value={randomGrade === '' ? '' : String(randomGrade)}
                    onChange={(e) => setRandomGrade(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Tất cả khối</option>
                    {[1, 2, 3, 4, 5].map((g) => (
                      <option key={g} value={g}>Lớp {g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lọc theo môn</label>
                  <select
                    value={randomSubject}
                    onChange={(e) => setRandomSubject(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {SUBJECT_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Hệ thống sẽ bốc ngẫu nhiên các câu trắc nghiệm chưa có trong đề, không trùng lặp.
              </p>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRandomOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={runRandomPick}
                disabled={randomLoading}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{randomLoading ? 'Đang bốc câu...' : `Bốc ${Math.min(remainingSlots, Number(randomCount) || 1)} câu`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Assign modal ===== */}
      {assignExam && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 my-4">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">Giao đề ôn thi cho lớp</h3>
                <p className="text-xs text-slate-500 line-clamp-1">Đề: {assignExam.title} • 30 câu • 25 phút</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignExam(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {assignResult ? (
              <div className="flex flex-col gap-4 text-center">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <Check className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900">Đã giao đề thành công!</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Lớp <b>{assignResult.classroom_name}</b> nhận hoạt động ôn thi với mã:
                  </p>
                  <div className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-200">
                    <span className="font-mono text-lg font-black text-indigo-800 tracking-widest">
                      {assignResult.activity_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(assignResult.activity_code)}
                      className="min-h-[36px] px-2.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedAssign ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedAssign ? 'Đã chép' : 'Chép mã'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2 break-all">
                    Link làm bài: {`${window.location.origin}/join/activity/${assignResult.activity_code}`}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(`${window.location.origin}/join/activity/${assignResult.activity_code}`)}
                    className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    Chép link làm bài
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const aid = assignResult.activity_id;
                      setAssignExam(null);
                      setResultsActivityId(aid);
                    }}
                    className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black cursor-pointer"
                  >
                    Theo dõi làm bài
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignExam(null)}
                  className="text-xs font-bold text-slate-500 hover:text-indigo-600 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {assignError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{assignError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Chọn lớp học <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative mb-2">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={classroomFilter}
                      onChange={(e) => setClassroomFilter(e.target.value)}
                      placeholder="Tìm lớp theo tên, mã lớp hoặc giáo viên..."
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  {classroomsLoading ? (
                    <p className="text-xs font-bold text-slate-500 py-2">Đang tải danh sách lớp...</p>
                  ) : filteredClassrooms.length === 0 ? (
                    <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                      {classrooms.length === 0
                        ? 'Bạn chưa có lớp học nào đang hoạt động. Hãy tạo lớp học trước khi giao đề.'
                        : 'Không tìm thấy lớp học phù hợp với từ khóa.'}
                    </p>
                  ) : (
                    <div className="max-h-52 overflow-y-auto flex flex-col gap-1.5">
                      {filteredClassrooms.map((c) => {
                        const active = assignClassId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setAssignClassId(c.id)}
                            className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              active
                                ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-300'
                                : 'border-slate-200 bg-white hover:border-indigo-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="block text-sm font-black text-slate-900 truncate">{c.name}</span>
                              <span className="block text-[11px] text-slate-500">
                                Mã {c.class_code}
                                {c.grade ? ` • Khối ${c.grade}` : ''}
                                {role === 'admin' && c.teacher_name ? ` • GV ${c.teacher_name}` : ''}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0">
                              <Users className="w-3.5 h-3.5" /> {c.member_count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề hoạt động</label>
                  <input
                    type="text"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Số lần làm tối đa</label>
                    <input
                      type="number"
                      min={0}
                      value={assignMaxAttempts}
                      onChange={(e) => setAssignMaxAttempts(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <span className="text-[10px] text-slate-400">0 = không giới hạn</span>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Hạn làm bài (tùy chọn)</label>
                    <input
                      type="datetime-local"
                      value={assignEndAt}
                      onChange={(e) => setAssignEndAt(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={assignAllowGuest}
                    onChange={(e) => setAssignAllowGuest(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Cho phép học sinh vào nhanh bằng tên (tài khoản khách)</span>
                </label>

                <div className="pt-1 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignExam(null)}
                    className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleAssign}
                    disabled={assigning || classroomsLoading}
                    className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{assigning ? 'Đang giao đề...' : 'Giao đề cho lớp'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== Results modal ===== */}
      {resultsActivityId && (
        <div className="fixed inset-0 z-[65] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-slate-50 rounded-3xl max-w-4xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 my-4">
            <ExamActivityResultsPanel
              activityId={resultsActivityId}
              onClose={() => setResultsActivityId(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamManager;
