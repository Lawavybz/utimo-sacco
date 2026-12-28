import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Bell,
    CheckCheck,
    Clock,
    FileText,
    AlertTriangle,
    RefreshCw,
} from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import { apiRequest } from "../../api/client";

function formatEatTimestamp(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const datePart = d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
    const timePart = d.toLocaleTimeString("en-KE", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
    return `${datePart} · ${timePart} EAT`;
}

function getNoticeIcon(notification) {
    const type = String(notification?.notification_type || "").toUpperCase();
    const code = String(notification?.event_code || "").toUpperCase();
    if (type === "WARNING" || type === "ERROR" || code.includes("ESCALAT") || code.includes("RETURN")) {
        return AlertTriangle;
    }
    if (type === "INFO" || code.includes("APPRAISAL") || code.includes("UPDATE") || code.includes("CLARIF")) {
        return FileText;
    }
    return Bell;
}

function emitCountsUpdated() {
    window.dispatchEvent(new Event("utimo:committee-counts-updated"));
}

export default function CommitteeNotificationsPage() {
    const navigate = useNavigate();
    const [notices, setNotices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    const [error, setError] = useState("");

    const loadNotifications = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError("");
        try {
            const data = await apiRequest("/api/committee/notifications");
            setNotices(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            setError(err?.message || "Failed to load notifications.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadNotifications();
    }, [loadNotifications]);

    const unreadCount = notices.filter((n) => n.unread).length;

    const handleMarkRead = async (notice) => {
        if (notice.unread) {
            setNotices((prev) =>
                prev.map((n) =>
                    n.notification_id === notice.notification_id
                        ? { ...n, unread: false, read_at: new Date().toISOString() }
                        : n
                )
            );
            try {
                await apiRequest(
                    `/api/committee/notifications/${notice.notification_id}/read`,
                    { method: "POST" }
                );
                emitCountsUpdated();
            } catch (err) {
                setError(err?.message || "Failed to mark notification as read.");
                loadNotifications({ isRefresh: true });
                return;
            }
        }

        if (notice.target_path && notice.target_path.startsWith("/")) {
            navigate(notice.target_path);
        }
    };

    const handleMarkAllRead = async () => {
        if (unreadCount === 0 || markingAll) return;
        setMarkingAll(true);
        setError("");
        try {
            await apiRequest("/api/committee/notifications/read-all", {
                method: "POST",
            });
            const nowIso = new Date().toISOString();
            setNotices((prev) =>
                prev.map((n) => ({ ...n, unread: false, read_at: n.read_at || nowIso }))
            );
            emitCountsUpdated();
        } catch (err) {
            setError(err?.message || "Failed to mark all notifications as read.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <CommitteeLayout
            title="Notifications"
            subtitle="Escalations, clarification returns, and audit confirmations for your committee queue."
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Notifications" },
            ]}
            headerActions={
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => loadNotifications({ isRefresh: true })}
                        disabled={loading || refreshing}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <RefreshCw
                            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handleMarkAllRead}
                        disabled={loading || unreadCount === 0 || markingAll}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <CheckCheck className="h-4 w-4" />
                        {markingAll ? "Updating..." : "Mark All Read"}
                    </button>
                </div>
            }
        >
            <div>
                {error ? (
                    <div className="mb-4 rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-4 py-3 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                ) : null}

                {loading ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        Loading notifications...
                    </div>
                ) : notices.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        No notifications right now.
                    </div>
                ) : (
                    <div className="space-y-3">
                        {notices.map((notice) => {
                            const Icon = getNoticeIcon(notice);
                            const isRead = !notice.unread;
                            return (
                                <div
                                    key={notice.notification_id}
                                    onClick={() => handleMarkRead(notice)}
                                    className={`cursor-pointer rounded-xl border p-5 transition-colors ${isRead
                                            ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                                            : "border-blue-200 bg-[#E6F0FA]/50 dark:border-blue-900/60 dark:bg-blue-950/30"
                                        }`}
                                >
                                    <div className="flex items-start gap-3">
                                        <div
                                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isRead
                                                    ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                                    : "bg-[#1D5BB8] text-white"
                                                }`}
                                        >
                                            <Icon className="h-4 w-4" />
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                                    {notice.title}
                                                </h3>
                                                {notice.unread && (
                                                    <span className="h-2 w-2 rounded-full bg-[#1D5BB8]" />
                                                )}
                                            </div>
                                            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                                {notice.message}
                                            </p>
                                            <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                                <Clock className="h-3 w-3" />
                                                {formatEatTimestamp(notice.created_at)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </CommitteeLayout>
    );
}