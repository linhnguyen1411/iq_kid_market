# KẾ HOẠCH TRIỂN KHAI CHI TIẾT (IMPLEMENTATION PLAN)
## PHÂN HỆ: TEACHER EXPERIENCE + CLASSROOM MVP

**Dự án:** IQ Kid Market  
**Mã tài liệu:** `PLAN-TEACHER-CLASSROOM-2026`  
**Căn cứ:** `TEACHER_CLASSROOM_AUDIT.md` & `IQ_KID_MARKET_KNOWLEDGE_BASE_RAG.md`  
**Mục tiêu cốt lõi:**
> Giáo viên không cần am hiểu kỹ thuật.
> Thao tác "3 Click": Chọn nội dung → Chọn lớp → Nhận Link/Mã chia sẻ.
> Học sinh: Mở link/nhập code → Điền tên → Chọn (Đăng nhập / Tạo Khách 1 click) → Bắt đầu học ngay.

---

## 1. MÔ HÌNH DỮ LIỆU TOÀN DIỆN (DOMAIN MODELS)

Toàn bộ mô hình dữ liệu mới được thiết kế theo nguyên tắc **Additive Migration** (chỉ thêm mới bảng và cột, không sửa đổi hay xóa cột cũ).

```
┌─────────────────┐           1:N           ┌────────────────────────┐
│      User       ├────────────────────────►│       Classroom        │
│ (Teacher/Owner) │                         │ - class_code (Unique)  │
└────────┬────────┘                         └───────────┬────────────┘
         │                                              │
         │ 1:N (ClassroomMember)                        │ 1:N
         ▼                                              ▼
┌────────────────────────┐                  ┌────────────────────────┐
│    ClassroomMember     │◄─────────────────┤   ClassroomActivity    │
│ - user_id (Student)    │                  │ - activity_code        │
│ - classroom_id         │                  │ - snapshot_version_id  │
│ - Unique(class, user)  │                  │   (Immutable Snapshot) │
└────────────────────────┘                  └───────────┬────────────┘
                                                        │
                                                        │ 1:N
                                                        ▼
                                            ┌────────────────────────┐
                                            │  ActivityParticipant   │
                                            │ - activity_id          │
                                            │ - user_id              │
                                            │ - score, status        │
                                            │ - Unique(act, user)    │
                                            └────────────────────────┘
```

### 1.1. Bổ sung trường cho các Model hiện có

#### A. Model `User` (`backend/app/models.py`)
- `is_guest`: `Column(Boolean, default=False, nullable=False, index=True)`  
  *Ý nghĩa:* Đánh dấu tài khoản được tạo nhanh qua luồng Fast Join. Khi học sinh hoàn thiện tài khoản tại `/my`, cờ này được chuyển thành `False` mà **không thay đổi `user.id`**.
- `classroom_memberships`: Quan hệ `relationship("ClassroomMember", back_populates="user", cascade="all, delete-orphan")`.
- `created_classrooms`: Quan hệ `relationship("Classroom", back_populates="teacher")`.

#### B. Model `Attempt` (`backend/app/models.py`)
- `activity_id`: `Column(String(50), ForeignKey("classroom_activities.id", ondelete="SET NULL"), nullable=True, index=True)`  
  *Ý nghĩa:* Gắn lượt chơi màn game cụ thể với hoạt động lớp học (nếu làm trong bài tập).

---

### 1.2. Các Model mới phục vụ Classroom

#### A. Model `Classroom` (`classrooms`)
```python
class Classroom(Base):
    __tablename__ = "classrooms"

    id = Column(String(50), primary_key=True)                 # "cr_<ts>_<uuid4[:6]>"
    teacher_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    grade = Column(Integer, nullable=True, index=True)
    class_code = Column(String(10), unique=True, nullable=False, index=True) # 6 ký tự Base32 an toàn
    status = Column(String(20), default="active", nullable=False, index=True) # active | archived
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    teacher = relationship("User", back_populates="created_classrooms")
    members = relationship("ClassroomMember", back_populates="classroom", cascade="all, delete-orphan")
    activities = relationship("ClassroomActivity", back_populates="classroom", cascade="all, delete-orphan")
```

