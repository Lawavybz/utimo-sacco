import hashlib
import json
import mimetypes
import secrets
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.otp_sender import mask_email, send_member_welcome_email
from app.core.security import hash_secret
from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import EAT, _iso, _require_admin, _to_float

router = APIRouter()


# ---------- Member Directory ----------
ALLOWED_MEMBER_STATUSES = {"PENDING", "ACTIVE", "SUSPENDED", "INACTIVE", "EXITED"}


class AdminMemberUpdateRequest(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=80)
    middle_name: Optional[str] = Field(None, max_length=80)
    last_name: str = Field(..., min_length=1, max_length=80)
    phone_e164: str = Field(..., min_length=7, max_length=20)
    email: Optional[str] = Field(None, max_length=254)
    branch_id: Optional[int] = Field(None, ge=1)
    occupation_type: Optional[str] = Field(None, max_length=50)
    status: str = Field(..., max_length=20)


@router.get("/members")
def list_admin_members(
    search: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    branch_id: Optional[int] = Query(None, ge=1),
    join_year: Optional[int] = Query(None, ge=1990, le=2100),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    filters = ["1 = 1"]
    params: dict = {
        "limit": page_size,
        "offset": (page - 1) * page_size,
    }

    if search and search.strip():
        filters.append(
            """(
                m.member_number LIKE :q
                OR m.first_name LIKE :q
                OR COALESCE(m.middle_name, '') LIKE :q
                OR m.last_name LIKE :q
                OR CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) LIKE :q
                OR m.phone_e164 LIKE :q
                OR COALESCE(m.email, '') LIKE :q
            )"""
        )
        params["q"] = f"%{search.strip()}%"

    if status_filter and status_filter.strip():
        norm_status = status_filter.strip().upper()
        if norm_status not in ALLOWED_MEMBER_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid member status filter.")
        filters.append("m.status = :status_filter")
        params["status_filter"] = norm_status

    if branch_id is not None:
        filters.append("m.branch_id = :branch_id")
        params["branch_id"] = branch_id

    if join_year is not None:
        filters.append("YEAR(m.joined_on) = :join_year")
        params["join_year"] = join_year

    where_sql = " AND ".join(filters)

    total = int(
        db.execute(
            text(f"SELECT COUNT(*) FROM members m WHERE {where_sql}"),
            params,
        ).scalar()
        or 0
    )

    overall_total = int(db.execute(text("SELECT COUNT(*) FROM members")).scalar() or 0)

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    m.member_id,
                    m.member_number,
                    m.branch_id,
                    COALESCE(b.branch_name, 'Unassigned') AS branch_name,
                    m.first_name,
                    m.middle_name,
                    m.last_name,
                    m.phone_e164,
                    m.email,
                    m.national_id_last4,
                    m.occupation_type,
                    m.joined_on,
                    m.status,
                    COALESCE(bal.savings_balance, 0) AS savings_balance,
                    COALESCE(bal.share_balance, 0) AS share_balance,
                    (
                        SELECT COUNT(*)
                        FROM member_vehicle_roles mvr
                        WHERE mvr.member_id = m.member_id AND mvr.valid_to IS NULL
                    ) AS vehicle_count
                FROM members m
                LEFT JOIN branches b ON b.branch_id = m.branch_id
                LEFT JOIN (
                    SELECT
                        v.member_id,
                        SUM(CASE WHEN sp.account_type <> 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END) AS savings_balance,
                        SUM(CASE WHEN sp.account_type = 'SHARE_CAPITAL' THEN v.current_balance ELSE 0 END) AS share_balance
                    FROM v_member_account_balances v
                    JOIN savings_products sp ON sp.savings_product_id = v.savings_product_id
                    GROUP BY v.member_id
                ) bal ON bal.member_id = m.member_id
                WHERE {where_sql}
                ORDER BY m.member_id DESC
                LIMIT :limit OFFSET :offset
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    branch_rows = (
        db.execute(
            text(
                """
                SELECT branch_id, branch_name
                FROM branches
                WHERE is_active = TRUE
                ORDER BY branch_name ASC
                """
            )
        )
        .mappings()
        .all()
    )

    year_rows = (
        db.execute(
            text(
                """
                SELECT DISTINCT YEAR(joined_on) AS join_year
                FROM members
                WHERE joined_on IS NOT NULL
                ORDER BY join_year DESC
                """
            )
        )
        .mappings()
        .all()
    )

    items = [
        {
            "member_id": int(r["member_id"]),
            "member_number": r["member_number"],
            "branch_id": int(r["branch_id"]) if r["branch_id"] is not None else None,
            "branch_name": r["branch_name"],
            "first_name": r["first_name"],
            "middle_name": r["middle_name"] or "",
            "last_name": r["last_name"],
            "full_name": " ".join(
                p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
            ),
            "phone_e164": r["phone_e164"],
            "email": r["email"] or "",
            "national_id_last4": r["national_id_last4"] or "",
            "occupation_type": r["occupation_type"] or "",
            "joined_on": _iso(r["joined_on"]),
            "status": r["status"],
            "savings_balance": round(_to_float(r["savings_balance"]), 2),
            "share_balance": round(_to_float(r["share_balance"]), 2),
            "vehicle_count": int(r["vehicle_count"] or 0),
        }
        for r in rows
    ]

    total_pages = max(1, (total + page_size - 1) // page_size)

    return {
        "items": items,
        "total": total,
        "overall_total": overall_total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "branches": [
            {"branch_id": int(b["branch_id"]), "branch_name": b["branch_name"]}
            for b in branch_rows
        ],
        "join_years": [int(y["join_year"]) for y in year_rows if y["join_year"]],
    }


@router.patch("/members/{member_id}")
def update_admin_member(
    member_id: int,
    payload: AdminMemberUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    norm_status = payload.status.strip().upper()
    if norm_status not in ALLOWED_MEMBER_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid member status.")

    existing = (
        db.execute(
            text(
                """
                SELECT member_id, first_name, middle_name, last_name, phone_e164, email, branch_id, occupation_type, status
                FROM members
                WHERE member_id = :mid
                """
            ),
            {"mid": member_id},
        )
        .mappings()
        .first()
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Member not found.")

    if payload.branch_id is not None:
        branch_exists = db.execute(
            text("SELECT branch_id FROM branches WHERE branch_id = :bid"),
            {"bid": payload.branch_id},
        ).scalar()
        if not branch_exists:
            raise HTTPException(status_code=404, detail="Selected branch not found.")

    first_name = payload.first_name.strip()
    middle_name = (payload.middle_name or "").strip() or None
    last_name = payload.last_name.strip()
    phone_e164 = payload.phone_e164.strip()
    email = (payload.email or "").strip().lower() or None
    occupation_type = (payload.occupation_type or "").strip() or None

    db.execute(
        text(
            """
            UPDATE members
            SET first_name = :first_name,
                middle_name = :middle_name,
                last_name = :last_name,
                phone_e164 = :phone_e164,
                email = :email,
                branch_id = :branch_id,
                occupation_type = :occupation_type,
                status = :status
            WHERE member_id = :mid
            """
        ),
        {
            "first_name": first_name,
            "middle_name": middle_name,
            "last_name": last_name,
            "phone_e164": phone_e164,
            "email": email,
            "branch_id": payload.branch_id,
            "occupation_type": occupation_type,
            "status": norm_status,
            "mid": member_id,
        },
    )

    before_data = {
        "first_name": existing["first_name"],
        "middle_name": existing["middle_name"],
        "last_name": existing["last_name"],
        "phone_e164": existing["phone_e164"],
        "email": existing["email"],
        "branch_id": int(existing["branch_id"]) if existing["branch_id"] else None,
        "occupation_type": existing["occupation_type"],
        "status": existing["status"],
    }
    after_data = {
        "first_name": first_name,
        "middle_name": middle_name,
        "last_name": last_name,
        "phone_e164": phone_e164,
        "email": email,
        "branch_id": payload.branch_id,
        "occupation_type": occupation_type,
        "status": norm_status,
    }

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, before_data, after_data, reason
            ) VALUES (
                :uid, 'MEMBER_UPDATED', 'members', :mid, :before_data, :after_data, 'Administrator updated member record.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "mid": member_id,
            "before_data": json.dumps(before_data),
            "after_data": json.dumps(after_data),
        },
    )

    db.commit()
    return {"ok": True, "member_id": member_id}


# ---------- Member Groups / Branches ----------
class AdminBranchCreateRequest(BaseModel):
    branch_name: str = Field(..., min_length=2, max_length=120)
    branch_code: Optional[str] = Field(None, max_length=20)
    address: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=32)


@router.get("/branches")
def list_admin_branches(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    where_sql = "WHERE 1 = 1"
    params: dict = {}
    if search and search.strip():
        where_sql += """
            AND (
                b.branch_code LIKE :q
                OR b.branch_name LIKE :q
                OR COALESCE(b.address, '') LIKE :q
            )
        """
        params["q"] = f"%{search.strip()}%"

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    b.branch_id,
                    b.branch_code,
                    b.branch_name,
                    b.address,
                    b.phone,
                    b.is_active,
                    b.created_at,
                    COUNT(DISTINCT m.member_id) AS member_count,
                    COALESCE(SUM(bal.total_balance), 0) AS total_savings,
                    (
                        SELECT u.display_name
                        FROM users u
                        LEFT JOIN user_roles ur ON ur.user_id = u.user_id
                        LEFT JOIN roles r ON r.role_id = ur.role_id
                        WHERE u.branch_id = b.branch_id
                          AND u.user_type = 'STAFF'
                          AND u.account_status = 'ACTIVE'
                        ORDER BY (r.role_code = 'CREDIT_OFFICER') DESC, u.user_id ASC
                        LIMIT 1
                    ) AS assigned_officer
                FROM branches b
                LEFT JOIN members m ON m.branch_id = b.branch_id
                LEFT JOIN (
                    SELECT member_id, SUM(current_balance) AS total_balance
                    FROM v_member_account_balances
                    GROUP BY member_id
                ) bal ON bal.member_id = m.member_id
                {where_sql}
                GROUP BY b.branch_id, b.branch_code, b.branch_name, b.address, b.phone, b.is_active, b.created_at
                ORDER BY b.branch_id ASC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    items = [
        {
            "branch_id": int(r["branch_id"]),
            "branch_code": r["branch_code"],
            "branch_name": r["branch_name"],
            "address": r["address"] or "",
            "phone": r["phone"] or "",
            "is_active": bool(r["is_active"]),
            "member_count": int(r["member_count"] or 0),
            "total_savings": round(_to_float(r["total_savings"]), 2),
            "assigned_officer": r["assigned_officer"] or "Unassigned",
            "created_at": _iso(r["created_at"]),
        }
        for r in rows
    ]

    return {"items": items, "total": len(items)}


@router.post("/branches", status_code=status.HTTP_201_CREATED)
def create_admin_branch(
    payload: AdminBranchCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    branch_name = payload.branch_name.strip()
    address = (payload.address or "").strip() or None
    phone = (payload.phone or "").strip() or None

    raw_code = (payload.branch_code or "").strip().upper()
    if raw_code:
        branch_code = raw_code
    else:
        next_num = int(
            db.execute(
                text("SELECT COALESCE(MAX(branch_id), 0) + 1 FROM branches")
            ).scalar()
            or 1
        )
        branch_code = f"GRP-{next_num:02d}"

    existing = db.execute(
        text("SELECT branch_id FROM branches WHERE branch_code = :code"),
        {"code": branch_code},
    ).scalar()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Group code '{branch_code}' already exists.",
        )

    result = db.execute(
        text(
            """
            INSERT INTO branches (branch_code, branch_name, address, phone, is_active)
            VALUES (:code, :name, :address, :phone, TRUE)
            """
        ),
        {
            "code": branch_code,
            "name": branch_name,
            "address": address,
            "phone": phone,
        },
    )
    new_branch_id = int(result.lastrowid)

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'BRANCH_CREATED', 'branches', :bid, :after_data, 'Administrator created a new member group/branch.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "bid": new_branch_id,
            "after_data": json.dumps(
                {
                    "branch_code": branch_code,
                    "branch_name": branch_name,
                    "address": address,
                    "phone": phone,
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "branch": {
            "branch_id": new_branch_id,
            "branch_code": branch_code,
            "branch_name": branch_name,
            "address": address or "",
            "phone": phone or "",
            "is_active": True,
            "member_count": 0,
            "total_savings": 0.0,
            "assigned_officer": "Unassigned",
        },
    }


# ---------- Membership Applications & KYC Verification ----------
KYC_UPLOAD_ROOT = Path(__file__).resolve().parents[3] / "uploads" / "membership_apps"
ALLOWED_KYC_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
MAX_KYC_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_DOC_STATUSES = {"PENDING", "VERIFIED", "REJECTED"}


class ApplicationDocStatusRequest(BaseModel):
    verification_status: str = Field(..., max_length=20)


class ApplicationDecisionRequest(BaseModel):
    decision: str = Field(..., max_length=32)  # APPROVE | DECLINE | MORE_INFO_NEEDED
    reason: Optional[str] = Field(None, max_length=1000)


def _save_kyc_file(app_number: str, upload: UploadFile) -> tuple[str, str, str, bytes]:
    orig_name = Path(upload.filename or "document").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_KYC_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Allowed: PDF, JPG, PNG, WebP.",
        )

    content = upload.file.read()
    if not content:
        raise HTTPException(
            status_code=422, detail=f"Uploaded file '{orig_name}' is empty."
        )
    if len(content) > MAX_KYC_FILE_BYTES:
        raise HTTPException(
            status_code=422,
            detail=f"File '{orig_name}' exceeds the 5 MB limit.",
        )

    target_dir = KYC_UPLOAD_ROOT / app_number
    target_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    full_path = target_dir / stored_name
    full_path.write_bytes(content)

    storage_key = f"membership_apps/{app_number}/{stored_name}"
    checksum = hashlib.sha256(content).digest()
    return (
        storage_key,
        orig_name[:255],
        upload.content_type or "application/octet-stream",
        checksum,
    )


@router.post("/membership-applications", status_code=status.HTTP_201_CREATED)
def create_membership_application(
    first_name: str = Form(...),
    middle_name: str = Form(""),
    last_name: str = Form(...),
    national_id: str = Form(...),
    phone_e164: str = Form(...),
    email: str = Form(...),
    branch_id: int = Form(...),
    national_id_file: UploadFile = File(...),
    passport_photo_file: Optional[UploadFile] = File(None),
    kra_pin_file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    f_name = first_name.strip()
    m_name = middle_name.strip() or None
    l_name = last_name.strip()
    nid_raw = national_id.strip()
    phone = phone_e164.strip()
    clean_email = email.strip().lower()

    if not f_name or not l_name or not nid_raw or not phone or "@" not in clean_email:
        raise HTTPException(
            status_code=422,
            detail="First name, last name, National ID, phone number, and a valid email are required.",
        )

    branch_exists = db.execute(
        text("SELECT branch_id FROM branches WHERE branch_id = :bid"),
        {"bid": branch_id},
    ).scalar()
    if not branch_exists:
        raise HTTPException(status_code=404, detail="Selected branch/group not found.")

    nid_hash = hashlib.sha256(nid_raw.encode("utf-8")).digest()
    nid_bytes = nid_raw.encode("utf-8")

    dup_member = db.execute(
        text("SELECT member_id FROM members WHERE national_id_lookup_hash = :h"),
        {"h": nid_hash},
    ).scalar()
    if dup_member:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A registered member with this National ID already exists.",
        )

    dup_app = db.execute(
        text(
            """
            SELECT membership_application_id
            FROM membership_applications
            WHERE national_id_lookup_hash = :h
              AND status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')
            """
        ),
        {"h": nid_hash},
    ).scalar()
    if dup_app:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active membership application with this National ID already exists.",
        )

    year = datetime.now(EAT).year
    next_seq = int(
        db.execute(
            text(
                "SELECT COALESCE(MAX(membership_application_id), 0) + 1 FROM membership_applications"
            )
        ).scalar()
        or 1
    )
    app_number = f"M-APP-{year}-{next_seq:03d}"

    res = db.execute(
        text(
            """
            INSERT INTO membership_applications (
                application_number, branch_id, first_name, middle_name, last_name,
                phone_e164, email, national_id_ciphertext, national_id_lookup_hash,
                status, created_by_user_id
            ) VALUES (
                :app_no, :bid, :fn, :mn, :ln,
                :phone, :email, :nid_ct, :nid_hash,
                'SUBMITTED', :uid
            )
            """
        ),
        {
            "app_no": app_number,
            "bid": branch_id,
            "fn": f_name,
            "mn": m_name,
            "ln": l_name,
            "phone": phone,
            "email": clean_email,
            "nid_ct": nid_bytes,
            "nid_hash": nid_hash,
            "uid": current_user.user_id,
        },
    )
    app_id = int(res.lastrowid)

    uploads_to_save: list[tuple[str, UploadFile]] = [("NATIONAL_ID", national_id_file)]
    if passport_photo_file and passport_photo_file.filename:
        uploads_to_save.append(("PASSPORT_PHOTO", passport_photo_file))
    if kra_pin_file and kra_pin_file.filename:
        uploads_to_save.append(("KRA_PIN", kra_pin_file))

    for doc_type, upload in uploads_to_save:
        storage_key, orig_name, _ctype, _checksum = _save_kyc_file(app_number, upload)
        db.execute(
            text(
                """
                INSERT INTO membership_application_documents (
                    membership_application_id, document_type, storage_key,
                    original_filename, verification_status
                ) VALUES (
                    :app_id, :doc_type, :storage_key, :orig_name, 'PENDING'
                )
                """
            ),
            {
                "app_id": app_id,
                "doc_type": doc_type,
                "storage_key": storage_key,
                "orig_name": orig_name,
            },
        )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'MEMBERSHIP_APP_SUBMITTED', 'membership_applications', :app_id, :after_data,
                'New membership application submitted with scanned KYC documents.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "app_id": app_id,
            "after_data": json.dumps(
                {
                    "application_number": app_number,
                    "branch_id": branch_id,
                    "document_count": len(uploads_to_save),
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "membership_application_id": app_id,
        "application_number": app_number,
        "email": clean_email,
        "documents_uploaded": len(uploads_to_save),
    }


@router.get("/membership-applications")
def list_membership_applications(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    where_sql = "WHERE 1 = 1"
    params: dict = {}
    if status_filter and status_filter.strip():
        sf = status_filter.strip().upper()
        if sf == "PENDING":
            where_sql += (
                " AND ma.status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')"
            )
        else:
            where_sql += " AND ma.status = :sf"
            params["sf"] = sf

    rows = (
        db.execute(
            text(
                f"""
                SELECT
                    ma.membership_application_id,
                    ma.application_number,
                    ma.branch_id,
                    COALESCE(b.branch_name, 'Unassigned') AS branch_name,
                    ma.first_name,
                    ma.middle_name,
                    ma.last_name,
                    ma.phone_e164,
                    ma.email,
                    ma.status,
                    ma.submitted_at,
                    ma.reviewed_at,
                    ma.decision_reason,
                    ma.resulting_member_id,
                    m.member_number AS resulting_member_number
                FROM membership_applications ma
                LEFT JOIN branches b ON b.branch_id = ma.branch_id
                LEFT JOIN members m ON m.member_id = ma.resulting_member_id
                {where_sql}
                ORDER BY ma.submitted_at DESC, ma.membership_application_id DESC
                """
            ),
            params,
        )
        .mappings()
        .all()
    )

    app_ids = [int(r["membership_application_id"]) for r in rows]
    docs_by_app: dict[int, list[dict]] = {}
    if app_ids:
        placeholders = ", ".join(f":id_{i}" for i in range(len(app_ids)))
        doc_params = {f"id_{i}": aid for i, aid in enumerate(app_ids)}
        doc_rows = (
            db.execute(
                text(
                    f"""
                    SELECT
                        membership_application_document_id,
                        membership_application_id,
                        document_type,
                        original_filename,
                        verification_status,
                        uploaded_at
                    FROM membership_application_documents
                    WHERE membership_application_id IN ({placeholders})
                    ORDER BY membership_application_document_id ASC
                    """
                ),
                doc_params,
            )
            .mappings()
            .all()
        )
        for d in doc_rows:
            aid = int(d["membership_application_id"])
            docs_by_app.setdefault(aid, []).append(
                {
                    "document_id": int(d["membership_application_document_id"]),
                    "document_type": d["document_type"],
                    "original_filename": d["original_filename"],
                    "verification_status": d["verification_status"],
                    "uploaded_at": _iso(d["uploaded_at"]),
                }
            )

    items = []
    for r in rows:
        aid = int(r["membership_application_id"])
        docs = docs_by_app.get(aid, [])
        if docs and all(d["verification_status"] == "VERIFIED" for d in docs):
            kyc_status = "Verified"
        elif any(d["verification_status"] == "REJECTED" for d in docs):
            kyc_status = "Action Required"
        else:
            kyc_status = "Awaiting KYC"

        items.append(
            {
                "membership_application_id": aid,
                "application_number": r["application_number"],
                "branch_id": int(r["branch_id"]) if r["branch_id"] else None,
                "branch_name": r["branch_name"],
                "full_name": " ".join(
                    p for p in (r["first_name"], r["middle_name"], r["last_name"]) if p
                ),
                "phone_e164": r["phone_e164"],
                "email": r["email"] or "",
                "status": r["status"],
                "kyc_status": kyc_status,
                "submitted_at": _iso(r["submitted_at"]),
                "reviewed_at": _iso(r["reviewed_at"]),
                "decision_reason": r["decision_reason"] or "",
                "resulting_member_number": r["resulting_member_number"],
                "documents": docs,
            }
        )

    pending_count = int(
        db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM membership_applications
                WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_NEEDED')
                """
            )
        ).scalar()
        or 0
    )

    return {"items": items, "pending_count": pending_count}


@router.get("/membership-applications/{app_id}/documents/{doc_id}/file")
def view_membership_application_document(
    app_id: int,
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    doc = (
        db.execute(
            text(
                """
                SELECT storage_key, original_filename
                FROM membership_application_documents
                WHERE membership_application_id = :app_id
                  AND membership_application_document_id = :doc_id
                """
            ),
            {"app_id": app_id, "doc_id": doc_id},
        )
        .mappings()
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    base_dir = (Path(__file__).resolve().parents[3] / "uploads").resolve()
    full_path = (base_dir / doc["storage_key"]).resolve()
    if not str(full_path).startswith(str(base_dir)) or not full_path.is_file():
        raise HTTPException(status_code=404, detail="Stored file not found on disk.")

    media_type, _ = mimetypes.guess_type(doc["original_filename"])
    return FileResponse(
        path=str(full_path),
        media_type=media_type or "application/octet-stream",
        filename=doc["original_filename"],
    )


@router.patch("/membership-applications/{app_id}/documents/{doc_id}")
def update_membership_application_document_status(
    app_id: int,
    doc_id: int,
    payload: ApplicationDocStatusRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    new_status = payload.verification_status.strip().upper()
    if new_status not in ALLOWED_DOC_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid document status.")

    result = db.execute(
        text(
            """
            UPDATE membership_application_documents
            SET verification_status = :status
            WHERE membership_application_id = :app_id
              AND membership_application_document_id = :doc_id
            """
        ),
        {"status": new_status, "app_id": app_id, "doc_id": doc_id},
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Document not found.")

    db.execute(
        text(
            """
            UPDATE membership_applications
            SET status = 'UNDER_REVIEW'
            WHERE membership_application_id = :app_id AND status = 'SUBMITTED'
            """
        ),
        {"app_id": app_id},
    )

    db.commit()
    return {"ok": True, "verification_status": new_status}


@router.post("/membership-applications/{app_id}/decision")
def decide_membership_application(
    app_id: int,
    payload: ApplicationDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)

    decision = payload.decision.strip().upper()
    if decision not in {"APPROVE", "DECLINE", "MORE_INFO_NEEDED"}:
        raise HTTPException(status_code=422, detail="Invalid decision.")

    app_row = (
        db.execute(
            text(
                """
                SELECT *
                FROM membership_applications
                WHERE membership_application_id = :app_id
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .first()
    )
    if not app_row:
        raise HTTPException(status_code=404, detail="Membership application not found.")

    if app_row["status"] in ("APPROVED", "DECLINED", "WITHDRAWN"):
        raise HTTPException(
            status_code=409,
            detail=f"Application has already been {app_row['status'].lower()}.",
        )

    now_eat = datetime.now(EAT).replace(tzinfo=None)
    reason = (payload.reason or "").strip() or None

    if decision in ("DECLINE", "MORE_INFO_NEEDED"):
        new_status = "DECLINED" if decision == "DECLINE" else "MORE_INFO_NEEDED"
        db.execute(
            text(
                """
                UPDATE membership_applications
                SET status = :status,
                    reviewed_by_user_id = :uid,
                    reviewed_at = :now_eat,
                    decision_reason = :reason
                WHERE membership_application_id = :app_id
                """
            ),
            {
                "status": new_status,
                "uid": current_user.user_id,
                "now_eat": now_eat,
                "reason": reason,
                "app_id": app_id,
            },
        )
        db.execute(
            text(
                """
                INSERT INTO audit_logs (
                    actor_user_id, action_code, entity_type, entity_id, after_data, reason
                ) VALUES (
                    :uid, :action_code, 'membership_applications', :app_id, :after_data, :reason
                )
                """
            ),
            {
                "uid": current_user.user_id,
                "action_code": f"MEMBERSHIP_APP_{new_status}",
                "app_id": app_id,
                "after_data": json.dumps({"status": new_status}),
                "reason": reason or f"Application marked {new_status}.",
            },
        )
        db.commit()
        return {"ok": True, "status": new_status}

    # APPROVE flow: verify all documents first
    docs = (
        db.execute(
            text(
                """
                SELECT document_type, storage_key, original_filename, verification_status
                FROM membership_application_documents
                WHERE membership_application_id = :app_id
                """
            ),
            {"app_id": app_id},
        )
        .mappings()
        .all()
    )
    if not docs or any(d["verification_status"] != "VERIFIED" for d in docs):
        raise HTTPException(
            status_code=422,
            detail="Please verify all uploaded KYC documents before approving this member.",
        )

    member_email = (app_row["email"] or "").strip().lower()
    if not member_email:
        raise HTTPException(
            status_code=422,
            detail="Applicant email address is required to send login credentials.",
        )

    email_in_use = db.execute(
        text("SELECT user_id FROM users WHERE email = :email"),
        {"email": member_email},
    ).scalar()
    if email_in_use:
        raise HTTPException(
            status_code=409,
            detail="A user account with this email address already exists.",
        )

    # Generate Member Number + Temporary 4-digit PIN (never returned to Admin)
    next_num = int(
        db.execute(text("SELECT COALESCE(MAX(member_id), 0) + 1 FROM members")).scalar()
        or 1
    )
    member_number = f"UTM-{next_num:05d}"
    temp_pin = f"{secrets.randbelow(9000) + 1000}"
    pin_hash = hash_secret(temp_pin)

    raw_nid = app_row["national_id_ciphertext"]
    nid_last4 = None
    if raw_nid:
        try:
            nid_str = raw_nid.decode("utf-8", errors="ignore").strip()
            nid_last4 = nid_str[-4:] if len(nid_str) >= 4 else nid_str
        except Exception:
            nid_last4 = None

    today = now_eat.date()
    full_name = " ".join(
        p
        for p in (app_row["first_name"], app_row["middle_name"], app_row["last_name"])
        if p
    )

    m_res = db.execute(
        text(
            """
            INSERT INTO members (
                member_number, branch_id, first_name, middle_name, last_name,
                phone_e164, email, national_id_ciphertext, national_id_lookup_hash,
                national_id_last4, joined_on, status
            ) VALUES (
                :member_number, :bid, :fn, :mn, :ln,
                :phone, :email, :nid_ct, :nid_hash,
                :last4, :joined_on, 'ACTIVE'
            )
            """
        ),
        {
            "member_number": member_number,
            "bid": app_row["branch_id"],
            "fn": app_row["first_name"],
            "mn": app_row["middle_name"],
            "ln": app_row["last_name"],
            "phone": app_row["phone_e164"],
            "email": member_email,
            "nid_ct": app_row["national_id_ciphertext"],
            "nid_hash": app_row["national_id_lookup_hash"],
            "last4": nid_last4,
            "joined_on": today,
        },
    )
    member_id = int(m_res.lastrowid)

    # Copy verified KYC documents to member_documents
    base_dir = (Path(__file__).resolve().parents[3] / "uploads").resolve()
    for d in docs:
        checksum = None
        fp = (base_dir / d["storage_key"]).resolve()
        if str(fp).startswith(str(base_dir)) and fp.is_file():
            checksum = hashlib.sha256(fp.read_bytes()).digest()
        ctype, _ = mimetypes.guess_type(d["original_filename"])
        db.execute(
            text(
                """
                INSERT INTO member_documents (
                    member_id, document_type, storage_key, original_filename,
                    content_type, checksum_sha256, verification_status,
                    uploaded_by_user_id, verified_by_user_id, verified_at
                ) VALUES (
                    :mid, :doc_type, :storage_key, :orig_name,
                    :ctype, :checksum, 'VERIFIED',
                    :uploader_id, :verifier_id, :now_eat
                )
                """
            ),
            {
                "mid": member_id,
                "doc_type": d["document_type"],
                "storage_key": d["storage_key"],
                "orig_name": d["original_filename"],
                "ctype": ctype or "application/octet-stream",
                "checksum": checksum,
                "uploader_id": app_row["created_by_user_id"] or current_user.user_id,
                "verifier_id": current_user.user_id,
                "now_eat": now_eat,
            },
        )

    # Create Member login account
    u_res = db.execute(
        text(
            """
            INSERT INTO users (
                user_type, member_id, display_name, email, phone_e164,
                branch_id, member_pin_hash, account_status
            ) VALUES (
                'MEMBER', :mid, :display_name, :email, :phone,
                :bid, :pin_hash, 'ACTIVE'
            )
            """
        ),
        {
            "mid": member_id,
            "display_name": full_name,
            "email": member_email,
            "phone": app_row["phone_e164"],
            "bid": app_row["branch_id"],
            "pin_hash": pin_hash,
        },
    )
    new_user_id = int(u_res.lastrowid)

    member_role_id = db.execute(
        text("SELECT role_id FROM roles WHERE role_code = 'MEMBER'")
    ).scalar()
    if member_role_id:
        db.execute(
            text(
                """
                INSERT INTO user_roles (user_id, role_id, assigned_by_user_id)
                VALUES (:uid, :rid, :assigned_by)
                """
            ),
            {
                "uid": new_user_id,
                "rid": int(member_role_id),
                "assigned_by": current_user.user_id,
            },
        )

    # Open default Normal Savings & Share Capital accounts
    default_products = (
        db.execute(
            text(
                """
                SELECT savings_product_id, account_type
                FROM savings_products
                WHERE is_active = TRUE
                  AND account_type IN ('NORMAL_SAVINGS', 'SHARE_CAPITAL')
                ORDER BY savings_product_id ASC
                """
            )
        )
        .mappings()
        .all()
    )
    for idx, prod in enumerate(default_products, start=1):
        prefix = "SAV" if prod["account_type"] == "NORMAL_SAVINGS" else "SHR"
        acc_no = f"{prefix}-{member_id:05d}-{idx}"
        db.execute(
            text(
                """
                INSERT INTO member_accounts (
                    account_number, member_id, savings_product_id, status, opened_on
                ) VALUES (
                    :acc_no, :mid, :spid, 'ACTIVE', :opened_on
                )
                """
            ),
            {
                "acc_no": acc_no,
                "mid": member_id,
                "spid": int(prod["savings_product_id"]),
                "opened_on": today,
            },
        )

    # Send credentials via email BEFORE committing so failure rolls back cleanly
    try:
        send_member_welcome_email(member_email, full_name, member_number, temp_pin)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Member was not approved because the welcome email failed to send: {exc}",
        )

    # Mark application approved
    db.execute(
        text(
            """
            UPDATE membership_applications
            SET status = 'APPROVED',
                reviewed_by_user_id = :uid,
                reviewed_at = :now_eat,
                decision_reason = :reason,
                resulting_member_id = :mid
            WHERE membership_application_id = :app_id
            """
        ),
        {
            "uid": current_user.user_id,
            "now_eat": now_eat,
            "reason": reason or "KYC verified and membership approved.",
            "mid": member_id,
            "app_id": app_id,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO notifications (
                user_id, event_code, notification_type, title, message,
                target_path, entity_type, entity_id, created_at
            ) VALUES (
                :uid, 'MEMBER_APPROVED', 'SUCCESS', 'Welcome to Utimo SACCO',
                :msg, '/member', 'members', :mid, :now_eat
            )
            """
        ),
        {
            "uid": new_user_id,
            "msg": f"Your membership ({member_number}) is active. You can now view savings and apply for loans.",
            "mid": member_id,
            "now_eat": now_eat,
        },
    )

    db.execute(
        text(
            """
            INSERT INTO audit_logs (
                actor_user_id, action_code, entity_type, entity_id, after_data, reason
            ) VALUES (
                :uid, 'MEMBER_APPROVED', 'members', :mid, :after_data,
                'KYC verified and membership approved. Credentials emailed to member.'
            )
            """
        ),
        {
            "uid": current_user.user_id,
            "mid": member_id,
            "after_data": json.dumps(
                {
                    "application_number": app_row["application_number"],
                    "member_number": member_number,
                }
            ),
        },
    )

    db.commit()
    return {
        "ok": True,
        "status": "APPROVED",
        "member_number": member_number,
        "sent_to": mask_email(member_email),
    }


