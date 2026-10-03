# BÁO CÁO KIỂM TOÁN KIẾN TRÚC CLASSROOM 2.0 (PHASE T11 AUDIT ONLY)
# IQ KID MARKET — CLASSROOM 2.0 ARCHITECTURAL AUDIT & DEEP ANALYSIS

**Branch:** `feature/teacher-experience-classroom-mvp`  
**Ngày thực hiện:** 2026-10-03  
**Chế độ:** AUDIT ONLY (Strictly No Code Modification, No DB Migration)

---

## 1. EXECUTIVE SUMMARY (TÓM TẮT ĐIỀU HÀNH)

Sau khi hoàn thành **Phase T9 (Product QA)** và **Phase T10 (Teacher Content Experience)**, hệ thống IQ Kid Market đã thiết lập vững chắc "Golden Path" giúp giáo viên:
1. Tạo lớp học và nhận mã lớp 6 ký tự an toàn.
2. Giao bài tập từ 10 Base Game Engines với quy trình Progressive Disclosure ≤ 1 phút.
3. Tự động đóng băng nội dung vào bản chụp `GameVersion` bất biến.
4. Cho phép học sinh tham gia tức thì bằng cơ chế 1-Click Guest Onboarding và nâng cấp tài khoản bảo toàn danh tính.

Tuy nhiên, khi số lượng học sinh trong lớp tăng lên (20 - 40 em) và số lượng hoạt động bài tập tích lũy theo tuần/tháng, kiến trúc Classroom hiện tại bộc lộ nhiều điểm nghẽn về **khả năng vận hành thực tế (Operational Classroom Management)**:
- **Thiếu quản trị thành viên lớp:** Giáo viên chưa có quyền kích (remove) học sinh khỏi lớp, chưa có cơ chế đổi tên hiển thị (display name) cho học sinh nhầm lẫn hoặc trùng tên.
- **Vấn đề ngữ nghĩa điểm số (Score Semantics):** Bảng `ActivityParticipant.score` hiện đang cộng dồn (`score = score + attempt_score`) thay vì lưu Best Score hoặc Latest Score, dẫn đến việc học sinh làm bài nhiều lần sẽ có điểm cao đột biến không phản ánh đúng năng lực.
- **Thiếu phân loại trạng thái học sinh chưa làm bài:** Giáo viên chỉ thấy danh sách những em *đã tham gia bài tập* trong `ActivityParticipant`, không thấy được danh sách những em *trong lớp nhưng chưa bao giờ bấm vào làm bài* (Not Started / Missing).
- **Vấn đề hiệu năng N+1:** Endpoint danh sách lớp `/api/teacher/classes` và chi tiết lớp `/api/teacher/classes/{id}` đang thực hiện truy vấn đếm lặp trong vòng for (`m_count`, `act_count`, `p_count`, `done_count`), gây suy giảm tốc độ khi giáo viên quản lý nhiều lớp.
- **Vòng đời hoạt động bài tập chưa hoàn thiện:** Hoạt động chỉ có trạng thái `active` và `closed`, thiếu trạng thái `archived` (để ẩn bài tập cũ mà vẫn giữ báo cáo) và thiếu chức năng mở lại bài tập (`reopen`) hoặc gia hạn hạn nộp (`extend deadline`).

---

## 2. CURRENT ARCHITECTURE & DOCUMENT VERIFICATION

### 2.1. Đối chiếu tài liệu hiện có trong Repository
- `TEACHER_CLASSROOM_AUDIT.md`: **FOUND** (Ghi nhận kiến trúc nền tảng T1-T7).
- `TEACHER_CLASSROOM_IMPLEMENTATION_PLAN.md`: **FOUND** (Kế hoạch triển khai T1-T7).
- `PHASE_T8_E2E_AUDIT.md` & `PHASE_T8_E2E_REPORT.md`: **FOUND** (Báo cáo nghiệm thu E2E).
- `PHASE_T9_PRODUCT_QA.md` & `PHASE_T9_PRODUCT_QA_REPORT.md`: **FOUND** (Báo cáo kiểm thử luồng sản phẩm).
- `T10_TEACHER_CONTENT_AUDIT.md` & `PHASE_T10_IMPLEMENTATION_REPORT.md`: **FOUND** (Báo cáo T10 Teacher Content Experience).
- `PHASE_0_SECURITY_REPORT.md` & `SECURITY_DATA_TRANSACTION_AUDIT.md`: **FOUND** (Kiểm toán bảo mật R01-R14).
- `VERIFICATION_AUDIT.md` & `CONTENT_ARCHITECTURE_AUDIT.md`: **FOUND** (Kiến trúc 10 base engines & snapshot).