#### B. Model `ClassroomMember` (`classroom_members`)
```python
class ClassroomMember(Base):
    __tablename__ = "classroom_members"

    id = Column(String(60), primary_key=True)                 # "cm_<classroom_id>_<user_id>"
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    display_name = Column(String(150), nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    status = Column(String(20), default="active", nullable=False) # active | blocked | left
    join_method = Column(String(30), default="code", nullable=False) # code | url | manual

    classroom = relationship("Classroom", back_populates="members")
    user = relationship("User", back_populates="classroom_memberships")

    __table_args__ = (
        UniqueConstraint("classroom_id", "user_id", name="uq_classroom_member"),
    )
```

#### C. Model `ClassroomActivity` (`classroom_activities`)
```python
class ClassroomActivity(Base):
    __tablename__ = "classroom_activities"

    id = Column(String(50), primary_key=True)                 # "act_<ts>_<uuid4[:6]>"
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type = Column(String(30), default="game", nullable=False, index=True) # game | training_course | question_set
    source_id = Column(String(80), nullable=False, index=True) # ID của Game, Course hoặc QuestionSet
    snapshot_version_id = Column(String(80), ForeignKey("game_versions.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(20), default="active", nullable=False, index=True) # draft | active | closed
    activity_code = Column(String(12), unique=True, nullable=False, index=True) # Mã truy cập trực tiếp
    allow_guest = Column(Boolean, default=True, nullable=False)
    leaderboard_enabled = Column(Boolean, default=True, nullable=False)
    max_attempts = Column(Integer, default=0, nullable=False) # 0 = không giới hạn
    start_at = Column(DateTime, nullable=True)
    end_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    classroom = relationship("Classroom", back_populates="activities")
    teacher = relationship("User")
    snapshot_version = relationship("GameVersion")
    participants = relationship("ActivityParticipant", back_populates="activity", cascade="all, delete-orphan")
```

#### D. Model `ActivityParticipant` (`activity_participants`)
```python
class ActivityParticipant(Base):
    __tablename__ = "activity_participants"

    id = Column(String(80), primary_key=True)                 # "ap_<activity_id>_<user_id>"
    activity_id = Column(String(50), ForeignKey("classroom_activities.id", ondelete="CASCADE"), nullable=False, index=True)
    classroom_id = Column(String(50), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(50), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    display_name = Column(String(150), nullable=False)
    status = Column(String(20), default="joined", nullable=False, index=True) # joined | in_progress | completed
    score = Column(Integer, default=0, nullable=False)
    attempt_count = Column(Integer, default=0, nullable=False)
    first_attempt_at = Column(DateTime, nullable=True)
    last_attempt_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    activity = relationship("ClassroomActivity", back_populates="participants")
    classroom = relationship("Classroom")
    user = relationship("User")

    __table_args__ = (
        UniqueConstraint("activity_id", "user_id", name="uq_activity_participant"),
    )
```

#### E. Model `PlatformSetting` (`platform_settings`)
```python
class PlatformSetting(Base):
    """Cấu hình tham số hệ thống động (Admin cấu hình, không hard-code)."""
    __tablename__ = "platform_settings"

    key = Column(String(50), primary_key=True)                # "classroom_enabled", "classroom_price_stars"
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
```

---

## 2. KẾ HOẠCH MIGRATION ALEMBIC (VERSION 0012)

- **File migration mới:** `backend/alembic/versions/0012_add_classroom_and_activity_tables.py`
- **Hành động `upgrade()`:**
  1. Thêm cột `is_guest` (Boolean, default False) vào bảng `users`.
  2. Tạo bảng `classrooms` kèm foreign keys, unique constraint trên `class_code`.
  3. Tạo bảng `classroom_members` kèm unique constraint `uq_classroom_member(classroom_id, user_id)`.
  4. Tạo bảng `classroom_activities` kèm unique constraint trên `activity_code` và foreign key trỏ sang `game_versions.id`.
  5. Tạo bảng `activity_participants` kèm unique constraint `uq_activity_participant(activity_id, user_id)`.
  6. Tạo bảng `platform_settings` và chèn các giá trị mặc định (`classroom_enabled='true'`, `classroom_price_stars='0'`, `classroom_max_students='50'`).
  7. Thêm cột `activity_id` vào bảng `attempts`.
- **Hành động `downgrade()`:**
  - Xóa cột `activity_id` trong `attempts`.
  - Drop các bảng theo thứ tự: `activity_participants`, `classroom_activities`, `classroom_members`, `classrooms`, `platform_settings`.
  - Xóa cột `is_guest` trong `users`.

