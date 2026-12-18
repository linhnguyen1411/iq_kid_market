export interface SessionFeatures {
  paymentsEnabled?: boolean;
  unlockAll?: boolean;
}

const BUILD_PAYMENTS_ENABLED = import.meta.env.VITE_IQKIDS_FEATURE_PAYMENTS === 'true';
const BUILD_BETA_UNLOCK_ALL = import.meta.env.VITE_IQKIDS_BETA_UNLOCK_ALL === 'true';

/**
 * Cờ thanh toán/ví/mua bằng Sao. Mặc định TẮT trong giai đoạn học miễn phí.
 * Ưu tiên cờ từ phiên đăng nhập (server), nếu chưa có thì dùng cờ build.
 */
export function isPaymentsEnabled(features?: SessionFeatures | null): boolean {
  if (features && typeof features.paymentsEnabled === 'boolean') {
    return features.paymentsEnabled;
  }
  return BUILD_PAYMENTS_ENABLED;
}

/**
 * Giai đoạn beta: admin có thể bật mở khóa toàn bộ trò chơi và bài học.
 * Khi bật, mọi bài tập chỉ hiện nút chơi ngay, không có nút mở khóa/mua.
 */
export function isUnlockAllEnabled(features?: SessionFeatures | null): boolean {
  if (features && typeof features.unlockAll === 'boolean') {
    return features.unlockAll;
  }
  return BUILD_BETA_UNLOCK_ALL;
}

/** Cửa hàng/mua bằng Sao chỉ hoạt động khi bật thanh toán và không ở chế độ beta mở khóa toàn bộ. */
export function isStoreEnabled(features?: SessionFeatures | null): boolean {
  return isPaymentsEnabled(features) && !isUnlockAllEnabled(features);
}
