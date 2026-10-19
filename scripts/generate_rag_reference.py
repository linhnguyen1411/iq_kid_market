import os
import re
import glob
from datetime import datetime

OUTPUT_FILE = "IQ_KID_MARKET_KNOWLEDGE_BASE_RAG.md"

DOCUMENT_GROUPS = [
    {
        "id": "GRP_01_CORE_ARCHITECTURE",
        "title": "1. Kiến Trúc Cốt Lõi, Mô Hình Nội Dung & Teacher Experience",
        "description": "Các tài liệu nền tảng xác định triết lý thiết kế, quy chuẩn Game/Course, Question Bank, tính bất biến của GameVersion và kiểm toán Teacher/Classroom.",
        "files": [
            "README.md",
            "backend/README.md",
            "CONTENT_ARCHITECTURE_AUDIT.md",
            "CONTENT_IMPLEMENTATION_PLAN.md",
            "TEACHER_CLASSROOM_AUDIT.md",
            "TEACHER_CLASSROOM_IMPLEMENTATION_PLAN.md",
        ]
    },
    {
        "id": "GRP_02_SECURITY_REMEDIATION",
        "title": "2. Khắc Phục Lỗ Hổng Bảo Mật & Toàn Vẹn Giao Dịch (R01 - R14)",
        "description": "Báo cáo kiểm toán bảo mật, quy trình sửa chữa triệt để các lỗ hổng P0, bảo mật tài chính ví xu, chống IDOR, ngăn chặn gian lận điểm số.",
        "files": [
            "DEEP_AUDIT_R01_R14_PLAN.md",
            "SECURITY_DATA_TRANSACTION_AUDIT.md",
            "SECURITY_DATA_TRANSACTION_REMEDIATION_REPORT.md",
            "REMEDIATION_REPORT.md",
            "PHASE_0_SECURITY_PLAN.md",
            "PHASE_0_SECURITY_REPORT.md",
            "VERIFICATION_AUDIT.md",
        ]
    },
    {
        "id": "GRP_03_ENGINES_CONTENT_RULES",
        "title": "3. Quy Chuẩn 10 Base Game Engines, Scratch Studio & Tài Nguyên",
        "description": "Định nghĩa chi tiết luật chơi, cấu trúc dữ liệu JSON câu hỏi của 10 Game Engines, bộ thẩm định game_evaluator, hệ thống Scratch Simulator và quản lý Asset.",
        "files": [
            "docs/GAME_ENGINE_RULES.md",
            "docs/SCRATCH_STUDIO_WALKTHROUGH.md",
            "ASSET_GUIDE.md",
        ]
    },
    {
        "id": "GRP_04_AUTH_INFRASTRUCTURE",
        "title": "4. Xác Thực, Phân Quyền (RBAC) & Vận Hành Hệ Thống",
        "description": "Thiết kế hệ thống JWT Access/Refresh tokens, cơ chế mã hóa bcrypt, phân quyền RBAC và hướng dẫn triển khai môi trường máy chủ cục bộ / production.",
        "files": [
            "docs/PLAN_AUTH_SYSTEM.md",
            "docs/DEPLOY_LOCAL_GUIDE.md",
        ]
    },
    {
        "id": "GRP_05_PHASE_IMPLEMENTATIONS",
        "title": "5. Báo Cáo Triển Khai Thực Tế 8 Giai Đoạn (Phases 1 - 8)",
        "description": "Hồ sơ thực nghiệm chi tiết quá trình hoàn thiện các tính năng cốt lõi: Auth, Ví giao dịch, GameVersion bất biến, Question Bank, Blueprints, MinHash chống trùng lặp, Cổng chất lượng, và AI Factory.",
        "files": sorted(glob.glob("PHASE_*_IMPLEMENTATION_REPORT.md")),
    },
    {
        "id": "GRP_06_TASK_SPECS_PHASE_1",
        "title": "6. Đặc Tả Nhiệm Vụ Kỹ Thuật Giai Đoạn 1 (Phase 1 Tasks)",
        "description": "Checklist và tài liệu đặc tả chi tiết cho toàn bộ các module Backend (BE_01 -> BE_08) và Frontend (FE_01 -> FE_08) của Giai đoạn 1.",
        "files": [
            "docs/tasks/phase_1/00_MASTER_CHECKLIST.md",
            "docs/tasks/phase_1/backend/BE_01_AUTH_JWT_RBAC.md",
            "docs/tasks/phase_1/backend/BE_02_WALLET_PAYMENT_SYSTEM.md",
            "docs/tasks/phase_1/backend/BE_03_GAME_CMS_LEVEL_MANAGEMENT.md",
            "docs/tasks/phase_1/backend/BE_04_AI_GENERATOR_GEMINI_PIPELINE.md",
            "docs/tasks/phase_1/backend/BE_05_ATTEMPTS_SCORING_LEADERBOARD.md",
            "docs/tasks/phase_1/backend/BE_06_SCRATCH_COURSES_LESSONS.md",
            "docs/tasks/phase_1/backend/BE_07_DATABASE_MIGRATIONS_ALEMBIC.md",
            "docs/tasks/phase_1/backend/BE_08_TESTING_PYTEST_CI_PIPELINE.md",
            "docs/tasks/phase_1/frontend/FE_01_APP_REFACTOR_MODULAR_ROUTING.md",
            "docs/tasks/phase_1/frontend/FE_02_AUTH_PROFILE_USER_EXPERIENCE.md",
            "docs/tasks/phase_1/frontend/FE_03_MARKETPLACE_STORE_CHECKOUT.md",
            "docs/tasks/phase_1/frontend/FE_04_GAME_ENGINES_EXPANSION.md",
            "docs/tasks/phase_1/frontend/FE_05_SCRATCH_SIMULATOR_STUDIO.md",
            "docs/tasks/phase_1/frontend/FE_06_LEADERBOARD_ACHIEVEMENTS_UI.md",
            "docs/tasks/phase_1/frontend/FE_07_ADMIN_CMS_STUDIO_AI_CREATOR.md",
            "docs/tasks/phase_1/frontend/FE_08_RESPONSIVE_PWA_SOUND_SYSTEM.md",
        ]
    },
    {
        "id": "GRP_07_TASK_SPECS_PHASE_2",
        "title": "7. Đặc Tả Nhiệm Vụ Kỹ Thuật Giai Đoạn 2 (Phase 2 Tasks)",
        "description": "Checklist và đặc tả các tính năng nâng cao: Thanh toán VietQR, Review/Rating, Daily Quests, Vòng quay may mắn, Parent Portal, Real-time PVP và Tối ưu hiệu năng.",
        "files": [
            "docs/tasks/phase_2/00_MASTER_CHECKLIST_PHASE_2.md",
            "docs/tasks/phase_2/backend/BE_09_VIETQR_PAYMENT_ORDER_MANAGEMENT.md",
            "docs/tasks/phase_2/backend/BE_10_REVIEWS_RATINGS_FEEDBACK_SYSTEM.md",
            "docs/tasks/phase_2/backend/BE_11_DAILY_QUESTS_LOGIN_REWARDS.md",
            "docs/tasks/phase_2/backend/BE_12_PARENT_PORTAL_SCREEN_TIME_CONTROLS.md",
            "docs/tasks/phase_2/backend/BE_13_AI_PIPELINE_CACHING_CURRICULUM_VALIDATION.md",
            "docs/tasks/phase_2/backend/BE_14_REALTIME_MULTIPLAYER_PVP_ROOMS.md",
            "docs/tasks/phase_2/backend/BE_15_LIGHTWEIGHT_CACHING_RATE_LIMITING.md",
            "docs/tasks/phase_2/backend/BE_16_STRUCTURED_LOGGING_MONITORING_DEVOPS.md",
            "docs/tasks/phase_2/frontend/FE_09_HQ_SOUND_SYSTEM_BGM_PLAYER.md",
            "docs/tasks/phase_2/frontend/FE_10_REVIEWS_RATINGS_UI_WISHLIST.md",
            "docs/tasks/phase_2/frontend/FE_11_DAILY_QUESTS_LUCKY_WHEEL_UI.md",
            "docs/tasks/phase_2/frontend/FE_12_PARENT_PORTAL_CHILD_ANALYTICS_UI.md",
            "docs/tasks/phase_2/frontend/FE_13_STUDIO_CMS_FULL_12_ENGINES_EDITOR.md",
            "docs/tasks/phase_2/frontend/FE_14_REALTIME_PVP_ARENA_BATTLE_UI.md",
            "docs/tasks/phase_2/frontend/FE_15_SMART_SEARCH_AI_RECOMMENDATIONS.md",
            "docs/tasks/phase_2/frontend/FE_16_I18N_PERFORMANCE_ACCESSIBILITY.md",
        ]
    }
]

