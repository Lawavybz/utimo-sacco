import { Link } from "react-router-dom";
import { CheckCircle2, Gavel, LayoutGrid, Undo2 } from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";

const KPI_CARDS = [
    {
        label: "Applications Awaiting Review",
        value: "4",
        sub: "Appraisals submitted for final decision",
        subClass: "text-slate-500 dark:text-slate-400",
        icon: Gavel,
    },
    {
        label: "Returned for Clarification",
        value: "1",
        sub: "Awaiting officer follow-up",
        subClass: "text-[#1D5BB8] dark:text-blue-400 font-semibold",
        icon: Undo2,
    },
    {
        label: "Decisions Recorded This Period",
        value: "18",
        sub: "December 2026 sitting",
        subClass: "text-[#006D30] dark:text-green-400 font-semibold",
        icon: CheckCircle2,
    },
];

const NEXT_TO_REVIEW = [
    {
        ref: "APP-2026-0852",
        member: "Peter Kamau (UTM-00642)",
        amount: 600000,
        rec: "Recommend Adjust (520k)",
        recStyle: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        risk: "Moderate · 14.8%",
        riskStyle: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        submitted: "23 Dec 2026",
        primary: true,
    },
    {
        ref: "APP-2026-0849",
        member: "Lucy Wambui (UTM-00511)",
        amount: 350000,
        rec: "Recommend Approval",
        recStyle: "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        risk: "Low · 6.2%",
        riskStyle: "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        submitted: "22 Dec 2026",
    },
    {
        ref: "APP-2026-0844",
        member: "David Kariuki (UTM-00789)",
        amount: 280000,
        rec: "Recommend Decline",
        recStyle: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        risk: "Assessment Stale",
        riskStyle: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        submitted: "21 Dec 2026",
    },
];

const RECENT_DECISIONS = [
    {
        ref: "APP-2026-0831",
        member: "Esther Nyambura",
        note: "Approved KSh 300,000 · 24 Dec 2026",
        status: "Approved",
        style: "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
    },
    {
        ref: "APP-2026-0827",
        member: "John Mwangi",
        note: "Adjusted to KSh 400,000 · 23 Dec 2026",
        status: "Adjusted",
        style: "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
    },
    {
        ref: "APP-2026-0819",
        member: "Amos Kipchoge",
        note: "Returned for updated PSV valuation · 22 Dec 2026",
        status: "Returned",
        style: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
    },
];

const NOTIFICATIONS = [
    {
        title: "New case submitted: APP-2026-0852",
        body: "Credit Officer D. Kiprop submitted appraisal · 23 Dec 2026",
    },
    {
        title: "Clarification response received: APP-2026-0819",
        body: "Updated PSV valuation uploaded · 25 Dec 2026",
    },
    {
        title: "Stale assessment notice: APP-2026-0844",
        body: "Model run is 10 days old; consider returning for refresh · 24 Dec 2026",
    },
];

export default function CommitteeDashboardPage() {
    return (
        <CommitteeLayout
            title="Committee Dashboard"
            icon={LayoutGrid}
            breadcrumbs={[{ label: "Committee Dashboard", path: "/committee" }]}
        >
            <div className="space-y-6">
                {/* Greeting */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h2 className="text-2xl font-bold text-[#0F294A] dark:text-white tracking-tight">
                            Good morning, Margaret Muthoni
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Saturday, 26 December 2026 · Credit Committee Sitting Desk (CC-003)
                        </p>
                    </div>
                    <Link
                        to="/committee/queue"
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                    >
                        <Gavel className="h-4 w-4" />
                        Open Decision Queue
                    </Link>
                </div>

                {/* 3 KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {KPI_CARDS.map((card) => {
                        const Icon = card.icon;
                        return (
                            <div
                                key={card.label}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                        {card.label}
                                    </span>
                                    <Icon className="h-4 w-4 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                                </div>
                                <p className="mt-2.5 text-3xl font-bold tabular-nums text-[#0F294A] dark:text-white">
                                    {card.value}
                                </p>
                                <p className={`mt-1 text-xs ${card.subClass}`}>{card.sub}</p>
                            </div>
                        );
                    })}
                </div>

                {/* Next to Review Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Next to Review
                        </h3>
                        <Link
                            to="/committee/queue"
                            className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                        >
                            View all
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Application Ref</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold text-right">Requested</th>
                                    <th className="px-4 py-3 font-semibold">Officer Recommendation</th>
                                    <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                                    <th className="px-4 py-3 font-semibold">Submitted</th>
                                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {NEXT_TO_REVIEW.map((row) => (
                                    <tr key={row.ref} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                        <td className="px-4 py-3 font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 whitespace-nowrap">
                                            <Link to={`/committee/cases/${row.ref}`} className="hover:underline">
                                                {row.ref}
                                            </Link>
                                        </td>
                                        <td className="px-4 py-3 font-medium text-[#0F294A] dark:text-white">
                                            {row.member}
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                            KSh {row.amount.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${row.recStyle}`}
                                            >
                                                {row.rec}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${row.riskStyle}`}
                                            >
                                                {row.risk}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                            {row.submitted}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <Link
                                                to={`/committee/cases/${row.ref}`}
                                                className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${row.primary
                                                        ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                        : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                    }`}
                                            >
                                                Review
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Bottom 2-column grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Recent Decision Activity
                            </h3>
                            <Link
                                to="/committee/history"
                                className="text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                Full history
                            </Link>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {RECENT_DECISIONS.map((d) => (
                                <div key={d.ref} className="py-3 flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                            {d.ref} · {d.member}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {d.note}
                                        </p>
                                    </div>
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${d.style}`}
                                    >
                                        {d.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                Committee Notifications
                            </h3>
                            <span className="rounded-full bg-[#E6F0FA] dark:bg-blue-950/60 px-2.5 py-0.5 text-[10px] font-semibold text-[#002E6A] dark:text-blue-300">
                                3 New
                            </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {NOTIFICATIONS.map((n) => (
                                <div key={n.title} className="py-3">
                                    <p className="text-xs font-bold text-[#0F294A] dark:text-white">
                                        {n.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {n.body}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </CommitteeLayout>
    );
}