---

## 3. THIẾT KẾ RESTful API & SERIALIZATION SCHEMAS

### 3.1. Nhóm API Quản trị Lớp học (Teacher Classroom APIs)
*Base path:* `/api/teacher/classes` (Bảo vệ RBAC: `require_roles(["teacher", "creator", "admin"])`)

1. **`POST /api/teacher/classes`**: Tạo lớp học mới.
   - *Input:* `{ name: str, description?: str, grade?: int }`
   - *Logic:*
     - Kiểm tra quyền sở hữu và số lượng lớp tối đa từ `platform_settings`.
     - Sinh mã `class_code` an toàn 6 ký tự (bảng ký tự loại bỏ `0, O, 1, I, L`), vòng lặp kiểm tra collision.
     - Tạo bản ghi `Classroom`, lưu `teacher_id = current_user.id`.
   - *Output:* Thông tin lớp học kèm `class_code`, `share_url`.
2. **`GET /api/teacher/classes`**: Danh sách lớp do chính giáo viên sở hữu.
   - *IDOR Protection:* Luôn lọc `filter(Classroom.teacher_id == current_user.id)`.
   - *Output:* Danh sách lớp kèm số học sinh (`member_count`), số hoạt động đang chạy (`active_activities_count`).
3. **`GET /api/teacher/classes/{id}`**: Chi tiết 1 lớp học.
   - *Output:* Thông tin lớp, danh sách thành viên `members` (tên, ngày vào, trạng thái), danh sách `activities`.
4. **`PATCH /api/teacher/classes/{id}`**: Sửa tên, mô tả, khối lớp.
5. **`DELETE /api/teacher/classes/{id}`**: Chuyển trạng thái `status = 'archived'`.

### 3.2. Nhóm API Hoạt động Lớp học (Classroom Activity APIs)
*Base path:* `/api/teacher`

1. **`POST /api/teacher/classes/{id}/activities`**: Tạo hoạt động mới (Giao bài cho lớp).
   - *Input:*
     ```json
     {
       "source_type": "game",
       "source_id": "g1",
       "title": "Ôn tập Logic Tuần 1",
       "description": "Các con hoàn thành trước 18h",
       "allow_guest": true,
       "leaderboard_enabled": true,
       "max_attempts": 3,
       "end_at": "2026-09-30T17:00:00Z"
     }
     ```
   - *Logic Đóng Băng Snapshot Bất Biến:*
     - Xác thực Teacher sở hữu lớp `{id}`.
     - Lấy game từ `source_id`: Kiểm tra game thuộc sở hữu của Teacher hoặc đã mua bản quyền (`Purchase`) hoặc là game public/seed.
     - Truy vấn `GameVersion` mới nhất có `status == 'published'`. Nếu game chưa có snapshot (game cũ), hệ thống tự động chốt snapshot v1 vào `GameVersion`.
     - Gán `snapshot_version_id = published_gv.id`.
     - Sinh mã `activity_code` ngẫu nhiên.
2. **`GET /api/teacher/activities/{id}`**: Xem kết quả hoạt động.
   - *Output:* Bảng tổng hợp học sinh tham gia, điểm số, số lần thử, tiến độ (`completed`, `in_progress`), thời gian hoàn thành.
3. **`POST /api/teacher/activities/{id}/close`**: Đóng hoạt động, không cho nộp bài thêm.

### 3.3. Nhóm API Học sinh Tham gia Nhanh (Student Fast Join APIs)
*Base path:* `/api/join` (Public / Semi-public)

1. **`GET /api/join/class/{code}`**: Lấy preview thông tin lớp học.
   - *Public Endpoint:* Không yêu cầu đăng nhập.
   - *Bảo mật riêng tư:* **Chỉ trả về** `class_name`, `teacher_name`, `grade`, danh sách hoạt động đang mở (`active_activities`). **Tuyệt đối không trả về** danh sách bạn học hay thông tin cá nhân của học sinh khác.
2. **`GET /api/join/activity/{code}`**: Lấy preview hoạt động cụ thể.
   - *Output:* Tên hoạt động, tên lớp, giáo viên, cấu hình cho phép guest, hạn chót.
