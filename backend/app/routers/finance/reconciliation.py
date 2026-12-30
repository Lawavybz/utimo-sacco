import calendar
import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.notifications import notify_role
from app.db.session import get_db
from app.routers.auth import get_current_user, get_user_roles
from models import User

from .common import (
    CHANNEL_LABEL,
    CHANNEL_MAP,
    EAT,
    FINANCE_READ_ROLES,
    FINANCE_WRITE_ROLES,
    TX_TYPE_LABEL,
    ContributionRequest,
    DividendRunCreateRequest,
    LoanDisbursementRequest,
    ReconciliationPeriodCreateRequest,
    ReconciliationSubmitRequest,
    RepaymentRequest,
    ReversalCreateRequest,
    ReversalDecisionRequest,
    WithdrawalRequest,
    _create_balanced_journal,
    _full_name,
    _generate_je_number,
    _generate_tx_number,
    _generate_withdrawal_req_number,
    _get_or_create_member_account,
    _iso,
    _log_audit,
    _normalize_channel,
    _notify_member,
    _parse_tx_datetime,
    _require_finance,
    _resolve_cash_account,
    _resolve_gl_by_type_and_hint,
    _short_staff_name,
    _sidebar_counts,
    _to_dec,
    _to_float,
)

router = APIRouter()

# ---------- Reconciliation ----------
@router.get("/reconciliation")
def get_reconciliation(
    period_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db)

    active_accounts = (
        db.execute(
            text(
                """
            SELECT bank_cash_account_id, account_name, account_type, masked_account_reference
            FROM bank_cash_accounts
            WHERE status = 'ACTIVE'
            ORDER BY bank_cash_account_id ASC
            """
            )
        )
        .mappings()
        .all()
    )

    periods = (
        db.execute(
            text(
                """
            SELECT rp.reconciliation_period_id, rp.bank_cash_account_id,
                   bca.account_name, rp.period_start, rp.period_end,
                   rp.statement_opening_balance, rp.statement_closing_balance,
                   rp.system_closing_balance, rp.difference_amount,
                   rp.status, rp.notes,
                   u_prep.display_name AS preparer_name,
                   u_rev.display_name AS reviewer_name
            FROM reconciliation_periods rp
            JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
            LEFT JOIN users u_prep ON u_prep.user_id = rp.prepared_by_user_id
            LEFT JOIN users u_rev ON u_rev.user_id = rp.reviewed_by_user_id
            ORDER BY rp.period_end DESC, rp.reconciliation_period_id DESC
            """
            )
        )
        .mappings()
        .all()
    )

    selected = None
    if periods:
        if period_id:
            selected = next(
                (p for p in periods if int(p["reconciliation_period_id"]) == period_id),
                periods[0],
            )
        else:
            selected = periods[0]

    items = []
    if selected:
        match_rows = (
            db.execute(
                text(
                    """
                SELECT rm.reconciliation_match_id, rm.match_status, rm.explanation,
                       bsl.statement_reference, bsl.transaction_date, bsl.description,
                       bsl.debit_amount, bsl.credit_amount,
                       ft.transaction_number, ft.amount AS tx_amount
                FROM reconciliation_matches rm
                LEFT JOIN bank_statement_lines bsl ON bsl.bank_statement_line_id = rm.bank_statement_line_id
                LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = rm.financial_transaction_id
                WHERE rm.reconciliation_period_id = :pid
                ORDER BY bsl.transaction_date DESC, rm.reconciliation_match_id DESC
                """
                ),
                {"pid": selected["reconciliation_period_id"]},
            )
            .mappings()
            .all()
        )
        for m in match_rows:
            stmt_amt = (
                _to_float(m["credit_amount"])
                if _to_float(m["credit_amount"]) > 0
                else _to_float(m["debit_amount"])
            )
            items.append(
                {
                    "id": int(m["reconciliation_match_id"]),
                    "date": _iso(m["transaction_date"]),
                    "stmt_ref": m["statement_reference"] or "—",
                    "stmt_desc": m["description"]
                    or m["explanation"]
                    or "Statement item",
                    "ledger": m["transaction_number"]
                    or m["explanation"]
                    or "No matching ledger entry",
                    "amount": stmt_amt if stmt_amt > 0 else _to_float(m["tx_amount"]),
                    "status": m["match_status"].replace("_", " ").title(),
                }
            )

    return {
        "accounts": [
            {
                "bank_cash_account_id": int(a["bank_cash_account_id"]),
                "account_name": a["account_name"],
                "account_type": a["account_type"],
                "masked_account_reference": a["masked_account_reference"],
            }
            for a in active_accounts
        ],
        "periods": [
            {
                "reconciliation_period_id": int(p["reconciliation_period_id"]),
                "account_name": p["account_name"],
                "period_start": _iso(p["period_start"]),
                "period_end": _iso(p["period_end"]),
                "status": p["status"],
            }
            for p in periods
        ],
        "selected": {
            "reconciliation_period_id": int(selected["reconciliation_period_id"]),
            "bank_cash_account_id": int(selected["bank_cash_account_id"]),
            "account_name": selected["account_name"],
            "period_start": _iso(selected["period_start"]),
            "period_end": _iso(selected["period_end"]),
            "statement_opening_balance": _to_float(
                selected["statement_opening_balance"]
            ),
            "system_closing_balance": _to_float(selected["system_closing_balance"]),
            "statement_closing_balance": _to_float(
                selected["statement_closing_balance"]
            ),
            "difference_amount": _to_float(selected["difference_amount"]),
            "status": selected["status"],
            "notes": selected["notes"] or "",
            "preparer_name": selected["preparer_name"] or "—",
            "reviewer_name": selected["reviewer_name"] or "Unassigned",
        }
        if selected
        else None,
        "items": items,
    }


