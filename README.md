# IQ KIDS MARKET

> **Nền Tảng Giáo Dục Trí Tuệ, Không Gian Lớp Học Thầy Cô & Chợ Học Liệu Số Cho Trẻ Em**  
> **Website Chính Thức (Production):** [https://iqkids.odxpo.com](https://iqkids.odxpo.com)  
> **Repository:** [https://github.com/linhnguyen1411/iq_kid_market](https://github.com/linhnguyen1411/iq_kid_market)

---

## 🌟 TỔNG QUAN DỰ ÁN

IQ Kids Market là hệ sinh thái học tập và rèn luyện tư duy dành cho trẻ em từ Mầm non đến Tiểu học (Lớp 1 - 5). Dự án kết hợp phương pháp Game-based Learning với các công cụ sư phạm mạnh mẽ dành cho giáo viên và nhà trường.

### Các Phân Hệ Chính:
1. **Chợ Game Trí Tuệ (`/cho-game`)**: Hơn 100+ màn chơi rèn luyện Toán học, Tiếng Việt, Tiếng Anh, Logic và Trí nhớ.
2. **Không Gian Giáo Viên (Classroom 2.0 - `/teacher`)**: Quản lý lớp học độc lập, giao bài tập, soạn bài tập đa dạng, sổ điểm ma trận và chấm bài gửi lời phê.
3. **Trung Tâm Học Sinh (`/lop-hoc`)**: Xem danh sách lớp đã tham gia, tra cứu bài tập từ thầy cô và làm bài 1-click.
4. **Phòng Học Trực Tiếp (Live Classroom - `/teacher/live` & `/live/:code`)**: Thi đấu thời gian thực qua WebSocket với bảng xếp hạng realtime.
5. **Lập Trình Sáng Tạo Scratch (`/scratch`)**: Trình giả lập khối lệnh trực quan giúp học sinh tiếp cận tư duy lập trình từ sớm.
6. **Ví Sao Xu & Thanh Toán An Toàn (`/wallet`)**: Nạp tiền qua mã VietQR Techcombank (STK: `5488886888`, Chủ TK: `NGUYEN THE LINH`) với cơ chế Sổ cái kép và Idempotency-Key.

---

## 🏗️ CÔNG NGHỆ SỬ DỤNG (TECH STACK)

- **Frontend**: React 18, TypeScript 5.8, Vite 6.4, Tailwind CSS, Lucide Icons, React Router DOM v7.
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 (PostgreSQL Native), Pydantic v2, Alembic Migrations.
- **Realtime**: WebSockets ASGI (`LiveBroker`) quản lý phòng học trực tuyến.
- **AI & Automation**: Google Gemini GenAI tích hợp bộ thẩm định toán học logic (`deterministic_verifier.py`).
- **Hạ tầng & Vận hành**: VPS Ubuntu 24.04 (`45.117.170.118`), Nginx Reverse Proxy, Cloudflare SSL/WAF, Zero-downtime SIGHUP Reload.

---

## 📚 HỆ THỐNG TÀI LIỆU CHUẨN HÓA (`/docs`)

Toàn bộ tài liệu kỹ thuật, đặc tả và vận hành của dự án đã được chuẩn hóa tại thư mục [`/docs`](./docs/README.md):

- 🏛️ [**01. Kiến Trúc Kỹ Thuật (Technical Architecture)**](./docs/01_TECHNICAL_ARCHITECTURE.md): Kiến trúc Backend, Frontend, Database, Realtime, Bảo mật.
- 📐 [**02. Đặc Tả Kỹ Thuật (System Specifications)**](./docs/02_SYSTEM_SPECIFICATIONS.md): Data Models, Schemas, Game Engines, Thang điểm chuẩn.
- 💼 [**03. Phân Tích Nghiệp Vụ (Business Analysis - BA)**](./docs/03_BUSINESS_ANALYSIS_BA.md): User Personas, Ma trận phân quyền RBAC, Quy tắc lớp học & ví.
- 🛡️ [**04. Báo Cáo Audit Hệ Thống (System Audit Report)**](./docs/04_SYSTEM_AUDIT_REPORT.md): Kiểm toán bảo mật IDOR, Bất biến tài chính T13, Lịch sử fix React Hooks.
- 🤖 [**05. Cơ Sở Tri Thức RAG Chatbot (AI Knowledge Base)**](./docs/05_AI_CHATBOT_RAG_KNOWLEDGE.md): Tri thức chuẩn hóa phục vụ Chatbot AI, Vector Search & Support.
- 🚀 [**06. Hướng Dẫn Deploy & Chạy Local (Deployment & Runbook)**](./docs/06_DEPLOYMENT_AND_LOCAL_GUIDE.md): Chạy local (Port 8005/5175, tránh port 3000), Deploy Production 1-click.

---

## ⚡ KHỞI CHẠY NHANH LOCAL

> **Lưu ý:** Không sử dụng cổng `3000`. Backend chạy trên cổng `8005`, Frontend chạy trên cổng `5175`.

```powershell
# 1. Khởi động Backend (Port 8005)
cd backend
.\venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --host 127.0.0.1 --port 8005 --reload

# 2. Khởi động Frontend (Port 5175)
$env:VITE_PORT="5175"
$env:VITE_API_PROXY_TARGET="http://127.0.0.1:8005"
npm run dev -- --port 5175
```
Truy cập: [http://localhost:5175](http://localhost:5175)

---

## 🚀 DEPLOY PRODUCTION 1-CLICK

```powershell
& 'C:\Program Files\Git\bin\bash.exe' scripts/deploy-vps.sh
```

---
*© 2026 IQ Kids Market. Bản quyền thuộc về đội ngũ phát triển.*