3. **`POST /api/join/class/{code}`**: Tham gia lớp học.
   - *Bắt buộc Auth:* Người dùng đã đăng nhập hoặc đã có phiên Guest.
   - *Idempotent Join:* Kiểm tra `ClassroomMember` đã tồn tại chưa:
     - Nếu đã là thành viên: Trả về thành công và giữ nguyên bản ghi.
     - Nếu chưa: Tạo bản ghi `ClassroomMember`.
4. **`POST /api/join/activity/{code}`**: Tham gia hoạt động.
   - Tự động ghi danh vào `ClassroomMember` (nếu chưa có) và khởi tạo `ActivityParticipant`.

### 3.4. Nhóm API Xác thực Khách (Guest Auth & Account Completion)
*Base path:* `/api/auth`

1. **`POST /api/auth/guest`**: Tạo tài khoản Guest 1-click.
   - *Input:* `{ "display_name": "Nguyễn An" }`
   - *Logic:*
     - Sinh `user_id = f"u_guest_{ts}_{uuid4[:6]}"`.
     - Sinh `username = f"guest_{ts}_{uuid4[:4]}"`.
     - Sinh mật khẩu ngẫu nhiên an toàn và băm bcrypt `password_hash`.
     - Gán `role = "student"`, `is_guest = True`, `name = display_name`.
     - Cấp ví khởi tạo (số dư 0 Sao IQ).
     - Cấp bộ đôi JWT Access Token (24h) + HttpOnly Cookie Refresh Token (7 ngày).
   - *Output:* Session đăng nhập đầy đủ như người dùng chuẩn.
2. **`POST /api/auth/complete-account`**: Nâng cấp tài khoản Khách thành Chính thức.
   - *Input:* `{ "username": "an_nguyen_2017", "password": "securePassword123", "name": "Nguyễn Văn An" }`
   - *Logic:*
     - Xác thực `current_user` từ JWT.
     - Kiểm tra username mới chưa bị ai sử dụng.
     - Cập nhật `username`, `password_hash`, `name`, đổi `is_guest = False`.
     - **Không tạo user mới, không merge dữ liệu:** Toàn bộ lịch sử điểm số, XP, ví và lớp học được bảo tồn nguyên vẹn trên cùng `user.id`.

---

## 4. MA TRẬN PHÂN QUYỀN & CHỐNG TẤN CÔNG BẢO MẬT (AUTHORIZATION MATRIX)

| Endpoint | Quyền hạn tối thiểu | Kiểm tra sở hữu (Ownership Check) | Chống IDOR |
| :--- | :--- | :--- | :--- |
| `POST /api/teacher/classes` | Teacher / Creator / Admin | N/A | Chỉ tạo lớp cho chính mình |
| `GET /api/teacher/classes` | Teacher / Creator / Admin | Tự động lọc theo `teacher_id` | Không thể xem danh sách lớp của GV khác |
| `GET /api/teacher/classes/{id}` | Teacher / Creator / Admin | `Classroom.teacher_id == current_user.id` | Quăng 403 nếu GV khác cố truy cập |
| `POST /api/teacher/classes/{id}/activities` | Teacher / Creator / Admin | Phải là chủ lớp `{id}` | Không thể giao bài vào lớp của GV khác |
| `GET /api/teacher/activities/{id}` | Teacher / Creator / Admin | `Activity.teacher_id == current_user.id` | Không thể xem kết quả bài của GV khác |
| `POST /api/join/class/{code}` | Mọi User (Kể cả Guest) | Class phải có `status == 'active'` | Mã lớp không hợp lệ trả về 404 |
| `POST /api/attempts/submit` | Student / Guest | Gắn `current_user.id` từ JWT | Không thể nộp bài thay tài khoản khác |
| `POST /api/auth/complete-account` | User có `is_guest == True` | Lấy trực tiếp từ JWT `current_user` | Không thể nâng cấp tài khoản của người khác |

---

## 5. THIẾT KẾ GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG (FRONTEND UX)

### 5.1. Luồng Giáo viên: Nguyên tắc "3 Click" (Teacher Workflow)

```
[ Dashboard /teacher ]
         │
         ▼  (Click 1: Bấm "Tạo hoạt động cho lớp")
[ Modal/Wizard Bước 1: Chọn Game ]
- Danh sách Game của tôi
- Game Marketplace đã sở hữu
- Tìm kiếm nhanh theo môn/lớp
         │
         ▼  (Click 2: Chọn Lớp)
- Chọn lớp 3A (hoặc bấm nhanh "Tạo lớp mới")
         │
         ▼  (Click 3: Bấm "Giao bài & Lấy link")
[ Màn hình Chia sẻ Thành công ]
- Class Code to rõ: ABC-123
- Nút "Sao chép Link"
- QR Code hiển thị tại chỗ
- Nút "Theo dõi kết quả học sinh"
```

