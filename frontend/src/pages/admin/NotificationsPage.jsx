import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertTriangle,
    Bell,
    CheckCheck,
    CheckCircle2,
    Gavel,
    Loader2,
    RefreshCw,
    ShieldAlert,
    UserCheck,
} from "lucide-react";
import StaffLayout from "../../components/StaffLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

function formatApiError(err, fallback = "Failed to load notifications.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    const detail = err?.data?.detail ?? err?.detail ?? err?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
        return detail.map((item) => item?.msg || JSON.stringify(item)).join("; ");
    }
    return fallback;
}

function formatRelativeTime(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin} min ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? "" : "s"} ago`;
    const diffDays = Math.floor(diffHr / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getNotificationVisual(item) {
    const type = String(item?.type || "").toUpperCase();
    const category = String(item?.category || "").toUpperCase();
    const code = String(item?.event_code || "").toUpperCase();

    if (type === "CRITICAL" || type === "ERROR" || code.includes("OVERDUE") || code.includes("VARIANCE")) {
        return {
            Icon: AlertTriangle,
            iconWrap: "bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-400",
        };
    }
    if (type === "WARNING" || code.includes("STALE")) {
        return {
            Icon: ShieldAlert,
            iconWrap: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (type === "SUCCESS") {
        return {
            Icon: CheckCircle2,
            iconWrap: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/60 dark:text-emerald-300",
        };
    }
    if (category === "MEMBERS") {
        return {
            Icon: UserCheck,
            iconWrap: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (category === "LOANS") {
        return {
            Icon: Gavel,
            iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
        };
    }
    return {
        Icon: Bell,
        iconWrap: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
    };
}

function getNotificationTargetPath(item) {
    const entityType = String(item?.entity_type || "").toUpperCase();
    const code = String(item?.event_code || "").toUpperCase();
    if (entityType === "SUPPORT_REQUEST" || code.includes("SUPPORT_REQUEST")) {
        return item?.entity_id
            ? `/admin/support?ticket=${item.entity_id}`
            : "/admin/support";
    }
    return item?.target_path || "";
}

function getLinkLabel(item) {
    const path = String(getNotificationTargetPath(item) || "");
    if (path.includes("/admin/support")) return "Open Support Ticket";
    if (path.includes("committee")) return "Open Committee Queue";
    if (path.includes("overdue")) return "View Overdue Loans";
    if (path.includes("members/applications")) return "Review Applications";
    if (path.includes("appraisal")) return "Inspect Appraisal";
    if (path.includes("reconciliation")) return "Open Reconciliation";
    if (path.includes("reversals")) return "Review Reversal";
    if (path.includes("loans")) return "Open Loans";
    if (path.includes("members")) return "Open Members";
    return "View Details";
}

export default function NotificationsPage() {
    const toast = useToast();
    const [items, setItems] = useState([]);
    const [filter, setFilter] = useState("All");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [markingId, setMarkingId] = useState(null);
    const [markingAll, setMarkingAll] = useState(false);
    const [error, setError] = useState("");

    const loadNotifications = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError("");

        try {
            const data = await apiRequest("/api/admin/notifications");
            const list = Array.isArray(data?.items) ? data.items : [];
            setItems(list);
            if (typeof data?.unread_count === "number") {
                window.dispatchEvent(
                    new CustomEvent("utimo:admin-counts-updated", {
                        detail: { unread_notifications: data.unread_count },
                    })
                );
            }
        } catch (err) {
            setError(formatApiError(err));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadNotifications(false);
    }, [loadNotifications]);

    const unreadCount = useMemo(
        () => items.filter((n) => n.unread).length,
        [items]
    );

    const markAsRead = async (id) => {
        setMarkingId(id);
        setError("");
        try {
            const res = await apiRequest(`/api/admin/notifications/${id}/read`, {
                method: "POST",
            });
            setItems((prev) =>
                prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
            );
            if (res?.sidebar_counts) {
                window.dispatchEvent(
                    new CustomEvent("utimo:admin-counts-updated", {
                        detail: res.sidebar_counts,
                    })
                );
            }
        } catch (err) {
            setError(formatApiError(err, "Failed to mark notification as read."));
        } finally {
            setMarkingId(null);
        }
    };

    const markAllRead = async () => {
        if (unreadCount === 0) return;
        setMarkingAll(true);
        setError("");
        try {
            const res = await apiRequest("/api/admin/notifications/read-all", {
                method: "POST",
            });
            setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
            if (res?.sidebar_counts) {
                window.dispatchEvent(
                    new CustomEvent("utimo:admin-counts-updated", {
                        detail: res.sidebar_counts,
                    })
                );
            }
            toast.success("All Caught Up", "All notifications marked as read.");
        } catch (err) {
            setError(formatApiError(err, "Failed to mark all notifications as read."));
        } finally {
            setMarkingAll(false);
        }
    };

    const visible = useMemo(() => {
        return items.filter((n) => {
            if (filter === "Unread") return n.unread;
            if (filter === "All") return true;
            return n.category === filter;
        });
    }, [items, filter]);

    return (
        <StaffLayout
            title="Notifications"
            icon={Bell}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Notifications" },
            ]}
            subtitle={`${unreadCount} unread operational alerts and workflow updates`}
            headerActions={
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => loadNotifications(true)}
                        disabled={loading || refreshing}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <RefreshCw
                            className={`h-4 w-4 text-[#475569] dark:text-[#95ACD4] ${refreshing ? "animate-spin" : ""
                                }`}
                        />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={markAllRead}
                        disabled={unreadCount === 0 || markingAll}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        {markingAll ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8] dark:text-[#60A5FA]" />
                        ) : (
                            <CheckCheck className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                        )}
                        Mark All as Read
                    </button>
                </div>
            }
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Notification update failed"
                        message={error}
                        onClose={() => setError("")}
                    />
                )}

                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                    {["All", "Unread", "Loans", "Members", "System"].map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setFilter(tab)}
                            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === tab
                                    ? "bg-[#1D5BB8] text-white"
                                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#EFF4FF] dark:border-white/15 dark:bg-[#0F294A] dark:text-[#C8D6EE]"
                                }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Notifications List */}
                <section className="divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:divide-[#1E3A5F] dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    {loading ? (
                        <div className="flex items-center justify-center py-16 text-sm text-[#475569] dark:text-[#95ACD4]">
                            <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-[#1D5BB8]" />
                            Loading notifications...
                        </div>
                    ) : visible.length === 0 ? (
                        <p className="px-5 py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]">
                            You&apos;re all caught up — no notifications in this view.
                        </p>
                    ) : (
                        visible.map((item) => {
                            const { Icon, iconWrap } = getNotificationVisual(item);
                            const isMarking = markingId === item.id;
                            return (
                                <div
                                    key={item.id}
                                    className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between sm:p-5 ${item.unread
                                            ? "bg-[#EFF4FF]/60 dark:bg-[#183152]/60"
                                            : "bg-white dark:bg-[#0F294A]"
                                        }`}
                                >
                                    <div className="flex min-w-0 items-start gap-3.5">
                                        <div
                                            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconWrap}`}
                                        >
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                    {item.title}
                                                </p>
                                                {item.unread && (
                                                    <span className="h-2 w-2 rounded-full bg-[#1D5BB8]" />
                                                )}
                                            </div>
                                            <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-[13px] dark:text-[#C8D6EE]">
                                                {item.message}
                                            </p>
                                            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
                                                {item.target_path && (
                                                    <>
                                                        <Link
                                                            to={getNotificationTargetPath(item)}
                                                            className="font-semibold text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                        >
                                                            {getLinkLabel(item)}
                                                        </Link>
                                                        <span className="text-[#94A3B8]">&middot;</span>
                                                    </>
                                                )}
                                                <span className="text-[#64748B] dark:text-[#95ACD4]">
                                                    {formatRelativeTime(item.created_at)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {item.unread && (
                                        <button
                                            type="button"
                                            onClick={() => markAsRead(item.id)}
                                            disabled={isMarking}
                                            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-60 dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                                        >
                                            {isMarking && (
                                                <Loader2 className="h-3 w-3 animate-spin" />
                                            )}
                                            Mark Read
                                        </button>
                                    )}
                                </div>
                            );
                        })
                    )}
                </section>
            </div>
        </StaffLayout>
    );
}