import { useState } from "react";
import { Link } from "react-router-dom";
import {
    Bell,
    Calendar,
    CheckCheck,
    Info,
    Megaphone,
    ShieldAlert,
} from "lucide-react";
import MemberLayout from "../../components/MemberLayout";

const INITIAL_NOTICES = [
    {
        id: "NTC-2026-041",
        category: "Meeting Notice",
        date: "24 Dec 2026",
        title: "Annual General Meeting (AGM) — 18 Jan 2027",
        body: "All active members are invited to the 2027 AGM at Kikuyu Social Hall starting 9:00 AM. Agenda includes 2026 dividend declaration and Route 105 fleet expansion.",
        unread: true,
        icon: "calendar",
    },
    {
        id: "NTC-2026-039",
        category: "Matatu Update",
        date: "21 Dec 2026",
        title: "NTSA & PSV Sticker Renewal Reminder",
        body: "Operators on Route 105 with stickers expiring in Q1 2027 should submit renewed PSV insurance copies at the Kikuyu SACCO desk before 10 Jan 2027.",
        unread: true,
        icon: "alert",
    },
    {
        id: "NTC-2026-034",
        category: "Policy Update",
        date: "15 Dec 2026",
        title: "2027 Share Capital & Loan Multiplier Update",
        body: "Members with at least KSh 100,000 in Share Capital remain eligible for up to 3× savings on Development Loans.",
        unread: false,
        icon: "info",
    },
    {
        id: "NTC-2026-030",
        category: "Announcement",
        date: "10 Dec 2026",
        title: "Festive Season Office Hours",
        body: "The Kikuyu Town and River Road member desks will operate 8:30 AM – 1:00 PM on 24 Dec and 31 Dec, and remain closed on public holidays. Normal hours resume on 04 Jan 2027.",
        unread: false,
        icon: "megaphone",
    },
];

const FILTERS = ["All", "Unread", "Meeting Notice", "Matatu Update", "Policy Update", "Announcement"];

function NoticeIcon({ type }) {
    if (type === "calendar") {
        return <Calendar className="w-4 h-4 text-[#1D5BB8] dark:text-blue-400" />;
    }
    if (type === "alert") {
        return <ShieldAlert className="w-4 h-4 text-[#9B4500] dark:text-amber-400" />;
    }
    if (type === "info") {
        return <Info className="w-4 h-4 text-[#006399] dark:text-sky-400" />;
    }
    return <Megaphone className="w-4 h-4 text-[#006D30] dark:text-green-400" />;
}

export default function MemberNoticesPage() {
    const [notices, setNotices] = useState(INITIAL_NOTICES);
    const [activeFilter, setActiveFilter] = useState("All");

    const unreadCount = notices.filter((n) => n.unread).length;

    const filteredNotices = notices.filter((notice) => {
        if (activeFilter === "All") return true;
        if (activeFilter === "Unread") return notice.unread;
        return notice.category === activeFilter;
    });

    const markAsRead = (id) => {
        setNotices((prev) =>
            prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
        );
    };

    const markAllAsRead = () => {
        setNotices((prev) => prev.map((n) => ({ ...n, unread: false })));
    };

    return (
        <MemberLayout title="Notices">
            <div className="space-y-5 max-w-4xl">
                {/* Header & Breadcrumb */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            <Link to="/member" className="hover:text-[#1D5BB8] dark:hover:text-blue-400">
                                Home
                            </Link>{" "}
                            <span className="mx-1">›</span>
                            <span className="font-semibold text-[#0F294A] dark:text-white">Notices</span>
                        </p>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            Announcements, meeting notices, policy updates, and route bulletins.
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-3 py-1 text-xs font-semibold text-[#002E6A] dark:text-blue-300">
                            <Bell className="w-3.5 h-3.5" />
                            {unreadCount} Unread
                        </span>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                            >
                                <CheckCheck className="w-3.5 h-3.5" />
                                Mark all read
                            </button>
                        )}
                    </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap gap-2">
                    {FILTERS.map((filter) => {
                        const isActive = activeFilter === filter;
                        return (
                            <button
                                key={filter}
                                type="button"
                                onClick={() => setActiveFilter(filter)}
                                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${isActive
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
                <div className="space-y-3">
                    {filteredNotices.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                            No notices match this filter.
                        </div>
                    ) : (
                        filteredNotices.map((notice) => (
                            <article
                                key={notice.id}
                                className={`rounded-xl border p-5 transition-colors ${notice.unread
                                        ? "border-[#1D5BB8]/50 bg-[#E6F0FA]/30 dark:bg-blue-950/20"
                                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                                    }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2 text-xs font-semibold">
                                        {notice.unread && (
                                            <span className="h-2 w-2 rounded-full bg-[#1D5BB8]" aria-hidden="true" />
                                        )}
                                        <NoticeIcon type={notice.icon} />
                                        <span
                                            className={
                                                notice.unread
                                                    ? "text-[#1D5BB8] dark:text-blue-400"
                                                    : "text-slate-500 dark:text-slate-400"
                                            }
                                        >
                                            {notice.unread ? `Unread · ${notice.category}` : notice.category}
                                        </span>
                                    </div>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        {notice.date}
                                    </span>
                                </div>

                                <h2 className="text-base font-bold text-[#0F294A] dark:text-white">
                                    {notice.title}
                                </h2>
                                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {notice.body}
                                </p>

                                {notice.unread && (
                                    <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => markAsRead(notice.id)}
                                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                        >
                                            Mark as read
                                        </button>
                                    </div>
                                )}
                            </article>
                        ))
                    )}
                </div>
            </div>
        </MemberLayout>
    );
}