@router.post("/reconciliation/periods")
def create_reconciliation_period(
    payload: ReconciliationPeriodCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    try:
        p_start = date.fromisoformat(payload.period_start.strip())
        p_end = date.fromisoformat(payload.period_end.strip())
    except ValueError:
        raise HTTPException(
            status_code=400, detail="Dates must be in YYYY-MM-DD format."
        )

    if p_end < p_start:
        raise HTTPException(
            status_code=400, detail="period_end cannot be earlier than period_start."
        )

    acct = (
        db.execute(
            text(
                """
            SELECT bank_cash_account_id, account_name, gl_account_id
            FROM bank_cash_accounts
            WHERE bank_cash_account_id = :aid AND status = 'ACTIVE'
            LIMIT 1
            """
            ),
            {"aid": payload.bank_cash_account_id},
        )
        .mappings()
        .first()
    )
    if not acct:
        raise HTTPException(
            status_code=404, detail="Active cash/bank account not found."
        )

    sys_bal = _to_dec(
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            WHERE je.status = 'POSTED'
              AND jl.gl_account_id = :gl_id
              AND DATE(je.entry_date) <= :pend
            """
            ),
            {"gl_id": acct["gl_account_id"], "pend": p_end},
        ).scalar()
    )
    open_bal = _to_dec(payload.statement_opening_balance)
    close_bal = _to_dec(payload.statement_closing_balance)
    diff = close_bal - sys_bal

    try:
        res = db.execute(
            text(
                """
                INSERT INTO reconciliation_periods (
                    bank_cash_account_id, period_start, period_end,
                    statement_opening_balance, statement_closing_balance,
                    system_closing_balance, difference_amount,
                    status, prepared_by_user_id, notes
                ) VALUES (
                    :aid, :pstart, :pend,
                    :open_bal, :close_bal,
                    :sys_bal, :diff,
                    'IN_PROGRESS', :uid, :notes
                )
                """
            ),
            {
                "aid": payload.bank_cash_account_id,
                "pstart": p_start,
                "pend": p_end,
                "open_bal": open_bal,
                "close_bal": close_bal,
                "sys_bal": sys_bal,
                "diff": diff,
                "uid": current_user.user_id,
                "notes": (payload.notes or "").strip() or None,
            },
        )
        period_id = int(res.lastrowid)
        _log_audit(
            db,
            current_user.user_id,
            "FINANCE_RECON_PERIOD_CREATED",
            "reconciliation_periods",
            period_id,
            {
                "account_name": acct["account_name"],
                "period_start": p_start.isoformat(),
                "period_end": p_end.isoformat(),
                "system_closing_balance": float(sys_bal),
                "statement_closing_balance": float(close_bal),
            },
            payload.notes,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"A reconciliation period already exists for {acct['account_name']} ({p_start} to {p_end}).",
        )

    return {
        "reconciliation_period_id": period_id,
        "account_name": acct["account_name"],
        "system_closing_balance": float(sys_bal),
        "statement_closing_balance": float(close_bal),
        "difference_amount": float(diff),
        "status": "IN_PROGRESS",
    }


def _parse_csv_amount(raw) -> Decimal:
    if raw is None:
        return Decimal("0.00")
    cleaned = str(raw).replace(",", "").replace("KSh", "").replace("KES", "").strip()
    if not cleaned:
        return Decimal("0.00")
    try:
        return _to_dec(float(cleaned))
    except ValueError:
        return Decimal("0.00")


@router.post("/reconciliation/{period_id}/import-csv")
async def import_reconciliation_statement_csv(
    period_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    period = (
        db.execute(
            text(
                """
            SELECT rp.reconciliation_period_id, rp.bank_cash_account_id,
                   rp.period_start, rp.period_end, rp.statement_closing_balance,
                   rp.status, bca.gl_account_id, bca.account_name
            FROM reconciliation_periods rp
            JOIN bank_cash_accounts bca ON bca.bank_cash_account_id = rp.bank_cash_account_id
            WHERE rp.reconciliation_period_id = :pid
            LIMIT 1
            """
            ),
            {"pid": period_id},
        )
        .mappings()
        .first()
    )
    if not period:
        raise HTTPException(status_code=404, detail="Reconciliation period not found.")
    if period["status"] in {"SUBMITTED", "COMPLETED"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot import statement lines into a {period['status']} period.",
        )

    raw_bytes = await file.read()
    try:
        content = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV file must be UTF-8 encoded.")

    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise HTTPException(
            status_code=400, detail="CSV file is empty or missing headers."
        )

    def _pick(row_lc: dict, candidates: list[str]) -> str:
        for key in candidates:
            if key in row_lc and row_lc[key] is not None:
                val = str(row_lc[key]).strip()
                if val:
                    return val
        return ""

    # Track already-imported references in this period to flag duplicates
    existing_lines = (
        db.execute(
            text(
                """
            SELECT statement_reference, debit_amount, credit_amount
            FROM bank_statement_lines
            WHERE reconciliation_period_id = :pid
            """
            ),
            {"pid": period_id},
        )
        .mappings()
        .all()
    )
    seen_keys = {
        (
            (r["statement_reference"] or "").strip().upper(),
            float(
                r["credit_amount"]
                if _to_float(r["credit_amount"]) > 0
                else r["debit_amount"]
            ),
        )
        for r in existing_lines
        if r["statement_reference"]
    }

    imported = 0
    matched = 0
    unmatched = 0
    duplicates = 0
    skipped = 0

    for raw_row in reader:
        row_lc = {
            str(k).strip().lower(): v for k, v in raw_row.items() if k is not None
        }
        ref = _pick(
            row_lc,
            [
                "reference",
                "statement_reference",
                "ref",
                "receipt",
                "external_reference",
            ],
        )
        desc = (
            _pick(row_lc, ["description", "details", "narrative", "memo"])
            or "Statement line"
        )
        raw_date = _pick(row_lc, ["date", "transaction_date", "txn_date"])

        tx_date = period["period_end"]
        if raw_date:
            try:
                tx_date = date.fromisoformat(raw_date[:10])
            except ValueError:
                tx_date = period["period_end"]

        debit = _parse_csv_amount(
            _pick(
                row_lc, ["debit", "debit_amount", "outflow", "withdrawal", "paid_out"]
            )
        )
        credit = _parse_csv_amount(
            _pick(row_lc, ["credit", "credit_amount", "inflow", "deposit", "paid_in"])
        )

        # Fallback for single 'amount' column (positive = credit, negative = debit)
        if debit == 0 and credit == 0:
            single_amt = _parse_csv_amount(_pick(row_lc, ["amount"]))
            if single_amt > 0:
                credit = single_amt
            elif single_amt < 0:
                debit = abs(single_amt)

        # Respect schema check ck_statement_one_side
        if (debit > 0 and credit > 0) or (debit <= 0 and credit <= 0):
            skipped += 1
            continue

        line_res = db.execute(
            text(
                """
                INSERT INTO bank_statement_lines (
                    reconciliation_period_id, statement_reference, transaction_date,
                    description, debit_amount, credit_amount
                ) VALUES (
                    :pid, :ref, :tdate, :desc, :dr, :cr
                )
                """
            ),
            {
                "pid": period_id,
                "ref": ref[:120] if ref else None,
                "tdate": tx_date,
                "desc": desc[:500],
                "dr": debit,
                "cr": credit,
            },
        )
        line_id = int(line_res.lastrowid)
        imported += 1

        line_amt = float(credit if credit > 0 else debit)
        ref_key = (ref.strip().upper(), round(line_amt, 2)) if ref else None

        if ref_key and ref_key in seen_keys:
            duplicates += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, NULL, 'DUPLICATE', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "expl": f"Duplicate statement reference {ref}",
                    "uid": current_user.user_id,
                },
            )
            continue

        if ref_key:
            seen_keys.add(ref_key)

        tx_match = None
        if ref:
            tx_match = (
                db.execute(
                    text(
                        """
                    SELECT financial_transaction_id, transaction_number, amount
                    FROM financial_transactions
                    WHERE status = 'POSTED'
                      AND (UPPER(TRIM(COALESCE(external_reference, ''))) = :r
                           OR UPPER(TRIM(transaction_number)) = :r)
                      AND ABS(amount - :amt) < 0.01
                    LIMIT 1
                    """
                    ),
                    {"r": ref.strip().upper(), "amt": line_amt},
                )
                .mappings()
                .first()
            )

        if tx_match:
            matched += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, :tx_id, 'MATCHED', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "tx_id": tx_match["financial_transaction_id"],
                    "expl": f"Auto-matched to {tx_match['transaction_number']}",
                    "uid": current_user.user_id,
                },
            )
        else:
            unmatched += 1
            db.execute(
                text(
                    """
                    INSERT INTO reconciliation_matches (
                        reconciliation_period_id, bank_statement_line_id,
                        financial_transaction_id, match_status, explanation,
                        matched_by_user_id
                    ) VALUES (
                        :pid, :lid, NULL, 'UNMATCHED', :expl, :uid
                    )
                    """
                ),
                {
                    "pid": period_id,
                    "lid": line_id,
                    "expl": "No matching posted ledger entry found",
                    "uid": current_user.user_id,
                },
            )

    # Refresh system balance & difference on the period
    sys_bal = _to_dec(
        db.execute(
            text(
                """
            SELECT COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0)
            FROM journal_lines jl
            JOIN journal_entries je ON je.journal_entry_id = jl.journal_entry_id
            WHERE je.status = 'POSTED'
              AND jl.gl_account_id = :gl_id
              AND DATE(je.entry_date) <= :pend
            """
            ),
            {"gl_id": period["gl_account_id"], "pend": period["period_end"]},
        ).scalar()
    )
    diff = _to_dec(period["statement_closing_balance"]) - sys_bal
    db.execute(
        text(
            """
            UPDATE reconciliation_periods
            SET system_closing_balance = :sys_bal,
                difference_amount = :diff
            WHERE reconciliation_period_id = :pid
            """
        ),
        {"sys_bal": sys_bal, "diff": diff, "pid": period_id},
    )

    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_RECON_CSV_IMPORTED",
        "reconciliation_periods",
        period_id,
        {
            "filename": file.filename,
            "imported": imported,
            "matched": matched,
            "unmatched": unmatched,
            "duplicates": duplicates,
            "skipped": skipped,
        },
        f"Imported statement CSV: {file.filename}",
    )
    db.commit()

    return {
        "imported_count": imported,
        "matched_count": matched,
        "unmatched_count": unmatched,
        "duplicate_count": duplicates,
        "skipped_count": skipped,
    }


@router.post("/reconciliation/{period_id}/submit")
def submit_reconciliation(
    period_id: int,
    payload: ReconciliationSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_finance(current_user, db, write=True)
    exists = db.execute(
        text(
            "SELECT reconciliation_period_id FROM reconciliation_periods WHERE reconciliation_period_id = :pid"
        ),
        {"pid": period_id},
    ).scalar()
    if not exists:
        raise HTTPException(status_code=404, detail="Reconciliation period not found.")

    db.execute(
        text(
            """
            UPDATE reconciliation_periods
            SET status = 'SUBMITTED', notes = :notes
            WHERE reconciliation_period_id = :pid
            """
        ),
        {"notes": payload.notes, "pid": period_id},
    )
    _log_audit(
        db,
        current_user.user_id,
        "FINANCE_RECON_SUBMITTED",
        "reconciliation_periods",
        period_id,
        {"status": "SUBMITTED"},
        payload.notes,
    )

    notify_role(
        db,
        "ADMINISTRATOR",
        event_code="RECONCILIATION_SUBMITTED",
        title=f"Reconciliation Submitted (Period #{period_id})",
        message=f"{current_user.display_name} submitted reconciliation period #{period_id} for review.",
        target_path="/admin/accounting/reconciliation",
        entity_type="reconciliation_periods",
        entity_id=period_id,
        notification_type="INFO",
    )

    db.commit()
    return {"reconciliation_period_id": period_id, "status": "SUBMITTED"}


