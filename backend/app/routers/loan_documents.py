import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User
from app.core.notifications import notify_role

router = APIRouter(prefix="/api/loans", tags=["Loan Documents"])

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads" / "loan_applications"
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/jpg",
}
ALLOWED_DOCUMENT_TYPES = {
    "MPESA_BANK_STATEMENT",
    "INCOME_VERIFICATION",
    "GUARANTOR_CONSENT",
    "PSV_INSURANCE",
    "LOGBOOK_OR_PROFORMA",
    "OTHER",
}
STAFF_REVIEW_ROLES = {"CREDIT_OFFICER", "ADMINISTRATOR"}
STAFF_VIEW_ROLES = {"CREDIT_OFFICER", "CREDIT_COMMITTEE", "ADMINISTRATOR"}


class DocumentReviewRequest(BaseModel):
    verification_status: str = Field(..., description="VERIFIED or REJECTED")
    review_note: Optional[str] = Field(None, max_length=500)


def _iso(value) -> Optional[str]:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _check_application_access(
    db: Session, loan_application_id: int, current_user: User
) -> dict:
    app_row = (
        db.execute(
            text(
                """
            SELECT la.loan_application_id, la.member_id, la.application_number
            FROM loan_applications la
            WHERE la.loan_application_id = :app_id
            LIMIT 1
            """
            ),
            {"app_id": loan_application_id},
        )
        .mappings()
        .first()
    )

    if not app_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Loan application not found.",
        )

    roles = set(get_user_roles(db, current_user.user_id))
    is_staff = bool(roles & STAFF_VIEW_ROLES)
    is_owner = current_user.member_id is not None and int(
        current_user.member_id
    ) == int(app_row["member_id"])

    if not (is_owner or is_staff):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access documents for this application.",
        )

    return dict(app_row)


@router.post(
    "/applications/{loan_application_id}/documents",
    status_code=status.HTTP_201_CREATED,
)
async def upload_loan_document(
    loan_application_id: int,
    document_type: str = Form(...),
    file: UploadFile = File(...),
    replace_document_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_application_access(db, loan_application_id, current_user)

    doc_type = document_type.strip().upper()
    if doc_type not in ALLOWED_DOCUMENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid document_type. Allowed: {', '.join(sorted(ALLOWED_DOCUMENT_TYPES))}",
        )

    original_filename = Path(file.filename or "document").name
    ext = Path(original_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF, JPG, JPEG, and PNG files are allowed.",
        )

    if file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Upload a PDF, JPG, or PNG file.",
        )

    contents = await file.read()
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(contents) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds the 5 MB limit.",
        )

    app_dir = UPLOAD_ROOT / str(loan_application_id)
    app_dir.mkdir(parents=True, exist_ok=True)

    stored_name = f"{uuid.uuid4().hex}{ext}"
    file_path = app_dir / stored_name
    file_path.write_bytes(contents)

    storage_key = f"loan_applications/{loan_application_id}/{stored_name}"

    if replace_document_id:
        db.execute(
            text(
                """
                UPDATE loan_application_documents
                SET verification_status = 'REPLACED'
                WHERE loan_application_document_id = :old_id
                  AND loan_application_id = :app_id
                """
            ),
            {"old_id": replace_document_id, "app_id": loan_application_id},
        )

    result = db.execute(
        text(
            """
            INSERT INTO loan_application_documents
                (loan_application_id, document_type, storage_key, original_filename,
                 verification_status, uploaded_by_user_id, uploaded_at)
            VALUES
                (:app_id, :doc_type, :storage_key, :orig_name,
                 'PENDING', :uploader_id, NOW(3))
            """
        ),
        {
            "app_id": loan_application_id,
            "doc_type": doc_type,
            "storage_key": storage_key,
            "orig_name": original_filename[:255],
            "uploader_id": current_user.user_id,
        },
    )

    app_info = _check_application_access(db, loan_application_id, current_user)
    if current_user.user_type == "MEMBER":
        notify_role(
            db,
            "CREDIT_OFFICER",
            event_code="LOAN_DOCUMENT_UPLOADED",
            title=f"Document Uploaded ({app_info['application_number']})",
            message=f"Member uploaded {original_filename[:120]} ({doc_type.replace('_', ' ').title()}) for review.",
            target_path=f"/officer/applications/{app_info['application_number']}",
            entity_type="LOAN_APPLICATION",
            entity_id=loan_application_id,
            notification_type="INFO",
        )

    db.commit()

    return {
        "loan_application_document_id": result.lastrowid,
        "loan_application_id": loan_application_id,
        "document_type": doc_type,
        "original_filename": original_filename[:255],
        "verification_status": "PENDING",
    }


