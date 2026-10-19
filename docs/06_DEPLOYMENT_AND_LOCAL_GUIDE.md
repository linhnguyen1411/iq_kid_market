# HƯỚNG DẪN TRIỂN KHAI & CÀI ĐẶT HỆ THỐNG (DEPLOYMENT & LOCAL RUNBOOK)
## DỰ ÁN: IQ KIDS MARKET (https://iqkids.odxpo.com)

> **Phiên bản:** 2.0 (Chuẩn hóa)  
> **Tác giả:** Technical Lead & DevOps / System Administrator  
> **Nguồn đối chiếu:** Codebase thực tế tại `scripts/deploy-vps.sh`, `scripts/backup-vps-db.sh`, `vite.config.ts`, `backend/app/`

---

## 1. MÔI TRƯỜNG PHÁT TRIỂN LOCAL (LOCAL DEVELOPMENT)

### 1.1. Yêu Cầu Tiên Quyết (Prerequisites)
- **Hệ điều hành:** Windows 10/11, macOS, hoặc Linux (Ubuntu 22.04+).
- **Node.js:** Phiên bản 18.x trở lên (Khuyến nghị Node.js 20+ LTS).
- **Python:** Phiên bản 3.12 (Khuyến nghị cài đặt môi trường ảo `venv`).
- **Git & Bash:** Git for Windows (có kèm `bash.exe` tại `C:\Program Files\Git\bin\bash.exe`).

### 1.2. Ràng Buộc Cổng Mạng (Port Constraints)
> [!CAUTION]
> **QUAN TRỌNG:** Cổng `3000` trên máy phát triển đang được sử dụng bởi một dịch vụ khác. **TUYỆT ĐỐI KHÔNG SỬ DỤNG PORT 3000**.

| Dịch Vụ | Cổng Cấu Hình | Địa Chỉ Truy Cập | Ghi Chú |
|:---|:---:|:---|:---|
| **Backend API (FastAPI)** | `8005` | `http://127.0.0.1:8005` | Swagger Docs tại `/docs` |
| **Frontend Dev (Vite)** | `5175` | `http://localhost:5175` | Proxy toàn bộ `/api` và `/ws` về port 8005 |

---

### 1.3. Các Bước Khởi Chạy Local (Runbook Step-by-Step)

#### Bước 1: Khởi động Backend FastAPI
Mở PowerShell tại thư mục gốc dự án:
```powershell
cd backend
# Kích hoạt môi trường ảo Python
.\venv\Scripts\Activate.ps1

# Cài đặt thư viện nếu cần
pip install -r requirements.txt

# Khởi chạy uvicorn trên port 8005
python -m uvicorn app.main:app --host 127.0.0.1 --port 8005 --reload
```
Khi khởi động thành công, màn hình sẽ hiển thị:
`INFO: Uvicorn running on http://127.0.0.1:8005 (Press CTRL+C to quit)`

#### Bước 2: Khởi động Frontend Vite
Mở một cửa sổ PowerShell mới tại thư mục gốc dự án:
```powershell
# Cấu hình biến môi trường Proxy
$env:VITE_PORT="5175"
$env:VITE_API_PROXY_TARGET="http://127.0.0.1:8005"

# Khởi chạy Vite Dev Server trên port 5175
npm run dev -- --port 5175
```
Giao diện web sẽ sẵn sàng tại địa chỉ: `http://localhost:5175/`

---

### 1.4. Chạy Kiểm Thử Tự Động Local (Automated Testing)
1. **Chạy Backend Pytest Suite**:
   ```powershell
   backend\venv\Scripts\python.exe -m pytest backend/tests/test_teacher_classroom.py -v
   ```
2. **Kiểm tra biên dịch Frontend**:
   ```powershell
   npm run build
   ```

---

## 2. HƯỚNG DẪN TRIỂN KHAI PRODUCTION (PRODUCTION VPS RUNBOOK)

### 2.1. Thông Số Hạ Tầng Production
- **Máy chủ VPS:** `45.117.170.118` (Ubuntu 24.04 LTS).
- **Tài khoản SSH:** `root@45.117.170.118` (Đăng nhập qua SSH Key an toàn).
- **Tên miền chính thức:** `https://iqkids.odxpo.com`
- **Thư mục ứng dụng trên VPS:** `/opt/iqkids/app`
- **File cấu hình môi trường VPS:** `/opt/iqkids/backend.env`
- **Cơ sở dữ liệu:** PostgreSQL native trên VPS, database name `iqkids_db`.

