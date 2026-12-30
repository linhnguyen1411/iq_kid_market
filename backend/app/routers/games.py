import time
import uuid
import math
import re
import unicodedata
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy import or_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .. import models, schemas, financial_service, idempotency_service, config, game_config
from ..database import get_db
from ..auth_utils import get_current_user_optional, get_current_user_required

router = APIRouter(tags=["games"])

CATEGORY_CODE_RE = re.compile(r"^[a-z][a-z0-9_]{0,48}$")


def _normalize_text(value: str | None) -> str:
    """Chuẩn hóa tìm kiếm tiếng Việt: bỏ dấu, đ→d, chữ thường, gộp khoảng trắng."""
    text = (value or "").replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", text).strip().lower()


def _level_count(game: models.Game) -> int:
    levels = game.levels
    return len(levels) if isinstance(levels, list) else 0


def _hidden_category_codes(db: Session | None = None) -> set[str]:
    codes = set(getattr(config, "HIDDEN_CATEGORY_CODES", ()) or ())
    if db is not None:
        inactive = (
            db.query(models.GameCategory.code)
            .filter(models.GameCategory.is_active == False)  # noqa: E712
            .all()
        )
        codes.update(code for (code,) in inactive)
    return codes


def _attempt_counts(db: Session, game_ids: list[str]) -> dict[str, int]:
    if not game_ids:
        return {}
    rows = (
        db.query(models.Attempt.game_id, func.count(models.Attempt.id))
        .filter(models.Attempt.game_id.in_(game_ids))
        .group_by(models.Attempt.game_id)
        .all()
    )
    return {str(game_id): int(count) for game_id, count in rows}


