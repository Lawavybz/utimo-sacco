from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    LargeBinary,
    Numeric,
    SmallInteger,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column
from app.db.session import Base


class Branch(Base):
    __tablename__ = "branches"

    branch_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    branch_code: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    branch_name: Mapped[str] = mapped_column(String(120), nullable=False)
    address: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(32))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(3), server_default=func.now())


class Route(Base):
    __tablename__ = "routes"

    route_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    route_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    route_name: Mapped[str] = mapped_column(String(120), nullable=False)
    start_point: Mapped[str | None] = mapped_column(String(120))
    end_point: Mapped[str | None] = mapped_column(String(120))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Member(Base):
    __tablename__ = "members"

    member_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    member_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    branch_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("branches.branch_id")
    )
    first_name: Mapped[str] = mapped_column(String(80), nullable=False)
    middle_name: Mapped[str | None] = mapped_column(String(80))
    last_name: Mapped[str] = mapped_column(String(80), nullable=False)
    phone_e164: Mapped[str] = mapped_column(String(20), nullable=False)
    email: Mapped[str | None] = mapped_column(String(254))
    national_id_last4: Mapped[str | None] = mapped_column(String(4))
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    occupation_type: Mapped[str | None] = mapped_column(String(50))
    joined_on: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("PENDING", "ACTIVE", "SUSPENDED", "INACTIVE", "EXITED"),
        default="PENDING",
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(3), server_default=func.now())


class Role(Base):
    __tablename__ = "roles"

    role_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    role_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    role_name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255))
    is_system_role: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class User(Base):
    __tablename__ = "users"

    user_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    user_type: Mapped[str] = mapped_column(Enum("MEMBER", "STAFF"), nullable=False)
    member_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("members.member_id"), unique=True
    )
    staff_number: Mapped[str | None] = mapped_column(String(32), unique=True)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    phone_e164: Mapped[str | None] = mapped_column(String(20))
    staff_title: Mapped[str | None] = mapped_column(String(100))
    branch_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("branches.branch_id")
    )
    password_hash: Mapped[str | None] = mapped_column(String(255))
    member_pin_hash: Mapped[str | None] = mapped_column(String(255))
    mfa_required: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    account_status: Mapped[str] = mapped_column(
        Enum("INVITED", "ACTIVE", "LOCKED", "DISABLED"),
        default="INVITED",
        nullable=False,
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(3))
    created_at: Mapped[datetime] = mapped_column(DateTime(3), server_default=func.now())


class UserRole(Base):
    __tablename__ = "user_roles"

    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.user_id"), primary_key=True
    )
    role_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("roles.role_id"), primary_key=True
    )
    assigned_by_user_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.user_id")
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(3), server_default=func.now()
    )


class AuthChallenge(Base):
    __tablename__ = "auth_challenges"

    challenge_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.user_id"), nullable=False
    )
    purpose: Mapped[str] = mapped_column(
        Enum("LOGIN_OTP", "PASSWORD_RESET", "ACCOUNT_ACTIVATION"), nullable=False
    )
    delivery_channel: Mapped[str] = mapped_column(Enum("SMS", "EMAIL"), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(3), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(3))
    failed_attempts: Mapped[int] = mapped_column(
        SmallInteger, default=0, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(3), server_default=func.now())


class Vehicle(Base):
    __tablename__ = "vehicles"

    vehicle_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    registration_number: Mapped[str] = mapped_column(
        String(20), unique=True, nullable=False
    )
    make: Mapped[str | None] = mapped_column(String(80))
    model: Mapped[str | None] = mapped_column(String(80))
    seating_capacity: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    route_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("routes.route_id")
    )
    status: Mapped[str] = mapped_column(
        Enum("ACTIVE", "OFF_ROAD", "UNDER_REPAIR", "SUSPENDED", "SOLD", "INACTIVE"),
        default="ACTIVE",
        nullable=False,
    )


class MemberVehicleRole(Base):
    __tablename__ = "member_vehicle_roles"

    member_vehicle_role_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    member_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("members.member_id"), nullable=False
    )
    vehicle_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("vehicles.vehicle_id"), nullable=False
    )
    relationship_type: Mapped[str] = mapped_column(
        Enum("OWNER", "DRIVER", "CONDUCTOR", "OTHER"), nullable=False
    )
    valid_from: Mapped[date] = mapped_column(Date, nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    recorded_by_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.user_id"), nullable=False
    )


class SavingsProduct(Base):
    __tablename__ = "savings_products"

    savings_product_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    product_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    product_name: Mapped[str] = mapped_column(String(120), nullable=False)
    account_type: Mapped[str] = mapped_column(
        Enum("NORMAL_SAVINGS", "SHARE_CAPITAL", "FIXED_DEPOSIT", "WELFARE", "OTHER"),
        nullable=False,
    )
    minimum_opening_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=0, nullable=False
    )
    withdrawal_notice_days: Mapped[int] = mapped_column(
        SmallInteger, default=0, nullable=False
    )
    loan_eligibility_wait_days: Mapped[int] = mapped_column(
        SmallInteger, default=0, nullable=False
    )
    dividend_eligible: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class MemberAccount(Base):
    __tablename__ = "member_accounts"

    member_account_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    account_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    member_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("members.member_id"), nullable=False
    )
    savings_product_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("savings_products.savings_product_id"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        Enum("PENDING", "ACTIVE", "FROZEN", "CLOSED"), default="ACTIVE", nullable=False
    )
    opened_on: Mapped[date] = mapped_column(Date, nullable=False)


class LoanProduct(Base):
    __tablename__ = "loan_products"

    loan_product_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    product_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    product_name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(String(1000))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class LoanProductVersion(Base):
    __tablename__ = "loan_product_versions"

    loan_product_version_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    loan_product_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("loan_products.loan_product_id"), nullable=False
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    minimum_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), default=0, nullable=False
    )
    maximum_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    maximum_savings_multiplier: Mapped[Decimal | None] = mapped_column(Numeric(8, 3))
    annual_interest_rate: Mapped[Decimal] = mapped_column(
        Numeric(8, 5), default=0, nullable=False
    )
    interest_method: Mapped[str] = mapped_column(
        Enum("FLAT", "REDUCING_BALANCE", "FIXED_FEE", "OTHER"),
        default="REDUCING_BALANCE",
        nullable=False,
    )
    minimum_term_months: Mapped[int] = mapped_column(
        SmallInteger, default=1, nullable=False
    )
    maximum_term_months: Mapped[int | None] = mapped_column(SmallInteger)
    repayment_frequency: Mapped[str] = mapped_column(
        Enum("DAILY", "WEEKLY", "MONTHLY", "OTHER"), default="DAILY", nullable=False
    )
    required_guarantor_count: Mapped[int] = mapped_column(
        SmallInteger, default=4, nullable=False
    )
    guarantor_can_have_active_loan: Mapped[bool] = mapped_column(
        Boolean, default=True, nullable=False
    )
    effective_from: Mapped[date] = mapped_column(Date, nullable=False)
    created_by_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.user_id"), nullable=False
    )


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    auth_session_id: Mapped[int] = mapped_column(
        BigInteger, primary_key=True, autoincrement=True
    )
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False
    )
    refresh_token_hash: Mapped[bytes] = mapped_column(
        LargeBinary(32), nullable=False, unique=True
    )
    issued_at: Mapped[datetime] = mapped_column(
        DateTime(3), nullable=False, default=datetime.utcnow
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(3), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(3), nullable=True)
    ip_address: Mapped[bytes | None] = mapped_column(LargeBinary(16), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)