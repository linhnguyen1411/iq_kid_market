"""
Exam Review (Ôn thi) Router.
- Giáo viên/Admin tạo đề 30 câu trắc nghiệm (25 phút): tự soạn câu hỏi hoặc lấy ngẫu nhiên từ ngân hàng câu hỏi
  (giáo viên: ngân hàng cá nhân; admin: toàn hệ thống).
- Giáo viên giao đề cho lớp thông qua hoạt động lớp học (source_type='exam') và theo dõi tiến độ làm bài.
- Học sinh làm bài với danh sách câu hỏi (đã làm / chưa làm), đồng hồ 25 phút do server kiểm soát,
  tự nộp khi hết giờ, tổng kết & tính điểm thang 10.
"""

import random
import re
import time
import uuid
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import distinct, func, or_
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth_utils import get_current_user_required, require_roles
from ..content_hasher import compute_dual_hashes
from ..database import get_db
from ..sanitizer import sanitize_text
from .classrooms import generate_unique_activity_code

router = APIRouter(tags=["exams"])

MANAGER_ROLES = ["teacher", "admin"]
_OPTION_PREFIX_RE = re.compile(r"^([a-f])\s*[\.\):\-]\s*", re.IGNORECASE)


# ==================== HELPERS: MCQ NORMALIZATION ====================

def _normalize_mcq_data(data) -> Optional[tuple[list[str], int, Optional[str]]]:
    """Chuẩn hóa câu hỏi ngân hàng về dạng trắc nghiệm (options + answer_index). Trả về None nếu không hợp lệ."""
    if not isinstance(data, dict):
        return None
    options_raw = data.get("options")
    if not isinstance(options_raw, list) or len(options_raw) < 2:
        return None
    options = [str(o).strip() for o in options_raw]
    if any(not o for o in options):
        return None
    answer_raw = data.get("answer")
    answer = str(answer_raw).strip() if answer_raw is not None else ""
    if not answer:
        return None

    low_opts = [o.lower() for o in options]
    low_ans = answer.lower()
    answer_index = None
    if low_ans in low_opts:
        answer_index = low_opts.index(low_ans)
    else:
        letter = None
        m = _OPTION_PREFIX_RE.match(answer)
        if m:
            letter = m.group(1).lower()
        elif len(answer) == 1 and answer.isalpha():
            letter = low_ans
        if letter and "a" <= letter <= "f":
            idx = ord(letter) - ord("a")
            if 0 <= idx < len(options):
                answer_index = idx
        if answer_index is None:
            for i, o in enumerate(low_opts):
                if (
                    o.startswith(f"{low_ans}.")
                    or o.startswith(f"{low_ans})")
                    or o.startswith(f"{low_ans}:")
                    or o.startswith(f"{low_ans} ")
                ):
                    answer_index = i
                    break
    if answer_index is None:
        return None

    explanation_raw = data.get("explanation") or data.get("hint")
    explanation = str(explanation_raw).strip() if explanation_raw else None
    return options, answer_index, explanation


def _bank_base_query(db: Session, user: models.User):
    q = db.query(models.Question).filter(func.coalesce(models.Question.status, "") != "archived")
    if user.role != "admin":
        # Giáo viên chỉ lấy từ ngân hàng câu hỏi cá nhân (do chính mình tạo)
        q = q.filter(models.Question.creator_id == user.id)
    return q


def _bank_item(q: models.Question) -> Optional[schemas.ExamBankItemOut]:
    norm = _normalize_mcq_data(q.data)
    if not norm:
        return None
    options, answer_index, explanation = norm
    return schemas.ExamBankItemOut(
        id=q.id,
        prompt=q.prompt,
        options=options,
        answer_index=answer_index,
        explanation=explanation,
        grade=q.grade,
        subject=q.subject,
        topic=q.topic,
        difficulty=q.difficulty or 1,
        engine_code=q.engine_code or "quiz",
        creator_id=q.creator_id,
    )


# ==================== HELPERS: EXAM SERIALIZATION ====================

def _serialize_exam(db: Session, exam: models.Exam, include_questions: bool = False):
    assigned = (
        db.query(models.ClassroomActivity)
        .filter_by(source_type="exam", source_id=exam.id)
        .count()
    )
    base = dict(
        id=exam.id,
        title=exam.title,
        description=exam.description,
        subject=exam.subject,
        grade=exam.grade,
        creator_id=exam.creator_id,
        creator_name=exam.creator.name if exam.creator else None,
        duration_minutes=exam.duration_minutes or schemas.EXAM_DURATION_MINUTES,
        question_count=exam.question_count or schemas.EXAM_QUESTION_COUNT,
        status=exam.status,
        assigned_count=assigned,
        created_at=exam.created_at,
        updated_at=exam.updated_at,
    )
    if include_questions:
        base["questions"] = [
            schemas.ExamQuestionOut(
                id=q.id,
                order_num=q.order_num,
                source=q.source,
                bank_question_id=q.bank_question_id,
                prompt=q.prompt,
                options=[str(o) for o in (q.options or [])],
                answer_index=q.answer_index,
                explanation=q.explanation,
                points=q.points or 1,
            )
            for q in sorted(exam.questions, key=lambda x: x.order_num)
        ]
        return schemas.ExamDetailOut(**base)
    return schemas.ExamOut(**base)


