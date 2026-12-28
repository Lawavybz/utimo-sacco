import { useCallback, useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Shield, X } from "lucide-react";
import Navbar from "./Navbar";
import PageHeader from "./PageHeader";
import Footer from "./Footer";
import { MEMBER_BOTTOM_NAV, MEMBER_NAV_GROUPS } from "../config/memberNav";
import { apiRequest, getDisplayUser, logoutSession } from "../api/client";
import { useToast } from "../context/ToastContext";

const TERMINAL_APP_STATUSES = new Set([
    "APPROVED",
    "DECLINED",
    "WITHDRAWN",
    "CLOSED",
    "REJECTED",
    "CANCELLED",
]);

export default function MemberLayout({
    title = "Member Home",
    icon,
    breadcrumbs = [{ label: "Home", path: "/member" }],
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

    // Live counts (start at 0 so hardcoded badges / red dot never flash)
    const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
    const [activeApplicationsCount, setActiveApplicationsCount] = useState(0);
    const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

    const activeUser =
        user ||
        getDisplayUser({ name: "Member", role: "Member", initials: "MB" });

    const [sidebarOpen, setSidebarOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : true
    );

    const [openGroupId, setOpenGroupId] = useState(() => {
        const match = MEMBER_NAV_GROUPS.find(
            (g) => g.items && g.items.some((i) => location.pathname === i.path)
        );
        return match ? match.id : null;
    });

    const [isDark, setIsDark] = useState(() => {
        if (typeof window === "undefined") return false;
        return localStorage.getItem("utimo-theme") === "dark";
    });

    const fetchLiveCounts = useCallback(async () => {
        try {
            const [noticesRes, appsRes, infoRes, guarRes] = await Promise.allSettled([
                apiRequest("/api/members/me/notices"),
                apiRequest("/api/loans/me/applications"),
                apiRequest("/api/loans/me/info-requests"),
                apiRequest("/api/loans/me/guarantor-requests"),
            ]);

            if (noticesRes.status === "fulfilled") {
                const data = noticesRes.value;
                const count =
                    typeof data?.unread_count === "number"
                        ? data.unread_count
                        : Array.isArray(data?.items)
                            ? data.items.filter((n) => n.unread).length
                            : 0;
                setUnreadNoticesCount(Math.max(0, count));
            } else {
                setUnreadNoticesCount(0);
            }

            if (appsRes.status === "fulfilled") {
                const items = Array.isArray(appsRes.value?.items)
                    ? appsRes.value.items
                    : [];
                const openCount = items.filter(
                    (a) => !TERMINAL_APP_STATUSES.has(String(a.status || "").toUpperCase())
                ).length;
                setActiveApplicationsCount(openCount);
            } else {
                setActiveApplicationsCount(0);
            }

            const openInfo =
                infoRes.status === "fulfilled"
                    ? Number(infoRes.value?.open_count || 0)
                    : 0;
            const pendingGuar =
                guarRes.status === "fulfilled"
                    ? Number(guarRes.value?.pending_count || 0)
                    : 0;
            setPendingRequestsCount(Math.max(0, openInfo + pendingGuar));
        } catch {
            setUnreadNoticesCount(0);
            setActiveApplicationsCount(0);
            setPendingRequestsCount(0);
        }
    }, []);

    useEffect(() => {
        document.title = `${title} — Utimo SACCO Member Portal`;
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
        const match = MEMBER_NAV_GROUPS.find(
            (g) => g.items && g.items.some((i) => location.pathname === i.path)
        );
        if (match) setOpenGroupId(match.id);
    }, [location.pathname]);

    // Refresh counts on mount, on navigation, and when pages dispatch updates
    useEffect(() => {
        fetchLiveCounts();
    }, [location.pathname, fetchLiveCounts]);

    useEffect(() => {
        const handler = () => fetchLiveCounts();
        window.addEventListener("utimo:member-counts-updated", handler);
        return () =>
            window.removeEventListener("utimo:member-counts-updated", handler);
    }, [fetchLiveCounts]);

    const getDynamicBadge = (path) => {
        if (path === "/member/notices") return unreadNoticesCount;
        if (path === "/member/loans/applications") return activeApplicationsCount;
        if (path === "/member/loans/requests") return pendingRequestsCount;
        return 0;
    };

    const handleNavClick = () => {
        if (window.innerWidth < 1024) setSidebarOpen(false);
    };

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        const redirectTo = await logoutSession();
        toast.info("Signed Out", "Your session has been ended safely.");
        navigate(redirectTo || "/login", { replace: true });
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

            {/* Member Sidebar */}
            <aside
                className={`fixed top-0 left-0 z-50 flex h-screen flex-col bg-[#0F294A] text-[#EBF1FF] transition-all duration-300 ease-in-out lg:static lg:z-30 ${sidebarOpen
                        ? "w-64 translate-x-0"
                        : "w-64 -translate-x-full lg:w-0 lg:translate-x-0 lg:overflow-hidden"
                    }`}
            >
                {/* Top Logo Header */}
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
                    <button
                        type="button"
                        onClick={() => {
                            navigate("/member");
                            handleNavClick();
                        }}
                        className="flex items-center gap-3 text-left"
                    >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D5BB8] text-white">
                            <Shield className="h-5 w-5" />
                        </div>
                        <div className="leading-tight">
                            <p className="text-sm font-semibold text-white">Utimo SACCO</p>
                            <p className="text-[11px] font-medium text-[#95ACD4]">
                                Member Portal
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

                {/* Middle Navigation */}
                <nav className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
                    {MEMBER_NAV_GROUPS.map((group) => {
                        const Icon = group.icon;

                        if (!group.items) {
                            const liveBadge = getDynamicBadge(group.path);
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
                                            {liveBadge > 0 && (
                                                <span
                                                    className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                                                            ? "bg-[#1D5BB8] text-white"
                                                            : "bg-[#1D5BB8]/25 text-[#EBF1FF]"
                                                        }`}
                                                >
                                                    {liveBadge}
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
                                    <span className="flex items-center gap-3">
                                        <Icon className="h-[18px] w-[18px] shrink-0 text-[#95ACD4]" />
                                        <span>{group.label}</span>
                                    </span>
                                    <ChevronDown
                                        className={`h-4 w-4 text-[#95ACD4] transition-transform duration-200 ${isExpanded ? "rotate-180 text-white" : ""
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
                                            {group.items.map((item) => {
                                                const liveBadge = getDynamicBadge(item.path);
                                                return (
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
                                                                    {liveBadge > 0 && (
                                                                        <span
                                                                            className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${isActive
                                                                                    ? "bg-[#1D5BB8] text-white"
                                                                                    : "bg-white/10 text-[#EBF1FF]"
                                                                                }`}
                                                                        >
                                                                            {liveBadge}
                                                                        </span>
                                                                    )}
                                                                </>
                                                            )}
                                                        </NavLink>
                                                    </li>
                                                );
                                            })}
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

            {/* Main Column */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <Navbar
                    title={title}
                    icon={icon}
                    onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                    isDark={isDark}
                    onToggleTheme={() => setIsDark((prev) => !prev)}
                    user={activeUser}
                    notificationCount={unreadNoticesCount}
                    onSearch={onSearch}
                    profilePath="/member/profile"
                    notificationsPath="/member/notices"
                />

                <main className="flex flex-1 flex-col overflow-y-auto pb-16 lg:pb-0">
                    <div className="flex-1 p-4 sm:p-6">
                        <PageHeader
                            breadcrumbs={breadcrumbs}
                            subtitle={subtitle}
                            actions={headerActions}
                        />
                        {children}
                    </div>
                    <Footer
                        subtitle="Member Self-Service Portal · Read-only financial records."
                        versionLabel="Member Portal · v1.0"
                    />
                </main>

                {/* Mobile Bottom Tab Bar */}
                <nav
                    aria-label="Member quick navigation"
                    className="fixed right-0 bottom-0 left-0 z-30 flex h-16 items-center justify-around border-t border-[#E2E8F0] bg-white px-2 lg:hidden dark:border-[#1E3A5F] dark:bg-[#0F294A]"
                >
                    {MEMBER_BOTTOM_NAV.map((item) => {
                        const Icon = item.icon;
                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                end={item.path === "/member"}
                                className={({ isActive }) =>
                                    `flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[10px] font-medium transition-colors ${isActive
                                        ? "text-[#1D5BB8] dark:text-[#60A5FA]"
                                        : "text-[#64748B] dark:text-[#95ACD4]"
                                    }`
                                }
                            >
                                <Icon className="h-[18px] w-[18px]" />
                                <span>{item.label}</span>
                            </NavLink>
                        );
                    })}
                </nav>
            </div>
        </div>
    );
}