### 5.2. Luồng Học sinh Tham gia Nhanh (Student Fast Join)

```
[ Mở Link: /join/class/ABC123 ]
         │
         ▼
[ Thẻ Lớp Học Đơn Giản ]
"Lớp 3A — Thầy Hùng"
"Bài tập: Đố Vui Toán Học"
[ Nhập tên của bạn: ............. ]
[ Nút: TIẾP TỤC ]
         │
         ▼
"Bạn đã có tài khoản IQ Kid chưa?"
   ┌────────────────────────────────────────┐
   │ [ Tôi đã có tài khoản ]  -> Nhập MK    │
   │ [ Tôi chưa có tài khoản] -> BẮT ĐẦU NGAY│
   └────────────────────────────────────────┘
         │
         ▼  (Tạo Guest User ngầm trong 300ms)
[ Tự động vào Màn chơi Game thật: PlayGameRoute ]
```

### 5.3. Màn hình `/my` (Guest Account Experience)
- Khi `user.is_guest == True`: Hiển thị Banner nổi bật màu vàng cam trên đầu trang:
  > 🌟 **Bạn đang dùng tài khoản tạm thời!**  
  > *Hãy hoàn thiện tên đăng nhập và mật khẩu để giữ lại toàn bộ cúp vàng, điểm thưởng và kết quả bài học.*  
  > `[ Hoàn thiện tài khoản ngay ]`
- Khi bấm, mở modal cho phép đặt username và password. Sau khi lưu thành công, banner biến mất, tài khoản trở thành tài khoản chính thức.

---

## 6. KẾ HOẠCH KIỂM THỬ TOÀN DIỆN (TEST PLAN)

### 6.1. Kiểm thử Tự động Backend (Pytest)
Tạo file test mới: `backend/tests/test_teacher_classroom.py` bao gồm:
1. `test_teacher_create_classroom_and_code_generation`: Kiểm tra tạo lớp, tính duy nhất của `class_code`.
2. `test_teacher_isolation_idor`: Giáo viên A không thể xem hoặc sửa lớp của Giáo viên B (403/404).
3. `test_create_activity_locks_immutable_snapshot`: Hoạt động tạo ra phải tham chiếu đúng `GameVersion` snapshot. Khi Game gốc bị sửa, snapshot của Activity không đổi.
4. `test_guest_account_creation_and_auto_login`: Tạo tài khoản Guest, nhận JWT, xác minh quyền student.
5. `test_guest_cannot_access_admin_or_teacher`: Guest bị chặn 403 khi truy cập API quản trị.
6. `test_student_join_idempotency`: Học sinh gọi API join nhiều lần không sinh duplicate bản ghi `ClassroomMember`.
7. `test_complete_account_preserves_identity_and_progress`: Nâng cấp Guest thành Normal user, kiểm tra `user.id`, điểm số, lớp học không bị mất.
8. `test_concurrent_join_requests`: Kiểm thử 5 luồng join cùng lúc không gây lỗi DB hay duplicate.

### 6.2. Kiểm thử Frontend & Build Verification
1. `npm run lint`: Xác minh 0 lỗi TypeScript (`tsc --noEmit`).
2. `npm run build`: Đảm bảo bundle Vite hoàn tất không lỗi import.
3. Kiểm thử kịch bản thực tế (Critical UX Scenario):
   - Giáo viên tạo lớp và giao bài trong thời gian ≤ 1 phút.
   - Học sinh mở link, nhập tên, tạo guest và vào chơi game ngay lập tức.

---

## 7. TRẠNG THÁI & BƯỚC THỰC THI TIẾP THEO

- Kế hoạch triển khai đã hoàn tất chi tiết và đáp ứng 100% các tiêu chí kiến trúc trong Master Prompt.
- **Tiếp theo:** Sẵn sàng chuyển sang **Phase 2 — Data Foundation** (Tạo model trong `backend/app/models.py`, viết Alembic migration `0012` và thực thi trên PostgreSQL).