> [!IMPORTANT]
> **AN TOÀN CÁCH LY 100% VỚI CINNAMONGO:**  
> Máy chủ VPS này hiện đang chạy đồng thời hệ thống dịch vụ `cinnamongo` (các container Docker: `cinnamongo-web`, `cinnamongo-api`, `cinnamongo-db`).  
> Quy trình deploy của IQ Kids Market hoạt động trên đường dẫn riêng biệt `/opt/iqkids/` và PostgreSQL native, tuyệt đối **KHÔNG** thao tác trên Docker daemon hay các dịch vụ cinnamongo.

---

### 2.2. Quy Trình Deploy 1-Click (`scripts/deploy-vps.sh`)

Toàn bộ quy trình deploy đã được tự động hóa qua script chuẩn tại `scripts/deploy-vps.sh`.

#### Cách Thực Hiện Từ Máy Local:
Mở PowerShell tại thư mục dự án và chạy:
```powershell
& 'C:\Program Files\Git\bin\bash.exe' scripts/deploy-vps.sh
```

#### Quy Trình 7 Bước Tự Động Chi Tiết:
1. **[1/7] Pre-Flight Safety Check**:
   - Kiểm tra kết nối SSH tới VPS (`root@45.117.170.118`).
   - Kiểm tra trạng thái hoạt động độc lập của các container Docker cinnamongo.
2. **[2/7] Tự Động Sao Lưu CSDL Trước Deploy**:
   - Gọi script `scripts/backup-vps-db.sh`.
   - Thực thi `pg_dump -d iqkids_db` trên VPS và nén vào `/opt/iqkids/backups/iqkids_db_backup_{timestamp}.sql.gz`.
   - Tự động kéo bản sao lưu về lưu trữ ngoại vi tại máy local `data/backups/`.
3. **[3/7] Build Frontend Production**:
   - Đồng bộ assets từ `@ngochoinct/ui-builder` sang `public/assets`.
   - Kiểm tra file ảnh mã QR Techcombank tại `public/techcombank_qr.png`.
   - Chạy `npm run build` biên dịch gói bundle tối ưu vào thư mục `dist/`.
4. **[4/7] Đóng Gói Mã Nguồn Cập Nhật**:
   - Tạo file `.tgz` loại trừ các thư mục rác, cache, `node_modules`, `venv`, `.git`.
5. **[5/7] Tải Lên VPS & Chạy Database Migration**:
   - Đẩy file nén lên VPS qua `scp`.
   - Bung gói cập nhật vào `/opt/iqkids/app`.
   - Phân quyền đọc `755` cho thư mục `dist/` và `public/`.
   - Cài đặt bổ sung thư viện python (nếu có thay đổi trong `requirements.txt`).
   - Tự động nạp biến môi trường `/opt/iqkids/backend.env` và chạy CSDL migration:
     `./venv/bin/alembic upgrade head`
6. **[6/7] Zero-Downtime Reload Dịch Vụ**:
   - Gửi tín hiệu `SIGHUP` tới Uvicorn Process (`kill -HUP $MAIN_PID`) để các worker mới tiếp quản toàn bộ requests mà không làm rớt kết nối của người dùng.
   - Cập nhật cấu hình Nginx `/etc/nginx/sites-available/iqkids.odxpo.com` và reload Nginx (`systemctl reload nginx`).
7. **[7/7] Xác Minh Sức Khỏe Sau Deploy (Post-Flight Verification)**:
   - Kiểm tra API Healthcheck: `curl https://iqkids.odxpo.com/api/health` -> `{"status":"ok"}`.
   - Kiểm tra phản hồi HTTP 200 trang chủ.
   - Kiểm tra robots.txt và sitemap.xml.
   - Xác minh trạng thái an toàn 100% của container cinnamongo.

---

### 2.3. Quy Trình Khôi Phục Khi Có Sự Cố (Rollback & Disaster Recovery)
Nếu phát sinh sự cố sau deploy, thực hiện khôi phục dữ liệu nhanh chóng qua SSH:
```bash
ssh root@45.117.170.118
# Chọn file backup gần nhất trong /opt/iqkids/backups/
LATEST_BACKUP=$(ls -t /opt/iqkids/backups/*.sql.gz | head -n 1)

# Khôi phục CSDL iqkids_db
gunzip -c "$LATEST_BACKUP" | sudo -u postgres psql -d iqkids_db

# Khởi động lại dịch vụ
systemctl restart iqkids-api.service
systemctl reload nginx
```
