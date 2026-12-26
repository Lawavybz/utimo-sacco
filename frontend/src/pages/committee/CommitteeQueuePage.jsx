import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Gavel, RotateCcw, Search } from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";

const CASES = [
    {
        ref: "APP-2026-0852",
        member: "Peter Kamau",
        memberId: "UTM-00642",
        product: "Development Loan",
        amount: 600000,
        term: "36 Months",
        rec: "Adjust (520k)",
        risk: "Moderate · 14.8%",
        submitted: "23 Dec 2026",
        waiting: "3 days",
        status: "Awaiting Review",
        action: "Review",
        primary: true,
        bucket: "ready",
    },
    {
        ref: "APP-2026-0849",
        member: "Lucy Wambui",
        memberId: "UTM-00511",
        product: "Development Loan",
        amount: 350000,
        term: "24 Months",
        rec: "Approve",
        risk: "Low · 6.2%",
        submitted: "22 Dec 2026",
        waiting: "4 days",
        status: "Awaiting Review",
        action: "Review",
        bucket: "ready",
    },
    {
        ref: "APP-2026-0844",
        member: "David Kariuki",
        memberId: "UTM-00789",
        product: "Vehicle Repair",
        amount: 280000,
        term: "18 Months",
        rec: "Decline",
        risk: "Assessment Stale",
        submitted: "21 Dec 2026",
        waiting: "5 days",
        status: "Assessment Stale",
        action: "Review",
        bucket: "ready",
    },
    {
        ref: "APP-2026-0819",
        member: "Amos Kipchoge",
        memberId: "UTM-00304",
        product: "PSV Insurance",
        amount: 120000,
        term: "12 Months",
        rec: "Approve",
        risk: "Low · 8.1%",
        submitted: "19 Dec 2026",
        waiting: "7 days",
        status: "Returned for Clarification",
        action: "Open",
        bucket: "returned",
    },
    {
        ref: "APP-2026-0831",
        member: "Esther Nyambura",
        memberId: "UTM-00455",
        product: "Development Loan",
        amount: 300000,
        term: "24 Months",
        rec: "Approve",
        risk: "Low · 5.4%",
        submitted: "20 Dec 2026",
        waiting: "—",
        status: "Decision Recorded",
        action: "View",
        bucket: "ready",
    },
];

function recBadge(rec) {
    if (rec.startsWith("Approve"))
        return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
    if (rec.startsWith("Decline"))
        return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
    return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
}

function statusBadge(status) {
    if (status === "Decision Recorded")
        return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
    if (status === "Awaiting Review")
        return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
    return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
}

export default function CommitteeQueuePage({ mode = "ready" }) {
    const [query, setQuery] = useState("");
    const [productFilter, setProductFilter] = useState("All");
    const [recFilter, setRecFilter] = useState("All");

    const rows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return CASES.filter((c) => {
            if (mode === "returned" && c.bucket !== "returned") return false;
            if (
                q &&
                !c.ref.toLowerCase().includes(q) &&
                !c.member.toLowerCase().includes(q) &&
                !c.memberId.toLowerCase().includes(q)
            )
                return false;
            if (productFilter !== "All" && c.product !== productFilter) return false;
            if (recFilter !== "All" && !c.rec.startsWith(recFilter)) return false;
            return true;
        });
    }, [mode, query, productFilter, recFilter]);

    const hasFilters =
        query !== "" || productFilter !== "All" || recFilter !== "All";

    return (
        <CommitteeLayout
            title={
                mode === "returned" ? "Returned for Clarification" : "Decision Queue"
            }
            icon={Gavel}
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                {
                    label:
                        mode === "returned" ? "Returned for Clarification" : "Awaiting Review",
                    path:
                        mode === "returned" ? "/committee/queue/returned" : "/committee/queue",
                },
            ]}
            onSearch={setQuery}
        >
            <div className="space-y-4">
                {/* Filters */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="relative md:col-span-6">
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
                            value={productFilter}
                            onChange={(e) => setProductFilter(e.target.value)}
                            className="md:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Loan Products</option>
                            <option value="Development Loan">Development Loan</option>
                            <option value="Vehicle Repair">Vehicle Repair</option>
                            <option value="PSV Insurance">PSV Insurance</option>
                        </select>

                        <select
                            value={recFilter}
                            onChange={(e) => setRecFilter(e.target.value)}
                            className="md:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Officer Rec: All</option>
                            <option value="Approve">Approve</option>
                            <option value="Adjust">Adjust</option>
                            <option value="Decline">Decline</option>
                        </select>
                    </div>

                    {hasFilters && (
                        <div className="flex justify-end border-t border-slate-100 dark:border-slate-800 pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setQuery("");
                                    setProductFilter("All");
                                    setRecFilter("All");
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset Filters
                            </button>
                        </div>
                    )}
                </section>

                {/* Cases Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                            Committee Cases ({rows.length})
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            Showing applications ready for committee review or follow-up
                        </span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[920px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">App Ref</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Product</th>
                                    <th className="px-4 py-3 font-semibold text-right">Amount & Term</th>
                                    <th className="px-4 py-3 font-semibold">Officer Rec</th>
                                    <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                                    <th className="px-4 py-3 font-semibold">Submitted</th>
                                    <th className="px-4 py-3 font-semibold">Waiting</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                    <th className="px-4 py-3 font-semibold text-right">Review</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {rows.map((row) => (
                                    <tr key={row.ref} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                        <td className="px-4 py-3 font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 whitespace-nowrap">
                                            <Link to={`/committee/cases/${row.ref}`} className="hover:underline">
                                                {row.ref}
                                            </Link>
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-medium text-[#0F294A] dark:text-white">{row.member}</p>
                                            <p className="text-[11px] text-slate-500 tabular-nums">{row.memberId}</p>
                                        </td>
                                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.product}</td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <p className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                KSh {row.amount.toLocaleString()}
                                            </p>
                                            <p className="text-[11px] text-slate-500">{row.term}</p>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${recBadge(
                                                    row.rec
                                                )}`}
                                            >
                                                {row.rec}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${row.risk.includes("Low")
                                                        ? "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300"
                                                        : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300"
                                                    }`}
                                            >
                                                {row.risk}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{row.submitted}</td>
                                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                            {row.waiting}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span
                                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${statusBadge(
                                                    row.status
                                                )}`}
                                            >
                                                {row.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <Link
                                                to={`/committee/cases/${row.ref}`}
                                                className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${row.primary
                                                        ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                        : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                    }`}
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
        </CommitteeLayout>
    );
}