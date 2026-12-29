import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Shield, X } from "lucide-react";
import { ADMIN_NAV_GROUPS } from "../config/adminNav";
import { getDisplayUser, logoutSession } from "../api/client";
import { useToast } from "../context/ToastContext";

function getGroupBadgeCount(group, counts) {
    if (!counts) return 0;
    if (group.id === "notifications" || group.path === "/admin/notifications") {
        return Number(counts.unread_notifications || 0);
    }
    if (group.id === "members") {
        return Number(counts.pending_membership_apps || 0);
    }
    if (group.id === "savings") {
        return Number(counts.pending_dividends || 0);
    }
    if (group.id === "loans") {
        return Number(counts.loan_applications_queue || 0);
    }
    if (group.id === "transactions") {
        return (
            Number(counts.pending_reversals || 0) +
            Number(counts.pending_withdrawals || 0)
        );
    }
    return 0;
}

function getItemBadgeCount(item, counts) {
    if (!counts) return 0;
    if (item.path === "/admin/members/applications") {
        return Number(counts.pending_membership_apps || 0);
    }
    if (item.path === "/admin/savings/dividends") {
        return Number(counts.pending_dividends || 0);
    }
    if (item.path === "/admin/loans/applications") {
        return Number(counts.loan_applications_queue || 0);
    }
    if (item.path === "/admin/loans/overdue") {
        return Number(counts.overdue_loans || 0);
    }
    if (item.path === "/admin/transactions/reversals") {
        return Number(counts.pending_reversals || 0);
    }
    if (item.path === "/admin/transactions/withdrawals") {
        return Number(counts.pending_withdrawals || 0);
    }
    return 0;
}

