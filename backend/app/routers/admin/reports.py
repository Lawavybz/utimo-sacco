from datetime import date, datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.routers.auth import get_current_user
from models import User

from .common import EAT, _require_admin, _to_float

router = APIRouter()


# ---------- Operational & Regulatory Reports ----------
def _fmt_ksh(value: float) -> str:
    amount = round(_to_float(value), 2)
    if amount.is_integer():
        return f"KSh {int(amount):,}"
    return f"KSh {amount:,.2f}"


def _fmt_pct(value: Optional[float], decimals: int = 2) -> str:
    if value is None:
        return "—"
    return f"{_to_float(value):.{decimals}f}%"


def _month_range(
    start_date: date, end_date: date, max_months: int = 6
) -> list[tuple[int, int]]:
    months: list[tuple[int, int]] = []
    year, month = start_date.year, start_date.month
    while (year, month) <= (end_date.year, end_date.month):
        months.append((year, month))
        if month == 12:
            year += 1
            month = 1
        else:
            month += 1
    if len(months) > max_months:
        return months[-max_months:]
    return months


def _parse_report_dates(
    date_from: Optional[str], date_to: Optional[str]
) -> tuple[date, date]:
    today = datetime.now(EAT).date()
    default_from = today - timedelta(days=90)
    try:
        start = date.fromisoformat(date_from) if date_from else default_from
        end = date.fromisoformat(date_to) if date_to else today
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid date format. Use YYYY-MM-DD.",
        )
    if start > end:
        raise HTTPException(
            status_code=422,
            detail="Date From cannot be after Date To.",
        )
    return start, end


