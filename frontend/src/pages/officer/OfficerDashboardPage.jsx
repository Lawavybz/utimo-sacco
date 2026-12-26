import { Link } from "react-router-dom";
import {
    Briefcase,
    ClipboardList,
    FileEdit,
    Hourglass,
    LayoutGrid,
    MailOpen,
    Send,
} from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const KPI_CARDS = [
    {
        label: "Applications Assigned",
        value: "12",
        sub: "Active in your queue",
        subClass: "text-slate-500 dark:text-slate-400",
        icon: Briefcase,
    },
    {
        label: "Awaiting Review",
        value: "5",
        sub: "Ready for appraisal",
        subClass: "text-[#1D5BB8] dark:text-blue-400 font-semibold",
        icon: ClipboardList,
    },
    {
        label: "Waiting for Member Info",
        value: "3",
        sub: "1 new response received",
        subClass: "text-[#9B4500] dark:text-amber-400 font-semibold",
        icon: Hourglass,
    },
    {
        label: "Appraisal Drafts",
        value: "2",
        sub: "In-progress write-ups",
        subClass: "text-slate-500 dark:text-slate-400",
        icon: FileEdit,
    },
    {
        label: "Awaiting Committee",
        value: "2",
        sub: "Submitted for decision",
        subClass: "text-[#006D30] dark:text-green-400 font-semibold",
        icon: Send,
    },
];

const NEEDS_ATTENTION = [
    {
        ref: "APP-2026-0840",
        badge: "Member Responded",
        badgeStyle: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        description: "Grace Wanjiku (UTM-01042) uploaded renewed PSV Insurance Certificate.",
        actionLabel: "Review",
        to: "/officer/applications/APP-2026-0840",
    },
    {
        ref: "APP-2026-0874",
        badge: "Stale Assessment",
        badgeStyle: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        description: "Risk assessment is 9 days old; new savings deposit posted since last run.",
        actionLabel: "Refresh",
        to: "/officer/applications/APP-2026-0874/risk",
    },
    {
        ref: "APP-2026-0869",
        badge: "Assessment Failed",
        badgeStyle: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        description: "Model scoring timed out on 24 Dec. Retry or proceed with manual appraisal.",
        actionLabel: "Inspect",
        to: "/officer/applications/APP-2026-0869/risk",
    },
    {
        ref: "APP-2026-0891",
        badge: "SLA Due 18h",
        badgeStyle: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        description: "Development Loan (KSh 450,000) appraisal target deadline tomorrow.",
        actionLabel: "Appraise",
        to: "/officer/applications/APP-2026-0891",
    },
];

const RECENT_ACTIVITY = [
    {
        ref: "APP-2026-0891",
        member: "Grace Wanjiku",
        memberId: "UTM-01042",
        amount: 450000,
        status: "Under Review",
        statusStyle: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        updated: "26 Dec, 08:14",
        action: "Complete Appraisal",
        to: "/officer/applications/APP-2026-0891",
    },
    {
        ref: "APP-2026-0840",
        member: "Grace Wanjiku",
        memberId: "UTM-01042",
        amount: 80000,
        status: "More Info Needed",
        statusStyle: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        updated: "25 Dec, 16:40",
        action: "Verify Document",
        to: "/officer/applications/APP-2026-0840",
    },
    {
        ref: "APP-2026-0885",
        member: "Samuel Njoroge",
        memberId: "UTM-00819",
        amount: 320000,
        status: "Appraisal Draft",
        statusStyle: "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300",
        updated: "25 Dec, 14:10",
        action: "Resume Draft",
        to: "/officer/applications/APP-2026-0885/appraisal",
    },
    {
        ref: "APP-2026-0874",
        member: "Beatrice Muthoni",
        memberId: "UTM-01105",
        amount: 180000,
        status: "Submitted",
        statusStyle: "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300",
        updated: "24 Dec, 11:05",
        action: "Refresh Risk Run",
        to: "/officer/applications/APP-2026-0874/risk",
    },
    {
        ref: "APP-2026-0852",
        member: "Peter Kamau",
        memberId: "UTM-00642",
        amount: 600000,
        status: "Awaiting Committee",
        statusStyle: "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        updated: "23 Dec, 17:20",
        action: "View History",
        to: "/officer/applications/APP-2026-0852/history",
    },
];

export default function OfficerDashboardPage() {
    return (
        <OfficerLayout
            title="Credit Dashboard"
            icon={LayoutGrid}
            breadcrumbs={[{ label: "Credit Dashboard", path: "/officer" }]}
        >
            <div className="space-y-6">
                {/* Greeting Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white tracking-tight">
                            Good morning, Daniel Kiprop
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Saturday, 26 December 2026 · Assigned Desk: Route 105 & Kikuyu Branch (CR-014)
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                        <Link
                            to="/officer/queue"
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                        >
                            <ClipboardList className="h-4 w-4" />
                            Open Appraisal Queue
                        </Link>
                        <Link
                            to="/officer/applications/APP-2026-0840"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#0F294A] dark:text-white transition-colors"
                        >
                            <MailOpen className="h-4 w-4 text-[#1D5BB8] dark:text-blue-400" />
                            Review Member Response
                        </Link>
                    </div>
                </div>

                {/* 5 KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {KPI_CARDS.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div
                                key={card.label}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-col justify-between"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
                                        {card.label}
                                    </span>
                                    <Icon className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                </div>
                                <p className="mt-3 text-2xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {card.value}
                                </p>
                                <p className={`mt-1 text-[11px] ${card.subClass}`}>{card.sub}</p>
                            </div>
                        );
                    })}
                </div>

                {/* Needs Attention + Recent Activity */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Needs Attention */}
                    <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Needs Attention
                            </h3>
                            <span className="rounded-full bg-[#FEF3C7] dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-[#9B4500] dark:text-amber-300">
                                4 Items
                            </span>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {NEEDS_ATTENTION.map((item) => (
                                <div key={item.ref} className="py-3 first:pt-1 last:pb-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-xs font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {item.ref}
                                            </span>
                                            <span
                                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${item.badgeStyle}`}
                                            >
                                                {item.badge}
                                            </span>
                                        </div>
                                        <Link
                                            to={item.to}
                                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline shrink-0"
                                        >
                                            {item.actionLabel}
                                        </Link>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                        {item.description}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Recent Application Activity */}
                    <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Recent Application Activity
                            </h3>
                            <Link
                                to="/officer/queue"
                                className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                View full queue
                            </Link>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-xs">
                                <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Reference</th>
                                        <th className="px-4 py-3 font-semibold">Member</th>
                                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                        <th className="px-4 py-3 font-semibold">Updated</th>
                                        <th className="px-4 py-3 font-semibold">Next Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {RECENT_ACTIVITY.map((row) => (
                                        <tr
                                            key={row.ref}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                        >
                                            <td className="px-4 py-3 font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                {row.ref}
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {row.member}
                                                </p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                    {row.memberId}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                KSh {row.amount.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${row.statusStyle}`}
                                                >
                                                    {row.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                                                {row.updated}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <Link
                                                    to={row.to}
                                                    className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                >
                                                    {row.action}
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </OfficerLayout>
    );
}