def make_slug(name):
    clean = re.sub(r'[^a-zA-Z0-9_]', '_', name.lower())
    clean = re.sub(r'_+', '_', clean).strip('_')
    return clean

def extract_tags_and_summary(filepath, content):
    filename = os.path.basename(filepath)
    lower_content = content.lower()
    
    tags = ["#iq-kids-market"]
    if "auth" in lower_content or "jwt" in lower_content or "bcrypt" in lower_content:
        tags.append("#auth")
        tags.append("#jwt")
    if "wallet" in lower_content or "sao iq" in lower_content or "purchase" in lower_content:
        tags.append("#wallet")
        tags.append("#payment")
    if "security" in lower_content or "remediation" in lower_content or "idor" in lower_content or "r01" in lower_content:
        tags.append("#security")
        tags.append("#remediation")
    if "question" in lower_content or "bank" in lower_content:
        tags.append("#question-bank")
    if "game" in lower_content or "engine" in lower_content or "levels" in lower_content:
        tags.append("#game-engine")
    if "scratch" in lower_content or "sb3" in lower_content:
        tags.append("#scratch")
    if "teacher" in lower_content or "classroom" in lower_content or "assignment" in lower_content or "guest" in lower_content:
        tags.append("#classroom")
        tags.append("#teacher")
        tags.append("#guest-account")
    if "alembic" in lower_content or "migration" in lower_content or "schema" in lower_content:
        tags.append("#database")
        tags.append("#alembic")
    if "test" in lower_content or "pytest" in lower_content:
        tags.append("#testing")
        
    first_lines = [line.strip() for line in content.splitlines() if line.strip() and not line.startswith('#')]
    summary = " ".join(first_lines[:3]) if first_lines else "Tài liệu kỹ thuật hệ thống IQ Kid Market."
    if len(summary) > 250:
        summary = summary[:247] + "..."
        
    return list(dict.fromkeys(tags)), summary

