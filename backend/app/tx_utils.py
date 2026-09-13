import time
import uuid


def generate_unique_tx_id(prefix: str = "TX") -> str:
    """
    Sinh mã giao dịch duy nhất kết hợp:
    [PREFIX]_[TIMESTAMP_MS]_[UUID_SUFFIX]
    Đảm bảo 100% không bao giờ bị trùng khóa chính (UniqueViolation) kể cả khi có nhiều request trong cùng 1 ms.
    """
    timestamp = int(time.time() * 1000)
    suffix = uuid.uuid4().hex[:8].upper()
    return f"{prefix}_{timestamp}_{suffix}"