export default function Sidebar({ isOpen, onClose, user, sidebarCounts = {} }) {
    const location = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    const [loggingOut, setLoggingOut] = useState(false);

    const activeUser =
        user ||
        getDisplayUser({ name: "Administrator", role: "Staff", initials: "AD" });

    // Auto-open the accordion group containing the active route
    const getActiveGroupId = (pathname) => {
        const match = ADMIN_NAV_GROUPS.find(
            (group) =>
                group.items &&
                group.items.some(
                    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`)
                )
        );
        return match ? match.id : null;
    };

    const [openGroupId, setOpenGroupId] = useState(() =>
        getActiveGroupId(location.pathname)
    );

    useEffect(() => {
        const activeGroup = getActiveGroupId(location.pathname);
        if (activeGroup) {
            setOpenGroupId(activeGroup);
        }
    }, [location.pathname]);

    const toggleGroup = (id) => {
        setOpenGroupId((prev) => (prev === id ? null : id));
    };

    const handleLogout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        const redirectTo = await logoutSession();
        toast.info("Signed Out", "Your session has been ended safely.");
        navigate(redirectTo || "/staff-login", { replace: true });
    };

    const handleNavClick = () => {
        if (window.innerWidth < 1024) {
            onClose();
        }
    };

    return (
        <>
            {/* Mobile Backdrop (z-40) */}
            <div
                onClick={onClose}
                aria-hidden="true"
                className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] transition-opacity duration-200 lg:hidden ${isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
                    }`}
            />

            {/* Sidebar Drawer / Rail */}
            <aside
                className={`fixed top-0 left-0 z-50 flex h-screen flex-col bg-[#0F294A] text-[#EBF1FF] transition-all duration-300 ease-in-out lg:static lg:z-30 ${isOpen
                    ? "w-68 translate-x-0"
                    : "w-68 -translate-x-full lg:w-0 lg:translate-x-0 lg:overflow-hidden"
                    }`}
            >
                {/* SECTION 1: Header with Logo + Mobile X Close */}
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
                    <button
                        type="button"
                        onClick={() => {
                            navigate("/admin/dashboard");
                            handleNavClick();
                        }}
                        className="flex items-center gap-3 text-left"
                    >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D5BB8] text-white shadow-sm">
                            <Shield className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 leading-tight">
                            <p className="truncate text-sm font-semibold text-white">
                                Utimo SACCO
                            </p>
                            <p className="truncate text-[11px] font-medium text-[#95ACD4]">
                                Admin Console
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close sidebar"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#95ACD4] transition-colors hover:bg-[#183152] hover:text-white lg:hidden"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* SECTION 2: Scrollable Accordion Navigation */}
                <nav className="sidebar-scroll flex-1 space-y-1 overflow-y-auto px-3 py-4">
                    {ADMIN_NAV_GROUPS.map((group) => {
                        const Icon = group.icon;
                        const groupBadge = getGroupBadgeCount(group, sidebarCounts);

                        // Direct link (Dashboard, Notifications)
                        if (!group.items) {
                            return (
                                <NavLink
                                    key={group.id}
                                    to={group.path}
                                    end
                                    onClick={handleNavClick}
                                    className={({ isActive }) =>
                                        `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive
                                            ? "bg-[#E6F0FA] text-[#002E6A] shadow-xs"
                                            : "text-[#EBF1FF] hover:bg-[#183152]"
                                        }`
                                    }
                                >
                                    {({ isActive }) => (
                                        <>
                                            <span className="flex min-w-0 items-center gap-3">
                                                <Icon
                                                    className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-[#1D5BB8]" : "text-[#95ACD4]"
                                                        }`}
                                                />
                                                <span className="truncate">{group.label}</span>
                                            </span>
                                            {groupBadge > 0 && (
                                                <span
                                                    className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${isActive
                                                        ? "bg-[#1D5BB8] text-white"
                                                        : "bg-[#1D5BB8]/25 text-[#EBF1FF]"
                                                        }`}
                                                >
                                                    {groupBadge}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </NavLink>
                            );
                        }

                        // Accordion Group
                        const isExpanded = openGroupId === group.id;
                        const hasActiveChild = group.items.some(
                            (item) =>
                                location.pathname === item.path ||
                                location.pathname.startsWith(`${item.path}/`)
                        );

                        return (
                            <div key={group.id} className="space-y-0.5">
                                <button
                                    type="button"
                                    onClick={() => toggleGroup(group.id)}
                                    aria-expanded={isExpanded}
                                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${hasActiveChild
                                        ? "bg-[#183152] text-white"
                                        : "text-[#EBF1FF] hover:bg-[#183152]"
                                        }`}
                                >
                                    <span className="flex min-w-0 items-center gap-3">
                                        <Icon
                                            className={`h-[18px] w-[18px] shrink-0 ${hasActiveChild ? "text-[#E6F0FA]" : "text-[#95ACD4]"
                                                }`}
                                        />
                                        <span className="truncate">{group.label}</span>
                                    </span>

                                    <span className="flex items-center gap-2">
                                        {!isExpanded && groupBadge > 0 && (
                                            <span className="tabular-nums rounded-full bg-[#1D5BB8]/25 px-2 py-0.5 text-[11px] font-semibold text-[#EBF1FF]">
                                                {groupBadge}
                                            </span>
                                        )}
                                        <ChevronDown
                                            className={`h-4 w-4 shrink-0 text-[#95ACD4] transition-transform duration-200 ${isExpanded ? "rotate-180 text-white" : ""
                                                }`}
                                        />
                                    </span>
                                </button>

                                {/* Submenu items */}
                                <div
                                    className={`grid transition-all duration-200 ease-in-out ${isExpanded
                                        ? "grid-rows-[1fr] opacity-100"
                                        : "grid-rows-[0fr] opacity-0"
                                        }`}
                                >
                                    <div className="overflow-hidden">
                                        <ul className="mt-0.5 ml-5 space-y-0.5 border-l border-white/10 pl-3">
                                            {group.items.map((item) => {
                                                const itemBadge = getItemBadgeCount(item, sidebarCounts);
                                                const isReversalsDot =
                                                    (item.path === "/admin/transactions/reversals" ||
                                                        item.path === "/admin/savings/dividends") &&
                                                    itemBadge > 0;
                                                return (
                                                    <li key={item.path}>
                                                        <NavLink
                                                            to={item.path}
                                                            end
                                                            onClick={handleNavClick}
                                                            className={({ isActive }) =>
                                                                `flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] transition-colors ${isActive
                                                                    ? "bg-[#E6F0FA] font-semibold text-[#002E6A]"
                                                                    : "font-normal text-[#C8D6EE] hover:bg-[#183152] hover:text-white"
                                                                }`
                                                            }
                                                        >
                                                            {({ isActive }) => (
                                                                <>
                                                                    <span className="truncate">{item.label}</span>
                                                                    {isReversalsDot ? (
                                                                        <span
                                                                            title={`${itemBadge} pending reversal${itemBadge === 1 ? "" : "s"}`}
                                                                            className="h-2 w-2 shrink-0 rounded-full bg-[#BF0715]"
                                                                        />
                                                                    ) : (
                                                                        itemBadge > 0 && (
                                                                            <span
                                                                                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${isActive
                                                                                    ? "bg-[#1D5BB8] text-white"
                                                                                    : "bg-white/10 text-[#EBF1FF]"
                                                                                    }`}
                                                                            >
                                                                                {itemBadge}
                                                                            </span>
                                                                        )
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

                {/* SECTION 3: Profile Circle, Name/Role & Logout */}
                <div className="shrink-0 border-t border-white/10 bg-[#0B203B] p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1D5BB8] text-sm font-semibold text-white ring-2 ring-white/15">
                                {activeUser.initials}
                            </div>
                            <div className="min-w-0 leading-tight">
                                <p className="truncate text-sm font-semibold text-white">
                                    {activeUser.name}
                                </p>
                                <p className="truncate text-xs text-[#95ACD4]">{activeUser.role}</p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            title="Log out"
                            aria-label="Log out"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#95ACD4] transition-colors hover:bg-[#BF0715]/20 hover:text-[#FEE2E2] disabled:opacity-50"
                        >
                            <LogOut className="h-[18px] w-[18px]" />
                        </button>
                    </div>
                </div>
            </aside>
        </>
    );
}