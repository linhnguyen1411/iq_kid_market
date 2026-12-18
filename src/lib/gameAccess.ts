import { isPaymentsEnabled, isUnlockAllEnabled, SessionFeatures } from './features';

export const DEFAULT_LEVEL_COUNT = 20;
export const FREE_LEVEL_COUNT = 5;
export const LEVEL_XP_REWARD = 20;
/** Giá mở khóa mặc định (Sao IQ) — chỉ áp dụng khi bật thanh toán. */
export const DEFAULT_UNLOCK_PRICE = 15;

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

export function isLevelFree(levelNum: number, features?: SessionFeatures | null): boolean {
  if (!isPaymentsEnabled(features) || isUnlockAllEnabled(features)) return levelNum >= 1;
  return levelNum >= 1 && levelNum <= FREE_LEVEL_COUNT;
}

/**
 * Giai đoạn miễn phí hoặc beta mở khóa toàn bộ: mọi màn đều mở.
 * Khi bật thanh toán (và tắt beta unlock-all): màn 1–5 luôn chơi được; màn 6+ cần đã mua.
 */
export function canAccessLevel(
  levelNum: number,
  isPurchased: boolean,
  options?: { isAdminPreview?: boolean; isCreator?: boolean; features?: SessionFeatures | null },
): boolean {
  if (!isPaymentsEnabled(options?.features) || isUnlockAllEnabled(options?.features)) return levelNum >= 1;
  if (options?.isAdminPreview || options?.isCreator) return levelNum >= 1;
  return isLevelFree(levelNum, options?.features) || isPurchased;
}

export function paidLevelCount(totalLevels = DEFAULT_LEVEL_COUNT, features?: SessionFeatures | null): number {
  if (!isPaymentsEnabled(features) || isUnlockAllEnabled(features)) return 0;
  return Math.max(0, totalLevels - FREE_LEVEL_COUNT);
}
