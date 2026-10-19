# HỆ THỐNG TÀI LIỆU CHUẨN HÓA DỰ ÁN IQ KIDS MARKET
## (STANDARDIZED ARCHITECTURE & SYSTEM DOCUMENTATION SUITE)

> **Dự án:** IQ Kids Market  
> **Trang chủ chính thức:** [https://iqkids.odxpo.com](https://iqkids.odxpo.com)  
> **Mục tiêu:** Thư viện tham khảo chuẩn mực phục vụ các hoạt động phát triển, kiểm thử, vận hành và đào tạo kỹ thuật. Toàn bộ tài liệu được đối chiếu 100% dựa trên mã nguồn thực tế của hệ thống.

---

## 📚 MỤC LỤC BỘ TÀI LIỆU CHUẨN HÓA (`/docs`)

Bộ tài liệu được phân tách rõ ràng theo 6 chuyên đề kỹ thuật và nghiệp vụ:

| Tên Tài Liệu | File Liên Kết | Đối Tượng Sử Dụng | Nội Dung Trọng Tâm |
|:---|:---|:---|:---|
| **1. Tài Liệu Kỹ Thuật** | [`01_TECHNICAL_ARCHITECTURE.md`](./01_TECHNICAL_ARCHITECTURE.md) | Tech Lead, Developers, DevOps | Sơ đồ kiến trúc tổng thể, chi tiết Backend FastAPI, Frontend React/Vite, Realtime WebSockets, Database PostgreSQL, Alembic Migrations, cơ chế an toàn tài chính. |
| **2. Tài Liệu Đặc Tả (Spec)** | [`02_SYSTEM_SPECIFICATIONS.md`](./02_SYSTEM_SPECIFICATIONS.md) | Developers, QA, BA | Đặc tả chi tiết từng Data Model, Schemas, Game Engines, ma trận trạng thái (State Machines), thang điểm & xếp loại học lực tiểu học. |
| **3. Tài Liệu Nghiệp Vụ (BA)** | [`03_BUSINESS_ANALYSIS_BA.md`](./03_BUSINESS_ANALYSIS_BA.md) | Product Owner, BA, Designers | Chân dung người dùng (Student, Teacher, Parent, Admin, Guest), Ma trận phân quyền RBAC, Quy tắc nghiệp vụ lớp học, chấm bài, ví Sao Xu. |
| **4. Tài Liệu Audit Hệ Thống** | [`04_SYSTEM_AUDIT_REPORT.md`](./04_SYSTEM_AUDIT_REPORT.md) | Security, QA, Lead Dev | Báo cáo kiểm toán bảo mật (IDOR, Leak prevention, Role guards), kiểm toán bất biến tài chính T13 (Ledger, Pessimistic Lock, Idempotency), lịch sử sửa lỗi React Hooks. |
| **5. Tài Liệu RAG Cho Chatbot AI** | [`05_AI_CHATBOT_RAG_KNOWLEDGE.md`](./05_AI_CHATBOT_RAG_KNOWLEDGE.md) | AI Engineers, Data Engineers, Support Team | Bộ tri thức chuyên sâu 15-chunk ngữ nghĩa (Semantic Chunks & Tags), quy chuẩn Vector DB ingestion, System Prompt & Guardrails, đặc tả 28 entities, 10 game engines, cẩm nang người dùng và 30+ Q&A retrieval chunks. |
| **6. Hướng Dẫn Deploy & Chạy Local** | [`06_DEPLOYMENT_AND_LOCAL_GUIDE.md`](./06_DEPLOYMENT_AND_LOCAL_GUIDE.md) | DevOps, Fullstack Devs | Hướng dẫn chạy local (Port 8005/5175, tránh Port 3000), quy trình deploy 1-click lên VPS Production `45.117.170.118`, sao lưu và rollback. |

---

## 🛠️ NGUYÊN TẮC BẢO TRÌ & ĐÓNG GÓP TÀI LIỆU
1. **Source of Truth:** Mã nguồn là nguồn sự thật duy nhất. Khi code có thay đổi về API, Schema, hoặc nghiệp vụ, phải cập nhật tài liệu tương ứng tại `/docs`.
2. **Không suy đoán (Zero-Guessing):** Tuyệt đối không đưa các tính năng đang lên kế hoạch hoặc chưa có trong code vào các tài liệu đặc tả kỹ thuật này.