def build_rag_corpus():
    out = []
    
    # Master Header
    out.append("# TƯ LIỆU THAM CHIẾU HỆ THỐNG TOÀN DIỆN CHO RAG (IQ KID MARKET KNOWLEDGE BASE)")
    out.append("")
    out.append(f"> **Mã tài liệu:** `KB-IQKIDS-RAG-2026`  ")
    out.append(f"> **Thời điểm hợp nhất:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}  ")
    out.append(f"> **Phạm vi hợp nhất:** Toàn bộ 59 tài nguyên markdown kỹ thuật, kiến trúc, kiểm toán bảo mật, quy chuẩn game engines, báo cáo 8 phase và đặc tả module của IQ Kid Market.  ")
    out.append(f"> **Mục đích:** Cung cấp tri thức bối cảnh hoàn chỉnh, có cấu trúc ngữ nghĩa cao (Semantic Chunking & Metadata Tags) cho các mô hình ngôn ngữ lớn (LLM), Agent Coding, và hệ thống truy xuất thông tin RAG.")
    out.append("")
    out.append("---")
    out.append("")
    
    # Executive System Architecture Principles
    out.append("## NGUYÊN TẮC KIẾN TRÚC BẤT BIẾN CỦA HỆ THỐNG (GOLDEN RULES)")
    out.append("")
    out.append("""1. **Teacher = Creator**: Vai trò Giáo viên và Tác giả sáng tạo được hợp nhất trong kiến trúc (`role in ['teacher', 'creator']`), sử dụng chung giao diện Studio, Question Bank và hệ thống Game. Không tạo duplicate bảng User hay Teacher.
2. **Phân hệ độc lập Marketplace vs Training Course**: Marketplace Game (`models.Game`) và Scratch Training Courses (`models.ScratchCourse`) là hai hệ thống tách biệt, có bảng mua quyền riêng (`Purchase` vs `CoursePurchase`).
3. **Question Bank là Canonical Reusable Layer**: Ngân hàng câu hỏi (`models.Question`) lưu trữ nội dung độc lập chuẩn hóa với cơ chế dual-hashing (ngăn trùng lặp) và phân quyền hiển thị (`private` vs `system`). Không biến Question Bank thành runtime dependency làm chậm lúc chơi game.
4. **Game Đã Xuất Bản Là Snapshot Bất Biến**: Mọi game được xuất bản đều có bản chụp cố định tại `models.GameVersion` (`status='published'`). Khi gán bài học (`Assignment`), hệ thống khóa trực tiếp vào `game_version_id`. Mọi chỉnh sửa sau đó của tác giả chỉ sinh draft mới, không làm thay đổi bài đang học của học sinh.
5. **Chấm Điểm & Trọng Tài Hoàn Toàn Server-side**: Toàn bộ 10 Base Game Engines được chấm điểm tập trung tại máy chủ (`backend/app/game_evaluator.py`). Client tuyệt đối không được tự ý quyết định điểm số (`score`), hoàn thành (`completed`), hay phần thưởng (`xpAwarded`, `coinReward`).
6. **Làm Sạch Đáp Án Cho Học Sinh (Learner Sanitization)**: Khi học sinh hoặc khách vãng lai gọi API chi tiết game hoặc bài học, máy chủ tự động lọc sạch các trường nhạy cảm (`correct_answer`, `matched_pairs`, `solution_order`...) qua `schemas.sanitize_game_levels_for_learner`.
7. **Bảo Toàn Giao Dịch Ví Xu (Pessimistic Locking)**: Mọi giao dịch nạp xu, trừ tiền mua game, hoặc chia sẻ doanh thu 80% cho Creator bắt buộc dùng khóa hàng bi quan `with_for_update()` trong cùng 1 ACID transaction.
8. **Guest Account Là User Thật Có Credential**: Khách tham gia nhanh (Fast Join) được tạo trực tiếp dưới dạng bản ghi trong bảng `users` (`role='student'`, `is_guest=True`). Mọi tiến trình học, điểm số, XP, ví và lớp học đều gắn với `user.id`. Nâng cấp tài khoản chỉ là hoàn thiện thông tin, không merge 2 user.
""")
    out.append("---")
    out.append("")
    
    # Master Table of Contents
    out.append("## MỤC LỤC TỔNG HỢP CÁC TÀI LIỆU (MASTER TABLE OF CONTENTS)")
    out.append("")
    
    file_counter = 0
    for grp in DOCUMENT_GROUPS:
        out.append(f"### {grp['title']}")
        out.append(f"*{grp['description']}*")
        out.append("")
        for fpath in grp["files"]:
            file_counter += 1
            fname = os.path.basename(fpath)
            anchor = make_slug(f"doc_{file_counter}_{fname}")
            out.append(f"- [{file_counter:02d}. `{fname}`](#{anchor}) — `{fpath}`")
        out.append("")
        
    out.append("---")
    out.append("")
    
    # Main Content of All Groups
    doc_index = 0
    for grp in DOCUMENT_GROUPS:
        out.append(f"# {grp['title'].upper()}")
        out.append("")
        out.append(f"> **Mã nhóm:** `{grp['id']}`  ")
        out.append(f"> **Mô tả:** {grp['description']}")
        out.append("")
        
        for fpath in grp["files"]:
            doc_index += 1
            if not os.path.exists(fpath):
                continue
                
            with open(fpath, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
                
            fname = os.path.basename(fpath)
            anchor = make_slug(f"doc_{doc_index}_{fname}")
            tags, summary = extract_tags_and_summary(fpath, content)
            tag_str = " ".join([f"`{t}`" for t in tags])
            
            out.append(f"<a id=\"{anchor}\"></a>")
            out.append(f"## {doc_index:02d}. TÀI LIỆU: `{fname}`")
            out.append("")
            out.append(f"- **Đường dẫn gốc:** `{fpath}`")
            out.append(f"- **Mã định danh RAG:** `DOC_{doc_index:03d}_{make_slug(fname).upper()}`")
            out.append(f"- **Thẻ từ khóa (Tags):** {tag_str}")
            out.append(f"- **Tóm lược nội dung:** {summary}")
            out.append("")
            out.append("### NỘI DUNG CHI TIẾT TÀI LIỆU:")
            out.append("")
            
            # Normalize markdown headings inside document so it fits hierarchically
            # We indent headers by 2 hashes (e.g. # -> ###, ## -> ####)
            lines = content.splitlines()
            normalized_lines = []
            in_code_block = False
            for line in lines:
                if line.strip().startswith("```"):
                    in_code_block = not in_code_block
                    normalized_lines.append(line)
                elif not in_code_block and line.startswith("#"):
                    # Increase level
                    m = re.match(r'^(#+)\s*(.*)$', line)
                    if m:
                        hashes, text = m.groups()
                        new_hashes = "#" * min(6, len(hashes) + 2)
                        normalized_lines.append(f"{new_hashes} {text}")
                    else:
                        normalized_lines.append(line)
                else:
                    normalized_lines.append(line)
                    
            out.append("\n".join(normalized_lines))
            out.append("")
            out.append("---")
            out.append("")
            
    # Final write
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(out))
        
    sz = os.path.getsize(OUTPUT_FILE)
    print(f"✅ Đã tạo thành công {OUTPUT_FILE} ({sz:,} bytes, {doc_index} tài liệu đã được tích hợp chuẩn hóa RAG).")

if __name__ == "__main__":
    build_rag_corpus()
