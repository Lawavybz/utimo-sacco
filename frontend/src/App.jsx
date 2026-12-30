import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import MemberLoginPage from './pages/auth/MemberLoginPage'
import StaffLoginPage from './pages/auth/StaffLoginPage'
import OtpVerifyPage from './pages/auth/OtpVerifyPage'
import MlServicePortalPage from './pages/ml/MlServicePortalPage'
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
import SupportRequestsPage from './pages/admin/SupportRequestsPage'
import AdminVehiclesPage from './pages/admin/vehicles/AdminVehiclesPage'
import SaccoProfilePage from './pages/admin/settings/SaccoProfilePage'
import SystemSettingsPage from './pages/admin/settings/SystemSettingsPage'
import AuditLogPage from './pages/admin/settings/AuditLogPage'
import AdminProfilePage from './pages/admin/AdminProfilePage'

// Member utilities
import MemberHomePage from './pages/member/MemberHomePage'
import MemberProfilePage from './pages/member/MemberProfilePage'
import MemberSavingsPage from './pages/member/MemberSavingsPage'
import ApplyLoanPage from './pages/member/loans/ApplyLoanPage'
import MemberApplicationsPage from './pages/member/loans/MemberApplicationsPage'
import MemberActiveLoansPage from './pages/member/loans/MemberActiveLoansPage'
import MemberStatementsPage from './pages/member/MemberStatementsPage'
import MemberHelpPage from './pages/member/MemberHelpPage'
import MemberNoticesPage from './pages/member/MemberNoticesPage'
import MemberRequestsPage from './pages/member/loans/MemberRequestsPage'

// Credit/Loan Officer utilities
import OfficerDashboardPage from './pages/officer/OfficerDashboardPage'
import OfficerQueuePage from './pages/officer/OfficerQueuePage'
import OfficerApplicationDetailPage from './pages/officer/OfficerApplicationDetailPage'
import OfficerRiskAssessmentPage from './pages/officer/OfficerRiskAssessmentPage'
import OfficerAppraisalPage from './pages/officer/OfficerAppraisalPage'
import OfficerRequestInfoPage from './pages/officer/OfficerRequestInfoPage'
import OfficerActivityHistoryPage from './pages/officer/OfficerActivityHistoryPage'
import OfficerMembersPage from './pages/officer/OfficerMembersPage'
import OfficerActiveLoansPage from './pages/officer/OfficerActiveLoansPage'
import OfficerRiskListPage from './pages/officer/OfficerRiskListPage'
import OfficerReportsPage from './pages/officer/OfficerReportsPage'
import OfficerNotificationsPage from './pages/officer/OfficerNotificationsPage'
import OfficerProfilePage from './pages/officer/OfficerProfilePage'

// Committee Member utilities
import CommitteeDashboardPage from './pages/committee/CommitteeDashboardPage'
import CommitteeQueuePage from './pages/committee/CommitteeQueuePage'
import CommitteeCaseReviewPage from './pages/committee/CommitteeCaseReviewPage'
import CommitteeRiskSummaryPage from './pages/committee/CommitteeRiskSummaryPage'
import CommitteeRecordDecisionPage from './pages/committee/CommitteeRecordDecisionPage'
import CommitteeDecisionHistoryPage from './pages/committee/CommitteeDecisionHistoryPage'
import CommitteeReportsPage from './pages/committee/CommitteeReportsPage'
import CommitteeNotificationsPage from './pages/committee/CommitteeNotificationsPage'
import CommitteeProfilePage from './pages/committee/CommitteeProfilePage'

// Finance / Accountant utilities
import FinanceDashboardPage from './pages/finance/FinanceDashboardPage'
import FinanceRecordContributionPage from './pages/finance/FinanceRecordContributionPage'
import FinanceRecordWithdrawalPage from './pages/finance/FinanceRecordWithdrawalPage'
import FinanceRecordLoanRepaymentPage from './pages/finance/FinanceRecordLoanRepaymentPage'
import FinanceTransactionHistoryPage from './pages/finance/FinanceTransactionHistoryPage'
import FinanceReversalsPage from './pages/finance/FinanceReversalsPage'
import FinanceCashBankPage from './pages/finance/FinanceCashBankPage'
import FinanceReconciliationPage from './pages/finance/FinanceReconciliationPage'
import FinanceReportsPage from './pages/finance/FinanceReportsPage'
import FinanceNotificationsPage from './pages/finance/FinanceNotificationsPage'
import FinanceProfilePage from './pages/finance/FinanceProfilePage'
import FinanceDividendsPage from './pages/finance/FinanceDividendsPage'
import FinanceDisbursementsPage from './pages/finance/FinanceDisbursementsPage'
import FinanceVehicleContributionPage from './pages/finance/FinanceVehicleContributionPage'

// Session & Route Protection
import SessionTimeoutGuard from './components/SessionTimeoutGuard'
import ProtectedRoute from './components/ProtectedRoute'

