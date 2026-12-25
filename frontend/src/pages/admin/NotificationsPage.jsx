import { useState } from "react";
import { Link } from "react-router-dom";
import {
    AlertTriangle,
    Bell,
    CheckCheck,
    CheckCircle2,
    Gavel,
    ShieldAlert,
    UserCheck,
} from "lucide-react";
import StaffLayout from "../../components/StaffLayout";

const INITIAL_NOTIFICATIONS = [
    {
        id: 1,
        category: "Loans",
        title: "Committee decision required: APP-2026-0887",
        message:
            "Samuel Kiprop submitted an appraisal recommendation for David Ochieng Otieno (adjusted to KSh 750,000).",
        time: "12 min ago",
        unread: true,
        link: "/admin/loans/committee",
        linkLabel: "Open Committee Queue",
        icon: Gavel,
        iconWrap: "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-[#183152] dark:text-[#60A5FA]",
    },
    {
        id: 2,
        category: "Loans",
        title: "9 overdue loan accounts need follow-up",
        message:
            "Total arrears stand at KSh 4,185,600 (4.25% PAR). Three accounts are over 45 days past due.",
        time: "1 hr ago",
        unread: true,
        link: "/admin/loans/overdue",
        linkLabel: "View Overdue Loans",
        icon: AlertTriangle,
        iconWrap: "bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-400",
    },
    {
        id: 3,
        category: "Members",
        title: "5 membership applications awaiting KYC review",
        message:
            "New applicants from Nairobi Teachers, Eldoret Dairy, and Mombasa Coastal are pending approval.",
        time: "2 hrs ago",
        unread: true,
        link: "/admin/members/applications",
        linkLabel: "Review Applications",
        icon: UserCheck,
        iconWrap: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
        id: 4,
        category: "System",
        title: "Stale CRB bureau input flagged on APP-2026-0891",
        message:
            "External CRB record is 42 days old. Refresh before final credit committee approval.",
        time: "3 hrs ago",
        unread: true,
        link: "/admin/loans/appraisal",
        linkLabel: "Inspect Appraisal",
        icon: ShieldAlert,
        iconWrap: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    },
    {
        id: 5,
        category: "System",
        title: "Bank reconciliation variance detected (KCB)",
        message:
            "KCB Loan Disbursement account shows a KSh 15,000 variance against the latest statement.",
        time: "5 hrs ago",
        unread: true,
        link: "/admin/accounting/reconciliation",
        linkLabel: "Open Reconciliation",
        icon: AlertTriangle,
        iconWrap: "bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-400",
    },
    {
        id: 6,
        category: "Loans",
        title: "New reversal request awaiting authorization",
        message:
            "Mercy Akinyi requested a reversal for TXN-90408 (KSh 13,400 — duplicate bank transfer).",
        time: "Yesterday",
        unread: true,
        link: "/admin/transactions/reversals",
        linkLabel: "Review Reversal",
        icon: CheckCircle2,
        iconWrap: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
    },
];

export default function NotificationsPage() {
    const [items, setItems] = useState(INITIAL_NOTIFICATIONS);
    const [filter, setFilter] = useState("All");

    const unreadCount = items.filter((n) => n.unread).length;

    const markAsRead = (id) => {
        setItems((prev) =>
            prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
        );
    };

    const markAllRead = () => {
        setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
    };

    const visible = items.filter((n) => {
        if (filter === "Unread") return n.unread;
        if (filter === "All") return true;
        return n.category === filter;
    });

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
                <button
                    type="button"
                    onClick={markAllRead}
                    disabled={unreadCount === 0}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <CheckCheck className="h-4 w-4 text-[#1D5BB8] dark:text-[#60A5FA]" />
                    Mark All as Read
                </button>
            }
        >
            <div className="space-y-5">
                {/* Category Filter Pills */}
                <div className="flex flex-wrap items-center gap-2">
                    {["All", "Unread", "Loans", "Members", "System"].map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setFilter(tab)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${filter === tab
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
                    {visible.length === 0 ? (
                        <p className="px-5 py-12 text-center text-sm text-[#475569] dark:text-[#95ACD4]">
                            You&apos;re all caught up — no notifications in this view.
                        </p>
                    ) : (
                        visible.map((item) => {
                            const Icon = item.icon;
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
                                            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.iconWrap}`}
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
                                                <Link
                                                    to={item.link}
                                                    className="font-semibold text-[#1D5BB8] hover:underline dark:text-[#60A5FA]"
                                                >
                                                    {item.linkLabel}
                                                </Link>
                                                <span className="text-[#94A3B8]">&middot;</span>
                                                <span className="text-[#64748B] dark:text-[#95ACD4]">
                                                    {item.time}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {item.unread && (
                                        <button
                                            type="button"
                                            onClick={() => markAsRead(item.id)}
                                            className="shrink-0 self-start rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                                        >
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