### 2.2. Kiểm tra Source Code thực tế (Source of Truth)
Source code phản ánh chính xác các cơ chế đã chạy:
- `backend/app/models.py`: Đã có các model `Classroom`, `ClassroomMember`, `ClassroomActivity`, `ActivityParticipant`, `GameVersion`.
- `backend/app/routers/classrooms.py`: Đã có các route quản lý lớp, giao bài có chống duplicate, xem chi tiết hoạt động.
- `backend/app/routers/join.py`: Đã có cơ chế join class và join activity cho cả user chính thức và Guest.
- `backend/app/routers/attempts.py`: Đã hỗ trợ ghi nhận `activity_id` vào `Attempt` và cập nhật `ActivityParticipant`.

---

## 3. DATABASE MODEL & ACTUAL RELATIONSHIP MAPPING

### 3.1. Sơ đồ thực thể thực tế (Entity Relationship Diagram)

```
                       ┌─────────────────────────┐
                       │          User           │
                       │─────────────────────────│
                       │ PK id                   │
                       │    username (unique)    │
                       │    role (teacher/stud)  │
                       │    is_guest (boolean)   │
                       └────────────┬────────────┘
                                    │
       ┌────────────────────────────┼────────────────────────────┐
       │ (teacher_id)               │ (user_id)                  │ (creator_id)
       ▼                            ▼                            ▼
┌───────────────┐          ┌──────────────────┐          ┌───────────────┐
│   Classroom   │          │ ClassroomMember  │          │     Game      │
│───────────────│          │──────────────────│          │───────────────│
│ PK id         │ 1      N │ PK id            │          │ PK id         │
│    teacher_id ├─────────►│ FK classroom_id │          │    creator_id │
│    class_code │ (CASCADE)│ FK user_id       │          │    template...│
│    status     │          │    display_name  │          └───────┬───────┘
│    grade      │          │    status        │                  │ 1
└──────┬────────┘          └──────────────────┘                  │
       │ 1                                                       │ N (CASCADE)
       │ N (CASCADE)                                             ▼
       ▼                                                 ┌───────────────┐
┌───────────────────┐                                    │  GameVersion  │
│ ClassroomActivity │                                    │───────────────│
│───────────────────│                                    │ PK id         │
│ PK id             │                                    │ FK game_id    │
│ FK classroom_id   │                                    │    version_num│
│ FK teacher_id     │                                    │    levels     │
│ FK snapshot_gv_id ├───────────────────────────────────►│    status     │
│    activity_code  │ (SET NULL)                         └───────────────┘
│    max_attempts   │                                            ▲
│    status         │                                            │ (SET NULL)
└────────┬──────────┘                                            │
         │ 1                                                     │
         │ N (CASCADE)                                           │
         ▼                                                       │
┌─────────────────────┐       1       N ┌────────────────────────┴─┐
│ ActivityParticipant ├────────────────►│         Attempt          │
│─────────────────────│ (by activity_id)│──────────────────────────│
│ PK id               │                 │ PK id                    │
│ FK activity_id      │                 │ FK user_id               │
│ FK classroom_id     │                 │ FK game_id               │
│ FK user_id          │                 │ FK game_version_id       │
│    status           │                 │ FK activity_id           │
│    score            │                 │    level_num             │
│    attempt_count    │                 │    score, completed      │
└─────────────────────┘                 └──────────────────────────┘
```

### 3.2. Bảng phân tích chi tiết Schema (Model vs Migration 0012)