def _get_exam_for_manage(db: Session, exam_id: str, user: models.User) -> models.Exam:
    exam = db.get(models.Exam, exam_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề ôn thi!")
    if user.role != "admin" and exam.creator_id != user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền truy cập đề ôn thi này!")
    return exam


def _save_manual_to_bank(
    db: Session,
    user: models.User,
    prompt: str,
    options: list[str],
    answer_index: int,
    explanation: Optional[str],
    grade: Optional[int],
    subject: Optional[str],
) -> models.Question:
    """Lưu câu tự soạn vào ngân hàng câu hỏi (giáo viên: private, admin: system) kèm chống trùng lặp."""
    data = {"options": options, "answer": options[answer_index]}
    if explanation:
        data["explanation"] = explanation
    c_hash, n_hash = compute_dual_hashes("quiz", prompt, data)

    scope_q = db.query(models.Question).filter(models.Question.normalized_hash == n_hash)
    if user.role == "admin":
        scope_q = scope_q.filter(models.Question.visibility == "system")
    else:
        scope_q = scope_q.filter(models.Question.creator_id == user.id)
    existing = scope_q.first()
    if existing:
        return existing

    now = datetime.utcnow()
    q = models.Question(
        id=f"q_{uuid.uuid4().hex[:12]}",
        engine_code="quiz",
        grade=grade,
        subject=subject,
        topic=subject or "Ôn thi",
        skill="Ôn thi",
        difficulty=1,
        prompt=prompt,
        data=data,
        content_hash=c_hash,
        normalized_hash=n_hash,
        creator_id=user.id,
        source_game_id=None,
        source_game_version=None,
        visibility="system" if user.role == "admin" else "private",
        status="ready",
        usage_count=1,
        created_at=now,
        updated_at=now,
    )
    db.add(q)
    db.flush()
    return q


def _build_exam_questions(
    db: Session,
    user: models.User,
    items: list[schemas.ExamQuestionIn],
    exam_id: str,
    grade: Optional[int],
    subject: Optional[str],
    save_to_bank: bool,
) -> list[models.ExamQuestion]:
    """Kiểm tra toàn bộ câu hỏi trước (không ghi DB nếu có lỗi), sau đó mới chốt bản sao & cập nhật usage_count."""
    expected = schemas.EXAM_QUESTION_COUNT
    if len(items) != expected:
        raise HTTPException(
            status_code=400,
            detail=f"Đề ôn thi phải có đúng {expected} câu hỏi (hiện có {len(items)} câu).",
        )

    resolved: list[dict] = []
    seen_bank_ids: set[str] = set()

    for idx, item in enumerate(items, start=1):
        if item.bank_question_id:
            bq_id = str(item.bank_question_id).strip()
            if bq_id in seen_bank_ids:
                raise HTTPException(status_code=400, detail=f"Câu {idx}: câu hỏi ngân hàng '{bq_id}' bị lặp lại trong đề!")
            seen_bank_ids.add(bq_id)
            bq = db.get(models.Question, bq_id)
            if not bq or (bq.status or "") == "archived":
                raise HTTPException(status_code=400, detail=f"Câu {idx}: không tìm thấy câu hỏi ngân hàng '{bq_id}'!")
            if user.role != "admin" and bq.creator_id != user.id:
                raise HTTPException(
                    status_code=403,
                    detail=f"Câu {idx}: câu hỏi '{bq_id}' không thuộc ngân hàng cá nhân của bạn!",
                )
            norm = _normalize_mcq_data(bq.data)
            if not norm:
                raise HTTPException(
                    status_code=400,
                    detail=f"Câu {idx}: câu hỏi ngân hàng '{bq_id}' không có dạng trắc nghiệm hợp lệ (cần 'options' và 'answer').",
                )
            options, answer_index, explanation = norm
            resolved.append({
                "kind": "bank",
                "bank_question": bq,
                "prompt": bq.prompt,
                "options": options,
                "answer_index": answer_index,
                "explanation": explanation,
            })
            continue

        prompt = sanitize_text(item.prompt or "")
        if not prompt:
            raise HTTPException(status_code=400, detail=f"Câu {idx}: nội dung câu hỏi không được để trống!")
        raw_options = item.options or []
        if len(raw_options) < 2 or len(raw_options) > 6:
            raise HTTPException(status_code=400, detail=f"Câu {idx}: cần từ 2 đến 6 lựa chọn!")
        options = [sanitize_text(str(o)) for o in raw_options]
        if any(not o for o in options):
            raise HTTPException(status_code=400, detail=f"Câu {idx}: lựa chọn đáp án không được để trống!")
        if len({o.lower() for o in options}) != len(options):
            raise HTTPException(status_code=400, detail=f"Câu {idx}: các lựa chọn không được trùng nhau!")
        if item.answer_index is None or not isinstance(item.answer_index, int) or not (0 <= item.answer_index < len(options)):
            raise HTTPException(status_code=400, detail=f"Câu {idx}: cần chọn đáp án đúng!")
        explanation = sanitize_text(item.explanation) if item.explanation else None
        resolved.append({
            "kind": "manual",
            "prompt": prompt,
            "options": options,
            "answer_index": item.answer_index,
            "explanation": explanation,
        })

    built: list[models.ExamQuestion] = []
    for idx, entry in enumerate(resolved, start=1):
        if entry["kind"] == "bank":
            bq = entry["bank_question"]
            bq.usage_count = (bq.usage_count or 0) + 1
            built.append(models.ExamQuestion(
                id=f"exq_{uuid.uuid4().hex[:12]}",
                exam_id=exam_id,
                order_num=idx,
                source="bank",
                bank_question_id=bq.id,
                prompt=entry["prompt"],
                options=entry["options"],
                answer_index=entry["answer_index"],
                explanation=entry["explanation"],
                points=1,
            ))
        else:
            if save_to_bank:
                _save_manual_to_bank(
                    db, user, entry["prompt"], entry["options"],
                    entry["answer_index"], entry["explanation"], grade, subject,
                )
            built.append(models.ExamQuestion(
                id=f"exq_{uuid.uuid4().hex[:12]}",
                exam_id=exam_id,
                order_num=idx,
                source="manual",
                bank_question_id=None,
                prompt=entry["prompt"],
                options=entry["options"],
                answer_index=entry["answer_index"],
                explanation=entry["explanation"],
                points=1,
            ))
    return built


# ==================== 1. QUẢN LÝ ĐỀ ÔN THI (TEACHER / ADMIN) ====================

@router.get("/api/exams", response_model=list[schemas.ExamOut])
def list_exams(
    include_archived: bool = Query(default=False),
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Danh sách đề ôn thi: giáo viên xem đề của mình; admin xem toàn bộ hệ thống."""
    q = db.query(models.Exam).options(joinedload(models.Exam.creator))
    if current_user.role != "admin":
        q = q.filter(models.Exam.creator_id == current_user.id)
    if not include_archived:
        q = q.filter(models.Exam.status != "archived")
    exams = q.order_by(models.Exam.created_at.desc()).all()
    return [_serialize_exam(db, e) for e in exams]


@router.post("/api/exams", response_model=schemas.ExamDetailOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: schemas.ExamCreateIn,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Tạo đề ôn thi mới: bắt buộc đúng 30 câu, thời gian làm bài 25 phút."""
    title = sanitize_text(payload.title or "")
    if not title:
        raise HTTPException(status_code=400, detail="Tiêu đề đề ôn thi không được để trống!")
    description = sanitize_text(payload.description) if payload.description else None
    subject = sanitize_text(payload.subject) if payload.subject else None

    exam_id = f"exm_{uuid.uuid4().hex[:12]}"
    questions = _build_exam_questions(
        db, current_user, payload.questions, exam_id,
        payload.grade, subject, payload.save_to_bank,
    )

    now = datetime.utcnow()
    exam = models.Exam(
        id=exam_id,
        title=title,
        description=description,
        subject=subject,
        grade=payload.grade,
        creator_id=current_user.id,
        duration_minutes=schemas.EXAM_DURATION_MINUTES,
        question_count=schemas.EXAM_QUESTION_COUNT,
        status="published",
        created_at=now,
        updated_at=now,
    )
    db.add(exam)
    db.flush()
    for q in questions:
        db.add(q)
    db.commit()
    db.refresh(exam)
    return _serialize_exam(db, exam, include_questions=True)


@router.get("/api/exams/bank", response_model=schemas.ExamBankListOut)
def list_exam_bank(
    grade: Optional[int] = None,
    subject: Optional[str] = None,
    topic: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(default=200, ge=1, le=500),
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Ngân hàng câu hỏi trắc nghiệm dùng để ra đề: giáo viên chỉ thấy câu của mình; admin thấy toàn hệ thống."""
    q = _bank_base_query(db, current_user)
    if grade is not None:
        q = q.filter(models.Question.grade == grade)
    if subject:
        q = q.filter(models.Question.subject == subject)
    if topic:
        q = q.filter(models.Question.topic.ilike(f"%{topic}%"))
    if search:
        pat = f"%{search}%"
        q = q.filter(or_(models.Question.prompt.ilike(pat), models.Question.topic.ilike(pat)))

    items: list[schemas.ExamBankItemOut] = []
    for row in q.order_by(models.Question.created_at.desc()).all():
        item = _bank_item(row)
        if not item:
            continue
        items.append(item)
        if len(items) >= limit:
            break
    return schemas.ExamBankListOut(items=items, total=len(items))


@router.get("/api/exams/bank/random", response_model=schemas.ExamBankListOut)
def random_exam_bank(
    count: int = Query(default=schemas.EXAM_QUESTION_COUNT, ge=1, le=schemas.EXAM_QUESTION_COUNT),
    grade: Optional[int] = None,
    subject: Optional[str] = None,
    topic: Optional[str] = None,
    search: Optional[str] = None,
    exclude_ids: Optional[str] = None,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Bốc ngẫu nhiên câu hỏi trắc nghiệm từ ngân hàng (theo phạm vi vai trò) để đưa vào đề."""
    q = _bank_base_query(db, current_user)
    if grade is not None:
        q = q.filter(models.Question.grade == grade)
    if subject:
        q = q.filter(models.Question.subject == subject)
    if topic:
        q = q.filter(models.Question.topic.ilike(f"%{topic}%"))
    if search:
        pat = f"%{search}%"
        q = q.filter(or_(models.Question.prompt.ilike(pat), models.Question.topic.ilike(pat)))

    exclude = {x.strip() for x in (exclude_ids or "").split(",") if x.strip()}
    eligible: list[schemas.ExamBankItemOut] = []
    for row in q.all():
        if row.id in exclude:
            continue
        item = _bank_item(row)
        if item:
            eligible.append(item)

    picked = random.sample(eligible, min(count, len(eligible)))
    return schemas.ExamBankListOut(items=picked, total=len(eligible))


@router.get("/api/exams/classrooms", response_model=list[schemas.ExamClassroomOut])
def list_classrooms_for_exam(
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Danh sách lớp có thể giao đề: giáo viên lấy lớp của mình, admin lấy toàn bộ lớp đang hoạt động."""
    q = db.query(models.Classroom).filter(models.Classroom.status == "active")
    if current_user.role != "admin":
        q = q.filter(models.Classroom.teacher_id == current_user.id)
    classrooms = q.options(joinedload(models.Classroom.teacher)).order_by(models.Classroom.created_at.desc()).all()
    if not classrooms:
        return []
    c_ids = [c.id for c in classrooms]
    counts = dict(
        db.query(models.ClassroomMember.classroom_id, func.count(models.ClassroomMember.id))
        .filter(models.ClassroomMember.classroom_id.in_(c_ids), models.ClassroomMember.status == "active")
        .group_by(models.ClassroomMember.classroom_id)
        .all()
    )
    return [
        schemas.ExamClassroomOut(
            id=c.id,
            name=c.name,
            class_code=c.class_code,
            grade=c.grade,
            status=c.status,
            teacher_id=c.teacher_id,
            teacher_name=c.teacher.name if c.teacher else None,
            member_count=counts.get(c.id, 0),
        )
        for c in classrooms
    ]


@router.get("/api/exams/{exam_id}", response_model=schemas.ExamDetailOut)
def get_exam(
    exam_id: str,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    exam = _get_exam_for_manage(db, exam_id, current_user)
    return _serialize_exam(db, exam, include_questions=True)


@router.put("/api/exams/{exam_id}", response_model=schemas.ExamDetailOut)
def update_exam(
    exam_id: str,
    payload: schemas.ExamUpdateIn,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Cập nhật đề ôn thi. Nếu đề đã có học sinh làm bài thì không cho thay đổi câu hỏi."""
    exam = _get_exam_for_manage(db, exam_id, current_user)
    if exam.status == "archived":
        raise HTTPException(status_code=400, detail="Đề ôn thi đã bị lưu trữ, không thể chỉnh sửa!")

    new_title = None
    if payload.title is not None:
        new_title = sanitize_text(payload.title or "")
        if not new_title:
            raise HTTPException(status_code=400, detail="Tiêu đề đề ôn thi không được để trống!")

    new_questions = None
    if payload.questions is not None:
        attempt_count = db.query(models.ExamAttempt).filter_by(exam_id=exam.id).count()
        if attempt_count > 0:
            raise HTTPException(
                status_code=400,
                detail="Đề đã có học sinh làm bài, không thể thay đổi câu hỏi. Hãy tạo đề mới!",
            )
        target_grade = payload.grade if payload.grade is not None else exam.grade
        target_subject = sanitize_text(payload.subject) if payload.subject is not None else exam.subject
        new_questions = _build_exam_questions(
            db, current_user, payload.questions, exam.id,
            target_grade, target_subject, payload.save_to_bank,
        )

    if new_title is not None:
        exam.title = new_title
    if payload.description is not None:
        exam.description = sanitize_text(payload.description) or None
    if payload.subject is not None:
        exam.subject = sanitize_text(payload.subject) or None
    if payload.grade is not None:
        exam.grade = payload.grade

    if new_questions is not None:
        db.query(models.ExamQuestion).filter_by(exam_id=exam.id).delete(synchronize_session=False)
        db.flush()
        for q in new_questions:
            db.add(q)

    exam.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(exam)
    return _serialize_exam(db, exam, include_questions=True)


@router.delete("/api/exams/{exam_id}")
def delete_exam(
    exam_id: str,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Xóa an toàn: đề đã giao lớp sẽ được lưu trữ (archived); đề chưa giao thì xóa vĩnh viễn."""
    exam = _get_exam_for_manage(db, exam_id, current_user)
    assigned = (
        db.query(models.ClassroomActivity)
        .filter_by(source_type="exam", source_id=exam.id)
        .count()
    )
    if assigned > 0:
        exam.status = "archived"
        exam.updated_at = datetime.utcnow()
        db.commit()
        return {
            "message": "Đề ôn thi đã được giao lớp nên được lưu trữ (archived) thay vì xóa cứng.",
            "id": exam.id,
            "status": "archived",
        }
    db.delete(exam)
    db.commit()
    return {"message": "Xóa đề ôn thi thành công", "id": exam_id, "status": "deleted"}


@router.post("/api/exams/{exam_id}/assign", response_model=schemas.ExamAssignOut, status_code=status.HTTP_201_CREATED)
def assign_exam(
    exam_id: str,
    payload: schemas.ExamAssignIn,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Giao đề ôn thi cho lớp học (tạo Hoạt động lớp học source_type='exam' với mã ACT để học sinh tham gia)."""
    exam = _get_exam_for_manage(db, exam_id, current_user)
    if exam.status == "archived":
        raise HTTPException(status_code=400, detail="Đề ôn thi đã bị lưu trữ, không thể giao lớp!")
    if len(exam.questions) != schemas.EXAM_QUESTION_COUNT:
        raise HTTPException(
            status_code=400,
            detail=f"Đề ôn thi phải có đủ {schemas.EXAM_QUESTION_COUNT} câu hỏi trước khi giao lớp!",
        )

    classroom = db.get(models.Classroom, payload.classroom_id)
    if not classroom:
        raise HTTPException(status_code=404, detail="Không tìm thấy lớp học!")
    if current_user.role != "admin" and classroom.teacher_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền giao đề vào lớp học này!")
    if classroom.status != "active":
        raise HTTPException(status_code=400, detail="Lớp học đã đóng, không thể giao đề!")

    clean_title = sanitize_text(payload.title or exam.title)
    if not clean_title:
        raise HTTPException(status_code=400, detail="Tiêu đề hoạt động không được để trống!")

    now = datetime.utcnow()
    clean_max_attempts = max(0, payload.max_attempts or 0)
    # Chống double-click tạo trùng cùng cấu hình, nhưng vẫn cho phép giao lại với thiết lập khác
    recent = (
        db.query(models.ClassroomActivity)
        .filter(
            models.ClassroomActivity.classroom_id == classroom.id,
            models.ClassroomActivity.source_type == "exam",
            models.ClassroomActivity.source_id == exam.id,
            models.ClassroomActivity.title == clean_title,
            models.ClassroomActivity.allow_guest == payload.allow_guest,
            models.ClassroomActivity.max_attempts == clean_max_attempts,
            models.ClassroomActivity.created_at >= now - timedelta(seconds=5),
        )
        .first()
    )
    if recent and recent.end_at != payload.end_at:
        recent = None
    if recent:
        activity = recent
    else:
        activity = models.ClassroomActivity(
            id=f"act_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}",
            classroom_id=classroom.id,
            teacher_id=classroom.teacher_id,
            source_type="exam",
            source_id=exam.id,
            snapshot_version_id=None,
            title=clean_title,
            description=sanitize_text(payload.description) if payload.description else (exam.description or None),
            status="active",
            activity_code=generate_unique_activity_code(db),
            allow_guest=payload.allow_guest,
            leaderboard_enabled=False,
            max_attempts=max(0, payload.max_attempts or 0),
            start_at=now,
            end_at=payload.end_at,
            created_at=now,
        )
        db.add(activity)
        db.commit()
        db.refresh(activity)

    return schemas.ExamAssignOut(
        activity_id=activity.id,
        activity_code=activity.activity_code,
        classroom_id=classroom.id,
        classroom_name=classroom.name,
        exam_id=exam.id,
        title=activity.title,
        status=activity.status,
        allow_guest=activity.allow_guest,
        max_attempts=activity.max_attempts,
        end_at=activity.end_at,
    )


@router.get("/api/exams/{exam_id}/assignments", response_model=list[schemas.ExamAssignmentOut])
def list_exam_assignments(
    exam_id: str,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Các lớp đã được giao đề ôn thi này (kèm số học sinh đã nộp) để mở bảng theo dõi."""
    exam = _get_exam_for_manage(db, exam_id, current_user)
    acts = (
        db.query(models.ClassroomActivity)
        .filter_by(source_type="exam", source_id=exam.id)
        .order_by(models.ClassroomActivity.created_at.desc())
        .all()
    )
    result: list[schemas.ExamAssignmentOut] = []
    for act in acts:
        classroom = db.get(models.Classroom, act.classroom_id)
        total_students = (
            db.query(models.ClassroomMember)
            .filter_by(classroom_id=act.classroom_id, status="active")
            .count()
        )
        submitted_count = (
            db.query(func.count(distinct(models.ExamAttempt.user_id)))
            .filter(
                models.ExamAttempt.activity_id == act.id,
                models.ExamAttempt.status == "submitted",
            )
            .scalar()
            or 0
        )
        result.append(schemas.ExamAssignmentOut(
            activity_id=act.id,
            activity_code=act.activity_code,
            classroom_id=act.classroom_id,
            classroom_name=classroom.name if classroom else "Lớp học",
            exam_id=exam.id,
            title=act.title,
            description=act.description,
            status=act.status,
            allow_guest=act.allow_guest,
            max_attempts=act.max_attempts or 0,
            end_at=act.end_at,
            created_at=act.created_at,
            submitted_count=submitted_count,
            total_students=total_students,
        ))
    return result


# ==================== 2. CHẤM ĐIỂM & TỔNG KẾT ====================

def _attempts_used_count(db: Session, attempt: models.ExamAttempt) -> int:
    q = db.query(models.ExamAttempt).filter(
        models.ExamAttempt.exam_id == attempt.exam_id,
        models.ExamAttempt.user_id == attempt.user_id,
        models.ExamAttempt.status == "submitted",
    )
    if attempt.activity_id:
        q = q.filter(models.ExamAttempt.activity_id == attempt.activity_id)
    else:
        q = q.filter(models.ExamAttempt.activity_id.is_(None))
    return q.count()


def _finalize_attempt(db: Session, attempt: models.ExamAttempt, auto_submitted: Optional[bool] = None) -> models.ExamAttempt:
    """Chấm điểm & chốt lượt làm bài (idempotent: nếu đã nộp thì trả nguyên trạng)."""
    if attempt.status == "submitted":
        return attempt

    now = datetime.utcnow()
    exam = db.get(models.Exam, attempt.exam_id)
    questions = sorted(exam.questions, key=lambda x: x.order_num) if exam else []
    answers = {
        a.exam_question_id: a
        for a in db.query(models.ExamAnswer).filter_by(attempt_id=attempt.id).all()
    }

    correct = 0
    for q in questions:
        ans = answers.get(q.id)
        is_ok = bool(ans is not None and ans.selected_index is not None and ans.selected_index == q.answer_index)
        if ans is not None:
            ans.is_correct = is_ok
        if is_ok:
            correct += 1

    total = len(questions) or attempt.question_count or schemas.EXAM_QUESTION_COUNT
    duration_min = (exam.duration_minutes if exam else None) or schemas.EXAM_DURATION_MINUTES
    attempt.status = "submitted"
    attempt.question_count = total
    attempt.correct_count = correct
    attempt.score = round(correct * 10.0 / total, 1) if total else 0.0
    attempt.submitted_at = now
    attempt.auto_submitted = bool(auto_submitted if auto_submitted is not None else (now > attempt.expires_at))
    elapsed = int((now - attempt.started_at).total_seconds()) if attempt.started_at else 0
    attempt.time_spent_sec = max(0, min(elapsed, duration_min * 60))

    if attempt.activity_id:
        act = db.get(models.ClassroomActivity, attempt.activity_id)
        participant = (
            db.query(models.ActivityParticipant)
            .filter_by(activity_id=attempt.activity_id, user_id=attempt.user_id)
            .first()
        )
        if not participant and act:
            mem = (
                db.query(models.ClassroomMember)
                .filter_by(classroom_id=act.classroom_id, user_id=attempt.user_id)
                .first()
            )
            user = db.get(models.User, attempt.user_id)
            participant = models.ActivityParticipant(
                id=f"ap_{act.id}_{attempt.user_id}",
                activity_id=act.id,
                classroom_id=act.classroom_id,
                user_id=attempt.user_id,
                display_name=(mem.display_name if mem else None) or (user.name if user else None) or attempt.display_name or "Học sinh",
                status="completed",
                score=0,
                attempt_count=0,
                first_attempt_at=attempt.started_at,
                last_attempt_at=now,
                completed_at=now,
            )
            db.add(participant)
            db.flush()
        if participant:
            participant.attempt_count = (participant.attempt_count or 0) + 1
            if not participant.first_attempt_at:
                participant.first_attempt_at = attempt.started_at
            participant.last_attempt_at = now
            participant.score = max(participant.score or 0, int(attempt.score + 0.5))
            participant.status = "completed"
            if not participant.completed_at:
                participant.completed_at = now

    db.commit()
    db.refresh(attempt)
    return attempt


def _build_result(db: Session, attempt: models.ExamAttempt) -> schemas.ExamAttemptResultOut:
    exam = db.get(models.Exam, attempt.exam_id)
    act = db.get(models.ClassroomActivity, attempt.activity_id) if attempt.activity_id else None
    questions = sorted(exam.questions, key=lambda x: x.order_num) if exam else []
    answers = {
        a.exam_question_id: a
        for a in db.query(models.ExamAnswer).filter_by(attempt_id=attempt.id).all()
    }
    review: list[schemas.ExamQuestionReviewOut] = []
    for q in questions:
        ans = answers.get(q.id)
        selected = ans.selected_index if ans is not None else None
        review.append(schemas.ExamQuestionReviewOut(
            id=q.id,
            order_num=q.order_num,
            prompt=q.prompt,
            options=[str(o) for o in (q.options or [])],
            correct_index=q.answer_index,
            selected_index=selected,
            is_correct=bool(selected is not None and selected == q.answer_index),
            explanation=q.explanation,
        ))

    attempts_used = _attempts_used_count(db, attempt)
    max_attempts = act.max_attempts if act else 0
    can_retry = (max_attempts == 0) or (attempts_used < max_attempts)

    return schemas.ExamAttemptResultOut(
        attempt_id=attempt.id,
        exam_id=attempt.exam_id,
        activity_id=attempt.activity_id,
        title=exam.title if exam else "Đề ôn thi",
        status=attempt.status,
        question_count=attempt.question_count or len(questions),
        correct_count=attempt.correct_count,
        score=attempt.score,
        duration_minutes=(exam.duration_minutes if exam else None) or schemas.EXAM_DURATION_MINUTES,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        submitted_at=attempt.submitted_at,
        auto_submitted=attempt.auto_submitted,
        time_spent_sec=attempt.time_spent_sec,
        attempts_used=attempts_used,
        max_attempts=max_attempts,
        can_retry=can_retry,
        review=review,
    )


def _build_state(
    db: Session,
    attempt: models.ExamAttempt,
    exam: models.Exam,
    act: models.ClassroomActivity,
    participant: Optional[models.ActivityParticipant],
    now: datetime,
) -> schemas.ExamAttemptStateOut:
    questions = sorted(exam.questions, key=lambda x: x.order_num)
    attempts_used = _attempts_used_count(db, attempt)

    if attempt.status == "submitted":
        result = _build_result(db, attempt)
        return schemas.ExamAttemptStateOut(
            attempt_id=attempt.id,
            exam_id=exam.id,
            activity_id=attempt.activity_id,
            title=exam.title,
            status="submitted",
            duration_minutes=exam.duration_minutes or schemas.EXAM_DURATION_MINUTES,
            question_count=len(questions) or exam.question_count,
            started_at=attempt.started_at,
            expires_at=attempt.expires_at,
            server_time=now,
            attempts_used=result.attempts_used,
            max_attempts=result.max_attempts,
            questions=[],
            result=result,
        )

    answers = {
        a.exam_question_id: a.selected_index
        for a in db.query(models.ExamAnswer).filter_by(attempt_id=attempt.id).all()
    }
    return schemas.ExamAttemptStateOut(
        attempt_id=attempt.id,
        exam_id=exam.id,
        activity_id=attempt.activity_id,
        title=exam.title,
        status="in_progress",
        duration_minutes=exam.duration_minutes or schemas.EXAM_DURATION_MINUTES,
        question_count=len(questions) or exam.question_count,
        started_at=attempt.started_at,
        expires_at=attempt.expires_at,
        server_time=now,
        attempts_used=attempts_used,
        max_attempts=act.max_attempts or 0,
        questions=[
            schemas.ExamTakeQuestionOut(
                id=q.id,
                order_num=q.order_num,
                prompt=q.prompt,
                options=[str(o) for o in (q.options or [])],
                selected_index=answers.get(q.id),
            )
            for q in questions
        ],
    )


# ==================== 3. HỌC SINH LÀM BÀI ÔN THI ====================

@router.post("/api/exams/activities/{activity_id}/start", response_model=schemas.ExamAttemptStateOut)
def start_exam_attempt(
    activity_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Bắt đầu (hoặc tiếp tục) lượt làm đề ôn thi gắn với hoạt động lớp học."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act or act.source_type != "exam":
        raise HTTPException(status_code=404, detail="Không tìm thấy đề ôn thi cho hoạt động này!")
    if act.status != "active":
        raise HTTPException(status_code=400, detail="Hoạt động ôn thi này hiện đã đóng!")
    now = datetime.utcnow()
    if act.end_at and now > act.end_at:
        raise HTTPException(status_code=400, detail="Hoạt động ôn thi này đã hết hạn!")

    if current_user.role == "teacher":
        raise HTTPException(
            status_code=403,
            detail="Tài khoản Giáo viên không thể làm bài ôn thi với vai trò học sinh.",
        )

    exam = db.get(models.Exam, act.source_id)
    if not exam or exam.status == "archived":
        raise HTTPException(status_code=404, detail="Đề ôn thi không tồn tại hoặc đã bị lưu trữ!")

    member = (
        db.query(models.ClassroomMember)
        .filter_by(classroom_id=act.classroom_id, user_id=current_user.id)
        .first()
    )
    if not member or member.status in ["removed", "blocked"]:
        raise HTTPException(
            status_code=403,
            detail="Em cần tham gia lớp học bằng mã hoạt động trước khi làm bài ôn thi!",
        )

    participant = (
        db.query(models.ActivityParticipant)
        .filter_by(activity_id=act.id, user_id=current_user.id)
        .first()
    )
    if not participant:
        participant = models.ActivityParticipant(
            id=f"ap_{act.id}_{current_user.id}",
            activity_id=act.id,
            classroom_id=act.classroom_id,
            user_id=current_user.id,
            display_name=member.display_name or current_user.name or "Học sinh",
            status="joined",
            score=0,
            attempt_count=0,
        )
        db.add(participant)
        db.flush()

    # Kiểm tra lượt đang làm dở
    attempt = (
        db.query(models.ExamAttempt)
        .filter_by(exam_id=exam.id, activity_id=act.id, user_id=current_user.id, status="in_progress")
        .order_by(models.ExamAttempt.started_at.desc())
        .first()
    )
    if attempt:
        if now > attempt.expires_at:
            _finalize_attempt(db, attempt, auto_submitted=True)
        return _build_state(db, attempt, exam, act, participant, now)

    if act.max_attempts and act.max_attempts > 0 and (participant.attempt_count or 0) >= act.max_attempts:
        raise HTTPException(
            status_code=400,
            detail=f"Bạn đã hết số lần làm bài cho hoạt động này (Tối đa {act.max_attempts} lần)!",
        )

    duration_min = exam.duration_minutes or schemas.EXAM_DURATION_MINUTES
    attempt = models.ExamAttempt(
        id=f"exa_{uuid.uuid4().hex[:16]}",
        exam_id=exam.id,
        activity_id=act.id,
        classroom_id=act.classroom_id,
        user_id=current_user.id,
        display_name=member.display_name or current_user.name or "Học sinh",
        status="in_progress",
        started_at=now,
        expires_at=now + timedelta(minutes=duration_min),
        question_count=len(exam.questions) or exam.question_count,
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _build_state(db, attempt, exam, act, participant, now)


@router.put("/api/exams/attempts/{attempt_id}/answer")
def save_exam_answer(
    attempt_id: str,
    body: schemas.ExamAnswerIn,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Lưu đáp án học sinh chọn (có thể đổi đáp án trước khi nộp). Không cho sửa sau khi hết giờ/đã nộp."""
    attempt = db.get(models.ExamAttempt, attempt_id)
    if not attempt:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt làm bài!")
    if attempt.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền sửa bài làm của người khác!")
    if attempt.status != "in_progress":
        raise HTTPException(status_code=400, detail="Bài làm đã được nộp, không thể thay đổi đáp án!")

    now = datetime.utcnow()
    if now > attempt.expires_at:
        _finalize_attempt(db, attempt, auto_submitted=True)
        raise HTTPException(status_code=400, detail="Đã hết thời gian làm bài! Bài làm đã được nộp tự động.")

    q = db.get(models.ExamQuestion, body.exam_question_id)
    if not q or q.exam_id != attempt.exam_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy câu hỏi trong đề thi!")

    options = q.options or []
    if body.selected_index is not None:
        if not isinstance(body.selected_index, int) or body.selected_index < 0 or body.selected_index >= len(options):
            raise HTTPException(status_code=400, detail="Lựa chọn đáp án không hợp lệ!")

    ans = (
        db.query(models.ExamAnswer)
        .filter_by(attempt_id=attempt.id, exam_question_id=q.id)
        .first()
    )
    if ans:
        ans.selected_index = body.selected_index
        ans.answered_at = now
        ans.is_correct = None
    else:
        ans = models.ExamAnswer(
            id=f"exans_{uuid.uuid4().hex[:16]}",
            attempt_id=attempt.id,
            exam_question_id=q.id,
            selected_index=body.selected_index,
            is_correct=None,
            answered_at=now,
        )
        db.add(ans)

    if attempt.activity_id:
        participant = (
            db.query(models.ActivityParticipant)
            .filter_by(activity_id=attempt.activity_id, user_id=current_user.id)
            .first()
        )
        if participant and participant.status == "joined":
            participant.status = "in_progress"
            participant.last_attempt_at = now

    db.commit()
    return {
        "success": True,
        "exam_question_id": q.id,
        "selected_index": body.selected_index,
        "saved_at": now.isoformat(),
    }


@router.post("/api/exams/attempts/{attempt_id}/submit", response_model=schemas.ExamAttemptResultOut)
def submit_exam_attempt(
    attempt_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Nộp bài & nhận tổng kết (số câu đúng, điểm thang 10, thời gian làm, xem lại từng câu)."""
    attempt = db.get(models.ExamAttempt, attempt_id)
    if not attempt:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt làm bài!")
    if attempt.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền nộp bài làm của người khác!")
    if attempt.status != "submitted":
        _finalize_attempt(db, attempt)
    return _build_result(db, attempt)


@router.get("/api/exams/attempts/{attempt_id}", response_model=schemas.ExamAttemptResultOut)
def get_exam_attempt(
    attempt_id: str,
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Xem lại kết quả một lượt làm: chủ bài làm, hoặc giáo viên quản lý đề/lớp và admin."""
    attempt = db.get(models.ExamAttempt, attempt_id)
    if not attempt:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt làm bài!")

    if attempt.status == "in_progress":
        if current_user.id == attempt.user_id and datetime.utcnow() > attempt.expires_at:
            _finalize_attempt(db, attempt, auto_submitted=True)
        else:
            raise HTTPException(status_code=400, detail="Bài làm chưa được nộp!")

    if current_user.id != attempt.user_id:
        allowed = current_user.role == "admin"
        if not allowed and current_user.role == "teacher":
            exam = db.get(models.Exam, attempt.exam_id)
            if exam and exam.creator_id == current_user.id:
                allowed = True
            if not allowed and attempt.activity_id:
                act = db.get(models.ClassroomActivity, attempt.activity_id)
                if act:
                    classroom = db.get(models.Classroom, act.classroom_id)
                    if act.teacher_id == current_user.id or (classroom and classroom.teacher_id == current_user.id):
                        allowed = True
        if not allowed:
            raise HTTPException(status_code=403, detail="Bạn không có quyền xem bài làm này!")

    return _build_result(db, attempt)


# ==================== 4. GIÁO VIÊN/ADMIN THEO DÕI TÌNH HÌNH LÀM BÀI ====================

@router.get("/api/exams/activities/{activity_id}/results", response_model=schemas.ExamActivityResultsOut)
def get_exam_activity_results(
    activity_id: str,
    current_user: models.User = Depends(require_roles(MANAGER_ROLES)),
    db: Session = Depends(get_db),
):
    """Theo dõi toàn bộ học sinh của lớp cho một đề ôn thi: chưa làm / đang làm / đã nộp, điểm, số lượt."""
    act = db.get(models.ClassroomActivity, activity_id)
    if not act or act.source_type != "exam":
        raise HTTPException(status_code=404, detail="Không tìm thấy hoạt động ôn thi!")

    classroom = db.get(models.Classroom, act.classroom_id)
    if current_user.role != "admin":
        if act.teacher_id != current_user.id and (not classroom or classroom.teacher_id != current_user.id):
            raise HTTPException(status_code=403, detail="Bạn không có quyền xem kết quả đề ôn thi này!")

    exam = db.get(models.Exam, act.source_id)
    if not exam:
        raise HTTPException(status_code=404, detail="Đề ôn thi không tồn tại!")

    # Chốt các lượt đã quá giờ nhưng học sinh không bấm nộp
    now = datetime.utcnow()
    stale_attempts = (
        db.query(models.ExamAttempt)
        .filter(
            models.ExamAttempt.activity_id == act.id,
            models.ExamAttempt.status == "in_progress",
            models.ExamAttempt.expires_at < now,
        )
        .all()
    )
    for stale in stale_attempts:
        _finalize_attempt(db, stale, auto_submitted=True)

    members = (
        db.query(models.ClassroomMember)
        .options(joinedload(models.ClassroomMember.user))
        .filter_by(classroom_id=act.classroom_id, status="active")
        .order_by(models.ClassroomMember.joined_at.asc())
        .all()
    )
    attempts = (
        db.query(models.ExamAttempt)
        .filter_by(activity_id=act.id)
        .order_by(models.ExamAttempt.started_at.desc())
        .all()
    )
    by_user: dict[str, list[models.ExamAttempt]] = {}
    for att in attempts:
        by_user.setdefault(att.user_id, []).append(att)

    items: list[schemas.ExamActivityResultItemOut] = []
    seen_users: set[str] = set()

    def _make_item(user_id: str, display_name: str, username: Optional[str], is_guest: bool) -> schemas.ExamActivityResultItemOut:
        user_attempts = by_user.get(user_id, [])
        submitted = [a for a in user_attempts if a.status == "submitted"]
        in_progress = [a for a in user_attempts if a.status == "in_progress"]
        if submitted:
            item_status = "SUBMITTED"
        elif in_progress:
            item_status = "IN_PROGRESS"
        else:
            item_status = "NOT_STARTED"
        scores = [a.score for a in submitted]
        last_sub = max(submitted, key=lambda x: x.submitted_at or x.started_at) if submitted else None
        last_activity = max((a.submitted_at or a.started_at for a in user_attempts), default=None)
        summaries = [
            schemas.ExamAttemptSummaryOut(
                attempt_id=a.id,
                status=a.status,
                started_at=a.started_at,
                submitted_at=a.submitted_at,
                correct_count=a.correct_count,
                score=a.score,
                auto_submitted=a.auto_submitted,
            )
            for a in sorted(user_attempts, key=lambda x: x.started_at, reverse=True)
        ]
        return schemas.ExamActivityResultItemOut(
            user_id=user_id,
            display_name=display_name,
            username=username,
            is_guest=is_guest,
            status=item_status,
            best_score=max(scores) if scores else None,
            latest_score=last_sub.score if last_sub else None,
            attempt_count=len(submitted),
            last_attempt_at=last_activity,
            submitted_at=last_sub.submitted_at if last_sub else None,
            attempts=summaries,
        )

    for m in members:
        u = m.user
        items.append(_make_item(m.user_id, m.display_name, u.username if u else None, bool(u.is_guest) if u else False))
        seen_users.add(m.user_id)

    for user_id, user_attempts in by_user.items():
        if user_id in seen_users:
            continue
        u = db.get(models.User, user_id)
        display_name = (
            (u.name if u else None)
            or (user_attempts[0].display_name if user_attempts else None)
            or "Học sinh"
        )
        items.append(_make_item(user_id, display_name, u.username if u else None, bool(u.is_guest) if u else False))

    submitted_count = sum(1 for i in items if i.status == "SUBMITTED")
    in_progress_count = sum(1 for i in items if i.status == "IN_PROGRESS")
    not_started_count = sum(1 for i in items if i.status == "NOT_STARTED")
    best_scores = [i.best_score for i in items if i.best_score is not None]
    avg_best = round(sum(best_scores) / len(best_scores), 1) if best_scores else 0.0

    return schemas.ExamActivityResultsOut(
        activity_id=act.id,
        activity_title=act.title,
        activity_code=act.activity_code,
        activity_status=act.status,
        exam_id=exam.id,
        exam_title=exam.title,
        question_count=len(exam.questions) or exam.question_count,
        duration_minutes=exam.duration_minutes or schemas.EXAM_DURATION_MINUTES,
        classroom_id=act.classroom_id,
        classroom_name=classroom.name if classroom else "",
        max_attempts=act.max_attempts or 0,
        total_students=len(items),
        submitted_count=submitted_count,
        in_progress_count=in_progress_count,
        not_started_count=not_started_count,
        average_best_score=avg_best,
        items=items,
    )