@router.get("/api/categories")
def list_game_categories(
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """Danh mục thể loại game (active) kèm số trò chơi thật đã xuất bản."""
    is_admin = bool(current_user and current_user.role == "admin")
    hidden = set() if is_admin else _hidden_category_codes(db)
    query = db.query(models.GameCategory)
    if not is_admin:
        query = query.filter(models.GameCategory.is_active == True)  # noqa: E712
    if hidden:
        query = query.filter(models.GameCategory.code.notin_(hidden))
    cats = (
        query.order_by(models.GameCategory.sort_order.asc(), models.GameCategory.code.asc())
        .all()
    )
    counts = dict(
        db.query(models.Game.category, func.count(models.Game.id))
        .filter(models.Game.is_published == True)  # noqa: E712
        .group_by(models.Game.category)
        .all()
    )
    result = []
    for c in cats:
        data = schemas.GameCategoryOut.model_validate(c).model_dump()
        data["game_count"] = int(counts.get(c.code, 0))
        result.append(data)
    return result


@router.get("/api/games")
def list_games(
    grade: int | None = None,
    category: str | None = None,
    search: str | None = None,
    type: str | None = None,
    creatorId: str | None = None,
    includePending: str | None = None,
    sortBy: str | None = "popular",  # popular | newest | rating | price_asc | price_desc
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    paginated: bool = False,
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Lấy danh sách trò chơi Marketplace có hỗ trợ:
    - Bộ lọc đa chiều: Khối lớp (grade), Thể loại (category), Miễn phí/Trả phí (type), Tác giả (creatorId).
    - Tìm kiếm từ khóa theo tiêu đề hoặc mô tả (search).
    - Sắp xếp (sortBy): Phổ biến nhất, Mới nhất, Đánh giá cao nhất, Giá tăng/giảm dần.
    - Phân trang (page, pageSize).
    - Bảo mật: Marketplace chỉ trả về game đã công khai (is_published == True).
      Tham số includePending="true" chỉ dành riêng cho Admin.
      Dữ liệu levels (câu hỏi, đáp án) bị ẩn hoàn toàn để chống gian lận.
    """
    q = db.query(models.Game)

    # 0. Tạm ẩn môn học theo cấu hình môi trường (admin vẫn xem đầy đủ)
    is_admin = bool(current_user and current_user.role == "admin")
    hidden = _hidden_category_codes(db)
    if hidden and not is_admin:
        q = q.filter(models.Game.category.notin_(hidden))

    # 1. Bộ lọc Khối lớp
    if grade is not None:
        q = q.filter(models.Game.grade_from <= grade, models.Game.grade_to >= grade)

    # 2. Bộ lọc Thể loại
    if category and category != "all":
        q = q.filter(models.Game.category == category)

    # 3. Bộ lọc Miễn phí / Có phí
    if type == "free":
        q = q.filter(models.Game.price == 0)
    elif type == "premium":
        q = q.filter(models.Game.price > 0)

    # 4. Tìm kiếm từ khóa (bỏ dấu tiếng Việt, khớp cả tiêu đề đầy đủ)
    search_term = _normalize_text(search) if search else ""

    # 5. Phân quyền hiển thị (Chợ Game vs Admin review)
    if is_admin and includePending == "true":
        pass  # Admin có thể xem cả game pending
    else:
        q = q.filter(models.Game.is_published == True)  # noqa: E712

    if creatorId:
        q = q.filter(models.Game.creator_id == creatorId)

    # 6. Sắp xếp (rating/popular chỉ dựa trên số liệu thật, không dùng dữ liệu mẫu)
    if sortBy == "newest":
        q = q.order_by(models.Game.created_at.desc())
    elif sortBy == "rating":
        q = q.order_by(models.Game.rating_avg.desc(), models.Game.created_at.desc())
    elif sortBy == "price_asc":
        q = q.order_by(models.Game.price.asc())
    elif sortBy == "price_desc":
        q = q.order_by(models.Game.price.desc())
    else:  # "popular" mặc định
        q = q.order_by(models.Game.plays_count.desc(), models.Game.rating_avg.desc(), models.Game.created_at.desc())

    all_levels_free = game_config.all_content_unlocked(db)

    def _sanitize_list_item(g: models.Game, plays_map: dict[str, int] | None = None) -> dict:
        d = schemas.GameOut.model_validate(g).model_dump()
        d["levels"] = None  # Xóa bỏ hoàn toàn câu hỏi/đáp án khỏi danh sách Marketplace
        lv_count = _level_count(g)
        d["level_count"] = lv_count
        d["total_xp"] = game_config.total_level_xp(g.levels)
        d["all_levels_free"] = all_levels_free
        access_counts = game_config.summarize_level_access(
            g.levels, all_levels_free=all_levels_free
        )
        d["free_level_count"] = access_counts["free_level_count"]
        d["locked_level_count"] = access_counts["locked_level_count"]
        if plays_map is not None:
            d["plays_count"] = int(plays_map.get(g.id, 0))
        return d

    # 7. Phân trang
    if search_term:
        candidates = q.all()
        filtered = []
        for g in candidates:
            haystack = _normalize_text(
                " ".join(filter(None, [g.title or "", g.description or "", g.detailed_description or ""]))
            )
            if search_term in haystack:
                filtered.append(g)
        total_count = len(filtered)
        if paginated:
            offset = (page - 1) * pageSize
            games = filtered[offset:offset + pageSize]
            plays_map = _attempt_counts(db, [g.id for g in games])
            items = [_sanitize_list_item(g, plays_map) for g in games]
            return {
                "items": items,
                "total": total_count,
                "page": page,
                "page_size": pageSize,
                "total_pages": math.ceil(total_count / pageSize) if pageSize > 0 else 1,
            }
        plays_map = _attempt_counts(db, [g.id for g in filtered])
        return [_sanitize_list_item(g, plays_map) for g in filtered]

    total_count = q.count()

    if paginated:
        offset = (page - 1) * pageSize
        games = q.offset(offset).limit(pageSize).all()
        plays_map = _attempt_counts(db, [g.id for g in games])
        items = [_sanitize_list_item(g, plays_map) for g in games]
        return {
            "items": items,
            "total": total_count,
            "page": page,
            "page_size": pageSize,
            "total_pages": math.ceil(total_count / pageSize) if pageSize > 0 else 1,
        }

    # Nếu không yêu cầu format paginated -> Trả về danh sách list chuẩn tương thích ngược
    games = q.all()
    plays_map = _attempt_counts(db, [g.id for g in games])
    return [_sanitize_list_item(g, plays_map) for g in games]


@router.get("/api/games/mine")
def get_my_games(
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """Lấy toàn bộ trò chơi do chính tác giả tạo (kể cả draft, pending_review, published)."""
    games = (
        db.query(models.Game)
        .filter(models.Game.creator_id == current_user.id)
        .order_by(models.Game.created_at.desc())
        .all()
    )
    plays_map = _attempt_counts(db, [g.id for g in games])
    all_levels_free = game_config.all_content_unlocked(db)
    result = []
    for g in games:
        d = schemas.GameOut.model_validate(g).model_dump()
        d["plays_count"] = int(plays_map.get(g.id, 0))
        d["all_levels_free"] = all_levels_free
        access_counts = game_config.summarize_level_access(
            g.levels, all_levels_free=all_levels_free
        )
        d["free_level_count"] = access_counts["free_level_count"]
        d["locked_level_count"] = access_counts["locked_level_count"]
        result.append(d)
    return result


@router.get("/api/games/{game_id}")
def get_game_detail(
    game_id: str,
    version: int | None = Query(None, description="Tùy chọn tải phiên bản cụ thể"),
    activity_id: str | None = Query(None, description="Tùy chọn gắn với bài tập lớp học để tải snapshot tương ứng"),
    current_user: models.User | None = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Lấy thông tin chi tiết một trò chơi bao gồm danh sách màn chơi (Levels Roadmap).
    Tự động xác định phiên bản phù hợp (Published snapshot cho người học, Draft cho tác giả/admin).
    Tự động làm sạch toàn bộ đáp án (Sanitization) nếu người dùng là học sinh hoặc khách vãng lai.
    Chỉ tác giả sở hữu game hoặc Quản trị viên mới xem được toàn bộ đáp án phục vụ biên tập.
    """
    game = db.get(models.Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Không tìm thấy trò chơi yêu cầu!")

    if activity_id and version is None:
        activity = db.get(models.ClassroomActivity, activity_id)
        if activity and activity.snapshot_version:
            version = activity.snapshot_version.version_num

    is_editor_or_admin = bool(
        current_user
        and (
            current_user.role == "admin"
            or (game.creator_id and current_user.id == game.creator_id)
        )
    )

    if game.category in _hidden_category_codes(db) and not is_editor_or_admin:
        raise HTTPException(status_code=404, detail="Không tìm thấy trò chơi yêu cầu!")

    levels, resolved_gv = schemas.resolve_game_version_content(
        game,
        db,
        version_num=version,
        is_creator_or_admin=is_editor_or_admin,
    )

    data = schemas.GameOut.model_validate(game).model_dump()
    data["levels"] = levels
    lv_count = len(levels) if isinstance(levels, list) else 0
    data["level_count"] = lv_count
    data["total_xp"] = game_config.total_level_xp(levels)
    all_levels_free = game_config.all_content_unlocked(db)
    data["all_levels_free"] = all_levels_free
    access_counts = game_config.summarize_level_access(
        levels, all_levels_free=all_levels_free
    )
    data["free_level_count"] = access_counts["free_level_count"]
    data["locked_level_count"] = access_counts["locked_level_count"]
    data["plays_count"] = int(_attempt_counts(db, [game.id]).get(game.id, 0))
    if resolved_gv:
        data["current_version_num"] = resolved_gv.version_num

    if not is_editor_or_admin:
        data["levels"] = schemas.sanitize_game_levels_for_learner(data.get("levels"))

    return data


@router.post("/api/games/purchase")
def purchase_game(
    body: schemas.PurchaseIn,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key"),
    current_user: models.User = Depends(get_current_user_required),
    db: Session = Depends(get_db),
):
    """
    Quy trình Mua Game An Toàn (ACID Transaction - Hardened T13.4 & T13.5):
    0. Kiểm tra và tái phát (replay) kết quả nếu có Idempotency-Key hợp lệ (T13.5).
    1. Xác thực danh tính qua JWT Token (current_user). Chống IDOR trừ tiền ví người khác.
    2. Kiểm tra trạng thái xuất bản (is_published) và kiểm duyệt (review_status == 'approved').
    3. Chặn tác giả tự mua trò chơi của chính mình (self-purchase guard).
    4. Kiểm tra quyền sở hữu trước đó (duplicate purchase guard).
    5. Khóa hàng ví theo thứ tự xác định (Deterministic Wallet Locking - sorted user IDs) chống deadlock.
    6. Kiểm tra số dư ví & khấu trừ tiền nguyên tử (atomic_wallet_debit).
    7. Snapshot GameVersion bất biến tại thời điểm mua (Purchase record).
    8. Tự động phân bổ doanh thu theo tỷ lệ cấu hình cho Creator & Platform Treasury.
    9. Tăng lượt chơi/tải game & bắt lỗi ràng buộc cơ sở dữ liệu phân loại chi tiết.
    """
    _ = config  # giữ import cho các cờ tính năng sau này
    buyer_id = current_user.id
    if game_config.beta_unlock_all_enabled(db):
        raise HTTPException(
            status_code=403,
            detail="Tất cả trò chơi đang được mở miễn phí trong giai đoạn beta, bé không cần mua.",
        )
    if not game_config.monetization_enabled():
        raise HTTPException(
            status_code=403,
            detail="Tính năng mua game bằng Sao đang tắt trong giai đoạn học miễn phí. Mọi trò chơi đều mở miễn phí.",
        )
    if body.userId and body.userId != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Bạn không thể dùng ví của người khác để mua game!")

    # 0. Idempotency-Key Check & Replay (Phase T13.5)
    idem_rec, cached = idempotency_service.check_and_acquire_idempotency(
        db=db,
        user_id=buyer_id,
        key=idempotency_key,
        endpoint="/api/games/purchase",
        payload=body,
    )
    if cached:
        return cached["body"]

    try:
        game = db.get(models.Game, body.gameId)
        if not game:
            raise HTTPException(status_code=404, detail="Trò chơi không tồn tại!")
        if game.category in _hidden_category_codes(db) and current_user.role != "admin":
            raise HTTPException(status_code=404, detail="Trò chơi không tồn tại!")

        # 1. Kiểm tra trạng thái mở bán và kiểm duyệt của game
        if not game.is_published or game.review_status != "approved":
            raise HTTPException(
                status_code=400,
                detail="Trò chơi này hiện chưa được mở bán trên Chợ Game!",
            )

        # 2. Chặn tác giả tự mua trò chơi của chính mình (đã có toàn quyền miễn phí)
        if game.creator_id and game.creator_id == buyer_id:
            raise HTTPException(
                status_code=400,
                detail="Bạn là tác giả của trò chơi này nên có toàn quyền sử dụng miễn phí, không cần mua!",
            )

        # 3. Kiểm tra xem người dùng đã sở hữu game chưa
        already = db.query(models.Purchase).filter_by(user_id=buyer_id, game_id=body.gameId).first()
        if already:
            raise HTTPException(status_code=400, detail="Bạn đã mua và sở hữu trò chơi này trước đó!")

        # 4. Lấy cấu hình tỷ lệ chia sẻ doanh thu và tính toán phân bổ doanh thu
        share_percent = financial_service.get_creator_revenue_share_percent(db)
        has_eligible_creator = (
            bool(game.creator_id)
            and game.creator_id != "system"
            and game.creator_id != financial_service.SYSTEM_TREASURY_USER_ID
            and game.creator_id != buyer_id
        )

        if has_eligible_creator:
            creator_amount, platform_amount = financial_service.calculate_revenue_split(game.price, share_percent)
        else:
            # Không có creator bên thứ 3 -> 100% doanh thu về Kho Bạc Nền Tảng
            creator_amount = 0
            platform_amount = game.price

        # 5. Deterministic Wallet Locking: Xác định toàn bộ ID ví cần khóa và sắp xếp theo thứ tự từ điển
        target_user_ids = {buyer_id}
        if has_eligible_creator and creator_amount > 0:
            target_user_ids.add(game.creator_id)
        if platform_amount > 0:
            target_user_ids.add(financial_service.SYSTEM_TREASURY_USER_ID)
            financial_service.ensure_platform_treasury(db)

        sorted_uids = sorted(list(target_user_ids))
        locked_wallets = (
            db.query(models.Wallet)
            .filter(models.Wallet.user_id.in_(sorted_uids))
            .order_by(models.Wallet.user_id.asc())
            .with_for_update()
            .all()
        )
        wallet_map = {w.user_id: w for w in locked_wallets}

        buyer_wallet = wallet_map.get(buyer_id)
        if not buyer_wallet:
            raise HTTPException(status_code=404, detail="Không tìm thấy ví người dùng!")

        creator_wallet = None
        if has_eligible_creator and creator_amount > 0:
            creator_wallet = wallet_map.get(game.creator_id)
            if not creator_wallet:
                creator_wallet = models.Wallet(user_id=game.creator_id, balance=0, currency="VND")
                db.add(creator_wallet)
                db.flush()

        treasury_wallet = None
        if platform_amount > 0:
            treasury_wallet = wallet_map.get(financial_service.SYSTEM_TREASURY_USER_ID)
            if not treasury_wallet:
                treasury_wallet = financial_service.ensure_platform_treasury(db)

        # 6. Trừ tiền người mua (nếu price > 0)
        if game.price > 0:
            if buyer_wallet.balance < game.price:
                raise HTTPException(
                    status_code=400,
                    detail=f"Số dư trong ví ({buyer_wallet.balance:,} Sao IQ) không đủ để mua game này ({game.price:,} Sao IQ). Vui lòng nạp thêm!",
                )
            financial_service.atomic_wallet_debit(
                db=db,
                wallet=buyer_wallet,
                amount=game.price,
                tx_type="mua game",
                detail=f'Mua bản quyền game "{game.title}"',
                reference_type="purchase",
                reference_id=str(body.gameId),
            )

        # 7. Ghi nhận snapshot bản quyền Purchase bất biến tại thời điểm mua
        _, published_gv = schemas.resolve_game_version_content(game, db, is_creator_or_admin=False)
        game_version_id = published_gv.id if published_gv else None

        def _handle_integrity_error(exc: IntegrityError):
            db.rollback()
            err_str = str(exc.orig) if hasattr(exc, "orig") else str(exc)
            if "uq_user_game_purchase" in err_str:
                raise HTTPException(
                    status_code=400,
                    detail="Bạn đã mua và sở hữu trò chơi này trước đó!",
                )
            elif "chk_wallet_balance_non_negative" in err_str:
                raise HTTPException(
                    status_code=400,
                    detail="Số dư ví không đủ để thực hiện giao dịch!",
                )
            elif "chk_purchase_" in err_str:
                raise HTTPException(
                    status_code=500,
                    detail="Lỗi vi phạm ràng buộc tài chính của hệ thống!",
                )
            else:
                raise HTTPException(
                    status_code=400,
                    detail="Giao dịch không hợp lệ hoặc đã tồn tại!",
                )

        purchase_record = models.Purchase(
            user_id=buyer_id,
            game_id=body.gameId,
            game_version_id=game_version_id,
            purchased_price=game.price,
            creator_id=game.creator_id if has_eligible_creator else None,
            creator_revenue_share_percent=share_percent,
            creator_amount=creator_amount,
            platform_amount=platform_amount,
            currency="VND",
        )
        db.add(purchase_record)
        try:
            db.flush()
        except IntegrityError as exc:
            _handle_integrity_error(exc)

        # 8. Cộng tiền ví Creator (nếu có creator_amount > 0)
        if has_eligible_creator and creator_amount > 0 and creator_wallet:
            financial_service.atomic_wallet_credit(
                db=db,
                wallet=creator_wallet,
                amount=creator_amount,
                tx_type="nhận doanh thu",
                detail=f'Doanh thu tác giả ({share_percent}%) từ game "{game.title}" (Người mua: {buyer_id})',
                reference_type="purchase",
                reference_id=str(purchase_record.id),
            )

        # 9. Ghi nhận doanh thu nền tảng vào Platform Treasury (nếu platform_amount > 0)
        if platform_amount > 0 and treasury_wallet:
            financial_service.atomic_wallet_credit(
                db=db,
                wallet=treasury_wallet,
                amount=platform_amount,
                tx_type="doanh thu nền tảng",
                detail=f'Doanh thu nền tảng ({100 - share_percent if has_eligible_creator else 100}%) từ game "{game.title}"',
                reference_type="purchase",
                reference_id=str(purchase_record.id),
            )

        # 10. Tăng số lượt chơi/lượt tải của game
        game.plays_count = (game.plays_count or 0) + 1

        # 11. Lấy danh sách toàn bộ game user đã sở hữu
        purchases = [p.game_id for p in db.query(models.Purchase).filter_by(user_id=buyer_id).all()]
        response_data = {
            "success": True,
            "balance": buyer_wallet.balance,
            "newBalance": buyer_wallet.balance,  # alias tương thích client cũ
            "purchases": purchases,
            "message": f'Chúc mừng bạn đã sở hữu thành công game "{game.title}"! 🎉',
        }

        if idem_rec:
            idempotency_service.attach_idempotency_response(idem_rec, 200, response_data)

        db.commit()
        return response_data

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        _handle_integrity_error(exc)
    except Exception:
        db.rollback()
        raise
