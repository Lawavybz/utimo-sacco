import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import (
    ALLOWED_INFO_DOCUMENT_TYPES,
    ALLOWED_INFO_EXTENSIONS,
    INFO_UPLOAD_ROOT,
    MAX_INFO_FILE_BYTES,
    GuarantorResponseRequest,
    _require_member,
    _to_float,
)

router = APIRouter()

@router.get("/me/guarantor-requests")
def list_my_guarantor_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    rows = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.loan_application_id,
                    g.guarantee_amount,
                    g.status,
                    g.response_at,
                    g.recorded_at,
                    la.application_number,
                    la.requested_amount,
                    la.requested_term_months,
                    la.purpose_code,
                    la.status AS application_status,
                    m.member_number AS applicant_member_number,
                    CONCAT_WS(' ', m.first_name, m.middle_name, m.last_name) AS applicant_name,
                    lp.product_name,
                    v.guarantor_can_have_active_loan
                FROM loan_application_guarantors g
                JOIN loan_applications la
                  ON la.loan_application_id = g.loan_application_id
                JOIN members m
                  ON m.member_id = la.member_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp
                  ON lp.loan_product_id = v.loan_product_id
                WHERE g.guarantor_member_id = :member_id
                ORDER BY
                    CASE WHEN g.status IN ('PENDING', 'INVITED') THEN 0 ELSE 1 END,
                    g.recorded_at DESC
                """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    pending_count = 0
    for r in rows:
        if r["status"] in ("PENDING", "INVITED"):
            pending_count += 1
        items.append(
            {
                "loan_application_guarantor_id": r["loan_application_guarantor_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "application_status": r["application_status"],
                "applicant_name": r["applicant_name"],
                "applicant_member_number": r["applicant_member_number"],
                "product_name": r["product_name"],
                "requested_amount": _to_float(r["requested_amount"]),
                "requested_term_months": r["requested_term_months"],
                "purpose_code": r["purpose_code"],
                "guarantee_amount": (
                    _to_float(r["guarantee_amount"])
                    if r["guarantee_amount"] is not None
                    else None
                ),
                "status": r["status"],
                "guarantor_can_have_active_loan": bool(
                    r["guarantor_can_have_active_loan"]
                ),
                "response_at": r["response_at"].isoformat()
                if r["response_at"]
                else None,
                "recorded_at": r["recorded_at"].isoformat()
                if r["recorded_at"]
                else None,
            }
        )

    return {"pending_count": pending_count, "items": items}


@router.patch("/me/guarantor-requests/{guarantor_id}/respond")
def respond_to_guarantor_request(
    guarantor_id: int,
    payload: GuarantorResponseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    decision = (payload.decision or "").strip().upper()

    if decision not in ("ACCEPTED", "DECLINED"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Decision must be either ACCEPTED or DECLINED.",
        )

    row = (
        db.execute(
            text(
                """
                SELECT
                    g.loan_application_guarantor_id,
                    g.loan_application_id,
                    g.guarantor_member_id,
                    g.status,
                    la.application_number,
                    la.member_id AS applicant_member_id,
                    la.assigned_officer_user_id,
                    v.guarantor_can_have_active_loan,
                    u.user_id AS applicant_user_id,
                    CONCAT_WS(' ', gm.first_name, gm.last_name) AS guarantor_name,
                    gm.member_number AS guarantor_member_number
                FROM loan_application_guarantors g
                JOIN loan_applications la
                  ON la.loan_application_id = g.loan_application_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN members gm
                  ON gm.member_id = g.guarantor_member_id
                LEFT JOIN users u
                  ON u.member_id = la.member_id AND u.user_type = 'MEMBER'
                WHERE g.loan_application_guarantor_id = :guarantor_id
                LIMIT 1
                """
            ),
            {"guarantor_id": guarantor_id},
        )
        .mappings()
        .first()
    )

    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guarantor request not found.",
        )

    if int(row["guarantor_member_id"]) != int(member_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to respond to this guarantor request.",
        )

    if row["status"] not in ("PENDING", "INVITED"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This guarantor request has already been marked {row['status']}.",
        )

    if decision == "ACCEPTED" and not bool(row["guarantor_can_have_active_loan"]):
        active_loan_count = db.execute(
            text(
                """
                SELECT COUNT(*)
                FROM loans
                WHERE member_id = :member_id
                  AND status IN ('ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                """
            ),
            {"member_id": member_id},
        ).scalar()
        if active_loan_count and int(active_loan_count) > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This loan product does not allow guarantors with an active or unpaid loan.",
            )

    db.execute(
        text(
            """
            UPDATE loan_application_guarantors
            SET status = :decision, response_at = NOW(3)
            WHERE loan_application_guarantor_id = :guarantor_id
            """
        ),
        {"decision": decision, "guarantor_id": guarantor_id},
    )

    verb = "accepted" if decision == "ACCEPTED" else "declined"
    notif_type = "SUCCESS" if decision == "ACCEPTED" else "WARNING"
    guarantor_label = f"{row['guarantor_name']} ({row['guarantor_member_number']})"

    # Notify applicant
    if row["applicant_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:user_id, :event_code, :ntype, :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
                """
            ),
            {
                "user_id": row["applicant_user_id"],
                "event_code": f"GUARANTOR_{decision}",
                "ntype": notif_type,
                "title": f"Guarantor {verb.title()} ({row['application_number']})",
                "message": f"{guarantor_label} has {verb} your request to guarantee {row['application_number']}.",
                "target_path": "/member/loans/applications",
                "entity_id": row["loan_application_id"],
            },
        )

    # Notify assigned credit officer (if assigned)
    if row["assigned_officer_user_id"]:
        db.execute(
            text(
                """
                INSERT INTO notifications
                    (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
                VALUES
                    (:user_id, :event_code, :ntype, :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
                """
            ),
            {
                "user_id": row["assigned_officer_user_id"],
                "event_code": f"GUARANTOR_{decision}",
                "ntype": notif_type,
                "title": f"Guarantor {verb.title()} ({row['application_number']})",
                "message": f"{guarantor_label} {verb} guaranteeing {row['application_number']}.",
                "target_path": f"/officer/applications/{row['application_number']}",
                "entity_id": row["loan_application_id"],
            },
        )

    db.commit()

    return {
        "loan_application_guarantor_id": guarantor_id,
        "status": decision,
        "message": f"Guarantor request {verb}.",
    }


@router.get("/me/info-requests")
def list_my_info_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)

    rows = (
        db.execute(
            text(
                """
                SELECT
                    r.loan_information_request_id,
                    r.loan_application_id,
                    r.request_message,
                    r.due_at,
                    r.status,
                    r.created_at,
                    r.responded_at,
                    la.application_number,
                    la.status AS application_status,
                    lp.product_name,
                    u.display_name AS officer_name
                FROM loan_information_requests r
                JOIN loan_applications la
                  ON la.loan_application_id = r.loan_application_id
                JOIN loan_product_versions v
                  ON v.loan_product_version_id = la.loan_product_version_id
                JOIN loan_products lp
                  ON lp.loan_product_id = v.loan_product_id
                JOIN users u
                  ON u.user_id = r.requested_by_user_id
                WHERE la.member_id = :member_id
                ORDER BY
                    CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END,
                    r.created_at DESC
                """
            ),
            {"member_id": member_id},
        )
        .mappings()
        .all()
    )

    items = []
    open_count = 0
    for r in rows:
        if r["status"] == "OPEN":
            open_count += 1

        responses = (
            db.execute(
                text(
                    """
                    SELECT
                        resp.loan_information_response_id,
                        resp.response_message,
                        resp.created_at
                    FROM loan_information_responses resp
                    WHERE resp.loan_information_request_id = :req_id
                    ORDER BY resp.created_at DESC
                    """
                ),
                {"req_id": r["loan_information_request_id"]},
            )
            .mappings()
            .all()
        )

        resp_list = []
        for resp in responses:
            docs = (
                db.execute(
                    text(
                        """
                        SELECT
                            loan_information_response_document_id,
                            original_filename,
                            uploaded_at
                        FROM loan_information_response_documents
                        WHERE loan_information_response_id = :resp_id
                        ORDER BY uploaded_at ASC
                        """
                    ),
                    {"resp_id": resp["loan_information_response_id"]},
                )
                .mappings()
                .all()
            )
            resp_list.append(
                {
                    "loan_information_response_id": resp[
                        "loan_information_response_id"
                    ],
                    "response_message": resp["response_message"],
                    "created_at": resp["created_at"].isoformat()
                    if resp["created_at"]
                    else None,
                    "documents": [
                        {
                            "loan_information_response_document_id": d[
                                "loan_information_response_document_id"
                            ],
                            "original_filename": d["original_filename"],
                            "uploaded_at": d["uploaded_at"].isoformat()
                            if d["uploaded_at"]
                            else None,
                        }
                        for d in docs
                    ],
                }
            )

        items.append(
            {
                "loan_information_request_id": r["loan_information_request_id"],
                "loan_application_id": r["loan_application_id"],
                "application_number": r["application_number"],
                "application_status": r["application_status"],
                "product_name": r["product_name"],
                "officer_name": r["officer_name"],
                "request_message": r["request_message"],
                "due_at": r["due_at"].isoformat() if r["due_at"] else None,
                "status": r["status"],
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                "responded_at": r["responded_at"].isoformat()
                if r["responded_at"]
                else None,
                "responses": resp_list,
            }
        )

    return {"open_count": open_count, "items": items}


@router.post("/me/info-requests/{request_id}/respond")
async def respond_to_info_request(
    request_id: int,
    response_message: str = Form(""),
    document_type: str = Form("OTHER"),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member_id = _require_member(current_user)
    clean_message = (response_message or "").strip()
    doc_type = (document_type or "OTHER").strip().upper()
    if doc_type not in ALLOWED_INFO_DOCUMENT_TYPES:
        doc_type = "OTHER"

    if not clean_message and file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a response message or attach a supporting document.",
        )

    req_row = (
        db.execute(
            text(
                """
                SELECT
                    r.loan_information_request_id,
                    r.loan_application_id,
                    r.requested_by_user_id,
                    r.status,
                    la.member_id,
                    la.application_number,
                    la.status AS application_status
                FROM loan_information_requests r
                JOIN loan_applications la
                  ON la.loan_application_id = r.loan_application_id
                WHERE r.loan_information_request_id = :req_id
                LIMIT 1
                """
            ),
            {"req_id": request_id},
        )
        .mappings()
        .first()
    )

    if not req_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Information request not found.",
        )

    if int(req_row["member_id"]) != int(member_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to respond to this information request.",
        )

    if req_row["status"] != "OPEN":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This request is already {req_row['status']}.",
        )

    saved_file_meta = None
    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        if ext not in ALLOWED_INFO_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only PDF, JPG, JPEG, and PNG files are allowed.",
            )
        contents = await file.read()
        if len(contents) > MAX_INFO_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File size exceeds the 5 MB limit.",
            )

        app_dir = INFO_UPLOAD_ROOT / str(req_row["loan_application_id"])
        app_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid.uuid4().hex}{ext}"
        storage_key = (
            f"loan_applications/{req_row['loan_application_id']}/{stored_name}"
        )
        (app_dir / stored_name).write_bytes(contents)

        saved_file_meta = {
            "storage_key": storage_key,
            "original_filename": Path(file.filename).name[:255],
        }

    resp_result = db.execute(
        text(
            """
            INSERT INTO loan_information_responses
                (loan_information_request_id, responded_by_user_id, response_message)
            VALUES
                (:req_id, :user_id, :message)
            """
        ),
        {
            "req_id": request_id,
            "user_id": current_user.user_id,
            "message": clean_message or None,
        },
    )
    response_id = resp_result.lastrowid

    if saved_file_meta:
        db.execute(
            text(
                """
                INSERT INTO loan_information_response_documents
                    (loan_information_response_id, storage_key, original_filename)
                VALUES
                    (:resp_id, :storage_key, :original_filename)
                """
            ),
            {
                "resp_id": response_id,
                "storage_key": saved_file_meta["storage_key"],
                "original_filename": saved_file_meta["original_filename"],
            },
        )
        # Also mirror into loan_application_documents so officer sees it in Supporting Documents
        db.execute(
            text(
                """
                INSERT INTO loan_application_documents
                    (loan_application_id, document_type, storage_key, original_filename, verification_status, uploaded_by_user_id)
                VALUES
                    (:app_id, :doc_type, :storage_key, :original_filename, 'PENDING', :user_id)
                """
            ),
            {
                "app_id": req_row["loan_application_id"],
                "doc_type": doc_type,
                "storage_key": saved_file_meta["storage_key"],
                "original_filename": saved_file_meta["original_filename"],
                "user_id": current_user.user_id,
            },
        )

    db.execute(
        text(
            """
            UPDATE loan_information_requests
            SET status = 'RESPONDED', responded_at = NOW(3)
            WHERE loan_information_request_id = :req_id
            """
        ),
        {"req_id": request_id},
    )

    # Return application from MORE_INFO_NEEDED back to UNDER_REVIEW
    if req_row["application_status"] == "MORE_INFO_NEEDED":
        db.execute(
            text(
                """
                UPDATE loan_applications
                SET status = 'UNDER_REVIEW', updated_at = NOW(3)
                WHERE loan_application_id = :app_id
                """
            ),
            {"app_id": req_row["loan_application_id"]},
        )
        db.execute(
            text(
                """
                INSERT INTO loan_application_status_history
                    (loan_application_id, from_status, to_status, reason, changed_by_user_id)
                VALUES
                    (:app_id, 'MORE_INFO_NEEDED', 'UNDER_REVIEW', 'Member responded to information request.', :user_id)
                """
            ),
            {
                "app_id": req_row["loan_application_id"],
                "user_id": current_user.user_id,
            },
        )

    # Notify the requesting officer
    db.execute(
        text(
            """
            INSERT INTO notifications
                (user_id, event_code, notification_type, title, message, target_path, entity_type, entity_id)
            VALUES
                (:user_id, 'INFO_REQUEST_RESPONDED', 'INFO', :title, :message, :target_path, 'LOAN_APPLICATION', :entity_id)
            """
        ),
        {
            "user_id": req_row["requested_by_user_id"],
            "title": f"Member Responded ({req_row['application_number']})",
            "message": (
                f"The applicant replied to your information request on {req_row['application_number']}"
                + (
                    f" and uploaded {saved_file_meta['original_filename']}."
                    if saved_file_meta
                    else "."
                )
            ),
            "target_path": f"/officer/applications/{req_row['application_number']}",
            "entity_id": req_row["loan_application_id"],
        },
    )

    db.commit()

    return {
        "loan_information_request_id": request_id,
        "loan_information_response_id": response_id,
        "status": "RESPONDED",
        "uploaded_file": saved_file_meta["original_filename"]
        if saved_file_meta
        else None,
        "message": "Your response has been sent to the Credit Officer.",
    }
