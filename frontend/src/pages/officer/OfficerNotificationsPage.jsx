import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatNotifTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
}

export default function OfficerNotificationsPage() {
    const toast = useToast();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [markingAll, setMarkingAll] = useState(false);

    const fetchNotifications = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/notifications");
            const raw = Array.isArray(data?.items)
                ? data.items
                : Array.isArray(data)
                    ? data
                    : [];
            setItems(
                raw.map((n) => {
                    const ref = n.application_number || n.related_ref;
                    const defaultTo = ref ? `/officer/applications/${ref}` : "/officer/queue";
                    return {
                        id: n.notification_id ?? n.id,
                        title: n.title || n.subject || "Notification",
                        body: n.body || n.message || "",
                        time: formatNotifTime(n.created_at || n.time),
                        to: n.target_path || n.link_path || n.to || defaultTo,
                        unread: n.is_read != null ? !n.is_read : Boolean(n.unread),
                    };
                })
            );
        } catch (err) {
            const msg = err?.message || "Failed to load notifications.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    const unreadCount = items.filter((i) => i.unread).length;

    const markOneRead = async (notificationId) => {
        if (!notificationId) return;
        const target = items.find((i) => i.id === notificationId);
        if (!target || !target.unread) return;
        try {
            await apiRequest(`/api/officer/notifications/${notificationId}/read`, {
                method: "POST",
            });
            setItems((prev) =>
                prev.map((i) => (i.id === notificationId ? { ...i, unread: false } : i))
            );
            window.dispatchEvent(new Event("utimo:officer-counts-updated"));
        } catch (err) {
            toast.error("Update failed", err?.message || "Could not mark notification as read.");
        }
    };

    const markAllRead = async () => {
        setMarkingAll(true);
        try {
            await apiRequest("/api/officer/notifications/read-all", {
                method: "POST",
            });
            setItems((prev) => prev.map((i) => ({ ...i, unread: false })));
            window.dispatchEvent(new Event("utimo:officer-counts-updated"));
            toast.success("All caught up", "All notifications marked as read.");
        } catch (err) {
            toast.error("Update failed", err?.message || "Could not mark all notifications read.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <OfficerLayout
            title="Notifications"
            icon={Bell}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Notifications", path: "/officer/notifications" },
            ]}
            headerActions={
                unreadCount > 0 && (
                    <button
                        type="button"
                        disabled={markingAll}
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white disabled:opacity-60"
                    >
                        <CheckCheck className="h-3.5 w-3.5" />
                        {markingAll ? "Marking..." : `Mark all read (${unreadCount})`}
                    </button>
                )
            }
        >
            <div className="space-y-3 max-w-3xl">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load notifications"
                        message={error}
                        onRetry={fetchNotifications}
                    />
                )}

                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        Loading notifications...
                    </div>
                ) : items.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No notifications right now.
                    </div>
                ) : (
                    items.map((n) => (
                        <div
                            key={n.id}
                            className={`rounded-xl border p-4 transition-colors ${n.unread
                                    ? "border-[#1D5BB8]/40 bg-[#E6F0FA]/30 dark:bg-blue-950/20"
                                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                }`}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                    {n.title}
                                </p>
                                <span className="text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                    {n.time}
                                </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                {n.body}
                            </p>
                            <div className="mt-2 flex items-center gap-4">
                                <Link
                                    to={n.to}
                                    onClick={() => markOneRead(n.id)}
                                    className="inline-block text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                >
                                    Open Application →
                                </Link>
                                {n.unread && (
                                    <button
                                        type="button"
                                        onClick={() => markOneRead(n.id)}
                                        className="text-xs font-medium text-slate-500 hover:text-[#0F294A] dark:text-slate-400 dark:hover:text-white"
                                    >
                                        Mark read
                                    </button>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </OfficerLayout>
    );
}