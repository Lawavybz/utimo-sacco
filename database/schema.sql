-- Utimo SACCO relational schema: MySQL 8.0.16+ / InnoDB / utf8mb4.
-- Apply to a new database. The application must post balanced journal entries
-- atomically and preserve all posted financial, appraisal, decision and audit records.
CREATE DATABASE IF NOT EXISTS utimo_sacco CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE utimo_sacco;
SET NAMES utf8mb4;

CREATE TABLE branches (
  branch_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_code VARCHAR(20) NOT NULL UNIQUE,
  branch_name VARCHAR(120) NOT NULL,
  address VARCHAR(255), phone VARCHAR(32),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE routes (
  route_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  route_code VARCHAR(30) NOT NULL UNIQUE,
  route_name VARCHAR(120) NOT NULL,
  start_point VARCHAR(120), end_point VARCHAR(120),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE members (
  member_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_number VARCHAR(32) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED,
  first_name VARCHAR(80) NOT NULL, middle_name VARCHAR(80), last_name VARCHAR(80) NOT NULL,
  phone_e164 VARCHAR(20) NOT NULL, email VARCHAR(254),
  national_id_ciphertext VARBINARY(512) COMMENT 'App-encrypted; do not send to ML.',
  national_id_lookup_hash BINARY(32) UNIQUE COMMENT 'HMAC/SHA-256 lookup key from app.',
  national_id_last4 CHAR(4), date_of_birth DATE,
  occupation_type VARCHAR(50) COMMENT 'Owner, driver, conductor, other.',
  joined_on DATE NOT NULL,
  status ENUM('PENDING','ACTIVE','SUSPENDED','INACTIVE','EXITED') NOT NULL DEFAULT 'PENDING',
  exited_on DATE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_member_name (last_name, first_name), KEY ix_member_status (status),
  CONSTRAINT fk_member_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE users (
  user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_type ENUM('MEMBER','STAFF') NOT NULL,
  member_id BIGINT UNSIGNED UNIQUE,
  staff_number VARCHAR(32) UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  email VARCHAR(254) UNIQUE, phone_e164 VARCHAR(20),
  staff_title VARCHAR(100), branch_id BIGINT UNSIGNED,
  password_hash VARCHAR(255) COMMENT 'Staff only; never plaintext.',
  member_pin_hash VARCHAR(255) COMMENT 'Member PIN hash; never plaintext.',
  mfa_required BOOLEAN NOT NULL DEFAULT FALSE,
  account_status ENUM('INVITED','ACTIVE','LOCKED','DISABLED') NOT NULL DEFAULT 'INVITED',
  last_login_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_user_status_type (account_status,user_type),
  CONSTRAINT fk_user_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_user_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE SET NULL,
  CONSTRAINT ck_user_identity CHECK (
    (user_type='MEMBER' AND member_id IS NOT NULL AND member_pin_hash IS NOT NULL) OR
    (user_type='STAFF' AND member_id IS NULL AND email IS NOT NULL AND password_hash IS NOT NULL)
  )
) ENGINE=InnoDB;

CREATE TABLE roles (
  role_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_code VARCHAR(40) NOT NULL UNIQUE, role_name VARCHAR(100) NOT NULL,
  description VARCHAR(255), is_system_role BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE permissions (
  permission_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  permission_code VARCHAR(100) NOT NULL UNIQUE, permission_name VARCHAR(140) NOT NULL,
  area VARCHAR(60) NOT NULL, description VARCHAR(255),
  KEY ix_permission_area (area)
) ENGINE=InnoDB;

CREATE TABLE user_roles (
  user_id BIGINT UNSIGNED NOT NULL, role_id BIGINT UNSIGNED NOT NULL,
  assigned_by_user_id BIGINT UNSIGNED, assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id,role_id),
  CONSTRAINT fk_user_role_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_user_role_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE RESTRICT,
  CONSTRAINT fk_user_role_assigner FOREIGN KEY (assigned_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
  role_id BIGINT UNSIGNED NOT NULL, permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id,permission_id),
  CONSTRAINT fk_role_perm_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE CASCADE,
  CONSTRAINT fk_role_perm_permission FOREIGN KEY (permission_id) REFERENCES permissions(permission_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE auth_challenges (
  challenge_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  purpose ENUM('LOGIN_OTP','PASSWORD_RESET','ACCOUNT_ACTIVATION') NOT NULL,
  delivery_channel ENUM('SMS','EMAIL') NOT NULL,
  code_hash VARCHAR(255) NOT NULL, expires_at DATETIME(3) NOT NULL,
  consumed_at DATETIME(3), failed_attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_auth_challenge_user_expiry (user_id,expires_at),
  CONSTRAINT fk_auth_challenge_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE auth_sessions (
  auth_session_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL, refresh_token_hash BINARY(32) NOT NULL UNIQUE,
  issued_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NOT NULL, revoked_at DATETIME(3),
  ip_address VARBINARY(16), user_agent VARCHAR(500),
  KEY ix_auth_session_user_expiry (user_id,expires_at),
  CONSTRAINT fk_auth_session_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE approval_limit_rules (
  approval_limit_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT UNSIGNED NOT NULL, action_code VARCHAR(80) NOT NULL,
  minimum_amount DECIMAL(14,2) NOT NULL DEFAULT 0, maximum_amount DECIMAL(14,2),
  currency CHAR(3) NOT NULL DEFAULT 'KES', valid_from DATE NOT NULL, valid_to DATE,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_approval_limit (action_code,valid_from,valid_to),
  CONSTRAINT fk_approval_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE RESTRICT,
  CONSTRAINT fk_approval_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_approval_amount CHECK (maximum_amount IS NULL OR maximum_amount>=minimum_amount)
) ENGINE=InnoDB;

CREATE TABLE membership_applications (
  membership_application_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_number VARCHAR(32) NOT NULL UNIQUE, branch_id BIGINT UNSIGNED,
  first_name VARCHAR(80) NOT NULL, middle_name VARCHAR(80), last_name VARCHAR(80) NOT NULL,
  phone_e164 VARCHAR(20) NOT NULL, email VARCHAR(254),
  national_id_ciphertext VARBINARY(512), national_id_lookup_hash BINARY(32),
  status ENUM('SUBMITTED','UNDER_REVIEW','MORE_INFO_NEEDED','APPROVED','DECLINED','WITHDRAWN') NOT NULL DEFAULT 'SUBMITTED',
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reviewed_by_user_id BIGINT UNSIGNED, reviewed_at DATETIME(3), decision_reason VARCHAR(1000),
  resulting_member_id BIGINT UNSIGNED, created_by_user_id BIGINT UNSIGNED,
  KEY ix_membership_app_queue (status,submitted_at),
  CONSTRAINT fk_membership_app_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id) ON DELETE RESTRICT,
  CONSTRAINT fk_membership_app_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_membership_app_member FOREIGN KEY (resulting_member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_membership_app_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE membership_application_documents (
  membership_application_document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  membership_application_id BIGINT UNSIGNED NOT NULL, document_type VARCHAR(60) NOT NULL,
  storage_key VARCHAR(500) NOT NULL, original_filename VARCHAR(255) NOT NULL,
  verification_status ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_membership_app_document FOREIGN KEY (membership_application_id) REFERENCES membership_applications(membership_application_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE member_documents (
  member_document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_id BIGINT UNSIGNED NOT NULL, document_type VARCHAR(60) NOT NULL,
  storage_key VARCHAR(500) NOT NULL, original_filename VARCHAR(255) NOT NULL,
  content_type VARCHAR(120), checksum_sha256 BINARY(32),
  verification_status ENUM('PENDING','VERIFIED','REJECTED','EXPIRED') NOT NULL DEFAULT 'PENDING',
  expires_on DATE, uploaded_by_user_id BIGINT UNSIGNED NOT NULL, verified_by_user_id BIGINT UNSIGNED,
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), verified_at DATETIME(3),
  KEY ix_member_doc (member_id,document_type),
  CONSTRAINT fk_member_doc_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_member_doc_uploader FOREIGN KEY (uploaded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_member_doc_verifier FOREIGN KEY (verified_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE vehicles (
  vehicle_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  registration_number VARCHAR(20) NOT NULL UNIQUE,
  make VARCHAR(80), model VARCHAR(80), seating_capacity SMALLINT UNSIGNED NOT NULL,
  route_id BIGINT UNSIGNED, first_registered_on DATE,
  insurance_expires_on DATE, operating_permit_expires_on DATE,
  status ENUM('ACTIVE','OFF_ROAD','UNDER_REPAIR','SUSPENDED','SOLD','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_vehicle_route_status (route_id,status),
  CONSTRAINT fk_vehicle_route FOREIGN KEY (route_id) REFERENCES routes(route_id) ON DELETE SET NULL,
  CONSTRAINT ck_vehicle_capacity CHECK (seating_capacity>0)
) ENGINE=InnoDB;

CREATE TABLE member_vehicle_roles (
  member_vehicle_role_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  member_id BIGINT UNSIGNED NOT NULL, vehicle_id BIGINT UNSIGNED NOT NULL,
  relationship_type ENUM('OWNER','DRIVER','CONDUCTOR','OTHER') NOT NULL,
  valid_from DATE NOT NULL, valid_to DATE, is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  notes VARCHAR(500), recorded_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_member_vehicle_member (member_id,valid_from,valid_to),
  KEY ix_member_vehicle_vehicle (vehicle_id,valid_from,valid_to),
  CONSTRAINT fk_mvr_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_mvr_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_mvr_user FOREIGN KEY (recorded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_mvr_dates CHECK (valid_to IS NULL OR valid_to>=valid_from)
) ENGINE=InnoDB;

CREATE TABLE vehicle_documents (
  vehicle_document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  document_type ENUM('LOGBOOK','INSURANCE','OPERATING_PERMIT','INSPECTION','OTHER') NOT NULL,
  storage_key VARCHAR(500) NOT NULL, original_filename VARCHAR(255) NOT NULL,
  expires_on DATE, verification_status ENUM('PENDING','VERIFIED','REJECTED','EXPIRED') NOT NULL DEFAULT 'PENDING',
  uploaded_by_user_id BIGINT UNSIGNED NOT NULL, uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_vehicle_doc_expiry (vehicle_id,expires_on),
  CONSTRAINT fk_vehicle_doc_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicle_doc_uploader FOREIGN KEY (uploaded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE savings_products (
  savings_product_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_code VARCHAR(40) NOT NULL UNIQUE, product_name VARCHAR(120) NOT NULL,
  account_type ENUM('NORMAL_SAVINGS','SHARE_CAPITAL','FIXED_DEPOSIT','WELFARE','OTHER') NOT NULL,
  minimum_opening_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  withdrawal_notice_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  loan_eligibility_wait_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  dividend_eligible BOOLEAN NOT NULL DEFAULT FALSE, is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_savings_minimum CHECK (minimum_opening_amount>=0)
) ENGINE=InnoDB;

CREATE TABLE member_accounts (
  member_account_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_number VARCHAR(40) NOT NULL UNIQUE, member_id BIGINT UNSIGNED NOT NULL,
  savings_product_id BIGINT UNSIGNED NOT NULL,
  status ENUM('PENDING','ACTIVE','FROZEN','CLOSED') NOT NULL DEFAULT 'ACTIVE',
  opened_on DATE NOT NULL, closed_on DATE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_member_account_status (member_id,status),
  CONSTRAINT fk_member_account_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_member_account_product FOREIGN KEY (savings_product_id) REFERENCES savings_products(savings_product_id) ON DELETE RESTRICT,
  CONSTRAINT ck_member_account_dates CHECK (closed_on IS NULL OR closed_on>=opened_on)
) ENGINE=InnoDB;

CREATE TABLE vehicle_contribution_rates (
  contribution_rate_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  route_id BIGINT UNSIGNED, seating_capacity SMALLINT UNSIGNED NOT NULL,
  amount_per_day DECIMAL(14,2) NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'KES',
  valid_from DATE NOT NULL, valid_to DATE, created_by_user_id BIGINT UNSIGNED NOT NULL,
  KEY ix_vehicle_rate_lookup (seating_capacity,route_id,valid_from,valid_to),
  CONSTRAINT fk_vehicle_rate_route FOREIGN KEY (route_id) REFERENCES routes(route_id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicle_rate_user FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_vehicle_rate_values CHECK (amount_per_day>=0 AND seating_capacity>0 AND (valid_to IS NULL OR valid_to>=valid_from))
) ENGINE=InnoDB;

CREATE TABLE financial_transactions (
  financial_transaction_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transaction_number VARCHAR(40) NOT NULL UNIQUE,
  transaction_type ENUM('CONTRIBUTION','WITHDRAWAL','SHARE_PURCHASE','LOAN_REPAYMENT','LOAN_DISBURSEMENT','DIVIDEND','FEE','INCOME','EXPENSE','TRANSFER','REVERSAL','ADJUSTMENT') NOT NULL,
  member_id BIGINT UNSIGNED, vehicle_id BIGINT UNSIGNED, loan_id BIGINT UNSIGNED,
  transaction_date DATETIME(3) NOT NULL, amount DECIMAL(14,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  channel ENUM('MPESA_PAYBILL','MPESA_TILL','CASH','BANK_TRANSFER','CHEQUE','INTERNAL','OTHER') NOT NULL,
  external_reference VARCHAR(100),
  status ENUM('PENDING','POSTED','REJECTED','REVERSED') NOT NULL DEFAULT 'PENDING',
  description VARCHAR(500), idempotency_key VARCHAR(100) UNIQUE,
  reversal_of_transaction_id BIGINT UNSIGNED,
  created_by_user_id BIGINT UNSIGNED NOT NULL, posted_by_user_id BIGINT UNSIGNED, posted_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_external_payment_ref (channel,external_reference),
  KEY ix_fin_txn_member_date (member_id,transaction_date),
  KEY ix_fin_txn_loan_date (loan_id,transaction_date),
  KEY ix_fin_txn_status_date (status,transaction_date),
  CONSTRAINT fk_fin_txn_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_txn_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_txn_reversal FOREIGN KEY (reversal_of_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_txn_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_fin_txn_poster FOREIGN KEY (posted_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_fin_txn_amount CHECK (amount>0)
) ENGINE=InnoDB;

CREATE TABLE transaction_approval_events (
  transaction_approval_event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  financial_transaction_id BIGINT UNSIGNED NOT NULL, approval_step SMALLINT UNSIGNED NOT NULL,
  reviewer_user_id BIGINT UNSIGNED NOT NULL,
  decision ENUM('APPROVED','REJECTED','RETURNED') NOT NULL,
  reason VARCHAR(1000), reviewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_transaction_approval_step (financial_transaction_id,approval_step,reviewer_user_id),
  CONSTRAINT fk_txn_approval_transaction FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_txn_approval_reviewer FOREIGN KEY (reviewer_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE member_account_entries (
  member_account_entry_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  financial_transaction_id BIGINT UNSIGNED NOT NULL, member_account_id BIGINT UNSIGNED NOT NULL,
  entry_type ENUM('CONTRIBUTION','WITHDRAWAL','SHARE_PURCHASE','DIVIDEND','FEE','ADJUSTMENT','REVERSAL') NOT NULL,
  direction ENUM('CREDIT','DEBIT') NOT NULL, amount DECIMAL(14,2) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_account_entries_account_date (member_account_id,created_at),
  CONSTRAINT fk_account_entry_txn FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_account_entry_account FOREIGN KEY (member_account_id) REFERENCES member_accounts(member_account_id) ON DELETE RESTRICT,
  CONSTRAINT ck_account_entry_amount CHECK (amount>0)
) ENGINE=InnoDB;

CREATE TABLE vehicle_daily_dues (
  vehicle_daily_due_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_id BIGINT UNSIGNED NOT NULL, due_date DATE NOT NULL,
  contribution_rate_id BIGINT UNSIGNED, amount_due DECIMAL(14,2) NOT NULL,
  status ENUM('DUE','PARTIALLY_PAID','PAID','WAIVED','EXEMPT') NOT NULL DEFAULT 'DUE',
  waiver_reason ENUM('GARAGE_REPAIR','ACCIDENT','INSPECTION','OTHER'),
  waiver_note VARCHAR(500),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_vehicle_due_date (vehicle_id,due_date),
  KEY ix_vehicle_due_status (due_date,status),
  CONSTRAINT fk_vehicle_due_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicle_due_rate FOREIGN KEY (contribution_rate_id) REFERENCES vehicle_contribution_rates(contribution_rate_id) ON DELETE SET NULL,
  CONSTRAINT ck_vehicle_due_amount CHECK (amount_due>=0)
) ENGINE=InnoDB;

CREATE TABLE vehicle_due_payments (
  vehicle_due_payment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  vehicle_daily_due_id BIGINT UNSIGNED NOT NULL,
  financial_transaction_id BIGINT UNSIGNED NOT NULL,
  amount_applied DECIMAL(14,2) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_due_payment_txn (vehicle_daily_due_id, financial_transaction_id),
  CONSTRAINT fk_vehicle_due_payment_due FOREIGN KEY (vehicle_daily_due_id) REFERENCES vehicle_daily_dues(vehicle_daily_due_id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicle_due_payment_txn FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT ck_vehicle_due_payment_amount CHECK (amount_applied>0)
) ENGINE=InnoDB;

CREATE TABLE withdrawal_requests (
  withdrawal_request_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_number VARCHAR(40) NOT NULL UNIQUE, member_account_id BIGINT UNSIGNED NOT NULL,
  requested_amount DECIMAL(14,2) NOT NULL, notice_period_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  requested_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), eligible_on DATE,
  status ENUM('SUBMITTED','UNDER_REVIEW','APPROVED','DECLINED','PAID','CANCELLED') NOT NULL DEFAULT 'SUBMITTED',
  decision_reason VARCHAR(1000), reviewed_by_user_id BIGINT UNSIGNED, paid_transaction_id BIGINT UNSIGNED,
  KEY ix_withdrawal_queue (member_account_id,status),
  CONSTRAINT fk_withdrawal_account FOREIGN KEY (member_account_id) REFERENCES member_accounts(member_account_id) ON DELETE RESTRICT,
  CONSTRAINT fk_withdrawal_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_withdrawal_txn FOREIGN KEY (paid_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT ck_withdrawal_amount CHECK (requested_amount>0)
) ENGINE=InnoDB;

CREATE TABLE dividend_runs (
  dividend_run_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  run_name VARCHAR(120) NOT NULL, financial_year SMALLINT UNSIGNED NOT NULL,
  account_type ENUM('NORMAL_SAVINGS','SHARE_CAPITAL','FIXED_DEPOSIT','WELFARE','OTHER') NOT NULL,
  rate_percent DECIMAL(8,5) NOT NULL,
  status ENUM('DRAFT','REVIEW','APPROVED','POSTED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  approved_by_user_id BIGINT UNSIGNED, posted_by_user_id BIGINT UNSIGNED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_dividend_year_type (financial_year,account_type),
  CONSTRAINT fk_dividend_approver FOREIGN KEY (approved_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_dividend_poster FOREIGN KEY (posted_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT ck_dividend_rate CHECK (rate_percent>=0)
) ENGINE=InnoDB;

CREATE TABLE dividend_allocations (
  dividend_allocation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dividend_run_id BIGINT UNSIGNED NOT NULL, member_account_id BIGINT UNSIGNED NOT NULL,
  eligible_balance DECIMAL(14,2) NOT NULL, allocated_amount DECIMAL(14,2) NOT NULL,
  financial_transaction_id BIGINT UNSIGNED,
  UNIQUE KEY uq_dividend_account (dividend_run_id,member_account_id),
  CONSTRAINT fk_dividend_allocation_run FOREIGN KEY (dividend_run_id) REFERENCES dividend_runs(dividend_run_id) ON DELETE RESTRICT,
  CONSTRAINT fk_dividend_allocation_account FOREIGN KEY (member_account_id) REFERENCES member_accounts(member_account_id) ON DELETE RESTRICT,
  CONSTRAINT fk_dividend_allocation_txn FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT ck_dividend_amounts CHECK (eligible_balance>=0 AND allocated_amount>=0)
) ENGINE=InnoDB;

CREATE TABLE loan_products (
  loan_product_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_code VARCHAR(40) NOT NULL UNIQUE, product_name VARCHAR(120) NOT NULL,
  description VARCHAR(1000), is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE loan_product_versions (
  loan_product_version_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_product_id BIGINT UNSIGNED NOT NULL, version_number INT UNSIGNED NOT NULL,
  minimum_amount DECIMAL(14,2) NOT NULL DEFAULT 0, maximum_amount DECIMAL(14,2),
  maximum_savings_multiplier DECIMAL(8,3),
  annual_interest_rate DECIMAL(8,5) NOT NULL DEFAULT 0 COMMENT 'Percentage points: 1.00000 means 1 percent per year.',
  interest_method ENUM('FLAT','REDUCING_BALANCE','FIXED_FEE','OTHER') NOT NULL DEFAULT 'REDUCING_BALANCE',
  minimum_term_months SMALLINT UNSIGNED NOT NULL DEFAULT 1, maximum_term_months SMALLINT UNSIGNED,
  repayment_frequency ENUM('DAILY','WEEKLY','MONTHLY','OTHER') NOT NULL DEFAULT 'MONTHLY',
  required_guarantor_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  guarantor_can_have_active_loan BOOLEAN NOT NULL DEFAULT FALSE,
  processing_fee DECIMAL(14,2) NOT NULL DEFAULT 0, insurance_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  eligibility_wait_days SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  effective_from DATE NOT NULL, effective_to DATE,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_loan_product_version (loan_product_id,version_number),
  KEY ix_loan_product_effective (loan_product_id,effective_from,effective_to),
  CONSTRAINT fk_loan_version_product FOREIGN KEY (loan_product_id) REFERENCES loan_products(loan_product_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_version_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_loan_product_amounts CHECK (maximum_amount IS NULL OR maximum_amount>=minimum_amount),
  CONSTRAINT ck_loan_product_terms CHECK (maximum_term_months IS NULL OR maximum_term_months>=minimum_term_months),
  CONSTRAINT ck_loan_product_dates CHECK (effective_to IS NULL OR effective_to>=effective_from)
) ENGINE=InnoDB;

CREATE TABLE loan_applications (
  loan_application_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  application_number VARCHAR(40) NOT NULL UNIQUE,
  member_id BIGINT UNSIGNED NOT NULL, loan_product_version_id BIGINT UNSIGNED NOT NULL,
  assigned_officer_user_id BIGINT UNSIGNED,
  requested_amount DECIMAL(14,2) NOT NULL, requested_term_months SMALLINT UNSIGNED NOT NULL,
  purpose_code VARCHAR(50) NOT NULL COMMENT 'School fees, emergency, repair, other.',
  purpose_details VARCHAR(1000), declared_monthly_income DECIMAL(14,2), income_source VARCHAR(120),
  status ENUM('DRAFT','SUBMITTED','PENDING_REVIEW','UNDER_REVIEW','MORE_INFO_NEEDED','APPRAISAL_DRAFT','AWAITING_COMMITTEE','RETURNED_FOR_APPRAISAL','APPROVED','ADJUSTED','DECLINED','WITHDRAWN','CLOSED') NOT NULL DEFAULT 'DRAFT',
  submitted_at DATETIME(3), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_loan_app_member_date (member_id,created_at),
  KEY ix_loan_app_queue (status,assigned_officer_user_id,submitted_at),
  CONSTRAINT fk_loan_app_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_app_product_version FOREIGN KEY (loan_product_version_id) REFERENCES loan_product_versions(loan_product_version_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_app_officer FOREIGN KEY (assigned_officer_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT ck_loan_app_values CHECK (requested_amount>0 AND requested_term_months>0 AND (declared_monthly_income IS NULL OR declared_monthly_income>=0))
) ENGINE=InnoDB;

CREATE TABLE loan_application_status_history (
  status_history_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, from_status VARCHAR(40), to_status VARCHAR(40) NOT NULL,
  reason VARCHAR(1000), changed_by_user_id BIGINT UNSIGNED,
  changed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_loan_app_status_history (loan_application_id,changed_at),
  CONSTRAINT fk_loan_status_application FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_status_user FOREIGN KEY (changed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE loan_information_requests (
  loan_information_request_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, requested_by_user_id BIGINT UNSIGNED NOT NULL,
  request_message VARCHAR(2000) NOT NULL, due_at DATETIME(3),
  status ENUM('OPEN','RESPONDED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'OPEN',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), responded_at DATETIME(3),
  KEY ix_loan_info_request (loan_application_id,status,created_at),
  CONSTRAINT fk_loan_info_app FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_info_user FOREIGN KEY (requested_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE loan_information_responses (
  loan_information_response_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_information_request_id BIGINT UNSIGNED NOT NULL, responded_by_user_id BIGINT UNSIGNED NOT NULL,
  response_message VARCHAR(2000), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_loan_info_response_request FOREIGN KEY (loan_information_request_id) REFERENCES loan_information_requests(loan_information_request_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_info_response_user FOREIGN KEY (responded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE loan_information_response_documents (
  loan_information_response_document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_information_response_id BIGINT UNSIGNED NOT NULL,
  storage_key VARCHAR(500) NOT NULL, original_filename VARCHAR(255) NOT NULL,
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_loan_info_response_doc FOREIGN KEY (loan_information_response_id) REFERENCES loan_information_responses(loan_information_response_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE loan_application_documents (
  loan_application_document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, document_type VARCHAR(60) NOT NULL,
  storage_key VARCHAR(500) NOT NULL, original_filename VARCHAR(255) NOT NULL,
  verification_status ENUM('PENDING','VERIFIED','REJECTED','REPLACED') NOT NULL DEFAULT 'PENDING',
  uploaded_by_user_id BIGINT UNSIGNED NOT NULL, reviewed_by_user_id BIGINT UNSIGNED,
  uploaded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), reviewed_at DATETIME(3),
  review_note VARCHAR(500),
  KEY ix_loan_app_doc (loan_application_id,verification_status),
  CONSTRAINT fk_loan_app_doc_app FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_app_doc_uploader FOREIGN KEY (uploaded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_app_doc_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE loan_application_guarantors (
  loan_application_guarantor_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, guarantor_member_id BIGINT UNSIGNED NOT NULL,
  guarantee_amount DECIMAL(14,2),
  status ENUM('INVITED','PENDING','ACCEPTED','DECLINED','RELEASED') NOT NULL DEFAULT 'PENDING',
  response_at DATETIME(3), recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_application_guarantor (loan_application_id,guarantor_member_id),
  KEY ix_guarantor_member (guarantor_member_id,status),
  CONSTRAINT fk_guarantor_app FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_guarantor_member FOREIGN KEY (guarantor_member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT ck_guarantee_amount CHECK (guarantee_amount IS NULL OR guarantee_amount>=0)
) ENGINE=InnoDB;

CREATE TABLE loan_appraisals (
  loan_appraisal_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, version_number INT UNSIGNED NOT NULL,
  officer_user_id BIGINT UNSIGNED NOT NULL,
  recommendation ENUM('RECOMMEND_APPROVAL','RECOMMEND_ADJUSTMENT','RECOMMEND_DECLINE','RETURN_FOR_INFORMATION') NOT NULL,
  recommended_amount DECIMAL(14,2), recommended_term_months SMALLINT UNSIGNED,
  evidence_summary TEXT NOT NULL, policy_notes TEXT, model_difference_reason TEXT, conditions TEXT,
  submitted_at DATETIME(3), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_appraisal_version (loan_application_id,version_number),
  CONSTRAINT fk_appraisal_application FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_appraisal_officer FOREIGN KEY (officer_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_appraisal_values CHECK ((recommended_amount IS NULL OR recommended_amount>0) AND (recommended_term_months IS NULL OR recommended_term_months>0))
) ENGINE=InnoDB;

CREATE TABLE eligibility_check_results (
  eligibility_check_result_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, loan_appraisal_id BIGINT UNSIGNED,
  rule_code VARCHAR(80) NOT NULL, rule_version VARCHAR(40),
  result ENUM('PASS','NEEDS_REVIEW','NOT_MET','NOT_APPLICABLE') NOT NULL,
  explanation VARCHAR(1000), checked_by_user_id BIGINT UNSIGNED NOT NULL,
  checked_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_eligibility_app (loan_application_id,checked_at),
  CONSTRAINT fk_eligibility_app FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_eligibility_appraisal FOREIGN KEY (loan_appraisal_id) REFERENCES loan_appraisals(loan_appraisal_id) ON DELETE SET NULL,
  CONSTRAINT fk_eligibility_user FOREIGN KEY (checked_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE committee_decisions (
  committee_decision_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, loan_appraisal_id BIGINT UNSIGNED,
  decision_round SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  outcome ENUM('APPROVED','ADJUSTED','DECLINED','RETURNED_FOR_CLARIFICATION') NOT NULL,
  approved_amount DECIMAL(14,2), approved_term_months SMALLINT UNSIGNED,
  conditions TEXT, internal_reason TEXT NOT NULL, member_explanation TEXT,
  recorded_by_user_id BIGINT UNSIGNED NOT NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_committee_decision_round (loan_application_id,decision_round),
  CONSTRAINT fk_decision_application FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_decision_appraisal FOREIGN KEY (loan_appraisal_id) REFERENCES loan_appraisals(loan_appraisal_id) ON DELETE SET NULL,
  CONSTRAINT fk_decision_user FOREIGN KEY (recorded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_decision_terms CHECK ((approved_amount IS NULL OR approved_amount>0) AND (approved_term_months IS NULL OR approved_term_months>0))
) ENGINE=InnoDB;

CREATE TABLE committee_votes (
  committee_vote_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  committee_decision_id BIGINT UNSIGNED NOT NULL, committee_member_user_id BIGINT UNSIGNED NOT NULL,
  vote ENUM('APPROVE','ADJUST','DECLINE','ABSTAIN') NOT NULL,
  reason VARCHAR(2000), voted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_committee_vote_member (committee_decision_id,committee_member_user_id),
  CONSTRAINT fk_vote_decision FOREIGN KEY (committee_decision_id) REFERENCES committee_decisions(committee_decision_id) ON DELETE RESTRICT,
  CONSTRAINT fk_vote_member FOREIGN KEY (committee_member_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE loans (
  loan_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_number VARCHAR(40) NOT NULL UNIQUE, loan_application_id BIGINT UNSIGNED NOT NULL UNIQUE,
  member_id BIGINT UNSIGNED NOT NULL, loan_product_version_id BIGINT UNSIGNED NOT NULL,
  principal_approved DECIMAL(14,2) NOT NULL, annual_interest_rate_snapshot DECIMAL(8,5) NOT NULL,
  interest_method_snapshot ENUM('FLAT','REDUCING_BALANCE','FIXED_FEE','OTHER') NOT NULL,
  term_months SMALLINT UNSIGNED NOT NULL,
  repayment_frequency ENUM('DAILY','WEEKLY','MONTHLY','OTHER') NOT NULL,
  status ENUM('APPROVED','ACTIVE','PAID_OFF','IN_ARREARS','DEFAULTED','WRITTEN_OFF','CANCELLED') NOT NULL DEFAULT 'APPROVED',
  approved_at DATETIME(3) NOT NULL, first_due_date DATE, closed_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_loan_member_status (member_id,status),
  CONSTRAINT fk_loan_application FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_member FOREIGN KEY (member_id) REFERENCES members(member_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_product_version FOREIGN KEY (loan_product_version_id) REFERENCES loan_product_versions(loan_product_version_id) ON DELETE RESTRICT,
  CONSTRAINT ck_loan_values CHECK (principal_approved>0 AND term_months>0)
) ENGINE=InnoDB;

ALTER TABLE financial_transactions
  ADD CONSTRAINT fk_fin_txn_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT;

CREATE TABLE loan_status_history (
  loan_status_history_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL, from_status VARCHAR(40), to_status VARCHAR(40) NOT NULL,
  reason VARCHAR(1000), changed_by_user_id BIGINT UNSIGNED,
  changed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_loan_status_history (loan_id,changed_at),
  CONSTRAINT fk_loan_status_history_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT fk_loan_status_history_user FOREIGN KEY (changed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE loan_installments (
  loan_installment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL, installment_number INT UNSIGNED NOT NULL, due_date DATE NOT NULL,
  principal_due DECIMAL(14,2) NOT NULL DEFAULT 0, interest_due DECIMAL(14,2) NOT NULL DEFAULT 0,
  fees_due DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('SCHEDULED','PARTIALLY_PAID','PAID','OVERDUE','WAIVED') NOT NULL DEFAULT 'SCHEDULED',
  UNIQUE KEY uq_installment_number (loan_id,installment_number),
  KEY ix_installment_due (due_date,status),
  CONSTRAINT fk_installment_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT ck_installment_amounts CHECK (principal_due>=0 AND interest_due>=0 AND fees_due>=0)
) ENGINE=InnoDB;

CREATE TABLE credit_policy_versions (
  credit_policy_version_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  policy_name VARCHAR(120) NOT NULL,
  overdue_after_missed_installments SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  default_after_days_past_due SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  late_penalty_type ENUM('NONE','FIXED','PERCENTAGE','OTHER') NOT NULL DEFAULT 'NONE',
  late_penalty_value DECIMAL(10,4) NOT NULL DEFAULT 0,
  effective_from DATE NOT NULL, effective_to DATE,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_credit_policy_effective (effective_from,effective_to),
  CONSTRAINT fk_credit_policy_user FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_credit_policy_dates CHECK (effective_to IS NULL OR effective_to>=effective_from),
  CONSTRAINT ck_credit_penalty CHECK (late_penalty_value>=0)
) ENGINE=InnoDB;

CREATE TABLE loan_default_events (
  loan_default_event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL, credit_policy_version_id BIGINT UNSIGNED,
  event_type ENUM('OVERDUE','DEFAULT','CURED','WRITTEN_OFF') NOT NULL,
  event_date DATE NOT NULL, days_past_due SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  missed_installment_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  note VARCHAR(1000), recorded_by_user_id BIGINT UNSIGNED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_default_event_loan_date (loan_id,event_date),
  KEY ix_default_event_type_date (event_type,event_date),
  CONSTRAINT fk_default_event_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT fk_default_event_policy FOREIGN KEY (credit_policy_version_id) REFERENCES credit_policy_versions(credit_policy_version_id) ON DELETE SET NULL,
  CONSTRAINT fk_default_event_user FOREIGN KEY (recorded_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE loan_default_labels (
  loan_default_label_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL, is_defaulted BOOLEAN NOT NULL,
  label_definition VARCHAR(500) NOT NULL, policy_version_id BIGINT UNSIGNED,
  observed_through DATE NOT NULL, labeled_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  labeled_by_user_id BIGINT UNSIGNED,
  UNIQUE KEY uq_default_label (loan_id,observed_through),
  KEY ix_default_label_outcome (is_defaulted,observed_through),
  CONSTRAINT fk_default_label_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT fk_default_label_policy FOREIGN KEY (policy_version_id) REFERENCES credit_policy_versions(credit_policy_version_id) ON DELETE SET NULL,
  CONSTRAINT fk_default_label_user FOREIGN KEY (labeled_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE loan_repayments (
  loan_repayment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  financial_transaction_id BIGINT UNSIGNED NOT NULL UNIQUE,
  received_by_user_id BIGINT UNSIGNED NOT NULL,
  CONSTRAINT fk_repayment_transaction FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_repayment_receiver FOREIGN KEY (received_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE repayment_allocations (
  repayment_allocation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_repayment_id BIGINT UNSIGNED NOT NULL, loan_installment_id BIGINT UNSIGNED,
  component ENUM('PRINCIPAL','INTEREST','PROCESSING_FEE','INSURANCE_FEE','LATE_PENALTY','OTHER') NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  KEY ix_repayment_installment (loan_installment_id),
  CONSTRAINT fk_repayment_allocation_repayment FOREIGN KEY (loan_repayment_id) REFERENCES loan_repayments(loan_repayment_id) ON DELETE RESTRICT,
  CONSTRAINT fk_repayment_allocation_installment FOREIGN KEY (loan_installment_id) REFERENCES loan_installments(loan_installment_id) ON DELETE RESTRICT,
  CONSTRAINT ck_repayment_allocation_amount CHECK (amount>0)
) ENGINE=InnoDB;

CREATE TABLE loan_disbursements (
  loan_disbursement_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL, financial_transaction_id BIGINT UNSIGNED NOT NULL UNIQUE,
  disbursement_method ENUM('CHEQUE','BANK_TRANSFER','MPESA','OTHER') NOT NULL,
  cheque_or_transfer_reference VARCHAR(100), disbursed_at DATETIME(3) NOT NULL,
  recorded_by_user_id BIGINT UNSIGNED NOT NULL,
  KEY ix_disbursement_loan_date (loan_id,disbursed_at),
  CONSTRAINT fk_disbursement_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT fk_disbursement_transaction FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_disbursement_user FOREIGN KEY (recorded_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE gl_accounts (
  gl_account_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_code VARCHAR(32) NOT NULL UNIQUE, account_name VARCHAR(140) NOT NULL,
  account_type ENUM('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE') NOT NULL,
  parent_gl_account_id BIGINT UNSIGNED, is_control_account BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_gl_parent FOREIGN KEY (parent_gl_account_id) REFERENCES gl_accounts(gl_account_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE bank_cash_accounts (
  bank_cash_account_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_name VARCHAR(120) NOT NULL,
  account_type ENUM('CASH_DRAWER','BANK','MPESA_PAYBILL','MPESA_TILL','OTHER') NOT NULL,
  gl_account_id BIGINT UNSIGNED NOT NULL UNIQUE, masked_account_reference VARCHAR(80),
  currency CHAR(3) NOT NULL DEFAULT 'KES', status ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  CONSTRAINT fk_bank_cash_gl FOREIGN KEY (gl_account_id) REFERENCES gl_accounts(gl_account_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

ALTER TABLE financial_transactions
  ADD COLUMN bank_cash_account_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_fin_txn_bank_cash FOREIGN KEY (bank_cash_account_id) REFERENCES bank_cash_accounts(bank_cash_account_id) ON DELETE RESTRICT;

CREATE TABLE journal_entries (
  journal_entry_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entry_number VARCHAR(40) NOT NULL UNIQUE,
  financial_transaction_id BIGINT UNSIGNED UNIQUE,
  entry_date DATE NOT NULL, status ENUM('DRAFT','POSTED','REVERSED') NOT NULL DEFAULT 'DRAFT',
  description VARCHAR(500), created_by_user_id BIGINT UNSIGNED NOT NULL,
  posted_by_user_id BIGINT UNSIGNED, posted_at DATETIME(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_journal_date_status (entry_date,status),
  CONSTRAINT fk_journal_txn FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_poster FOREIGN KEY (posted_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE journal_lines (
  journal_line_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  journal_entry_id BIGINT UNSIGNED NOT NULL, line_number SMALLINT UNSIGNED NOT NULL,
  gl_account_id BIGINT UNSIGNED NOT NULL, member_account_id BIGINT UNSIGNED,
  loan_id BIGINT UNSIGNED, bank_cash_account_id BIGINT UNSIGNED,
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0, credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  description VARCHAR(300),
  UNIQUE KEY uq_journal_line (journal_entry_id,line_number),
  KEY ix_journal_gl (gl_account_id,journal_entry_id),
  KEY ix_journal_member (member_account_id,journal_entry_id),
  KEY ix_journal_loan (loan_id,journal_entry_id),
  CONSTRAINT fk_jline_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries(journal_entry_id) ON DELETE RESTRICT,
  CONSTRAINT fk_jline_gl FOREIGN KEY (gl_account_id) REFERENCES gl_accounts(gl_account_id) ON DELETE RESTRICT,
  CONSTRAINT fk_jline_member FOREIGN KEY (member_account_id) REFERENCES member_accounts(member_account_id) ON DELETE RESTRICT,
  CONSTRAINT fk_jline_loan FOREIGN KEY (loan_id) REFERENCES loans(loan_id) ON DELETE RESTRICT,
  CONSTRAINT fk_jline_cash FOREIGN KEY (bank_cash_account_id) REFERENCES bank_cash_accounts(bank_cash_account_id) ON DELETE RESTRICT,
  CONSTRAINT ck_jline_one_side CHECK ((debit_amount>0 AND credit_amount=0) OR (credit_amount>0 AND debit_amount=0))
) ENGINE=InnoDB;

CREATE TABLE reconciliation_periods (
  reconciliation_period_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bank_cash_account_id BIGINT UNSIGNED NOT NULL,
  period_start DATE NOT NULL, period_end DATE NOT NULL,
  statement_opening_balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  statement_closing_balance DECIMAL(14,2) NOT NULL DEFAULT 0,
  system_closing_balance DECIMAL(14,2), difference_amount DECIMAL(14,2),
  status ENUM('DRAFT','IN_PROGRESS','SUBMITTED','COMPLETED','REOPENED') NOT NULL DEFAULT 'DRAFT',
  prepared_by_user_id BIGINT UNSIGNED NOT NULL, reviewed_by_user_id BIGINT UNSIGNED,
  prepared_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), completed_at DATETIME(3),
  notes TEXT,
  UNIQUE KEY uq_reconciliation_period (bank_cash_account_id,period_start,period_end),
  CONSTRAINT fk_recon_account FOREIGN KEY (bank_cash_account_id) REFERENCES bank_cash_accounts(bank_cash_account_id) ON DELETE RESTRICT,
  CONSTRAINT fk_recon_preparer FOREIGN KEY (prepared_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_recon_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT ck_recon_dates CHECK (period_end>=period_start)
) ENGINE=InnoDB;

CREATE TABLE bank_statement_lines (
  bank_statement_line_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reconciliation_period_id BIGINT UNSIGNED NOT NULL,
  statement_reference VARCHAR(120), transaction_date DATE NOT NULL, description VARCHAR(500),
  debit_amount DECIMAL(14,2) NOT NULL DEFAULT 0, credit_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  running_balance DECIMAL(14,2), imported_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_statement_period_date (reconciliation_period_id,transaction_date),
  CONSTRAINT fk_statement_period FOREIGN KEY (reconciliation_period_id) REFERENCES reconciliation_periods(reconciliation_period_id) ON DELETE RESTRICT,
  CONSTRAINT ck_statement_one_side CHECK ((debit_amount>0 AND credit_amount=0) OR (credit_amount>0 AND debit_amount=0))
) ENGINE=InnoDB;

CREATE TABLE reconciliation_matches (
  reconciliation_match_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reconciliation_period_id BIGINT UNSIGNED NOT NULL,
  bank_statement_line_id BIGINT UNSIGNED, financial_transaction_id BIGINT UNSIGNED,
  match_status ENUM('MATCHED','UNMATCHED','DUPLICATE','EXPLAINED_DIFFERENCE') NOT NULL,
  explanation VARCHAR(1000), matched_by_user_id BIGINT UNSIGNED NOT NULL,
  matched_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_recon_match_period (reconciliation_period_id,match_status),
  CONSTRAINT fk_recon_match_period FOREIGN KEY (reconciliation_period_id) REFERENCES reconciliation_periods(reconciliation_period_id) ON DELETE RESTRICT,
  CONSTRAINT fk_recon_match_line FOREIGN KEY (bank_statement_line_id) REFERENCES bank_statement_lines(bank_statement_line_id) ON DELETE RESTRICT,
  CONSTRAINT fk_recon_match_txn FOREIGN KEY (financial_transaction_id) REFERENCES financial_transactions(financial_transaction_id) ON DELETE RESTRICT,
  CONSTRAINT fk_recon_match_user FOREIGN KEY (matched_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_recon_match_target CHECK (bank_statement_line_id IS NOT NULL OR financial_transaction_id IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE ml_models (
  ml_model_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  model_name VARCHAR(120) NOT NULL, model_version VARCHAR(60) NOT NULL,
  algorithm_name VARCHAR(80) NOT NULL, feature_schema_version VARCHAR(60) NOT NULL,
  artifact_uri VARCHAR(500), training_data_version VARCHAR(120),
  default_threshold DECIMAL(7,6),
  status ENUM('CANDIDATE','VALIDATED','ACTIVE','RETIRED','FAILED') NOT NULL DEFAULT 'CANDIDATE',
  registered_by_user_id BIGINT UNSIGNED, registered_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ml_model_version (model_name,model_version),
  CONSTRAINT fk_ml_model_user FOREIGN KEY (registered_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT ck_ml_threshold CHECK (default_threshold IS NULL OR (default_threshold>=0 AND default_threshold<=1))
) ENGINE=InnoDB;

CREATE TABLE ml_training_runs (
  ml_training_run_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ml_model_id BIGINT UNSIGNED, dataset_reference VARCHAR(200) NOT NULL,
  target_definition VARCHAR(500) NOT NULL,
  train_period_start DATE, train_period_end DATE, test_period_start DATE, test_period_end DATE,
  class_balance JSON, run_status ENUM('QUEUED','RUNNING','COMPLETED','FAILED') NOT NULL DEFAULT 'QUEUED',
  started_at DATETIME(3), completed_at DATETIME(3), run_notes TEXT,
  created_by_user_id BIGINT UNSIGNED, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_training_status_date (run_status,created_at),
  CONSTRAINT fk_training_model FOREIGN KEY (ml_model_id) REFERENCES ml_models(ml_model_id) ON DELETE SET NULL,
  CONSTRAINT fk_training_user FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE ml_training_metrics (
  ml_training_metric_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ml_training_run_id BIGINT UNSIGNED NOT NULL, metric_name VARCHAR(80) NOT NULL,
  metric_value DECIMAL(12,8) NOT NULL,
  data_split ENUM('TRAIN','VALIDATION','TEST','HOLDOUT') NOT NULL,
  UNIQUE KEY uq_training_metric (ml_training_run_id,metric_name,data_split),
  CONSTRAINT fk_training_metric_run FOREIGN KEY (ml_training_run_id) REFERENCES ml_training_runs(ml_training_run_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE risk_assessments (
  risk_assessment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_application_id BIGINT UNSIGNED NOT NULL, ml_model_id BIGINT UNSIGNED,
  requested_by_user_id BIGINT UNSIGNED NOT NULL,
  assessment_status ENUM('COMPLETE','INCOMPLETE','FAILED','UNAVAILABLE','STALE') NOT NULL,
  default_probability DECIMAL(7,6),
  risk_tier ENUM('LOW','MEDIUM','HIGH','UNCLASSIFIED') NOT NULL DEFAULT 'UNCLASSIFIED',
  suggested_amount DECIMAL(14,2), policy_cap_amount DECIMAL(14,2),
  input_cutoff_at DATETIME(3), feature_schema_version VARCHAR(60),
  error_code VARCHAR(80), error_message_safe VARCHAR(500),
  features_snapshot JSON COMMENT 'Minimized immutable features; exclude direct identifiers.',
  raw_response JSON COMMENT 'Approved model output only; never store credentials or secrets.',
  assessed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_risk_app_date (loan_application_id,assessed_at),
  KEY ix_risk_status_date (assessment_status,assessed_at),
  CONSTRAINT fk_risk_application FOREIGN KEY (loan_application_id) REFERENCES loan_applications(loan_application_id) ON DELETE RESTRICT,
  CONSTRAINT fk_risk_model FOREIGN KEY (ml_model_id) REFERENCES ml_models(ml_model_id) ON DELETE SET NULL,
  CONSTRAINT fk_risk_requester FOREIGN KEY (requested_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT ck_risk_probability CHECK (default_probability IS NULL OR (default_probability>=0 AND default_probability<=1)),
  CONSTRAINT ck_risk_amounts CHECK ((suggested_amount IS NULL OR suggested_amount>=0) AND (policy_cap_amount IS NULL OR policy_cap_amount>=0))
) ENGINE=InnoDB;

ALTER TABLE committee_decisions
  ADD COLUMN risk_assessment_id BIGINT UNSIGNED NULL,
  ADD CONSTRAINT fk_decision_risk FOREIGN KEY (risk_assessment_id) REFERENCES risk_assessments(risk_assessment_id) ON DELETE SET NULL;

CREATE TABLE risk_assessment_features (
  risk_assessment_feature_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  risk_assessment_id BIGINT UNSIGNED NOT NULL, feature_code VARCHAR(100) NOT NULL,
  feature_type ENUM('NUMERIC','CATEGORICAL','BOOLEAN','DATE') NOT NULL,
  numeric_value DECIMAL(18,6), text_value VARCHAR(255), boolean_value BOOLEAN, date_value DATE,
  UNIQUE KEY uq_risk_feature (risk_assessment_id,feature_code),
  CONSTRAINT fk_risk_feature_assessment FOREIGN KEY (risk_assessment_id) REFERENCES risk_assessments(risk_assessment_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE risk_assessment_factors (
  risk_assessment_factor_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  risk_assessment_id BIGINT UNSIGNED NOT NULL, factor_code VARCHAR(100) NOT NULL,
  display_label VARCHAR(180) NOT NULL, contribution_value DECIMAL(14,8),
  direction ENUM('INCREASES_RISK','REDUCES_RISK','NEUTRAL') NOT NULL,
  rank_order SMALLINT UNSIGNED NOT NULL, explanation_text VARCHAR(500),
  UNIQUE KEY uq_risk_factor_rank (risk_assessment_id,rank_order),
  CONSTRAINT fk_risk_factor_assessment FOREIGN KEY (risk_assessment_id) REFERENCES risk_assessments(risk_assessment_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE notifications (
  notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL, event_code VARCHAR(80) NOT NULL,
  notification_type ENUM('SUCCESS','ERROR','WARNING','INFO','PENDING','CRITICAL','UNCERTAIN') NOT NULL DEFAULT 'INFO',
  title VARCHAR(180) NOT NULL, message VARCHAR(1000) NOT NULL,
  target_path VARCHAR(500), entity_type VARCHAR(60), entity_id BIGINT UNSIGNED,
  read_at DATETIME(3), created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_notification_inbox (user_id,read_at,created_at),
  CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE notification_deliveries (
  notification_delivery_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  notification_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('IN_APP','SMS','EMAIL') NOT NULL,
  delivery_status ENUM('QUEUED','SENT','DELIVERED','FAILED') NOT NULL DEFAULT 'QUEUED',
  provider_reference VARCHAR(120), failure_code VARCHAR(80),
  attempted_at DATETIME(3), delivered_at DATETIME(3),
  KEY ix_notification_delivery_status (delivery_status,attempted_at),
  CONSTRAINT fk_notification_delivery FOREIGN KEY (notification_id) REFERENCES notifications(notification_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE notices (
  notice_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL, body TEXT NOT NULL,
  audience ENUM('ALL_MEMBERS','ALL_STAFF','MEMBERS','STAFF','ROLE') NOT NULL DEFAULT 'ALL_MEMBERS',
  target_role_id BIGINT UNSIGNED, publish_at DATETIME(3), expires_at DATETIME(3),
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_notice_publish (publish_at,expires_at),
  CONSTRAINT fk_notice_role FOREIGN KEY (target_role_id) REFERENCES roles(role_id) ON DELETE SET NULL,
  CONSTRAINT fk_notice_creator FOREIGN KEY (created_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE notice_reads (
  notice_id BIGINT UNSIGNED NOT NULL, user_id BIGINT UNSIGNED NOT NULL,
  read_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (notice_id,user_id),
  CONSTRAINT fk_notice_read_notice FOREIGN KEY (notice_id) REFERENCES notices(notice_id) ON DELETE CASCADE,
  CONSTRAINT fk_notice_read_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE support_requests (
  support_request_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_number VARCHAR(40) NOT NULL UNIQUE, requester_user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('MISSING_CONTRIBUTION','BALANCE_QUESTION','LOAN_APPLICATION','REPAYMENT','PROFILE_UPDATE','OTHER') NOT NULL,
  subject VARCHAR(180) NOT NULL,
  status ENUM('OPEN','IN_PROGRESS','WAITING_FOR_MEMBER','RESOLVED','CLOSED') NOT NULL DEFAULT 'OPEN',
  assigned_to_user_id BIGINT UNSIGNED,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY ix_support_queue (status,assigned_to_user_id,created_at),
  CONSTRAINT fk_support_requester FOREIGN KEY (requester_user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_support_assignee FOREIGN KEY (assigned_to_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE support_request_messages (
  support_request_message_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  support_request_id BIGINT UNSIGNED NOT NULL, sender_user_id BIGINT UNSIGNED NOT NULL,
  message TEXT NOT NULL, is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_support_message_request (support_request_id,created_at),
  CONSTRAINT fk_support_message_request FOREIGN KEY (support_request_id) REFERENCES support_requests(support_request_id) ON DELETE RESTRICT,
  CONSTRAINT fk_support_message_sender FOREIGN KEY (sender_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  audit_log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT UNSIGNED, action_code VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL, entity_id BIGINT UNSIGNED,
  before_data JSON, after_data JSON, reason VARCHAR(1000),
  request_id VARCHAR(100), ip_address VARBINARY(16), user_agent VARCHAR(500),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_audit_entity (entity_type,entity_id,created_at),
  KEY ix_audit_actor (actor_user_id,created_at),
  KEY ix_audit_action (action_code,created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE system_settings (
  setting_key VARCHAR(100) PRIMARY KEY, setting_value JSON NOT NULL, description VARCHAR(500),
  updated_by_user_id BIGINT UNSIGNED NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_setting_user FOREIGN KEY (updated_by_user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (role_code,role_name,description,is_system_role) VALUES
  ('ADMINISTRATOR','Administrator','Manage SACCO operations, staff access and settings.',TRUE),
  ('MEMBER','SACCO Member','View own records and submit loan applications.',TRUE),
  ('CREDIT_OFFICER','Credit / Loan Officer','Appraise assigned loan applications.',TRUE),
  ('ACCOUNTANT','Accountant / Finance Staff','Record and reconcile authorized financial transactions.',TRUE),
  ('CREDIT_COMMITTEE','Credit Committee Member','Review appraisals and record committee decisions.',TRUE);

CREATE OR REPLACE VIEW v_member_account_balances AS
SELECT ma.member_account_id,ma.account_number,ma.member_id,ma.savings_product_id,
       COALESCE(SUM(CASE WHEN ft.status='POSTED' AND e.direction='CREDIT' THEN e.amount
                         WHEN ft.status='POSTED' AND e.direction='DEBIT' THEN -e.amount ELSE 0 END),0) AS current_balance
FROM member_accounts ma
LEFT JOIN member_account_entries e ON e.member_account_id=ma.member_account_id
LEFT JOIN financial_transactions ft ON ft.financial_transaction_id=e.financial_transaction_id
GROUP BY ma.member_account_id,ma.account_number,ma.member_id,ma.savings_product_id;

CREATE OR REPLACE VIEW v_member_daily_contributions AS
SELECT member_id,DATE(transaction_date) AS contribution_date,currency,
       SUM(amount) AS contribution_total,COUNT(*) AS contribution_count
FROM financial_transactions
WHERE status='POSTED' AND transaction_type='CONTRIBUTION'
GROUP BY member_id,DATE(transaction_date),currency;

CREATE OR REPLACE VIEW v_vehicle_daily_collection_status AS
SELECT d.vehicle_daily_due_id,d.vehicle_id,d.due_date,d.amount_due,d.status,
       COALESCE(SUM(CASE WHEN ft.status='POSTED' THEN p.amount_applied ELSE 0 END),0) AS amount_paid
FROM vehicle_daily_dues d
LEFT JOIN vehicle_due_payments p ON p.vehicle_daily_due_id=d.vehicle_daily_due_id
LEFT JOIN financial_transactions ft ON ft.financial_transaction_id=p.financial_transaction_id
GROUP BY d.vehicle_daily_due_id,d.vehicle_id,d.due_date,d.amount_due,d.status;

CREATE OR REPLACE VIEW v_loan_repayment_totals AS
SELECT ft.loan_id,
       SUM(CASE WHEN a.component='PRINCIPAL' AND ft.status='POSTED' THEN a.amount ELSE 0 END) AS principal_repaid,
       SUM(CASE WHEN a.component='INTEREST' AND ft.status='POSTED' THEN a.amount ELSE 0 END) AS interest_repaid,
       SUM(CASE WHEN a.component IN ('PROCESSING_FEE','INSURANCE_FEE','LATE_PENALTY','OTHER') AND ft.status='POSTED' THEN a.amount ELSE 0 END) AS fees_repaid
FROM loan_repayments r
JOIN financial_transactions ft ON ft.financial_transaction_id=r.financial_transaction_id
JOIN repayment_allocations a ON a.loan_repayment_id=r.loan_repayment_id
GROUP BY ft.loan_id;

-- Business checks enforced in the backend transaction:
-- journal debits must equal credits; referenced member/account/loan must agree;
-- post/reversal/committee decision/appraisal/audit records must remain traceable;
-- derive arrears/default under the effective credit_policy_versions row;
-- only staff APIs may read risk_assessments and risk explanation details.


