import { isPaymentsEnabled, isUnlockAllEnabled, SessionFeatures } from './features';

export const DEFAULT_LEVEL_COUNT = 20;
export const FREE_LEVEL_COUNT = 5;
/** XP mặc định nếu màn chơi không cấu hình xp_reward (khớp backend). */
export const LEVEL_XP_REWARD = 80;
/** Giá mở khóa mặc định (Sao IQ) — chỉ áp dụng khi bật thanh toán. */
export const DEFAULT_UNLOCK_PRICE = 15;

export function levelXpReward(level?: { xp_reward?: number | null } | null): number {
  const raw = Number(level?.xp_reward);
  return Number.isFinite(raw) && raw >= 0 && level?.xp_reward != null ? raw : LEVEL_XP_REWARD;
}

/** Thể loại text/emoji — giáo viên export/import pack, không cần media. */
export const TEXT_PACK_TEMPLATES = [
  { code: 'quiz', label: 'Trắc nghiệm (Quiz)' },
  { code: 'matching', label: 'Nối cặp (Matching)' },
  { code: 'sequence', label: 'Dãy số (Sequence)' },
  { code: 'math', label: 'Toán (Math)' },
  { code: 'memory', label: 'Trí nhớ (Memory)' },
  { code: 'language', label: 'Ngôn ngữ (Language)' },
  { code: 'observation', label: 'Quan sát (Observation)' },
  { code: 'sorting', label: 'Sắp xếp (Sorting)' },
  { code: 'flashcard', label: 'Thẻ ghi nhớ (Flashcard)' },
  { code: 'coding', label: 'Lập trình chữ (Coding)' },
] as const;

export interface LevelAccessLike {
  level_num?: number;
  is_free?: boolean | number | string | null;
  isFree?: boolean | number | string | null;
}

export interface AccessOptions {
  features?: SessionFeatures | null;
  levels?: LevelAccessLike[] | null;
  allLevelsFree?: boolean | null;
}

function parseLevelFreeFlag(level?: LevelAccessLike | null): boolean | null {
  if (!level) return null;
  const raw = level.is_free ?? level.isFree;
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const val = raw.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(val)) return true;
    if (['0', 'false', 'no', 'off'].includes(val)) return false;
  }
  return null;
}

function findLevel(levels: LevelAccessLike[] | null | undefined, levelNum: number): LevelAccessLike | undefined {
  if (!Array.isArray(levels) || levels.length === 0) return undefined;
  const byNum = levels.find((l) => Number(l.level_num) === levelNum);
  if (byNum) return byNum;
  const candidate = levels[levelNum - 1];
  return candidate && (candidate.level_num === undefined || Number(candidate.level_num) === levelNum)
    ? candidate
    : undefined;
}

function allLevelsOpen(options?: AccessOptions): boolean {
  if (!isPaymentsEnabled(options?.features) || isUnlockAllEnabled(options?.features)) return true;
  if (options?.allLevelsFree) return true;
  return false;
}

export function isLevelFree(
  levelNum: number,
  features?: SessionFeatures | null,
  options?: AccessOptions,
): boolean {
  const opts: AccessOptions = { ...options, features: features ?? options?.features };
  if (levelNum < 1) return false;
  if (allLevelsOpen(opts)) return true;
  const flag = parseLevelFreeFlag(findLevel(opts.levels, levelNum));
  if (flag !== null) return flag;
  return levelNum <= FREE_LEVEL_COUNT;
}

/**
 * Giai đoạn miễn phí hoặc beta mở khóa toàn bộ: mọi màn đều mở.
 * Khi bật thanh toán: màn có is_free=true (hoặc 1–5 mặc định) mở miễn phí; màn khóa cần đã mua.
 */
export function canAccessLevel(
  levelNum: number,
  isPurchased: boolean,
  options?: AccessOptions & { isAdminPreview?: boolean; isCreator?: boolean },
): boolean {
  if (levelNum < 1) return false;
  if (allLevelsOpen(options)) return true;
  if (options?.isAdminPreview || options?.isCreator) return true;
  return isLevelFree(levelNum, options?.features, options) || isPurchased;
}

export interface LevelAccessSummary {
  totalLevels: number;
  freeCount: number;
  lockedCount: number;
}

export function summarizeLevelAccess(
  totalLevels = 0,
  options?: AccessOptions & { freeLevelCount?: number | null; lockedLevelCount?: number | null },
): LevelAccessSummary {
  const total = Math.max(0, Number(totalLevels) || 0);
  if (total === 0) return { totalLevels: 0, freeCount: 0, lockedCount: 0 };
  if (allLevelsOpen(options)) return { totalLevels: total, freeCount: total, lockedCount: 0 };

  const serverFree = options?.freeLevelCount;
  const serverLocked = options?.lockedLevelCount;
  if (typeof serverFree === 'number' && typeof serverLocked === 'number') {
    const lockedCount = Math.min(total, Math.max(0, serverLocked));
    return { totalLevels: total, freeCount: total - lockedCount, lockedCount };
  }

  const levels = options?.levels;
  if (Array.isArray(levels) && levels.length > 0) {
    let freeCount = 0;
    const limit = Math.min(total, levels.length);
    for (let i = 0; i < limit; i += 1) {
      const lv = levels[i];
      const num = Number(lv.level_num) || i + 1;
      const flag = parseLevelFreeFlag(lv);
      const free = flag !== null ? flag : num <= FREE_LEVEL_COUNT;
      if (free && num >= 1) freeCount += 1;
    }
    return { totalLevels: total, freeCount, lockedCount: total - freeCount };
  }

  const freeCount = Math.min(total, FREE_LEVEL_COUNT);
  return { totalLevels: total, freeCount, lockedCount: total - freeCount };
}

export function paidLevelCount(
  totalLevels = DEFAULT_LEVEL_COUNT,
  features?: SessionFeatures | null,
  options?: AccessOptions & { freeLevelCount?: number | null; lockedLevelCount?: number | null },
): number {
  return summarizeLevelAccess(totalLevels, { ...options, features: features ?? options?.features }).lockedCount;
}
