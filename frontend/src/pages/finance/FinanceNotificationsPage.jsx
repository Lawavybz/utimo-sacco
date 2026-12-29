import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Bell,
    CheckCheck,
    AlertTriangle,
    Clock,
    RotateCcw,
    Loader2,
    ArrowRight,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

function formatApiError(err, fallback = "Unable to load notifications.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (Array.isArray(err.detail)) {
        return err.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
    }
    return err.detail || err.message || fallback;
}

function formatTimeEat(isoTimestamp) {
    if (!isoTimestamp) return "—";
    const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(isoTimestamp);
    const parsed = new Date(hasTz ? isoTimestamp : `${isoTimestamp}Z`);
    if (Number.isNaN(parsed.getTime())) return isoTimestamp;

    const datePart = parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
    const timePart = parsed.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
    return `${datePart} · ${timePart} EAT`;
}

function getNotificationIcon(item) {
    const code = String(item.event_code || "").toUpperCase();
    const nType = String(item.notification_type || "").toUpperCase();

    if (code.includes("REVERSAL") || code.includes("ADJUSTMENT")) {
        return RotateCcw;
    }
    if (
        nType === "WARNING" ||
        nType === "ERROR" ||
        nType === "CRITICAL" ||
        code.includes("RECON") ||
        code.includes("UNMATCHED") ||
        code.includes("ALERT")
    ) {
        return AlertTriangle;
    }
    return Bell;
}

export default function FinanceNotificationsPage() {
    const navigate = useNavigate();
    const toast = useToast();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [markingAll, setMarkingAll] = useState(false);
    const [error, setError] = useState("");

    const fetchNotifications = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/finance/notifications");
            setItems(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            setError(formatApiError(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    const unreadCount = items.filter((n) => !n.read).length;

    const handleMarkRead = async (notification) => {
        if (notification.read) return;

        setItems((prev) =>
            prev.map((x) =>
                x.id === notification.id ? { ...x, read: true } : x
            )
        );
        try {
            await apiRequest(`/api/finance/notifications/${notification.id}/read`, {
                method: "POST",
            });
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
        } catch (err) {
            setItems((prev) =>
                prev.map((x) =>
                    x.id === notification.id ? { ...x, read: false } : x
                )
            );
            toast.error(
                "Update failed",
                formatApiError(err, "Could not mark notification as read.")
            );
        }
    };

    const handleMarkAllRead = async () => {
        if (unreadCount === 0 || markingAll) return;

        setMarkingAll(true);
        try {
            await apiRequest("/api/finance/notifications/read-all", {
                method: "POST",
            });
            setItems((prev) => prev.map((n) => ({ ...n, read: true })));
            window.dispatchEvent(new Event("utimo:finance-counts-updated"));
            toast.success(
                "All caught up",
                "All notifications have been marked as read."
            );
        } catch (err) {
            toast.error(
                "Update failed",
                formatApiError(err, "Could not mark all notifications as read.")
            );
        } finally {
            setMarkingAll(false);
        }
    };

    const handleOpenTarget = async (e, notification) => {
        e.stopPropagation();
        if (!notification.read) {
            await handleMarkRead(notification);
        }
        if (notification.target_path) {
            navigate(notification.target_path);
        }
    };

    return (
        <FinanceLayout title="Notifications">
            {error && (
                <div className="mb-4">
                    <AlertBanner
                        type="error"
                        title="Notifications Error"
                        message={error}
                        actionLabel="Retry"
                        onAction={fetchNotifications}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                </div>
            )}

            <div className="mb-4 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    {loading
                        ? "Loading notifications..."
                        : unreadCount > 0
                            ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
                            : "All notifications read"}
                </p>
                <button
                    type="button"
                    onClick={handleMarkAllRead}
                    disabled={loading || unreadCount === 0 || markingAll}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                    {markingAll ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                        <CheckCheck className="h-4 w-4" />
                    )}
                    Mark All Read
                </button>
            </div>

            {loading ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                    <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading notifications...
                    </span>
                </div>
            ) : items.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
                    <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <Bell className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                        No notifications yet
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        You&apos;re all caught up. Alerts for reconciliation
                        exceptions, approvals, and ledger events will appear
                        here.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((n) => {
                        const Icon = getNotificationIcon(n);
                        return (
                            <div
                                key={n.id}
                                onClick={() => handleMarkRead(n)}
                                className={`cursor-pointer rounded-xl border p-5 transition-colors ${n.read
                                        ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                                        : "border-blue-200 bg-[#E6F0FA]/50 dark:border-blue-900/60 dark:bg-blue-950/30"
                                    }`}
                            >
                                <div className="flex items-start gap-3">
                                    <div
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${n.read
                                                ? "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                                : "bg-[#1D5BB8] text-white"
                                            }`}
                                    >
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                {n.title}
                                            </h3>
                                            {!n.read && (
                                                <span className="h-2 w-2 shrink-0 rounded-full bg-[#1D5BB8]" />
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                            {n.body}
                                        </p>
                                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                            <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <Clock className="h-3 w-3" />
                                                {formatTimeEat(n.created_at)}
                                            </p>
                                            {n.target_path && (
                                                <button
                                                    type="button"
                                                    onClick={(e) =>
                                                        handleOpenTarget(e, n)
                                                    }
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5BB8] hover:underline cursor-pointer dark:text-blue-400"
                                                >
                                                    View
                                                    <ArrowRight className="h-3 w-3" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </FinanceLayout>
    );
}