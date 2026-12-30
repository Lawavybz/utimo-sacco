import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertTriangle,
    ArrowUpRight,
    Bell,
    CheckCheck,
    CheckCircle2,
    Clock,
    Info,
    Loader2,
    Megaphone,
    RefreshCw,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const GROUP_FILTERS = [
    { id: "All", label: "All" },
    { id: "Alerts", label: "Account Alerts" },
    { id: "Announcements", label: "Announcements" },
    { id: "Unread", label: "Unread" },
    { id: "Read", label: "Read" },
];

function formatDateTime(dateValue) {
    if (!dateValue) return "—";
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function formatAudience(item) {
    if (item.source === "NOTIFICATION") {
        const code = (item.event_code || "").toUpperCase();
        if (code.includes("CONTRIBUTION") || code.includes("SHARE")) return "Contribution Alert";
        if (code.includes("WITHDRAWAL")) return "Withdrawal Alert";
        if (code.includes("DIVIDEND")) return "Dividend Alert";
        if (code.includes("LOAN") || code.includes("REPAYMENT")) return "Loan Alert";
        if (code.includes("SUPPORT")) return "Support Update";
        if (code.includes("REVERS") || code.includes("ADJUST")) return "Ledger Adjustment";
        return "Account Alert";
    }
    if (item.audience === "ALL_MEMBERS") return "All Members";
    if (item.audience === "MEMBERS") return "Members";
    if (item.audience === "ROLE") return "Member Bulletin";
    return "SACCO Notice";
}

function alertVisual(item) {
    if (item.source === "NOTICE") {
        return {
            Icon: Megaphone,
            iconClass: item.unread
                ? "text-[#1D5BB8] dark:text-blue-400"
                : "text-[#006D30] dark:text-green-400",
            badgeClass:
                "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
        };
    }
    const t = (item.notification_type || "INFO").toUpperCase();
    if (t === "SUCCESS") {
        return {
            Icon: CheckCircle2,
            iconClass: "text-emerald-600 dark:text-emerald-400",
            badgeClass:
                "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
        };
    }
    if (t === "WARNING" || t === "ERROR" || t === "CRITICAL") {
        return {
            Icon: AlertTriangle,
            iconClass: "text-amber-600 dark:text-amber-400",
            badgeClass:
                "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (t === "PENDING") {
        return {
            Icon: Clock,
            iconClass: "text-[#1D5BB8] dark:text-blue-400",
            badgeClass:
                "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
        };
    }
    return {
        Icon: Info,
        iconClass: "text-[#1D5BB8] dark:text-blue-400",
        badgeClass:
            "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300",
    };
}

function linkLabel(targetPath) {
    if (!targetPath) return "Open";
    if (targetPath.includes("/savings")) return "View Savings";
    if (targetPath.includes("/loans/active")) return "View Active Loans";
    if (targetPath.includes("/loans")) return "View Loans";
    if (targetPath.includes("/statements")) return "View Statements";
    if (targetPath.includes("/help")) return "Open Support";
    return "Open Details";
}

export default function MemberNoticesPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [items, setItems] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [activeFilter, setActiveFilter] = useState("All");
    const [markingKey, setMarkingKey] = useState(null);
    const [markingAll, setMarkingAll] = useState(false);

    const fetchInbox = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/members/me/inbox");
            const list = Array.isArray(data?.items) ? data.items : [];
            setItems(list);
            setUnreadCount(
                typeof data?.unread_count === "number"
                    ? data.unread_count
                    : list.filter((n) => n.unread).length
            );
        } catch (err) {
            const msg = err?.message || "Failed to load notices and alerts.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInbox();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const counts = useMemo(() => {
        const alerts = items.filter((i) => i.source === "NOTIFICATION").length;
        const announcements = items.filter((i) => i.source === "NOTICE").length;
        const unread = items.filter((i) => i.unread).length;
        const read = items.length - unread;
        return {
            All: items.length,
            Alerts: alerts,
            Announcements: announcements,
            Unread: unread,
            Read: read,
        };
    }, [items]);

    const filteredItems = useMemo(() => {
        return items.filter((item) => {
            if (activeFilter === "Alerts") return item.source === "NOTIFICATION";
            if (activeFilter === "Announcements") return item.source === "NOTICE";
            if (activeFilter === "Unread") return item.unread;
            if (activeFilter === "Read") return !item.unread;
            return true;
        });
    }, [items, activeFilter]);

    const markAsRead = async (item) => {
        setMarkingKey(item.id);
        try {
            if (item.source === "NOTIFICATION") {
                await apiRequest(
                    `/api/members/me/notifications/${item.notification_id}/read`,
                    { method: "POST" }
                );
            } else {
                await apiRequest(`/api/members/me/notices/${item.notice_id}/read`, {
                    method: "POST",
                });
            }
            setItems((prev) =>
                prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
            window.dispatchEvent(new Event("utimo:member-counts-updated"));
        } catch (err) {
            toast.error("Could not update item", err?.message || "Try again.");
        } finally {
            setMarkingKey(null);
        }
    };

    const markAllAsRead = async () => {
        setMarkingAll(true);
        try {
            await apiRequest("/api/members/me/inbox/read-all", {
                method: "POST",
            });
            setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
            setUnreadCount(0);
            toast.success("All caught up", "All alerts and announcements marked as read.");
            window.dispatchEvent(new Event("utimo:member-counts-updated"));
        } catch (err) {
            toast.error("Could not update inbox", err?.message || "Try again.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <MemberLayout title="Notices & Alerts">
            <div className="space-y-5 max-w-4xl">
                {/* Header & Breadcrumb */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            <Link
                                to="/member"
                                className="hover:text-[#1D5BB8] dark:hover:text-blue-400"
                            >
                                Home
                            </Link>{" "}
                            <span className="mx-1">›</span>
                            <span className="font-semibold text-[#0F294A] dark:text-white">
                                Notices &amp; Alerts
                            </span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Personal account transaction alerts alongside official SACCO announcements and policy updates.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#002E6A] dark:text-blue-300 tabular-nums">
                            <Bell className="w-3.5 h-3.5" />
                            {unreadCount} Unread
                        </span>
                        <button
                            type="button"
                            onClick={fetchInbox}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                            Refresh
                        </button>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                disabled={markingAll}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                            >
                                <CheckCheck className="w-3.5 h-3.5" />
                                {markingAll ? "Marking…" : "Mark all read"}
                            </button>
                        )}
                    </div>
                </div>

                {error && (
                    <AlertBanner
                        type="error"
                        title="Could not load notices & alerts"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {/* Grouping & Read Filter Pills */}
                <div className="flex flex-wrap gap-2">
                    {GROUP_FILTERS.map((filter) => {
                        const isActive = activeFilter === filter.id;
                        return (
                            <button
                                key={filter.id}
                                type="button"
                                onClick={() => setActiveFilter(filter.id)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${isActive
                                        ? "bg-[#1D5BB8] text-white"
                                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                                    }`}
                            >
                                {filter.label}
                                <span
                                    className={`tabular-nums text-[10px] px-1.5 py-0.5 rounded-full ${isActive
                                            ? "bg-white/20 text-white"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                                        }`}
                                >
                                    {counts[filter.id] ?? 0}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Cards */}
                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1D5BB8]" />
                        <p className="text-sm">Loading notices and account alerts…</p>
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                        {activeFilter === "Announcements" ? (
                            <Megaphone className="w-7 h-7 mx-auto text-slate-400" />
                        ) : (
                            <Bell className="w-7 h-7 mx-auto text-slate-400" />
                        )}
                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            {items.length === 0
                                ? "No notices or account alerts yet"
                                : "No items match this filter"}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Transaction receipts, loan updates, and official SACCO announcements will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {filteredItems.map((item) => {
                            const { Icon, iconClass, badgeClass } = alertVisual(item);
                            return (
                                <article
                                    key={item.id}
                                    className={`rounded-xl border p-5 transition-colors ${item.unread
                                            ? "border-[#1D5BB8]/50 bg-[#E6F0FA]/30 dark:bg-blue-950/20"
                                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                        }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2 text-xs font-semibold">
                                            {item.unread && (
                                                <span
                                                    className="h-2 w-2 rounded-full bg-[#1D5BB8]"
                                                    aria-hidden="true"
                                                />
                                            )}
                                            <Icon className={`w-4 h-4 ${iconClass}`} />
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] ${badgeClass}`}>
                                                {formatAudience(item)}
                                            </span>
                                            {item.unread && (
                                                <span className="text-[#1D5BB8] dark:text-blue-400">
                                                    Unread
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                            {formatDateTime(item.created_at)}
                                        </span>
                                    </div>

                                    <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                        {item.title}
                                    </h2>
                                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                        {item.body}
                                    </p>

                                    {(item.unread || item.target_path) && (
                                        <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                {item.target_path && (
                                                    <Link
                                                        to={item.target_path}
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                    >
                                                        {linkLabel(item.target_path)}
                                                        <ArrowUpRight className="w-3.5 h-3.5" />
                                                    </Link>
                                                )}
                                            </div>
                                            {item.unread && (
                                                <button
                                                    type="button"
                                                    disabled={markingKey === item.id}
                                                    onClick={() => markAsRead(item)}
                                                    className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline disabled:opacity-60"
                                                >
                                                    {markingKey === item.id
                                                        ? "Saving…"
                                                        : "Mark as read"}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </MemberLayout>
    );
}
