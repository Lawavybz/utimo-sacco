import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom'
import MemberLoginPage from './pages/auth/MemberLoginPage'
import StaffLoginPage from './pages/auth/StaffLoginPage'
import OtpVerifyPage from './pages/auth/OtpVerifyPage'
import AdminWorkspacePage from './pages/admin/AdminWorkspacePage'

function TempDashboard({ title }) {
  return (
    <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 max-w-md w-full text-center shadow-sm">
        <h1 className="text-xl font-bold text-[#1E293B]">{title}</h1>
        <p className="text-sm text-[#64748B] mt-2">
          Next up! We'll wire this Stitch page straight into the StaffLayout shell.
        </p>
        <Link
          to="/admin"
          className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-[#0F4C5C] text-white text-sm font-semibold hover:bg-[#176B7D]"
        >
          Back to Admin Workspace
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<MemberLoginPage />} />
        <Route path="/staff-login" element={<StaffLoginPage />} />
        <Route path="/verify-otp" element={<OtpVerifyPage />} />

        {/* Admin & Staff Routes */}
        <Route path="/admin" element={<AdminWorkspacePage />} />
        <Route path="/admin/dashboard" element={<TempDashboard title="Staff Executive Dashboard" />} />
        <Route path="/admin/members" element={<TempDashboard title="Members Directory & Profile" />} />
        <Route path="/admin/contributions" element={<TempDashboard title="Contributions Ledger" />} />
        <Route path="/admin/appraisal" element={<TempDashboard title="Loan Appraisal & ML Risk Assessment" />} />
        <Route path="/admin/repayments" element={<TempDashboard title="Repayments & Arrears Tracking" />} />
        <Route path="/admin/reports" element={<TempDashboard title="Reports & Analytics" />} />

        {/* Member Portal */}
        <Route path="/member" element={<TempDashboard title="Member Portal (Coming Next)" />} />
      </Routes>
    </BrowserRouter>
  )
}