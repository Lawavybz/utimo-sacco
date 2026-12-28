import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, Landmark, LogOut, X } from "lucide-react";
import Navbar from "./Navbar";
import PageHeader from "./PageHeader";
import Footer from "./Footer";
import { COMMITTEE_NAV_GROUPS } from "../config/committeeNav";
import { apiRequest, getDisplayUser, logoutSession } from "../api/client";
import { useToast } from "../context/ToastContext";

function resolveLiveBadge(entry, counts) {
    const path = String(entry?.path || "").toLowerCase();
    const label = String(entry?.label || "").toLowerCase();
    const id = String(entry?.id || "").toLowerCase();

    if (
        path.includes("returned") ||
        label.includes("returned") ||
        label.includes("clarification") ||
        id.includes("returned")
    ) {
        return counts.returned;
    }

    if (
        path.includes("/queue") ||
        path.includes("awaiting") ||
        label.includes("awaiting review") ||
        id.includes("awaiting")
    ) {
        return counts.ready;
    }

    if (
        path.includes("notification") ||
        label.includes("notification") ||
        id.includes("notification")
    ) {
        return counts.unread_notifications;
    }

    return 0;
}

export default function CommitteeLayout({
    title = "Committee Dashboard",
    icon,
    breadcrumbs = [{ label: "Committee Dashboard", path: "/committee" }],
    subtitle,
    headerActions,
    user,
    onSearch,
    children,
}) {
    const location = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    const [loggingOut, setLoggingOut] = useState(false);

    const [counts, setCounts] = useState({
        ready: 0,
        returned: 0,
        decided: 0,
        high_risk_waiting: 0,
        unread_notifications: 0,
    });

    const activeUser =
        user ||
        getDisplayUser({
            name: "Committee Member",
            role: "Credit Committee",
            initials: "CC",
        });

    const [sidebarOpen, setSidebarOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : true
    );

    const [openGroupId, setOpenGroupId] = useState(() => {
        const match = COMMITTEE_NAV_GROUPS.find(
            (g) => g.items && g.items.some((i) => location.pathname === i.path)
        );
        return match ? match.id : null;
    });

    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

    const fetchCounts = useCallback(async () => {
        try {
            const data = await apiRequest("/api/committee/dashboard");
            const c = data?.counts || {};
            setCounts({
                ready: Number(c.ready || 0),
                returned: Number(c.returned || 0),
                decided: Number(c.decided || 0),
                high_risk_waiting: Number(c.high_risk_waiting || 0),
                unread_notifications: Number(c.unread_notifications || 0),
            });
        } catch {
            // Keep zeros/previous counts silently so layout never crashes
        }
    }, []);

    useEffect(() => {
        fetchCounts();
        const handleRefresh = () => fetchCounts();
        window.addEventListener("utimo:committee-counts-updated", handleRefresh);
        return () =>
            window.removeEventListener("utimo:committee-counts-updated", handleRefresh);
    }, [fetchCounts]);

    useEffect(() => {
        document.title = `${title} — Utimo SACCO Credit Committee`;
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
        const match = COMMITTEE_NAV_GROUPS.find(
            (g) => g.items && g.items.some((i) => location.pathname === i.path)
        );
        if (match) setOpenGroupId(match.id);
    }, [location.pathname]);

    const navGroups = useMemo(() => {
        return COMMITTEE_NAV_GROUPS.map((group) => {
            if (!group.items) {
                return {
                    ...group,
                    liveBadge: resolveLiveBadge(group, counts),
                };
            }

            const itemsWithLiveBadges = group.items.map((item) => ({
                ...item,
                liveBadge: resolveLiveBadge(item, counts),
            }));
            const hasAttention = itemsWithLiveBadges.some(
                (item) => item.liveBadge > 0
            );

            return {
                ...group,
                items: itemsWithLiveBadges,
                hasAttention,
            };
        });
    }, [counts]);

    const handleNavClick = () => {
        if (window.innerWidth < 1024) setSidebarOpen(false);
    };

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        const redirectTo = await logoutSession();
        toast.info("Signed Out", "Your session has been ended safely.");
        navigate(redirectTo || "/staff-login", { replace: true });
    };

    return (
        <div className="flex h-screen overflow-hidden bg-[#F4F6F9] text-[#0F294A] transition-colors dark:bg-[#0B192C] dark:text-[#EBF1FF]">
            {/* Mobile Backdrop */}
            <div
                onClick={() => setSidebarOpen(false)}
                aria-hidden="true"
                className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden ${sidebarOpen
                        ? "opacity-100 pointer-events-auto"
                        : "opacity-0 pointer-events-none"
                    }`}
            />

            {/* Sidebar */}
            <aside
                className={`fixed top-0 left-0 z-50 flex h-screen flex-col bg-[#0F294A] text-[#EBF1FF] transition-all duration-300 ease-in-out lg:static lg:z-30 ${sidebarOpen
                        ? "w-64 translate-x-0"
                        : "w-64 -translate-x-full lg:w-0 lg:translate-x-0 lg:overflow-hidden"
                    }`}
            >
                {/* Top Logo */}
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
                    <button
                        type="button"
                        onClick={() => {
                            navigate("/committee");
                            handleNavClick();
                        }}
                        className="flex items-center gap-3 text-left"
                    >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D5BB8] text-white">
                            <Landmark className="h-5 w-5" />
                        </div>
                        <div className="leading-tight">
                            <p className="text-sm font-semibold text-white">Utimo SACCO</p>
                            <p className="text-[11px] font-medium text-[#95ACD4]">
                                Credit Committee
                            </p>
                        </div>
                    </button>
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(false)}
                        aria-label="Close sidebar"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#95ACD4] hover:bg-[#183152] hover:text-white lg:hidden"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
                    {navGroups.map((group) => {
                        const Icon = group.icon;

                        if (!group.items) {
                            return (
                                <NavLink
                                    key={group.id}
                                    to={group.path}
                                    end
                                    onClick={handleNavClick}
                                    className={({ isActive }) =>
                                        `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive
                                            ? "bg-[#E6F0FA] text-[#002E6A]"
                                            : "text-[#EBF1FF] hover:bg-[#183152]"
                                        }`
                                    }
                                >
                                    {({ isActive }) => (
                                        <>
                                            <span className="flex min-w-0 items-center gap-3">
                                                <Icon
                                                    className={`h-[18px] w-[18px] shrink-0 ${isActive
                                                            ? "text-[#1D5BB8]"
                                                            : "text-[#95ACD4]"
                                                        }`}
                                                />
                                                <span className="truncate">{group.label}</span>
                                            </span>
                                            {group.liveBadge > 0 && (
                                                <span
                                                    className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                                                            ? "bg-[#1D5BB8] text-white"
                                                            : "bg-[#1D5BB8]/30 text-[#EBF1FF]"
                                                        }`}
                                                >
                                                    {group.liveBadge}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </NavLink>
                            );
                        }

                        const isExpanded = openGroupId === group.id;
                        const hasActiveChild = group.items.some(
                            (i) => location.pathname === i.path
                        );

                        return (
                            <div key={group.id} className="space-y-0.5">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setOpenGroupId((prev) =>
                                            prev === group.id ? null : group.id
                                        )
                                    }
                                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${hasActiveChild
                                            ? "bg-[#183152] text-white"
                                            : "text-[#EBF1FF] hover:bg-[#183152]"
                                        }`}
                                >
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span className="relative flex shrink-0">
                                            <Icon className="h-[18px] w-[18px] text-[#95ACD4]" />
                                            {group.hasAttention && (
                                                <span
                                                    title="Items awaiting attention"
                                                    aria-label="Items awaiting attention"
                                                    className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#BF0715] ring-2 ring-[#0F294A]"
                                                />
                                            )}
                                        </span>
                                        <span className="truncate">{group.label}</span>
                                    </span>
                                    <ChevronDown
                                        className={`h-4 w-4 shrink-0 text-[#95ACD4] transition-transform duration-200 ${isExpanded ? "rotate-180 text-white" : ""
                                            }`}
                                    />
                                </button>
                                <div
                                    className={`grid transition-all duration-200 ${isExpanded
                                            ? "grid-rows-[1fr] opacity-100"
                                            : "grid-rows-[0fr] opacity-0"
                                        }`}
                                >
                                    <div className="overflow-hidden">
                                        <ul className="mt-0.5 ml-5 space-y-0.5 border-l border-white/10 pl-3">
                                            {group.items.map((item) => (
                                                <li key={item.path}>
                                                    <NavLink
                                                        to={item.path}
                                                        end
                                                        onClick={handleNavClick}
                                                        className={({ isActive }) =>
                                                            `flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors ${isActive
                                                                ? "bg-[#E6F0FA] font-semibold text-[#002E6A]"
                                                                : "text-[#C8D6EE] hover:bg-[#183152] hover:text-white"
                                                            }`
                                                        }
                                                    >
                                                        {({ isActive }) => (
                                                            <>
                                                                <span className="truncate">
                                                                    {item.label}
                                                                </span>
                                                                {item.liveBadge > 0 && (
                                                                    <span
                                                                        className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${isActive
                                                                                ? "bg-[#1D5BB8] text-white"
                                                                                : "bg-white/10 text-[#EBF1FF]"
                                                                            }`}
                                                                    >
                                                                        {item.liveBadge}
                                                                    </span>
                                                                )}
                                                            </>
                                                        )}
                                                    </NavLink>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </nav>

                {/* Bottom Profile & Logout */}
                <div className="shrink-0 border-t border-white/10 bg-[#0B203B] p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1D5BB8] text-sm font-semibold text-white">
                                {activeUser.initials}
                            </div>
                            <div className="min-w-0 leading-tight">
                                <p className="truncate text-sm font-semibold text-white">
                                    {activeUser.name}
                                </p>
                                <p className="truncate text-xs text-[#95ACD4]">
                                    {activeUser.role}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            title="Log out"
                            aria-label="Log out"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#95ACD4] hover:bg-[#BF0715]/20 hover:text-[#FEE2E2] disabled:opacity-50"
                        >
                            <LogOut className="h-[18px] w-[18px]" />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    icon={icon}
                    onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    user={activeUser}
                    notificationCount={counts.unread_notifications}
                    onSearch={onSearch}
                    profilePath="/committee/profile"
                    notificationsPath="/committee/notifications"
                />

                <main className="flex flex-1 flex-col overflow-y-auto">
                    <div className="flex-1 p-4 sm:p-6">
                        <PageHeader
                            breadcrumbs={breadcrumbs}
                            subtitle={subtitle}
                            actions={headerActions}
                        />
                        {children}
                    </div>
                    <Footer
                        subtitle="Credit Committee Sitting Desk · Final Human Loan Decisions."
                        versionLabel="Credit Committee · v1.0"
                    />
                </main>
            </div>
        </div>
    );
}