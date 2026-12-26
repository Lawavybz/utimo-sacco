import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Landmark, LogOut, X } from "lucide-react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { FINANCE_INFO, financeNavGroups } from "../config/financeNav";

function Badge({ value, tone = "blue" }) {
    const styles = {
        red: "bg-[#BF0715] text-white",
        amber: "bg-[#F59E0B] text-[#0F294A]",
        blue: "bg-[#1D5BB8] text-white",
    };
    return (
        <span
            className={`ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums ${styles[tone] || styles.blue
                }`}
        >
            {value}
        </span>
    );
}

export default function FinanceLayout({ title = "Finance Dashboard", children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const navigate = useNavigate();

    const renderNavContent = (onItemClick) => (
        <div className="flex h-full flex-col bg-[#0F294A] text-[#EBF1FF]">
            {/* Brand Header */}
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D5BB8] text-white">
                        <Landmark className="h-5 w-5" />
                    </div>
                    <div className="leading-tight">
                        <p className="text-sm font-bold text-white">Utimo SACCO</p>
                        <p className="text-[11px] text-[#95ACD4]">Finance &amp; Accounts</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    className="rounded-lg p-1 text-[#95ACD4] hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
                    aria-label="Close sidebar"
                >
                    <X className="h-5 w-5" />
                </button>
            </div>

            {/* Nav Groups */}
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5 sidebar-scroll">
                {financeNavGroups.map((group) => (
                    <div key={group.id}>
                        {group.label && (
                            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-[#95ACD4]">
                                {group.label}
                            </p>
                        )}
                        <ul className="space-y-1">
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <li key={item.path}>
                                        <NavLink
                                            to={item.path}
                                            end={item.end}
                                            onClick={onItemClick}
                                            className={({ isActive }) =>
                                                `flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${isActive
                                                    ? "bg-white text-[#0F294A] shadow-sm font-semibold"
                                                    : "text-[#EBF1FF]/85 hover:bg-[#183152] hover:text-white"
                                                }`
                                            }
                                        >
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span className="truncate">{item.label}</span>
                                            {item.badge !== undefined && (
                                                <Badge value={item.badge} tone={item.badgeTone} />
                                            )}
                                        </NavLink>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            {/* Bottom User Card */}
            <div className="border-t border-white/10 p-3">
                <div className="flex items-center gap-2.5 rounded-lg bg-[#183152] p-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D5BB8] text-xs font-bold text-white">
                        {FINANCE_INFO.initials}
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-xs font-semibold text-white">
                            {FINANCE_INFO.name}
                        </p>
                        <p className="truncate text-[10px] text-[#95ACD4]">
                            {FINANCE_INFO.role}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate("/staff-login")}
                        title="Sign out"
                        className="rounded-md p-1.5 text-[#95ACD4] hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                        <LogOut className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="flex h-screen overflow-hidden bg-[#F4F6F9] dark:bg-slate-950">
            {/* Desktop Sidebar */}
            <aside className="hidden w-64 shrink-0 lg:block">
                {renderNavContent(undefined)}
            </aside>

            {/* Mobile Drawer */}
            {sidebarOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden">
                    <div
                        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
                        onClick={() => setSidebarOpen(false)}
                    />
                    <aside className="relative z-10 w-64 max-w-[85vw] shadow-xl">
                        {renderNavContent(() => setSidebarOpen(false))}
                    </aside>
                </div>
            )}

            {/* Main Area */}
            <div className="flex flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    user={FINANCE_INFO}
                    profilePath="/finance/profile"
                    notificationsPath="/finance/notifications"
                    onMenuClick={() => setSidebarOpen(true)}
                />

                <main className="flex-1 overflow-y-auto">
                    <div className="flex min-h-full flex-col">
                        <div className="flex-1 p-4 sm:p-6">{children}</div>
                        <Footer
                            subtitle="Finance & Accounts Desk · Immutable Ledger & Reconciliation."
                            versionLabel="Finance Portal · v1.0"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}