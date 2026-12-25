import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom'
import MemberLoginPage from './pages/auth/MemberLoginPage'
import StaffLoginPage from './pages/auth/StaffLoginPage'
import OtpVerifyPage from './pages/auth/OtpVerifyPage'
import AdminWorkspacePage from './pages/admin/AdminWorkspacePage'
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import AllMembersPage from './pages/admin/members/AllMembersPage'
import RegisterMemberPage from './pages/admin/members/RegisterMemberPage'
import MembershipApplicationsPage from './pages/admin/members/MembershipApplicationsPage'
import MemberGroupsPage from './pages/admin/members/MemberGroupsPage'
import SavingsAccountsPage from './pages/admin/savings/SavingsAccountsPage'
import DepositsPage from './pages/admin/savings/DepositsPage'
import WithdrawalsPage from './pages/admin/savings/WithdrawalsPage'
import ShareCapitalPage from './pages/admin/savings/ShareCapitalPage'
import DividendsPage from './pages/admin/savings/DividendsPage'
import LoanApplicationsPage from './pages/admin/loans/LoanApplicationsPage'
import LoanAppraisalDetailPage from './pages/admin/loans/LoanAppraisalDetailPage'
import RiskAssessmentsPage from './pages/admin/loans/RiskAssessmentsPage'
import CommitteeDecisionsPage from './pages/admin/loans/CommitteeDecisionsPage'
import ActiveLoansPage from './pages/admin/loans/ActiveLoansPage'
import RepaymentsPage from './pages/admin/loans/RepaymentsPage'
import OverdueLoansPage from './pages/admin/loans/OverdueLoansPage'
import LendingPoliciesPage from './pages/admin/loans/LendingPoliciesPage'
import RecordTransactionPage from './pages/admin/transactions/RecordTransactionPage'
import TransactionHistoryPage from './pages/admin/transactions/TransactionHistoryPage'
import ReversalsPage from './pages/admin/transactions/ReversalsPage'
import CashAndBankPage from './pages/admin/accounting/CashAndBankPage'
import IncomeExpensesPage from './pages/admin/accounting/IncomeExpensesPage'
import ReconciliationPage from './pages/admin/accounting/ReconciliationPage'
import StaffMembersPage from './pages/admin/staff/StaffMembersPage'
import RolesPermissionsPage from './pages/admin/staff/RolesPermissionsPage'
import ApprovalLimitsPage from './pages/admin/staff/ApprovalLimitsPage'
import ReportsPage from './pages/admin/ReportsPage'
import NotificationsPage from './pages/admin/NotificationsPage'
import SaccoProfilePage from './pages/admin/settings/SaccoProfilePage'
import SystemSettingsPage from './pages/admin/settings/SystemSettingsPage'
import AuditLogPage from './pages/admin/settings/AuditLogPage'
import AdminProfilePage from './pages/admin/AdminProfilePage'

//Member utilities 
import MemberHomePage from './pages/member/MemberHomePage'
import MemberProfilePage from './pages/member/MemberProfilePage'
import MemberSavingsPage from './pages/member/MemberSavingsPage'
import ApplyLoanPage from './pages/member/loans/ApplyLoanPage'
import MemberApplicationsPage from './pages/member/loans/MemberApplicationsPage'
import MemberActiveLoansPage from './pages/member/loans/MemberActiveLoansPage'
import MemberStatementsPage from './pages/member/MemberStatementsPage'
import MemberHelpPage from './pages/member/MemberHelpPage'
import MemberNoticesPage from './pages/member/MemberNoticesPage'


export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<MemberLoginPage />} />
        <Route path="/staff-login" element={<StaffLoginPage />} />
        <Route path="/verify-otp" element={<OtpVerifyPage />} />

        {/* Admin & Staff Routes */}
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/members" element={<AllMembersPage />} />
        <Route path="/admin/members/register" element={<RegisterMemberPage />} />
        <Route path="/admin/members/applications" element={<MembershipApplicationsPage />} />
        <Route path="/admin/members/groups" element={<MemberGroupsPage />} />
        <Route path="/admin/savings/accounts" element={<SavingsAccountsPage />} />
        <Route path="/admin/savings/deposits" element={<DepositsPage />} />
        <Route path="/admin/savings/withdrawals" element={<WithdrawalsPage />} />
        <Route path="/admin/savings/shares" element={<ShareCapitalPage />} />
        <Route path="/admin/savings/dividends" element={<DividendsPage />} />
        <Route path="/admin/loans/applications" element={<LoanApplicationsPage />} />
        <Route path="/admin/loans/appraisal" element={<LoanAppraisalDetailPage />} />
        <Route path="/admin/loans/risk-assessments" element={<RiskAssessmentsPage />} />
        <Route path="/admin/loans/committee" element={<CommitteeDecisionsPage />} />
        <Route path="/admin/loans/active" element={<ActiveLoansPage />} />
        <Route path="/admin/loans/repayments" element={<RepaymentsPage />} />
        <Route path="/admin/loans/overdue" element={<OverdueLoansPage />} />
        <Route path="/admin/loans/policies" element={<LendingPoliciesPage />} />
        <Route path="/admin/transactions/new" element={<RecordTransactionPage />} />
        <Route path="/admin/transactions/history" element={<TransactionHistoryPage />} />
        <Route path="/admin/transactions/reversals" element={<ReversalsPage />} />
        <Route path="/admin/accounting/cash-bank" element={<CashAndBankPage />} />
        <Route path="/admin/accounting/income-expenses" element={<IncomeExpensesPage />} />
        <Route path="/admin/accounting/reconciliation" element={<ReconciliationPage />} />
        <Route path="/admin/staff/members" element={<StaffMembersPage />} />
        <Route path="/admin/staff/roles" element={<RolesPermissionsPage />} />
        <Route path="/admin/staff/limits" element={<ApprovalLimitsPage />} />
        <Route path="/admin/reports/members" element={<ReportsPage initialTab="members" />} />
        <Route path="/admin/reports/savings" element={<ReportsPage initialTab="savings" />} />
        <Route path="/admin/reports/loans" element={<ReportsPage initialTab="loans" />} />
        <Route path="/admin/reports/financial" element={<ReportsPage initialTab="financial" />} />
        <Route path="/admin/reports/risk" element={<ReportsPage initialTab="risk" />} />
        <Route path="/admin/notifications" element={<NotificationsPage />} />
        <Route path="/admin/settings/profile" element={<SaccoProfilePage />} />
        <Route path="/admin/settings/system" element={<SystemSettingsPage />} />
        <Route path="/admin/settings/audit-log" element={<AuditLogPage />} />

        {/* Member Portal */}
        <Route path="/member" element={<MemberHomePage />} />
        <Route path="/member/profile" element={<MemberProfilePage />} />
        <Route path="/member/savings" element={<MemberSavingsPage />} />
        <Route path="/member/loans/apply" element={<ApplyLoanPage />} />
        <Route path="/member/loans/applications" element={<MemberApplicationsPage />} />
        <Route path="/member/loans/active" element={<MemberActiveLoansPage />} />
        <Route path="/member/statements" element={<MemberStatementsPage />} />
        <Route path="/member/help" element={<MemberHelpPage />} />
        <Route path="/member/notices" element={<MemberNoticesPage />} />
        <Route path="/admin/profile" element={<AdminProfilePage />} />

      </Routes>
    </BrowserRouter>
  )
}