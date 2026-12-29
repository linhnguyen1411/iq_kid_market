const DRAFT_PREFIX = 'iqkids_stage_draft_v1';
const CHECKLIST_PREFIX = 'iqkids_stage_checklist_v1';
const GUEST_PROGRESS_KEY = 'iqkids_guest_scratch_progress_v1';

function safeGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore quota / private mode errors
  }
}

function safeRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function stageDraftKey(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string
): string {
  return `${DRAFT_PREFIX}:${userId || 'guest'}:${courseId || 'course'}:${lessonNum ?? 0}:${phase}`;
}

export function loadStageDraft<T>(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string
): T | null {
  const raw = safeGet(stageDraftKey(userId, courseId, lessonNum, phase));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveStageDraft(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string,
  value: unknown
): void {
  try {
    safeSet(stageDraftKey(userId, courseId, lessonNum, phase), JSON.stringify(value));
  } catch {
    // ignore serialization errors
  }
}

type GuestProgress = Record<string, number[]>;

export interface StageChecklistProgress<T = unknown> {
  programKey: string;
  reports: T[];
}

export function stageChecklistKey(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string
): string {
  return `${CHECKLIST_PREFIX}:${userId || 'guest'}:${courseId || 'course'}:${lessonNum ?? 0}:${phase}`;
}

export function loadStageChecklistProgress<T = unknown>(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string
): StageChecklistProgress<T> | null {
  const raw = safeGet(stageChecklistKey(userId, courseId, lessonNum, phase));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.reports)) return null;
    return {
      programKey: typeof parsed.programKey === 'string' ? parsed.programKey : '',
      reports: parsed.reports.filter((r: unknown) => r && typeof r === 'object'),
    };
  } catch {
    return null;
  }
}

export function saveStageChecklistProgress(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string,
  value: StageChecklistProgress<unknown>
): void {
  try {
    safeSet(stageChecklistKey(userId, courseId, lessonNum, phase), JSON.stringify(value));
  } catch {
    // ignore serialization / quota errors
  }
}

export function clearStageChecklistProgress(
  userId: string | null | undefined,
  courseId: string | undefined,
  lessonNum: number | undefined,
  phase: string
): void {
  safeRemove(stageChecklistKey(userId, courseId, lessonNum, phase));
}

function guestKey(courseId: string, lessonNum: number): string {
  return `${courseId}:${lessonNum}`;
}

export function loadGuestProgress(): GuestProgress {
  const raw = safeGet(GUEST_PROGRESS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const result: GuestProgress = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (Array.isArray(value)) {
        result[key] = value.filter((n) => typeof n === 'number');
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function isGuestLessonCompleted(courseId: string | undefined, lessonNum: number | undefined): boolean {
  if (!courseId || lessonNum == null) return false;
  const progress = loadGuestProgress();
  return (progress[guestKey(courseId, lessonNum)] || []).includes(lessonNum);
}

export function markGuestLessonCompleted(courseId: string | undefined, lessonNum: number | undefined): void {
  if (!courseId || lessonNum == null) return;
  const progress = loadGuestProgress();
  const key = guestKey(courseId, lessonNum);
  const list = new Set(progress[key] || []);
  list.add(lessonNum);
  progress[key] = Array.from(list).sort((a, b) => a - b);
  safeSet(GUEST_PROGRESS_KEY, JSON.stringify(progress));
}

export function getGuestCompletedCount(courseId: string | undefined, lessons: { lesson_num: number }[]): number {
  if (!courseId) return 0;
  const progress = loadGuestProgress();
  let count = 0;
  for (const l of lessons) {
    if ((progress[`${courseId}:${l.lesson_num}`] || []).includes(l.lesson_num)) {
      count += 1;
    }
  }
  return count;
}