| Table | Primary Key | Foreign Keys & Cascade | Unique Constraints | Indexes | Nullable vs Default |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`classrooms`** | `id` (String 50) | `teacher_id` -> `users.id` (ON DELETE CASCADE) | `uq_classroom_class_code` (`class_code`) | `teacher_id`, `class_code`, `status`, `grade` | `description`, `grade` nullable; `status` default 'active' |
| **`classroom_members`** | `id` (String 60) | `classroom_id` -> `classrooms.id` (CASCADE)<br>`user_id` -> `users.id` (CASCADE) | `uq_classroom_member` (`classroom_id`, `user_id`) | `classroom_id`, `user_id` | `display_name` not null; `status` default 'active'; `join_method` default 'code' |
| **`classroom_activities`** | `id` (String 50) | `classroom_id` -> `classrooms.id` (CASCADE)<br>`teacher_id` -> `users.id` (CASCADE)<br>`snapshot_version_id` -> `game_versions.id` (SET NULL) | `uq_activity_code` (`activity_code`) | `classroom_id`, `teacher_id`, `activity_code`, `source_id`, `source_type`, `status` | `description`, `snapshot_version_id`, `start_at`, `end_at` nullable; `max_attempts` default 0 (unlimited) |
| **`activity_participants`**| `id` (String 80) | `activity_id` -> `classroom_activities.id` (CASCADE)<br>`classroom_id` -> `classrooms.id` (CASCADE)<br>`user_id` -> `users.id` (CASCADE) | `uq_activity_participant` (`activity_id`, `user_id`) | `activity_id`, `classroom_id`, `user_id`, `status` | `first_attempt_at`, `last_attempt_at`, `completed_at` nullable; `score` default 0; `status` default 'joined' |
| **`attempts`** | `id` (String 50) | `user_id` -> `users.id` (CASCADE)<br>`game_id` -> `games.id` (CASCADE)<br>`game_version_id` -> `game_versions.id` (SET NULL)<br>`activity_id` -> `classroom_activities.id` (SET NULL) | None | `user_id`, `game_id`, `activity_id`, `created_at`, `score` | `game_version_id`, `activity_id` nullable |

---

## 4. CLASSROOM LIFECYCLE AUDIT

### Current State Machine:
Hiện tại lớp học chỉ có 2 trạng thái: `active` và `archived`.

```
[Khởi tạo POST /classes] ──► ACTIVE (Sinh class_code duy nhất, nhận học sinh)
                                │
                                │ PATCH /classes/{id} (status="archived")
                                │ hoặc DELETE /classes/{id}
                                ▼
                             ARCHIVED (Lưu trữ lớp)
```

### Đánh giá các câu hỏi vòng đời:
1. **Classroom tạo thế nào?** Giáo viên gọi `POST /api/teacher/classes` với `name`, `description`, `grade`. Hệ thống sinh mã 6 ký tự ngẫu nhiên từ alphabet an toàn (`SAFE_ALPHABET`).
2. **Teacher có thể sửa name/description/grade không?** Có, thông qua `PATCH /api/teacher/classes/{id}`.
3. **Teacher có thể regenerate class code không?** **CHƯA CÓ**. Nếu mã lớp bị rò rỉ cho học sinh lạ bên ngoài, giáo viên không có cách nào đặt lại mã mới mà phải tạo lại cả lớp.
4. **Class code có hạn dùng (expiration) không?** **KHÔNG**. Mã lớp tồn tại vĩnh viễn cho đến khi lớp bị chuyển sang `archived`.
5. **Lớp archived học sinh còn join được không?** **KHÔNG**. Trong `backend/app/routers/join.py:145`, query lọc điều kiện `status == 'active'`. Nếu lớp đã `archived`, học sinh nhập mã sẽ nhận lỗi `404 Not Found`.

---

## 5. MEMBER MANAGEMENT AUDIT

### 5.1. Quy trình học sinh tham gia lớp:
- Học sinh nhập mã tại `/join/class/{code}`.
- Nếu là Guest: Tự động sinh `User` (is_guest=True) + cấp JWT + tạo `ClassroomMember`.
- Nếu đã đăng nhập: Tự động ghi danh `ClassroomMember`.
- **Tính lũy đẳng:** `UniqueConstraint("classroom_id", "user_id")` bảo đảm không bao giờ sinh duplicate member.

### 5.2. Tính liên tục danh tính (Identity Continuity):
- Khi Guest nâng cấp tài khoản qua `POST /api/auth/complete-account`:
  - `user.id` giữ nguyên 100%.
  - Bảng `ClassroomMember` và `ActivityParticipant` liên kết theo `user_id`, do đó không bị đứt gãy dữ liệu.
  - Giáo viên vẫn nhìn thấy tiến độ và điểm số bình thường.

