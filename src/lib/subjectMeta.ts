export interface SubjectMeta {
  code: string;
  /** Tên ngắn dùng trên hàng lọc môn và thẻ trang chủ */
  label: string;
  /** Tên đầy đủ dùng trong mô tả / chi tiết */
  fullLabel: string;
  icon: string;
  /** Nền nút đang chọn (nền đậm, chữ trắng tương phản) */
  activeChip: string;
  /** Nền nút chưa chọn (vẫn đọc rõ) */
  idleChip: string;
  gradient: string;
  badge: string;
  soft: string;
}

export const SUBJECT_ORDER = ['math', 'vietnamese', 'english', 'iq', 'scratch'] as const;

export const SUBJECT_META: Record<string, SubjectMeta> = {
  math: {
    code: 'math',
    label: 'Toán',
    fullLabel: 'Toán Học Logic',
    icon: '🔢',
    activeChip: 'bg-amber-600 text-white border-amber-700',
    idleChip: 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100',
    gradient: 'from-amber-400 to-orange-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    soft: 'bg-amber-100 text-amber-800',
  },
  vietnamese: {
    code: 'vietnamese',
    label: 'Tiếng Việt',
    fullLabel: 'Tiếng Việt & Ngôn Ngữ',
    icon: '📖',
    activeChip: 'bg-emerald-600 text-white border-emerald-700',
    idleChip: 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100',
    gradient: 'from-emerald-400 to-green-500',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    soft: 'bg-emerald-100 text-emerald-800',
  },
  english: {
    code: 'english',
    label: 'Tiếng Anh',
    fullLabel: 'Tiếng Anh Tiểu Học',
    icon: '🇬🇧',
    activeChip: 'bg-sky-600 text-white border-sky-700',
    idleChip: 'bg-sky-50 text-sky-900 border-sky-300 hover:bg-sky-100',
    gradient: 'from-sky-400 to-blue-500',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    soft: 'bg-sky-100 text-sky-800',
  },
  iq: {
    code: 'iq',
    label: 'Tư Duy IQ',
    fullLabel: 'Tư Duy IQ Não Bộ',
    icon: '🧠',
    activeChip: 'bg-purple-600 text-white border-purple-700',
    idleChip: 'bg-purple-50 text-purple-900 border-purple-300 hover:bg-purple-100',
    gradient: 'from-violet-500 to-purple-600',
    badge: 'bg-purple-50 text-purple-800 border-purple-200',
    soft: 'bg-purple-100 text-purple-800',
  },
  scratch: {
    code: 'scratch',
    label: 'Scratch',
    fullLabel: 'Lập Trình & Thuật Toán',
    icon: '💻',
    activeChip: 'bg-rose-600 text-white border-rose-700',
    idleChip: 'bg-rose-50 text-rose-900 border-rose-300 hover:bg-rose-100',
    gradient: 'from-rose-400 to-pink-500',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    soft: 'bg-rose-100 text-rose-800',
  },
};

export const ALL_SUBJECT_META: SubjectMeta = {
  code: 'all',
  label: 'Tất cả',
  fullLabel: 'Tất cả môn',
  icon: '🎯',
  activeChip: 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-600',
  idleChip: 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100',
  gradient: 'from-slate-500 to-slate-700',
  badge: 'bg-slate-100 text-slate-800 border-slate-200',
  soft: 'bg-slate-100 text-slate-800',
};

export function getSubjectMeta(code: string | null | undefined): SubjectMeta {
  if (!code || code === 'all') return ALL_SUBJECT_META;
  return SUBJECT_META[code] || {
    code,
    label: code,
    fullLabel: code,
    icon: '🎮',
    activeChip: 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-indigo-600',
    idleChip: 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100',
    gradient: 'from-slate-400 to-slate-600',
    badge: 'bg-slate-100 text-slate-800 border-slate-200',
    soft: 'bg-slate-100 text-slate-800',
  };
}

/** Phạm vi lớp hiển thị trên IQ Kids: Tiểu học Lớp 1–5 */
export function clampGrade(grade: number): number {
  if (!Number.isFinite(grade) || grade < 1) return 1;
  if (grade > 5) return 5;
  return Math.round(grade);
}

export function formatGradeRange(gradeFrom?: number | null, gradeTo?: number | null): string {
  const from = clampGrade(Number(gradeFrom) || 1);
  const to = clampGrade(Number(gradeTo ?? gradeFrom) || from);
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return lo === hi ? `Lớp ${lo}` : `Lớp ${lo}–${hi}`;
}

export const GRADE_FILTER_OPTIONS = ['all', '1', '2', '3', '4', '5'] as const;
