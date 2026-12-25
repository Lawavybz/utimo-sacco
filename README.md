# Utimo SACCO — Loan Default Prediction & Management System

A full-stack SACCO management platform with an integrated **Machine Learning loan default prediction engine** built as a final-year Computer Science project at the Technical University of Mombasa (TUM).

The system streamlines member management, savings and share capital tracking, loan origination, credit committee workflows, and arrears monitoring — while giving **staff only** advisory ML default-risk estimates (`P(default)`), risk tiers, and SHAP feature explanations to support human lending decisions.

## Key Features

- **Admin & Staff Console (`frontend/`):** Responsive React dashboard with role-aware workflows for Members, Savings & Shares, Loans (Applications, Appraisal, Risk Assessments, Committee Decisions, Active Loans, Repayments, Overdue Loans, Lending Policies), Transactions, Accounting, Staff & Access (RBAC & approval limits), Operational Reports, Notifications, and Audit Logs.
- **Role & Security Separation:** Five system actors — *Administrator*, *SACCO Member*, *Credit / Loan Officer*, *Accountant / Finance Staff*, and *Credit Committee Member*. Internal ML default probabilities, risk tiers, and staff appraisal notes are **strictly staff-only** and are never exposed to members.
- **Authentication:**
  - *Members:* Member ID + 4-digit PIN, followed by a 5-digit SMS OTP verification step.
  - *Staff:* Work Email + Password (with 2FA enforcement for privileged roles).
- **ML Risk Engine (`ml_service/`, in progress):** Decision-support default prediction service comparing Logistic Regression, Decision Tree, Random Forest, and XGBoost with SHAP explainability.

## Project Structure

```text
utimo-sacco/
├── frontend/      # React + Vite + Tailwind CSS v4 portal
├── backend/       # API layer (FastAPI — planned)
├── ml_service/    # Training pipeline & /predict service (planned)
├── database/      # MySQL schema (3NF)
└── docs/          # Project screenshots for README