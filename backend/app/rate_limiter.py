import time
from collections import defaultdict
from fastapi import Request, HTTPException


class InMemoryRateLimiter:
    """
    Sliding-window Rate Limiter thuần Python cho FastAPI:
    - Zero external dependency (không phụ thuộc package ngoài, an toàn 100%).
    - Quản lý cửa sổ trượt theo IP và Endpoint.
    - Trả về HTTP 429 kèm Retry-After header chuẩn RFC 6585.
    """
    def __init__(self):
        self._history = defaultdict(list)

    def check(self, key: str, max_requests: int, window_seconds: int):
        now = time.time()
        # Lọc bỏ các timestamp cũ hơn khoảng thời gian window
        valid_timestamps = [ts for ts in self._history[key] if now - ts < window_seconds]

        if len(valid_timestamps) >= max_requests:
            retry_after = int(window_seconds - (now - valid_timestamps[0])) + 1
            raise HTTPException(
                status_code=429,
                detail=f"Thao tác quá nhanh! Bạn đã vượt giới hạn {max_requests} lần/{window_seconds}s. Vui lòng thử lại sau {retry_after} giây.",
                headers={"Retry-After": str(retry_after)},
            )

        valid_timestamps.append(now)
        self._history[key] = valid_timestamps


limiter = InMemoryRateLimiter()


def rate_limit(max_requests: int = 5, window_seconds: int = 60):
    """
    FastAPI Dependency áp dụng giới hạn request:
    Ví dụ: Depends(rate_limit(max_requests=5, window_seconds=60))
    """
    def dependency(request: Request):
        client_ip = request.client.host if request.client else "unknown"
        # Hỗ trợ lấy IP thật phía sau Cloudflare và Nginx Reverse Proxy
        cf_ip = request.headers.get("CF-Connecting-IP")
        if cf_ip:
            client_ip = cf_ip.strip()
        else:
            real_ip = request.headers.get("X-Real-IP")
            if real_ip:
                client_ip = real_ip.strip()
            else:
                forwarded_for = request.headers.get("X-Forwarded-For")
                if forwarded_for:
                    client_ip = forwarded_for.split(",")[0].strip()

        key = f"{client_ip}:{request.url.path}"
        limiter.check(key, max_requests=max_requests, window_seconds=window_seconds)

    return dependency
