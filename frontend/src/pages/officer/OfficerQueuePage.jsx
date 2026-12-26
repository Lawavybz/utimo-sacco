import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, RotateCcw, Search } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";

const ASSIGNED_APPLICATIONS = [
    {
        ref: "APP-2026-0891",
        member: "Grace Wanjiku",
        memberId: "UTM-01042",
        product: "Development Loan",
        amount: 450000,
        submitted: "23 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "Under Review",
        riskStatus: "Assessment Complete",
        updated: "26 Dec, 08:14",
        action: "Open",
        to: "/officer/applications/APP-2026-0891",
        primaryAction: true,
    },
    {
        ref: "APP-2026-0840",
        member: "Grace Wanjiku",
        memberId: "UTM-01042",
        product: "Vehicle Repair",
        amount: 80000,
        submitted: "12 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "More Info Needed",
        riskStatus: "Assessment Complete",
        updated: "25 Dec, 16:40",
        action: "Open",
        to: "/officer/applications/APP-2026-0840",
    },
    {
        ref: "APP-2026-0885",
        member: "Samuel Njoroge",
        memberId: "UTM-00819",
        product: "Development Loan",
        amount: 320000,
        submitted: "20 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "Appraisal Draft",
        riskStatus: "Assessment Complete",
        updated: "25 Dec, 14:10",
        action: "Resume",
        to: "/officer/applications/APP-2026-0885/appraisal",
    },
    {
        ref: "APP-2026-0874",
        member: "Beatrice Muthoni",
        memberId: "UTM-01105",
        product: "PSV Insurance",
        amount: 180000,
        submitted: "17 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "Submitted",
        riskStatus: "Stale",
        updated: "24 Dec, 11:05",
        action: "Refresh",
        to: "/officer/applications/APP-2026-0874/risk",
    },
    {
        ref: "APP-2026-0869",
        member: "Josephat Ochieng",
        memberId: "UTM-00974",
        product: "Vehicle Repair",
        amount: 140000,
        submitted: "16 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "Under Review",
        riskStatus: "Failed",
        updated: "24 Dec, 09:30",
        action: "Retry",
        to: "/officer/applications/APP-2026-0869/risk",
    },
    {
        ref: "APP-2026-0852",
        member: "Peter Kamau",
        memberId: "UTM-00642",
        product: "Development Loan",
        amount: 600000,
        submitted: "14 Dec 2026",
        officer: "D. Kiprop",
        appStatus: "Awaiting Committee",
        riskStatus: "Assessment Complete",
        updated: "23 Dec, 17:20",
        action: "View",
        to: "/officer/applications/APP-2026-0852/history",
    },
];

const UNASSIGNED_APPLICATIONS = [
    {
        ref: "APP-2026-0901",
        member: "David Ochieng",
        memberId: "UTM-01089",
        product: "Development Loan",
        amount: 250000,
        submitted: "26 Dec 2026",
        officer: "Unassigned",
        appStatus: "Submitted",
        riskStatus: "Not Run",
        updated: "26 Dec, 07:45",
        action: "Open",
        to: "/officer/applications/APP-2026-0901",
        primaryAction: true,
    },
    {
        ref: "APP-2026-0898",
        member: "Amina Hassan",
        memberId: "UTM-01154",
        product: "Vehicle Repair",
        amount: 95000,
        submitted: "25 Dec 2026",
        officer: "Unassigned",
        appStatus: "Submitted",
        riskStatus: "Not Run",
        updated: "25 Dec, 18:10",
        action: "Open",
        to: "/officer/applications/APP-2026-0898",
    },
    {
        ref: "APP-2026-0895",
        member: "Lucy Wambui",
        memberId: "UTM-01201",
        product: "PSV Insurance",
        amount: 120000,
        submitted: "25 Dec 2026",
        officer: "Unassigned",
        appStatus: "Submitted",
        riskStatus: "Not Run",
        updated: "25 Dec, 12:30",
        action: "Open",
        to: "/officer/applications/APP-2026-0895",
    },
];