@router.get("/applications/{loan_application_id}/documents")
def list_loan_documents(
    loan_application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _check_application_access(db, loan_application_id, current_user)

    rows = (
        db.execute(
            text(
                """
            SELECT
                loan_application_document_id,
                loan_application_id,
                document_type,
                original_filename,
                verification_status,
                uploaded_at,
                reviewed_at,
                review_note
            FROM loan_application_documents
            WHERE loan_application_id = :app_id
            ORDER BY uploaded_at DESC, loan_application_document_id DESC
            """
            ),
            {"app_id": loan_application_id},
        )
        .mappings()
        .all()
    )

    return {
        "items": [
            {
                "loan_application_document_id": r["loan_application_document_id"],
                "loan_application_id": r["loan_application_id"],
                "document_type": r["document_type"],
                "original_filename": r["original_filename"],
                "verification_status": r["verification_status"],
                "uploaded_at": _iso(r["uploaded_at"]),
                "reviewed_at": _iso(r["reviewed_at"]),
                "review_note": r["review_note"],
            }
            for r in rows
        ]
    }


@router.get("/documents/{document_id}/download")
def download_loan_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.execute(
            text(
                """
            SELECT
                loan_application_document_id,
                loan_application_id,
                storage_key,
                original_filename
            FROM loan_application_documents
            WHERE loan_application_document_id = :doc_id
            LIMIT 1
            """
            ),
            {"doc_id": document_id},
        )
        .mappings()
        .first()
    )

    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    _check_application_access(db, int(doc["loan_application_id"]), current_user)

    # Ensure path stays inside UPLOAD_ROOT
    resolved = (UPLOAD_ROOT.parent / doc["storage_key"]).resolve()
    if UPLOAD_ROOT.resolve() not in resolved.parents or not resolved.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file is missing on server.",
        )

    return FileResponse(path=str(resolved), filename=doc["original_filename"])


@router.patch("/documents/{document_id}/review")
def review_loan_document(
    document_id: int,
    payload: DocumentReviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    roles = set(get_user_roles(db, current_user.user_id))
    if not (roles & STAFF_REVIEW_ROLES):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Credit Officers or Administrators can review documents.",
        )

    new_status = payload.verification_status.strip().upper()
    if new_status not in {"VERIFIED", "REJECTED"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="verification_status must be VERIFIED or REJECTED.",
        )

    doc_row = (
        db.execute(
            text(
                """
                SELECT d.loan_application_document_id, d.original_filename,
                       la.loan_application_id, la.application_number,
                       u.user_id AS member_user_id
                FROM loan_application_documents d
                JOIN loan_applications la ON la.loan_application_id = d.loan_application_id
                LEFT JOIN users u ON u.member_id = la.member_id AND u.user_type = 'MEMBER'
                WHERE d.loan_application_document_id = :doc_id
                LIMIT 1
                """
            ),
            {"doc_id": document_id},
        )
        .mappings()
        .first()
    )

    if not doc_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    db.execute(
        text(
            """
            UPDATE loan_application_documents
            SET verification_status = :new_status,
                review_note = :review_note,
                reviewed_by_user_id = :reviewer_id,
                reviewed_at = NOW(3)
            WHERE loan_application_document_id = :doc_id
            """
        ),
        {
            "new_status": new_status,
            "review_note": (payload.review_note or "").strip() or None,
            "reviewer_id": current_user.user_id,
            "doc_id": document_id,
        },
    )

    if doc_row["member_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:uid, :ecode, :ntype, :title, :msg, '/member/loans/applications', 'LOAN_APPLICATION', :eid)
                """
            ),
            {
                "uid": int(doc_row["member_user_id"]),
                "ecode": f"DOCUMENT_{new_status}",
                "ntype": "SUCCESS" if new_status == "VERIFIED" else "WARNING",
                "title": f"Document {new_status.title()} ({doc_row['application_number']})",
                "msg": f"{doc_row['original_filename']} was marked {new_status}."
                + (
                    f" Note: {payload.review_note.strip()}"
                    if payload.review_note
                    else ""
                ),
                "eid": int(doc_row["loan_application_id"]),
            },
        )

    db.commit()

    return {
        "loan_application_document_id": document_id,
        "verification_status": new_status,
        "review_note": (payload.review_note or "").strip() or None,
    }