### 5.3. Các lỗ hổng quản lý thành viên (Member Gaps):
- **Không có API xóa học sinh khỏi lớp (Remove Member):** Nếu một học sinh vào nhầm lớp hoặc dùng tên phản cảm, giáo viên hoàn toàn bất lực, không thể xóa học sinh ra khỏi danh sách lớp.
- **Không có API cập nhật display name học sinh:** Giáo viên không thể đính chính tên học sinh (ví dụ "Bé Bi" -> "Nguyễn Văn An").
- **Học sinh không có chức năng tự rời lớp (Leave Classroom).**

---

## 6. ACTIVITY LIFECYCLE AUDIT

### 6.1. Trạng thái hoạt động hiện tại:
Bảng `classroom_activities` có trường `status` với 3 giá trị cho phép trong schema: `draft`, `active`, `closed`.
Tuy nhiên trong thực tế:
- Khi tạo mới qua `POST /classes/{id}/activities`: Trạng thái luôn mặc định là `active`. Không có bước lưu `draft`.
- Khi đóng qua `POST /activities/{id}/close`: Trạng thái chuyển thành `closed`.
- Học sinh không thể nộp bài vào activity có status != `active`.

### 6.2. Thiếu sót trong vòng đời Activity:
- **Thiếu Reopen:** Giáo viên lỡ tay bấm đóng bài hoặc muốn mở lại cho học sinh làm bù thì không có API mở lại bài (`reopen`).
- **Thiếu Archive Activity:** Bài tập đã kết thúc nhiều tuần vẫn nằm lẫn trong danh sách hoạt động, gây rối mắt.
- **Thiếu Duplicate / Reuse:** Muốn giao lại một bài tập tương tự cho lớp khác hoặc học kỳ mới, giáo viên phải thực hiện lại toàn bộ quy trình từ đầu.

---

## 7. RESULTS MODEL & SEMANTICS AUDIT

### 7.1. Ba tầng dữ liệu kết quả:
1. **`ClassroomMember`**: Nguồn chân lý về việc ai thuộc lớp học nào.
2. **`ActivityParticipant`**: Nguồn chân lý về việc ai đã *bắt đầu/tham gia bài tập nào*, trạng thái bài làm (`joined` | `in_progress` | `completed`), điểm số hiển thị và số lần nộp.
3. **`Attempt`**: Nguồn chân lý lịch sử chấm điểm chi tiết (Audit Trail) cho từng câu hỏi, từng màn chơi, gắn với `clientAttemptId` và `snapshot_version_id`.

### 7.2. Lỗ hổng nghiêm trọng về Ngữ nghĩa Điểm số (Score Semantics Flaw):
Trong `backend/app/routers/attempts.py:357`:
```python
participant.attempt_count = (participant.attempt_count or 0) + 1
participant.last_attempt_at = now_dt
participant.score = (participant.score or 0) + score  # <-- BUG LOGIC: CỘNG DỒN
```
**Hậu quả:**
Nếu bài tập có tối đa 100 điểm, học sinh làm lần 1 được 80 điểm, làm lần 2 được 70 điểm. Thay vì lưu điểm cao nhất (80) hoặc điểm mới nhất (70), hệ thống lại cộng dồn thành `150 điểm`. Điều này vi phạm nghiêm trọng tính sư phạm của trường học.

---

## 8. BẢNG PHÂN TÍCH LỖ HỔNG & PHÁT HIỆN CHI TIẾT (FINDINGS REGISTER)

