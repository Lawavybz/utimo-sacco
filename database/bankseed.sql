USE utimo_sacco;

-- 1. Chart of Accounts (gl_accounts)
INSERT IGNORE INTO gl_accounts
  (account_code, account_name, account_type, is_control_account, is_active)
VALUES
  ('1010', 'Petty Cash Drawer', 'ASSET', FALSE, TRUE),
  ('1020', 'M-Pesa Paybill Float', 'ASSET', FALSE, TRUE),
  ('1030', 'KCB Corporate Bank', 'ASSET', FALSE, TRUE),
  ('1040', 'Co-op Collections Bank', 'ASSET', FALSE, TRUE),
  ('1200', 'Loans Receivable', 'ASSET', TRUE, TRUE),
  ('2010', 'Member Savings Deposits', 'LIABILITY', TRUE, TRUE),
  ('2020', 'Member Fixed Deposits', 'LIABILITY', TRUE, TRUE),
  ('3010', 'Member Share Capital', 'EQUITY', TRUE, TRUE),
  ('4010', 'Loan Interest Income', 'INCOME', FALSE, TRUE),
  ('4020', 'Loan Processing & Fee Income', 'INCOME', FALSE, TRUE),
  ('5010', 'Bank & M-Pesa Transaction Charges', 'EXPENSE', FALSE, TRUE);

-- 2. Cash, Bank & M-Pesa Channels (bank_cash_accounts)
INSERT IGNORE INTO bank_cash_accounts
  (account_name, account_type, gl_account_id, masked_account_reference, currency, status)
SELECT 'Petty Cash Drawer', 'CASH_DRAWER', gl_account_id, 'CASH-MAIN-01', 'KES', 'ACTIVE'
FROM gl_accounts WHERE account_code = '1010';

INSERT IGNORE INTO bank_cash_accounts
  (account_name, account_type, gl_account_id, masked_account_reference, currency, status)
SELECT 'M-Pesa Paybill', 'MPESA_PAYBILL', gl_account_id, 'PAYBILL-****88', 'KES', 'ACTIVE'
FROM gl_accounts WHERE account_code = '1020';

INSERT IGNORE INTO bank_cash_accounts
  (account_name, account_type, gl_account_id, masked_account_reference, currency, status)
SELECT 'KCB Corporate Account', 'BANK', gl_account_id, 'KCB-****4921', 'KES', 'ACTIVE'
FROM gl_accounts WHERE account_code = '1030';

INSERT IGNORE INTO bank_cash_accounts
  (account_name, account_type, gl_account_id, masked_account_reference, currency, status)
SELECT 'Co-op Collections Account', 'BANK', gl_account_id, 'COOP-****7310', 'KES', 'ACTIVE'
FROM gl_accounts WHERE account_code = '1040';