@router.get("/reports")
def get_admin_report(
    tab: str = Query("loans", pattern="^(members|savings|loans|financial|risk)$"),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    product_id: Optional[int] = Query(None, ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _require_admin(current_user, db)
    start_date, end_date = _parse_report_dates(date_from, date_to)
    params = {"date_from": start_date.isoformat(), "date_to": end_date.isoformat()}

    # Loan products for the filter dropdown
    product_rows = (
        db.execute(
            text(
                """
                SELECT loan_product_id, product_name
                FROM loan_products
                WHERE is_active = TRUE
                ORDER BY product_name ASC
                """
            )
        )
        .mappings()
        .all()
    )
    loan_products = [
        {
            "loan_product_id": int(r["loan_product_id"]),
            "product_name": r["product_name"],
        }
        for r in product_rows
    ]
    product_label = "All Loan Products"
    if product_id is not None:
        matched = next(
            (p for p in loan_products if p["loan_product_id"] == product_id), None
        )
        product_label = matched["product_name"] if matched else f"Product #{product_id}"

    # Staff display name for "Prepared by"
    staff_row = (
        db.execute(
            text("SELECT display_name FROM users WHERE user_id = :uid"),
            {"uid": current_user.user_id},
        )
        .mappings()
        .first()
    )
    prepared_by = (
        f"{staff_row['display_name']} (Admin)"
        if staff_row and staff_row["display_name"]
        else "Administrator"
    )
    generated_at = datetime.now(EAT).strftime("%d %b %Y, %H:%M EAT")

    title = ""
    columns: list[str] = []
    rows: list[list[str]] = []
    totals: list[str] = []

    if tab == "members":
        title = "Member Growth & Group Distribution"
        columns = [
            "Branch / Group",
            "Total Members",
            "Active",
            "New (Period)",
            "Total Savings",
        ]
        result = (
            db.execute(
                text(
                    """
                    SELECT
                        COALESCE(b.branch_name, 'Unassigned') AS group_name,
                        COUNT(DISTINCT m.member_id) AS total_members,
                        COUNT(DISTINCT CASE WHEN m.status = 'ACTIVE' THEN m.member_id END) AS active_members,
                        COUNT(DISTINCT CASE WHEN m.joined_on BETWEEN :date_from AND :date_to THEN m.member_id END) AS new_members,
                        COALESCE(SUM(bal.savings_balance), 0) AS total_savings
                    FROM members m
                    LEFT JOIN branches b ON b.branch_id = m.branch_id
                    LEFT JOIN (
                        SELECT
                            ma.member_id,
                            COALESCE(SUM(
                                CASE
                                    WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) <= :date_to
                                        THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                    ELSE 0
                                END
                            ), 0) AS savings_balance
                        FROM member_accounts ma
                        LEFT JOIN member_account_entries e ON e.member_account_id = ma.member_account_id
                        LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = e.financial_transaction_id
                        GROUP BY ma.member_id
                    ) bal ON bal.member_id = m.member_id
                    WHERE m.joined_on <= :date_to
                    GROUP BY COALESCE(b.branch_name, 'Unassigned')
                    ORDER BY total_members DESC, group_name ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )
        t_members = t_active = t_new = 0
        t_savings = 0.0
        for r in result:
            tm = int(r["total_members"] or 0)
            am = int(r["active_members"] or 0)
            nm = int(r["new_members"] or 0)
            sv = _to_float(r["total_savings"])
            t_members += tm
            t_active += am
            t_new += nm
            t_savings += sv
            rows.append(
                [r["group_name"], f"{tm:,}", f"{am:,}", f"{nm:,}", _fmt_ksh(sv)]
            )
        totals = [
            "Total",
            f"{t_members:,}",
            f"{t_active:,}",
            f"{t_new:,}",
            _fmt_ksh(t_savings),
        ]

    elif tab == "savings":
        title = "Savings & Share Capital Summary"
        columns = [
            "Product",
            "Accounts",
            "Opening Balance",
            "Period Deposits",
            "Closing Balance",
        ]
        result = (
            db.execute(
                text(
                    """
                    SELECT
                        sp.product_name,
                        COUNT(DISTINCT CASE WHEN ma.opened_on <= :date_to AND ma.status <> 'CLOSED' THEN ma.member_account_id END) AS account_count,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) < :date_from
                                    THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                ELSE 0
                            END
                        ), 0) AS opening_balance,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED'
                                     AND e.direction = 'CREDIT'
                                     AND DATE(ft.transaction_date) BETWEEN :date_from AND :date_to
                                    THEN e.amount
                                ELSE 0
                            END
                        ), 0) AS period_deposits,
                        COALESCE(SUM(
                            CASE
                                WHEN ft.status = 'POSTED' AND DATE(ft.transaction_date) <= :date_to
                                    THEN CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END
                                ELSE 0
                            END
                        ), 0) AS closing_balance
                    FROM savings_products sp
                    LEFT JOIN member_accounts ma ON ma.savings_product_id = sp.savings_product_id
                    LEFT JOIN member_account_entries e ON e.member_account_id = ma.member_account_id
                    LEFT JOIN financial_transactions ft ON ft.financial_transaction_id = e.financial_transaction_id
                    WHERE sp.is_active = TRUE
                    GROUP BY sp.savings_product_id, sp.product_name
                    ORDER BY sp.savings_product_id ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )
        t_accts = 0
        t_open = t_dep = t_close = 0.0
        for r in result:
            ac = int(r["account_count"] or 0)
            op = _to_float(r["opening_balance"])
            dp = _to_float(r["period_deposits"])
            cl = _to_float(r["closing_balance"])
            t_accts += ac
            t_open += op
            t_dep += dp
            t_close += cl
            rows.append(
                [r["product_name"], f"{ac:,}", _fmt_ksh(op), _fmt_ksh(dp), _fmt_ksh(cl)]
            )
        totals = [
            "Total",
            f"{t_accts:,}",
            _fmt_ksh(t_open),
            _fmt_ksh(t_dep),
            _fmt_ksh(t_close),
        ]

    elif tab == "loans":
        title = "Loan Portfolio & Arrears Summary"
        columns = [
            "Loan Product",
            "Facilities",
            "Principal Disbursed",
            "Outstanding Balance",
            "Overdue Arrears",
            "PAR %",
        ]
        product_clause = ""
        loan_params = dict(params)
        if product_id is not None:
            product_clause = "AND lp.loan_product_id = :product_id"
            loan_params["product_id"] = product_id

        result = (
            db.execute(
                text(
                    f"""
                    SELECT
                        lp.product_name,
                        COUNT(l.loan_id) AS facilities,
                        COALESCE(SUM(l.principal_approved), 0) AS principal_disbursed,
                        COALESCE(SUM(
                            CASE
                                WHEN l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED')
                                    THEN GREATEST(l.principal_approved - COALESCE(rt.principal_repaid, 0), 0)
                                ELSE 0
                            END
                        ), 0) AS outstanding_balance,
                        COALESCE(SUM(COALESCE(ov.overdue_amount, 0)), 0) AS overdue_arrears
                    FROM loan_products lp
                    LEFT JOIN loan_product_versions lpv ON lpv.loan_product_id = lp.loan_product_id
                    LEFT JOIN loans l
                        ON l.loan_product_version_id = lpv.loan_product_version_id
                        AND l.status IN ('APPROVED', 'ACTIVE', 'IN_ARREARS', 'DEFAULTED', 'PAID_OFF')
                        AND DATE(l.approved_at) <= :date_to
                    LEFT JOIN v_loan_repayment_totals rt ON rt.loan_id = l.loan_id
                    LEFT JOIN (
                        SELECT
                            loan_id,
                            SUM(principal_due + interest_due + fees_due) AS overdue_amount
                        FROM loan_installments
                        WHERE status = 'OVERDUE' AND due_date <= :date_to
                        GROUP BY loan_id
                    ) ov ON ov.loan_id = l.loan_id
                    WHERE lp.is_active = TRUE {product_clause}
                    GROUP BY lp.loan_product_id, lp.product_name
                    ORDER BY outstanding_balance DESC, lp.product_name ASC
                    """
                ),
                loan_params,
            )
            .mappings()
            .all()
        )
        t_fac = 0
        t_prin = t_out = t_ov = 0.0
        for r in result:
            fac = int(r["facilities"] or 0)
            prin = _to_float(r["principal_disbursed"])
            out = _to_float(r["outstanding_balance"])
            ov = _to_float(r["overdue_arrears"])
            par = (ov / out * 100.0) if out > 0 else 0.0
            t_fac += fac
            t_prin += prin
            t_out += out
            t_ov += ov
            rows.append(
                [
                    r["product_name"],
                    f"{fac:,}",
                    _fmt_ksh(prin),
                    _fmt_ksh(out),
                    _fmt_ksh(ov),
                    _fmt_pct(par, 2),
                ]
            )
        t_par = (t_ov / t_out * 100.0) if t_out > 0 else 0.0
        totals = [
            "Portfolio Totals",
            f"{t_fac:,}",
            _fmt_ksh(t_prin),
            _fmt_ksh(t_out),
            _fmt_ksh(t_ov),
            _fmt_pct(t_par, 2),
        ]

    elif tab == "financial":
        title = "Statement of Income & Expenses"
        months = _month_range(start_date, end_date, max_months=6)
        month_keys = [f"{y:04d}-{m:02d}" for y, m in months]
        month_labels = [date(y, m, 1).strftime("%b %Y") for y, m in months]
        columns = ["Line Item", "Category", *month_labels, "Period Total"]

        result = (
            db.execute(
                text(
                    """
                    SELECT
                        ga.gl_account_id,
                        ga.account_name,
                        ga.account_type,
                        DATE_FORMAT(je.entry_date, '%Y-%m') AS ym,
                        COALESCE(SUM(jl.debit_amount), 0) AS total_debit,
                        COALESCE(SUM(jl.credit_amount), 0) AS total_credit
                    FROM gl_accounts ga
                    JOIN journal_lines jl ON jl.gl_account_id = ga.gl_account_id
                    JOIN journal_entries je
                        ON je.journal_entry_id = jl.journal_entry_id
                        AND je.status = 'POSTED'
                        AND je.entry_date BETWEEN :date_from AND :date_to
                    WHERE ga.account_type IN ('INCOME', 'EXPENSE')
                    GROUP BY ga.gl_account_id, ga.account_name, ga.account_type, DATE_FORMAT(je.entry_date, '%Y-%m')
                    ORDER BY FIELD(ga.account_type, 'INCOME', 'EXPENSE'), ga.account_name ASC
                    """
                ),
                params,
            )
            .mappings()
            .all()
        )

        accounts: dict[int, dict] = {}
        month_net: dict[str, float] = {k: 0.0 for k in month_keys}
        for r in result:
            aid = int(r["gl_account_id"])
            atype = r["account_type"]
            ym = r["ym"]
            debit = _to_float(r["total_debit"])
            credit = _to_float(r["total_credit"])
            net = (credit - debit) if atype == "INCOME" else (debit - credit)
            signed_surplus = net if atype == "INCOME" else -net

            if aid not in accounts:
                accounts[aid] = {
                    "name": r["account_name"],
                    "category": "Income" if atype == "INCOME" else "Expense",
                    "by_month": {k: 0.0 for k in month_keys},
                    "total": 0.0,
                }
            if ym in accounts[aid]["by_month"]:
                accounts[aid]["by_month"][ym] += net
                month_net[ym] += signed_surplus
            accounts[aid]["total"] += net

        for acc in accounts.values():
            rows.append(
                [
                    acc["name"],
                    acc["category"],
                    *[_fmt_ksh(acc["by_month"][k]) for k in month_keys],
                    _fmt_ksh(acc["total"]),
                ]
            )

        total_surplus = sum(month_net.values())
        totals = [
            "Net Surplus",
            "—",
            *[_fmt_ksh(month_net[k]) for k in month_keys],
            _fmt_ksh(total_surplus),
        ]

    elif tab == "risk":
        model_row = (
            db.execute(
                text(
                    """
                    SELECT model_name, model_version
                    FROM ml_models
                    WHERE status = 'ACTIVE'
                    ORDER BY ml_model_id DESC
                    LIMIT 1
                    """
                )
            )
            .mappings()
            .first()
        )
        model_suffix = (
            f" ({model_row['model_name']} {model_row['model_version']})"
            if model_row
            else ""
        )
        title = f"ML Credit Risk Distribution Report{model_suffix}"
        columns = [
            "Risk Tier",
            "Applications",
            "Share %",
            "Avg Est. PD",
            "Approved",
            "Declined",
        ]

        product_clause = ""
        risk_params = dict(params)
        if product_id is not None:
            product_clause = "AND lpv.loan_product_id = :product_id"
            risk_params["product_id"] = product_id

        result = (
            db.execute(
                text(
                    f"""
                    SELECT
                        ra.risk_tier,
                        COUNT(*) AS applications,
                        AVG(ra.default_probability) AS avg_pd,
                        SUM(CASE WHEN cd.outcome IN ('APPROVED', 'ADJUSTED') THEN 1 ELSE 0 END) AS approved_count,
                        SUM(CASE WHEN cd.outcome = 'DECLINED' THEN 1 ELSE 0 END) AS declined_count
                    FROM (
                        SELECT loan_application_id, MAX(risk_assessment_id) AS latest_ra_id
                        FROM risk_assessments
                        WHERE DATE(assessed_at) BETWEEN :date_from AND :date_to
                        GROUP BY loan_application_id
                    ) latest_ra
                    JOIN risk_assessments ra ON ra.risk_assessment_id = latest_ra.latest_ra_id
                    JOIN loan_applications la ON la.loan_application_id = ra.loan_application_id
                    JOIN loan_product_versions lpv ON lpv.loan_product_version_id = la.loan_product_version_id
                    LEFT JOIN (
                        SELECT loan_application_id, MAX(committee_decision_id) AS latest_cd_id
                        FROM committee_decisions
                        GROUP BY loan_application_id
                    ) latest_cd ON latest_cd.loan_application_id = ra.loan_application_id
                    LEFT JOIN committee_decisions cd ON cd.committee_decision_id = latest_cd.latest_cd_id
                    WHERE 1 = 1 {product_clause}
                    GROUP BY ra.risk_tier
                    ORDER BY FIELD(ra.risk_tier, 'LOW', 'MEDIUM', 'HIGH', 'UNCLASSIFIED')
                    """
                ),
                risk_params,
            )
            .mappings()
            .all()
        )

        tier_labels = {
            "LOW": "Low Risk",
            "MEDIUM": "Moderate Risk",
            "HIGH": "Elevated Risk",
            "UNCLASSIFIED": "Unclassified",
        }
        total_apps = sum(int(r["applications"] or 0) for r in result)
        t_approved = t_declined = 0
        weighted_pd_sum = 0.0
        weighted_pd_count = 0

        for r in result:
            apps = int(r["applications"] or 0)
            share = (apps / total_apps * 100.0) if total_apps > 0 else 0.0
            avg_pd = _to_float(r["avg_pd"]) * 100.0 if r["avg_pd"] is not None else None
            if r["avg_pd"] is not None:
                weighted_pd_sum += _to_float(r["avg_pd"]) * apps
                weighted_pd_count += apps
            approved = int(r["approved_count"] or 0)
            declined = int(r["declined_count"] or 0)
            t_approved += approved
            t_declined += declined
            rows.append(
                [
                    tier_labels.get(r["risk_tier"], r["risk_tier"]),
                    f"{apps:,}",
                    _fmt_pct(share, 1),
                    _fmt_pct(avg_pd, 1),
                    f"{approved:,}",
                    f"{declined:,}",
                ]
            )

        overall_pd = (
            (weighted_pd_sum / weighted_pd_count * 100.0)
            if weighted_pd_count > 0
            else None
        )
        totals = [
            "Total Assessed",
            f"{total_apps:,}",
            "100.0%" if total_apps > 0 else "0.0%",
            _fmt_pct(overall_pd, 1),
            f"{t_approved:,}",
            f"{t_declined:,}",
        ]

    return {
        "tab": tab,
        "title": title,
        "columns": columns,
        "rows": rows,
        "totals": totals,
        "date_from": start_date.isoformat(),
        "date_to": end_date.isoformat(),
        "product_id": product_id,
        "product_label": product_label,
        "loan_products": loan_products,
        "generated_at": generated_at,
        "prepared_by": prepared_by,
    }