| ID | Mức độ | Hiện trạng | Bằng chứng (Source Code) | Hậu quả / Rủi ro | Khuyến nghị giải quyết | Phạm vi |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **HIGH** | Teacher không có quyền loại bỏ học sinh (Kick / Remove Member) | `backend/app/routers/classrooms.py` không có route `DELETE /classes/{id}/members/{user_id}` | Học sinh lạ nhập bừa mã lớp hoặc tài khoản spam không thể bị xóa bỏ. | Bổ sung API xóa thành viên và cập nhật status `left` / xóa record. | **T11.3 (P0)** |
| **DATA-01**| **HIGH** | Điểm số trong ActivityParticipant bị cộng dồn tích lũy | `backend/app/routers/attempts.py:357`: `participant.score = (participant.score or 0) + score` | Học sinh thử lại nhiều lần có điểm số vượt mức trần, làm sai lệch bảng xếp hạng lớp. | Chuẩn hóa quy tắc tính điểm: Lưu Best Score hoặc Latest Score (hoặc tính lại từ max attempt). | **T11.4 (P0)** |
| **UX-01** | **MEDIUM**| Giáo viên không biết học sinh nào trong lớp CHƯA làm bài | `ActivityDetailPage.tsx:74` chỉ render danh sách từ `data.participants` | Báo cáo lớp chỉ hiển thị các em đã bấm làm; giáo viên không nhắc nhở được học sinh chưa làm bài. | Ghép outer join giữa `ClassroomMember` và `ActivityParticipant` để hiển thị trạng thái `Chưa bắt đầu` (Not Started). | **T11.4 (P1)** |
| **PERF-01**| **MEDIUM**| Truy vấn N+1 tại danh sách lớp và danh sách hoạt động | `classrooms.py:140-141` và `classrooms.py:195-198` gọi query count lặp trong vòng for | Tăng độ trễ backend khi giáo viên có 5+ lớp và 20+ hoạt động. | Sử dụng `GROUP BY` hoặc SQL aggregation subquery để đếm thành viên và hoạt động trong 1 query. | **T11.5 (P1)** |
| **LIFEC-01**| **LOW** | Hoạt động đã đóng không thể mở lại (Cannot Reopen Activity) | `classrooms.py:640` chỉ có `close_activity`, không có `reopen` | Giáo viên lỡ tay đóng bài không thể mở lại cho học sinh làm bù. | Bổ sung API `POST /activities/{id}/reopen` và cập nhật `status = 'active'`. | **T11.2 (P1)** |
| **LIFEC-02**| **LOW** | Không có cơ chế đổi mã lớp (Regenerate Class Code) | `classrooms.py` thiếu action đổi code | Khi mã lớp bị rò rỉ ra bên ngoài, không có cách chặn người lạ tham gia ngoài việc archive lớp. | Bổ sung API `POST /classes/{id}/regenerate-code` có xác thực quyền giáo viên. | **T11.1 (P2)** |

---

## 9. AUTHORIZATION & IDOR AUDIT MATRIX

