import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    Bell,
    CheckCheck,
    Loader2,
    Megaphone,
    RefreshCw,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

const FILTERS = ["All", "Unread", "Read"];

function formatDate(dateValue) {
    if (!dateValue) return "—";
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return String(dateValue);
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatAudience(audience) {
    if (audience === "ALL_MEMBERS") return "All Members";
    if (audience === "MEMBERS") return "Members";
    if (audience === "ROLE") return "Member Bulletin";
    return "SACCO Notice";
}

export default function MemberNoticesPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notices, setNotices] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [activeFilter, setActiveFilter] = useState("All");
    const [markingId, setMarkingId] = useState(null);
    const [markingAll, setMarkingAll] = useState(false);

    const fetchNotices = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/members/me/notices");
            const items = Array.isArray(data?.items) ? data.items : [];
            setNotices(items);
            setUnreadCount(
                typeof data?.unread_count === "number"
                    ? data.unread_count
                    : items.filter((n) => n.unread).length
            );
        } catch (err) {
            const msg = err?.message || "Failed to load notices.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNotices();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const filteredNotices = notices.filter((notice) => {
        if (activeFilter === "Unread") return notice.unread;
        if (activeFilter === "Read") return !notice.unread;
        return true;
    });

    const markAsRead = async (noticeId) => {
        setMarkingId(noticeId);
        try {
            await apiRequest(`/api/members/me/notices/${noticeId}/read`, {
                method: "POST",
            });
            setNotices((prev) =>
                prev.map((n) =>
                    n.notice_id === noticeId ? { ...n, unread: false } : n
                )
            );
            setUnreadCount((prev) => Math.max(0, prev - 1));
            window.dispatchEvent(new Event("utimo:member-counts-updated"));
        } catch (err) {
            toast.error("Could not update notice", err?.message || "Try again.");
        } finally {
            setMarkingId(null);
        }
    };

    const markAllAsRead = async () => {
        setMarkingAll(true);
        try {
            await apiRequest("/api/members/me/notices/read-all", {
                method: "POST",
            });
            setNotices((prev) => prev.map((n) => ({ ...n, unread: false })));
            setUnreadCount(0);
            toast.success("All caught up", "All notices marked as read.");
            window.dispatchEvent(new Event("utimo:member-counts-updated"));
        } catch (err) {
            toast.error("Could not update notices", err?.message || "Try again.");
        } finally {
            setMarkingAll(false);
        }
    };

    return (
        <MemberLayout title="Notices">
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
                                Notices
                            </span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Official SACCO announcements, meeting notices, and policy updates.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#002E6A] dark:text-blue-300 tabular-nums">
                            <Bell className="w-3.5 h-3.5" />
                            {unreadCount} Unread
                        </span>
                        <button
                            type="button"
                            onClick={fetchNotices}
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
                        title="Could not load notices"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                )}

                {/* Filter Pills */}
                <div className="flex flex-wrap gap-2">
                    {FILTERS.map((filter) => {
                        const isActive = activeFilter === filter;
                        return (
                            <button
                                key={filter}
                                type="button"
                                onClick={() => setActiveFilter(filter)}
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${isActive
                                        ? "bg-[#1D5BB8] text-white"
                                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600"
                                    }`}
                            >
                                {filter}
                            </button>
                        );
                    })}
                </div>

                {/* Notice Cards */}
                {loading ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1D5BB8]" />
                        <p className="text-sm">Loading notices…</p>
                    </div>
                ) : filteredNotices.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                        <Megaphone className="w-7 h-7 mx-auto text-slate-400" />
                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                            {notices.length === 0
                                ? "No published notices right now"
                                : "No notices match this filter"}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Official SACCO announcements posted for members will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {filteredNotices.map((notice) => (
                            <article
                                key={notice.notice_id}
                                className={`rounded-xl border p-5 transition-colors ${notice.unread
                                        ? "border-[#1D5BB8]/50 bg-[#E6F0FA]/30 dark:bg-blue-950/20"
                                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                    }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2 text-xs font-semibold">
                                        {notice.unread && (
                                            <span
                                                className="h-2 w-2 rounded-full bg-[#1D5BB8]"
                                                aria-hidden="true"
                                            />
                                        )}
                                        <Megaphone
                                            className={`w-4 h-4 ${notice.unread
                                                    ? "text-[#1D5BB8] dark:text-blue-400"
                                                    : "text-[#006D30] dark:text-green-400"
                                                }`}
                                        />
                                        <span
                                            className={
                                                notice.unread
                                                    ? "text-[#1D5BB8] dark:text-blue-400"
                                                    : "text-slate-500 dark:text-slate-400"
                                            }
                                        >
                                            {notice.unread
                                                ? `Unread · ${formatAudience(notice.audience)}`
                                                : formatAudience(notice.audience)}
                                        </span>
                                    </div>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        {formatDate(notice.publish_at || notice.created_at)}
                                    </span>
                                </div>

                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    {notice.title}
                                </h2>
                                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                    {notice.body}
                                </p>

                                {notice.unread && (
                                    <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex justify-end">
                                        <button
                                            type="button"
                                            disabled={markingId === notice.notice_id}
                                            onClick={() => markAsRead(notice.notice_id)}
                                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline disabled:opacity-60"
                                        >
                                            {markingId === notice.notice_id
                                                ? "Saving…"
                                                : "Mark as read"}
                                        </button>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </MemberLayout>
    );
}