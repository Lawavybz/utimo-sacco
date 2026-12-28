from datetime import date
from decimal import Decimal
from app.core.security import hash_secret
from app.db.session import SessionLocal
from models import (
    Branch,
    LoanProduct,
    LoanProductVersion,
    Member,
    MemberAccount,
    MemberVehicleRole,
    Role,
    Route,
    SavingsProduct,
    User,
    UserRole,
    Vehicle,
)


def run_seed():
    db = SessionLocal()
    try:
        # 1. Branch
        branch = db.query(Branch).filter_by(branch_code="HQ").first()
        if not branch:
            branch = Branch(
                branch_code="HQ",
                branch_name="Utimo SACCO Head Office",
                address="Mombasa, Kenya",
                phone="+254700000000",
            )
            db.add(branch)
            db.flush()

        # 2. Route
        route = db.query(Route).filter_by(route_code="R-105").first()
        if not route:
            route = Route(
                route_code="R-105",
                route_name="Route 105",
                start_point="CBD",
                end_point="Kikuyu",
            )
            db.add(route)
            db.flush()

        # 3. Roles lookup (already inserted by schema.sql)
        roles = {r.role_code: r for r in db.query(Role).all()}

        # 4. Seed 4 Staff Users (matching frontend personas)
        staff_seed = [
            (
                "STF-001",
                "Beatrice Njeri",
                "b.njeri@utimosacco.co.ke",
                "Administrator",
                "ADMINISTRATOR",
                "Admin@1234",
                True,
            ),
            (
                "CR-014",
                "Daniel Kiprop",
                "d.kiprop@utimosacco.co.ke",
                "Credit / Loan Officer",
                "CREDIT_OFFICER",
                "Officer@1234",
                False,
            ),
            (
                "CC-003",
                "Margaret Muthoni",
                "m.muthoni@utimosacco.co.ke",
                "Credit Committee Member",
                "CREDIT_COMMITTEE",
                "Committee@1234",
                True,
            ),
            (
                "FIN-008",
                "Mercy Akinyi",
                "m.akinyi@utimosacco.co.ke",
                "SACCO Accountant",
                "ACCOUNTANT",
                "Finance@1234",
                True,
            ),
        ]

        admin_user = None
        for staff_no, name, email, title, role_code, pw, mfa in staff_seed:
            user = db.query(User).filter_by(email=email).first()
            if not user:
                user = User(
                    user_type="STAFF",
                    staff_number=staff_no,
                    display_name=name,
                    email=email,
                    staff_title=title,
                    branch_id=branch.branch_id,
                    password_hash=hash_secret(pw),
                    mfa_required=mfa,
                    account_status="ACTIVE",
                )
                db.add(user)
                db.flush()

                if role_code in roles:
                    db.add(
                        UserRole(user_id=user.user_id, role_id=roles[role_code].role_id)
                    )
            if role_code == "ADMINISTRATOR":
                admin_user = user

        # 5. Seed Member Persona (Grace Wanjiku Mwangi)
        member = db.query(Member).filter_by(member_number="UTM-01042").first()
        if not member:
            member = Member(
                member_number="UTM-01042",
                branch_id=branch.branch_id,
                first_name="Grace",
                middle_name="Wanjiku",
                last_name="Mwangi",
                phone_e164="+254712345360",
                email="grace.mwangi@example.com",
                national_id_last4="4821",
                occupation_type="Owner",
                joined_on=date(2024, 3, 15),
                status="ACTIVE",
            )
            db.add(member)
            db.flush()

        member_user = db.query(User).filter_by(member_id=member.member_id).first()
        if not member_user:
            member_user = User(
                user_type="MEMBER",
                member_id=member.member_id,
                display_name="Grace Wanjiku Mwangi",
                phone_e164=member.phone_e164,
                branch_id=branch.branch_id,
                member_pin_hash=hash_secret("1234"),
                mfa_required=True,
                account_status="ACTIVE",
            )
            db.add(member_user)
            db.flush()
            if "MEMBER" in roles:
                db.add(
                    UserRole(
                        user_id=member_user.user_id, role_id=roles["MEMBER"].role_id
                    )
                )

        # 6. Vehicles for Grace (KDA 482B & KDB 910F)
        for idx, plate in enumerate(["KDA 482B", "KDB 910F"]):
            v = db.query(Vehicle).filter_by(registration_number=plate).first()
            if not v:
                v = Vehicle(
                    registration_number=plate,
                    make="Toyota",
                    model="Hiace",
                    seating_capacity=14,
                    route_id=route.route_id,
                    status="ACTIVE",
                )
                db.add(v)
                db.flush()

            link = (
                db.query(MemberVehicleRole)
                .filter_by(member_id=member.member_id, vehicle_id=v.vehicle_id)
                .first()
            )
            if not link:
                db.add(
                    MemberVehicleRole(
                        member_id=member.member_id,
                        vehicle_id=v.vehicle_id,
                        relationship_type="OWNER",
                        valid_from=date(2024, 3, 15),
                        is_primary=(idx == 0),
                        recorded_by_user_id=admin_user.user_id,
                    )
                )

        # 7. Savings Products & Grace's Accounts
        sp_sav = db.query(SavingsProduct).filter_by(product_code="NORM_SAV").first()
        if not sp_sav:
            sp_sav = SavingsProduct(
                product_code="NORM_SAV",
                product_name="Normal Savings",
                account_type="NORMAL_SAVINGS",
                dividend_eligible=True,
            )
            db.add(sp_sav)
            db.flush()

        sp_shr = db.query(SavingsProduct).filter_by(product_code="SHARE_CAP").first()
        if not sp_shr:
            sp_shr = SavingsProduct(
                product_code="SHARE_CAP",
                product_name="Share Capital",
                account_type="SHARE_CAPITAL",
                dividend_eligible=True,
            )
            db.add(sp_shr)
            db.flush()

        for acct_no, prod in [("SAV-01042", sp_sav), ("SHR-01042", sp_shr)]:
            if not db.query(MemberAccount).filter_by(account_number=acct_no).first():
                db.add(
                    MemberAccount(
                        account_number=acct_no,
                        member_id=member.member_id,
                        savings_product_id=prod.savings_product_id,
                        status="ACTIVE",
                        opened_on=date(2024, 3, 15),
                    )
                )

        # 8. Loan Products & Initial Versions (3x savings multiplier, 4 guarantors)
        loan_defs = [
            ("DEV_LOAN", "Development Loan", Decimal("600000")),
            ("EMERG_LOAN", "Emergency Loan", Decimal("200000")),
            ("SCHOOL_LOAN", "School Fees Loan", Decimal("150000")),
        ]
        for code, name, max_amt in loan_defs:
            lp = db.query(LoanProduct).filter_by(product_code=code).first()
            if not lp:
                lp = LoanProduct(
                    product_code=code, product_name=name, description=f"{name} product"
                )
                db.add(lp)
                db.flush()
                db.add(
                    LoanProductVersion(
                        loan_product_id=lp.loan_product_id,
                        version_number=1,
                        minimum_amount=Decimal("10000"),
                        maximum_amount=max_amt,
                        maximum_savings_multiplier=Decimal("3.000"),
                        annual_interest_rate=Decimal("1.00000"),
                        interest_method="REDUCING_BALANCE",
                        minimum_term_months=3,
                        maximum_term_months=36,
                        repayment_frequency="DAILY",
                        required_guarantor_count=4,
                        guarantor_can_have_active_loan=True,
                        effective_from=date(2026, 1, 1),
                        created_by_user_id=admin_user.user_id,
                    )
                )

        db.commit()
        print("Seed completed successfully!")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