| Endpoint | HTTP Method | Vai trò cho phép | Kiểm tra quyền sở hữu (Ownership Check) | Kết luận IDOR |
| :--- | :--- | :--- | :--- | :--- |
| `/api/teacher/classes` | POST | teacher, creator, admin | Gán cứng `teacher_id = current_user.id` | **AN TOÀN** |
| `/api/teacher/classes` | GET | teacher, creator, admin | Filter `teacher_id == current_user.id` (Admin xem all) | **AN TOÀN** |
| `/api/teacher/classes/{id}` | GET | teacher, creator, admin | `c.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |
| `/api/teacher/classes/{id}` | PATCH | teacher, creator, admin | `c.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |
| `/api/teacher/classes/{id}` | DELETE | teacher, creator, admin | `c.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |
| `/api/teacher/classes/{id}/activities` | POST | teacher, creator, admin | Kiểm tra quyền sở hữu lớp + quyền sở hữu game | **AN TOÀN** |
| `/api/teacher/activities/{id}` | GET | teacher, creator, admin | `act.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |
| `/api/teacher/activities/{id}` | PATCH | teacher, creator, admin | `act.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |
| `/api/teacher/activities/{id}/close` | POST | teacher, creator, admin | `act.teacher_id != current_user.id` -> 403 Forbidden | **AN TOÀN** |

> **Đánh giá IDOR:** 100% các endpoint giáo viên hiện hành đều thực thi kiểm tra ownership (`teacher_id == current_user.id`). Không thể dùng JWT của giáo viên A để xem/sửa lớp hay hoạt động của giáo viên B.

---

## 10. GUEST SECURITY & ANSWER PRIVACY

1. **Guest Isolation:**
   - Guest có role `student` và cờ `is_guest = True`.
   - Guest bị chặn hoàn toàn tại middleware `require_roles(["teacher", "creator", "admin"])`.
   - Guest không thể truy cập dashboard `/teacher`, không thể tạo bài, không thể xem thông tin học sinh khác.
2. **Answer Leakage Prevention:**
   - Mọi luồng tải dữ liệu câu hỏi cho học sinh (`/api/join/activity/{code}` và `/api/games/{id}`) đều chạy qua bộ lọc `sanitize_game_levels_for_learner`.
   - Đáp án bí mật (`answer`, `result`, `pairs`, `correct_order`) bị bóc tách ở tầng backend trước khi gửi JSON về browser.

---

## 11. IMMUTABLE SNAPSHOT & WALLET BOUNDARY AUDIT

1. **GameVersion Snapshot:**
   - Khi tạo bài tập, backend truy xuất `GameVersion` published hiện tại và gán vào `ClassroomActivity.snapshot_version_id`.
   - Khi học sinh làm bài hoặc giáo viên xem lại kết quả, bài thi luôn tải câu hỏi từ snapshot này. Nếu sau này tác giả sửa game gốc sang phiên bản 2 hay 3, bài tập của lớp vẫn giữ nguyên vẹn 100%.
2. **Marketplace & Wallet Isolation:**
   - Việc giao bài tập cho lớp **hoàn toàn độc lập** với ví tiền của học sinh. Học sinh làm bài tập không bị trừ Sao IQ, không tạo giao dịch `Purchase`.
   - Giáo viên giao game của chính mình hoặc game có sẵn trên hệ thống không bị trừ tiền ví (chỉ có thiết lập hệ thống `classroom_price_stars` nếu admin bật tính năng thu phí mở lớp).

---

## 12. MOBILE & ACCESSIBILITY AUDIT

### 12.1. Mobile Responsiveness:
- Giao diện `TeacherDashboardPage.tsx` và `ClassroomDetailPage.tsx` đã có responsive cơ bản với CSS Tailwind grid/flex.
- **Điểm yếu:** Bảng danh sách thành viên và bảng điểm trên màn hình điện thoại (< 640px) sử dụng bảng `<table>` có thanh cuộn ngang `overflow-x-auto`. Trải nghiệm trên điện thoại xem bảng ngang bị gò bó, cần chuyển đổi sang dạng thẻ danh sách (Card layout) khi ở màn hình nhỏ.

### 12.2. Accessibility (A11y):
- Nút bấm và input cơ bản có `aria-label` hoặc label văn bản rõ ràng.
- Điểm cần cải thiện: Bảng dữ liệu thiếu `caption` hoặc `aria-describedby`, trạng thái badge màu sắc (xanh/đỏ/vàng) cần kèm icon và chữ tương phản cao để hỗ trợ người dùng khiếm thị màu.

---

## 13. TỔNG KẾT PHẠM VI KHUYẾN NGHỊ CHO T11 (PROPOSED T11 SCOPE)

### Nhóm P0 — Security & Data Integrity (Bắt buộc):
1. **Sửa quy tắc tính điểm `ActivityParticipant.score`:** Chuyển từ cộng dồn sang Best Score / Latest Score hợp lý.
2. **Bổ sung API loại bỏ thành viên (Remove Student):** Cho phép giáo viên xóa học sinh khỏi lớp học, bảo vệ quyền riêng tư và an toàn lớp học.

### Nhóm P1 — Core Teacher Management UX:
1. **Báo cáo tiến độ đầy đủ (Classroom Activity Matrix):** Hiển thị danh sách toàn bộ học sinh trong lớp phân loại theo 3 nhóm: *Đã hoàn thành*, *Đang làm dở*, *Chưa bắt đầu*.
2. **Vòng đời hoạt động bài tập hoàn chỉnh:** Thêm chức năng Mở lại bài tập (`reopen`) và Gia hạn thời gian (`extend deadline`).
3. **Tối ưu hóa hiệu năng truy vấn:** Loại bỏ N+1 query tại dashboard và trang chi tiết lớp học.

### Nhóm P2 — Convenience Actions:
1. **Đặt lại mã lớp (Regenerate Class Code):** Giúp giáo viên đổi mã mới khi mã cũ bị lộ.
2. **Giao diện Responsive Card Layout cho Mobile:** Tự động chuyển bảng điểm sang thẻ bài học sinh trên điện thoại.

### Nhóm P3 — Explicitly Deferred (Hoàn toàn ngoài scope T11):
- Real-time websocket classroom / Live board.
- Điểm danh nâng cao (Attendance tracking).
- Thu phí học phí lớp học (Classroom Monetization / Subscriptions).
- Tích hợp AI chấm bài hoặc sinh đề trực tiếp trong lớp học.
- Động cơ Lập trình Scratch và Coding.

---

*Báo cáo kiểm toán kết thúc. Không có bất kỳ dòng source code hoặc cơ sở dữ liệu nào bị thay đổi.*
