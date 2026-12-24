import { useNavigate, useLocation } from 'react-router-dom'
import {
    Landmark,
    LayoutDashboard,
    Users,
    Wallet,
    BrainCircuit,
    ReceiptText,
    BarChart3,
    ShieldCheck,
    Search,
    Bell,
    LogOut,
} from 'lucide-react'

const navItems = [
    { label: 'Executive Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Members Directory', path: '/admin/members', icon: Users },
    { label: 'Contributions Ledger', path: '/admin/contributions', icon: Wallet },
    { label: 'Loan Appraisal & ML', path: '/admin/appraisal', icon: BrainCircuit },
    { label: 'Repayments & Arrears', path: '/admin/repayments', icon: ReceiptText },
    { label: 'Reports & Analytics', path: '/admin/reports', icon: BarChart3 },
    { label: 'Admin & Policies', path: '/admin', icon: ShieldCheck },
]

export default function StaffLayout({
    title,
    searchValue = '',
    onSearchChange,
    searchPlaceholder = 'Search users, logs...',
    user = { name: 'David Kipchoge', role: 'Administrator' },
    children,
}) {
    const navigate = useNavigate()
    const { pathname } = useLocation()

    return (
        <div className="min-h-screen bg-[#F4F6F8] flex text-[#1E293B]">
            {/* Fixed Left Sidebar */}
            <aside className="w-60 shrink-0 bg-white border-r border-[#E2E8F0] flex flex-col">
                <div className="h-16 px-5 flex items-center gap-3 border-b border-[#E2E8F0]">
                    <div className="w-9 h-9 rounded-lg bg-[#0F4C5C] flex items-center justify-center shrink-0">
                        <Landmark className="w-5 h-5 text-white" />
                    </div>
                    <span className="font-bold text-base tracking-tight text-[#1E293B]">Utimo Sacco</span>
                </div>

                <nav className="p-3 space-y-1 flex-1">
                    {navItems.map(({ label, path, icon: Icon }) => {
                        const active = pathname === path
                        return (
                            <button
                                key={path}
                                type="button"
                                onClick={() => navigate(path)}
                                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer ${active
                                        ? 'bg-[#0F4C5C] text-white shadow-sm'
                                        : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#1E293B]'
                                    }`}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span>{label}</span>
                            </button>
                        )
                    })}
                </nav>
            </aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Top Header Bar */}
                <header className="h-16 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between gap-4">
                    <h1 className="text-lg font-semibold text-[#1E293B] truncate">{title}</h1>

                    <div className="flex items-center gap-3">
                        {onSearchChange && (
                            <div className="relative hidden md:block w-64">
                                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchValue}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-sm focus:outline-none focus:bg-white focus:border-[#0F4C5C] focus:ring-2 focus:ring-[#0F4C5C]/15"
                                />
                            </div>
                        )}

                        <button
                            type="button"
                            className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white flex items-center justify-center text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                            aria-label="Notifications"
                        >
                            <Bell className="w-4 h-4" />
                        </button>

                        <div className="text-right leading-tight pl-2">
                            <div className="text-xs font-semibold text-[#1E293B]">{user.name}</div>
                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EAF2F6] text-[#0F4C5C]">
                                {user.role}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={() => navigate('/staff-login')}
                            className="ml-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#B91C1C] hover:border-[#FECACA] flex items-center gap-1.5 transition cursor-pointer"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            Logout
                        </button>
                    </div>
                </header>

                {/* Page Workspace */}
                <main className="p-6 flex-1">{children}</main>
            </div>
        </div>
    )
}