function appStatusStyle(status) {
    switch (status) {
        case "Under Review":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "More Info Needed":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Appraisal Draft":
            return "bg-[#E6F0FA] text-[#002E6A] dark:bg-blue-950/60 dark:text-blue-300";
        case "Awaiting Committee":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

function riskStatusStyle(status) {
    switch (status) {
        case "Assessment Complete":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Stale":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Failed":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

export default function OfficerQueuePage({ mode = "assigned" }) {
    const sourceRows =
        mode === "unassigned" ? UNASSIGNED_APPLICATIONS : ASSIGNED_APPLICATIONS;

    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [productFilter, setProductFilter] = useState("All");
    const [riskFilter, setRiskFilter] = useState("All");
    const [amountFilter, setAmountFilter] = useState("All");

    const filteredRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return sourceRows.filter((row) => {
            if (
                q &&
                !row.ref.toLowerCase().includes(q) &&
                !row.member.toLowerCase().includes(q) &&
                !row.memberId.toLowerCase().includes(q)
            ) {
                return false;
            }
            if (statusFilter !== "All" && row.appStatus !== statusFilter) return false;
            if (productFilter !== "All" && row.product !== productFilter) return false;
            if (riskFilter !== "All" && row.riskStatus !== riskFilter) return false;
            if (amountFilter === "under200" && row.amount >= 200000) return false;
            if (amountFilter === "200to500" && (row.amount < 200000 || row.amount > 500000))
                return false;
            if (amountFilter === "over500" && row.amount <= 500000) return false;
            return true;
        });
    }, [sourceRows, query, statusFilter, productFilter, riskFilter, amountFilter]);

    const hasFilters =
        query !== "" ||
        statusFilter !== "All" ||
        productFilter !== "All" ||
        riskFilter !== "All" ||
        amountFilter !== "All";

    const resetFilters = () => {
        setQuery("");
        setStatusFilter("All");
        setProductFilter("All");
        setRiskFilter("All");
        setAmountFilter("All");
    };

    return (
        <OfficerLayout
            title={mode === "unassigned" ? "Unassigned Queue" : "Appraisal Queue"}
            icon={ClipboardList}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                {
                    label: mode === "unassigned" ? "Unassigned" : "Assigned to Me",
                    path: mode === "unassigned" ? "/officer/queue/unassigned" : "/officer/queue",
                },
            ]}
            onSearch={setQuery}
        >
            <div className="space-y-5">
                {/* Search & Filter Card */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="relative md:col-span-5">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search application ref, member number, or name..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                            />
                        </div>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Submitted">Submitted</option>
                            <option value="Under Review">Under Review</option>
                            <option value="More Info Needed">More Info Needed</option>
                            <option value="Appraisal Draft">Appraisal Draft</option>
                            <option value="Awaiting Committee">Awaiting Committee</option>
                        </select>

                        <select
                            value={productFilter}
                            onChange={(e) => setProductFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Loan Products</option>
                            <option value="Development Loan">Development Loan</option>
                            <option value="Vehicle Repair">Vehicle Repair</option>
                            <option value="PSV Insurance">PSV Insurance</option>
                        </select>

                        <select
                            value={riskFilter}
                            onChange={(e) => setRiskFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Assessment: All</option>
                            <option value="Assessment Complete">Complete</option>
                            <option value="Stale">Stale</option>
                            <option value="Failed">Failed</option>
                            <option value="Not Run">Not Run</option>
                        </select>

                        <select
                            value={amountFilter}
                            onChange={(e) => setAmountFilter(e.target.value)}
                            className="md:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Any</option>
                            <option value="under200">&lt;200k</option>
                            <option value="200to500">200–500k</option>
                            <option value="over500">&gt;500k</option>
                        </select>
                    </div>

                    {hasFilters && (
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <span className="text-slate-500 dark:text-slate-400">
                                Showing <strong className="text-[#0F294A] dark:text-white">{filteredRows.length}</strong>{" "}
                                of {sourceRows.length} applications
                            </span>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-1 font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset Filters
                            </button>
                        </div>
                    )}
                </section>

                {/* Queue Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            {mode === "unassigned" ? "Unassigned Applications" : "Assigned Applications"} (
                            {filteredRows.length})
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            Select a row to open appraisal workspace
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[920px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">App Ref</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Product</th>
                                    <th className="px-4 py-3 font-semibold text-right">Amount</th>
                                    <th className="px-4 py-3 font-semibold">Submitted</th>
                                    <th className="px-4 py-3 font-semibold">Officer</th>
                                    <th className="px-4 py-3 font-semibold">App Status</th>
                                    <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                                    <th className="px-4 py-3 font-semibold">Updated</th>
                                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filteredRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            No applications match your filters.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRows.map((row) => (
                                        <tr
                                            key={row.ref}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                        >
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <Link
                                                    to={row.to}
                                                    className="font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                >
                                                    {row.ref}
                                                </Link>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {row.member}
                                                </p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                                    {row.memberId}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                {row.product}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white whitespace-nowrap">
                                                KSh {row.amount.toLocaleString()}
                                            </td>
                                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                {row.submitted}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                                {row.officer}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${appStatusStyle(
                                                        row.appStatus
                                                    )}`}
                                                >
                                                    {row.appStatus}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${riskStatusStyle(
                                                        row.riskStatus
                                                    )}`}
                                                >
                                                    {row.riskStatus}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                                                {row.updated}
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                <Link
                                                    to={row.to}
                                                    className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${row.primaryAction
                                                            ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                            : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                        }`}
                                                >
                                                    {row.action}
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </OfficerLayout>
    );
}