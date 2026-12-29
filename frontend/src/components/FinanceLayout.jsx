import { useCallback, useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Landmark, LogOut, X } from "lucide-react";
import Navbar from "./Navbar";
import Footer from "./Footer";
import { financeNavGroups } from "../config/financeNav";
import { apiRequest, getDisplayUser, logoutSession } from "../api/client";
import { useToast } from "../context/ToastContext";

function Badge({ value, tone = "blue", dot = false }) {
    if (dot) {
        return (
            <span
                aria-label="Pending reversal requests"
                className="ml-auto h-2.5 w-2.5 shrink-0 rounded-full bg-[#BF0715] ring-2 ring-white/20"
            />
        );
    }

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

export default function FinanceLayout({ title = "Finance Dashboard", user, children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false); // Mobile drawer
    const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true); // Desktop collapse
    const [loggingOut, setLoggingOut] = useState(false);
    const [counts, setCounts] = useState({
        pending_transactions: 0,
        pending_reversals: 0,
        reconciliation_unmatched: 0,
        approved_dividends: 0,
        approved_loans: 0,
        unread_notifications: 0,
    });
    const navigate = useNavigate();
    const toast = useToast();

    const activeUser =
        user ||
        getDisplayUser({ name: "Accountant", role: "Finance & Accounts", initials: "AC" });

    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

    const loadCounts = useCallback(async () => {
        try {
            const data = await apiRequest("/api/finance/dashboard");
            if (data?.sidebar_counts) {
                setCounts({
                    pending_transactions: Number(data.sidebar_counts.pending_transactions || 0),
                    pending_reversals: Number(data.sidebar_counts.pending_reversals || 0),
                    reconciliation_unmatched: Number(data.sidebar_counts.reconciliation_unmatched || 0),
                    approved_dividends: Number(data.sidebar_counts.approved_dividends || 0),
                    approved_loans: Number(data.sidebar_counts.approved_loans || 0),
                    unread_notifications: Number(data.sidebar_counts.unread_notifications || 0),
                });
            }
        } catch {
            // Leave counts at current values if request fails silently
        }
    }, []);

    useEffect(() => {
        document.title = `${title} — Utimo SACCO Finance Portal`;
    }, [title]);

    useEffect(() => {
        const root = document.documentElement;
        if (isDark) {
            root.classList.add("dark");
            localStorage.setItem("utimo-theme", "dark");
        } else {
            root.classList.remove("dark");
            localStorage.setItem("utimo-theme", "light");
        }
    }, [isDark]);

    useEffect(() => {
        loadCounts();
        const handler = () => loadCounts();
        window.addEventListener("utimo:finance-counts-updated", handler);
        return () => window.removeEventListener("utimo:finance-counts-updated", handler);
    }, [loadCounts]);

    const handleToggleSidebar = () => {
        if (typeof window !== "undefined" && window.innerWidth >= 1024) {
            setDesktopSidebarOpen((prev) => !prev);
        } else {
            setSidebarOpen((prev) => !prev);
        }
    };

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        const redirectTo = await logoutSession();
        toast.info("Signed Out", "Your session has been ended safely.");
        navigate(redirectTo || "/staff-login", { replace: true });
    };

    const resolveBadge = (item) => {
        if (item.path === "/finance/transactions/history") {
            return counts.pending_transactions > 0
                ? { value: counts.pending_transactions, tone: "amber" }
                : null;
        }
        if (item.path === "/finance/transactions/reversals") {
            return counts.pending_reversals > 0 ? { dot: true, tone: "red" } : null;
        }
        if (item.path === "/finance/reconciliation") {
            return counts.reconciliation_unmatched > 0
                ? { value: counts.reconciliation_unmatched, tone: "red" }
                : null;
        }
        if (item.path === "/finance/notifications") {
            return counts.unread_notifications > 0
                ? { value: counts.unread_notifications, tone: "blue" }
                : null;
        }
        if (item.path === "/finance/dividends") {
            return counts.approved_dividends > 0 ? { dot: true, tone: "red" } : null;
        }
        if (item.path === "/finance/disbursements") {
            return counts.approved_loans > 0
                ? { value: counts.approved_loans, tone: "amber" }
                : null;
        }
        return null;
    };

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
                                const badge = resolveBadge(item);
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
                                            {badge && (
                                                <Badge
                                                    value={badge.value}
                                                    tone={badge.tone}
                                                    dot={badge.dot}
                                                />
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
                        {activeUser.initials}
                    </div>
                    <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-xs font-semibold text-white">
                            {activeUser.name}
                        </p>
                        <p className="truncate text-[10px] text-[#95ACD4]">
                            {activeUser.role}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleLogout}
                        disabled={loggingOut}
                        title="Sign out"
                        aria-label="Sign out"
                        className="rounded-md p-1.5 text-[#95ACD4] hover:bg-[#BF0715]/20 hover:text-[#FEE2E2] cursor-pointer disabled:opacity-50"
                    >
                        <LogOut className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="flex h-screen overflow-hidden bg-[#F4F6F9] dark:bg-slate-950">
            {/* Desktop Sidebar (collapsible via hamburger) */}
            <aside
                className={`hidden shrink-0 overflow-hidden transition-all duration-200 ease-in-out lg:block ${desktopSidebarOpen ? "w-64" : "w-0"
                    }`}
            >
                <div className="h-full w-64">{renderNavContent(undefined)}</div>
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
                    user={activeUser}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    profilePath="/finance/profile"
                    notificationsPath="/finance/notifications"
                    notificationCount={counts.unread_notifications}
                    onToggleSidebar={handleToggleSidebar}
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