// Notifications Utility
import { ToastProvider } from './context/ToastContext'

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <SessionTimeoutGuard />
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<MemberLoginPage />} />
          <Route path="/staff-login" element={<StaffLoginPage />} />
          <Route path="/ml_service" element={<MlServicePortalPage />} />
          <Route path="/ml-service" element={<Navigate to="/ml_service" replace />} />
          <Route path="/verify-otp" element={<OtpVerifyPage />} />

          {/* Admin & Staff Routes */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['ADMINISTRATOR']}
                loginPath="/staff-login"
              />
            }
          >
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
            <Route path="/admin/support" element={<SupportRequestsPage />} />
            <Route path="/admin/vehicles" element={<AdminVehiclesPage />} />
            <Route path="/admin/settings/profile" element={<SaccoProfilePage />} />
            <Route path="/admin/settings/system" element={<SystemSettingsPage />} />
            <Route path="/admin/settings/audit-log" element={<AuditLogPage />} />
            <Route path="/admin/profile" element={<AdminProfilePage />} />
          </Route>

          {/* Member Portal */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['MEMBER']}
                loginPath="/login"
              />
            }
          >
            <Route path="/member" element={<MemberHomePage />} />
            <Route path="/member/profile" element={<MemberProfilePage />} />
            <Route path="/member/savings" element={<MemberSavingsPage />} />
            <Route path="/member/loans/apply" element={<ApplyLoanPage />} />
            <Route path="/member/loans/applications" element={<MemberApplicationsPage />} />
            <Route path="/member/loans/active" element={<MemberActiveLoansPage />} />
            <Route path="/member/statements" element={<MemberStatementsPage />} />
            <Route path="/member/help" element={<MemberHelpPage />} />
            <Route path="/member/notices" element={<MemberNoticesPage />} />
            <Route path="/member/loans/requests" element={<MemberRequestsPage />} />
          </Route>

          {/* Credit Officer Portal */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['CREDIT_OFFICER']}
                loginPath="/staff-login"
              />
            }
          >
            <Route path="/officer" element={<OfficerDashboardPage />} />
            <Route path="/officer/queue" element={<OfficerQueuePage mode="assigned" />} />
            <Route path="/officer/queue/unassigned" element={<OfficerQueuePage mode="unassigned" />} />
            <Route path="/officer/applications/:id" element={<OfficerApplicationDetailPage />} />
            <Route path="/officer/applications/:id/risk" element={<OfficerRiskAssessmentPage />} />
            <Route path="/officer/applications/:id/appraisal" element={<OfficerAppraisalPage />} />
            <Route path="/officer/applications/:id/request-info" element={<OfficerRequestInfoPage />} />
            <Route path="/officer/applications/:id/history" element={<OfficerActivityHistoryPage />} />
            <Route path="/officer/members" element={<OfficerMembersPage />} />
            <Route path="/officer/active-loans" element={<OfficerActiveLoansPage />} />
            <Route path="/officer/risk-assessments" element={<OfficerRiskListPage />} />
            <Route path="/officer/reports" element={<OfficerReportsPage />} />
            <Route path="/officer/notifications" element={<OfficerNotificationsPage />} />
            <Route path="/officer/profile" element={<OfficerProfilePage />} />
          </Route>

          {/* Credit Committee Portal */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['CREDIT_COMMITTEE']}
                loginPath="/staff-login"
              />
            }
          >
            <Route path="/committee" element={<CommitteeDashboardPage />} />
            <Route path="/committee/queue" element={<CommitteeQueuePage mode="ready" />} />
            <Route path="/committee/queue/returned" element={<CommitteeQueuePage mode="returned" />} />
            <Route path="/committee/cases/:id" element={<CommitteeCaseReviewPage />} />
            <Route path="/committee/cases/:id/risk" element={<CommitteeRiskSummaryPage />} />
            <Route path="/committee/cases/:id/decision" element={<CommitteeRecordDecisionPage />} />
            <Route path="/committee/history" element={<CommitteeDecisionHistoryPage />} />
            <Route path="/committee/reports" element={<CommitteeReportsPage />} />
            <Route path="/committee/notifications" element={<CommitteeNotificationsPage />} />
            <Route path="/committee/profile" element={<CommitteeProfilePage />} />
          </Route>

          {/* Finance / Accountant Portal */}
          <Route
            element={
              <ProtectedRoute
                allowedRoles={['ACCOUNTANT']}
                loginPath="/staff-login"
              />
            }
          >
            <Route path="/finance" element={<FinanceDashboardPage />} />
            <Route path="/finance/transactions/contribution" element={<FinanceRecordContributionPage />} />
            <Route path="/finance/transactions/withdrawal" element={<FinanceRecordWithdrawalPage />} />
            <Route path="/finance/transactions/repayment" element={<FinanceRecordLoanRepaymentPage />} />
            <Route path="/finance/transactions/history" element={<FinanceTransactionHistoryPage />} />
            <Route path="/finance/transactions/reversals" element={<FinanceReversalsPage />} />
            <Route path="/finance/cash-bank" element={<FinanceCashBankPage view="all" />} />
            <Route path="/finance/cash-bank/cash-book" element={<FinanceCashBankPage view="cash" />} />
            <Route path="/finance/cash-bank/bank-activity" element={<FinanceCashBankPage view="bank" />} />
            <Route path="/finance/reconciliation" element={<FinanceReconciliationPage />} />
            <Route path="/finance/reports" element={<FinanceReportsPage />} />
            <Route path="/finance/notifications" element={<FinanceNotificationsPage />} />
            <Route path="/finance/profile" element={<FinanceProfilePage />} />
            <Route path="/finance/dividends" element={<FinanceDividendsPage />} />
            <Route path="/finance/disbursements" element={<FinanceDisbursementsPage />} />
            <Route path="/finance/transactions/vehicle-contribution" element={<FinanceVehicleContributionPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}