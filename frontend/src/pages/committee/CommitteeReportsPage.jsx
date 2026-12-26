import { BarChart3, CheckCircle2, SlidersHorizontal, XCircle, Printer } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeLayout from "../../components/CommitteeLayout";

const SUMMARY_STATS = [
    { label: "Total Reviewed (Dec 2026)", value: "18", icon: BarChart3, tone: "text-[#1D5BB8] bg-[#E6F0FA] dark:bg-blue-900/40 dark:text-blue-300" },
    { label: "Approved as Requested", value: "10", icon: CheckCircle2, tone: "text-[#006D30] bg-[#DCFCE7] dark:bg-emerald-900/40 dark:text-emerald-300" },
    { label: "Adjusted Loan Terms", value: "5", icon: SlidersHorizontal, tone: "text-[#9B4500] bg-[#FEF3C7] dark:bg-amber-900/40 dark:text-amber-300" },
    { label: "Declined", value: "3", icon: XCircle, tone: "text-[#BF0715] bg-[#FEE2E2] dark:bg-red-900/40 dark:text-red-300" },
];

const RECENT_PACKS = [
    { title: "December 2026 Credit Committee Sitting Summary", date: "26 Dec 2026", cases: "18 cases", volume: "KSh 6,420,000" },
    { title: "November 2026 Credit Committee Sitting Summary", date: "30 Nov 2026", cases: "22 cases", volume: "KSh 7,850,000" },
    { title: "Q3 2026 Approval & Default Risk Alignment Pack", date: "05 Oct 2026", cases: "61 cases", volume: "KSh 21,340,000" },
];

export default function CommitteeReportsPage() {
    return (
        <CommitteeLayout title="Reports">
            <div>
                <PageHeader
                    title="Committee Reports"
                    subtitle="Read-only summaries of monthly loan approvals, adjustments, and declines."
                    actions={
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                        >
                            <Printer className="h-4 w-4" />
                            Print Summary
                        </button>
                    }
                />

                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {SUMMARY_STATS.map((stat) => {
                        const Icon = stat.icon;
                        return (
                            <div
                                key={stat.label}
                                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        {stat.label}
                                    </span>
                                    <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${stat.tone}`}>
                                        <Icon className="h-4 w-4" />
                                    </span>
                                </div>
                                <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                    {stat.value}
                                </p>
                            </div>
                        );
                    })}
                </div>

                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            Archived Sitting Packs
                        </h2>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {RECENT_PACKS.map((pack) => (
                            <div
                                key={pack.title}
                                className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div>
                                    <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                        {pack.title}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Generated {pack.date} · {pack.cases}
                                    </p>
                                </div>
                                <span className="text-sm font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                    {pack.volume}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </CommitteeLayout>
    );
}