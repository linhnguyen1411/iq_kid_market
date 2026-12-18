export interface SessionFeatures {
  paymentsEnabled?: boolean;
}

const BUILD_PAYMENTS_ENABLED = import.meta.env.VITE_IQKIDS_FEATURE_PAYMENTS === 'true';

/**
 * Cờ thanh toán/ví/mua bằng xu. Mặc định TẮT trong giai đoạn học miễn phí.
 * Ưu tiên cờ từ phiên đăng nhập (server), nếu chưa có thì dùng cờ build.
 */
export function isPaymentsEnabled(features?: SessionFeatures | null): boolean {
  if (features && typeof features.paymentsEnabled === 'boolean') {
    return features.paymentsEnabled;
  }
  return BUILD_PAYMENTS_ENABLED;
}
