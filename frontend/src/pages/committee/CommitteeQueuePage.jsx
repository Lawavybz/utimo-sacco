import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Gavel, RefreshCw, RotateCcw, Search } from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";

function formatShortDate(value) {
    if (!value) return "—";
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        day: "2-digit",
        month: "short",
        year: "numeric",
    }).format(dt);
}

function formatWaiting(submittedAt, status) {
    if (["APPROVED", "ADJUSTED", "DECLINED"].includes(String(status || "").toUpperCase())) {
        return "—";
    }
    if (!submittedAt) return "—";
    const dt = new Date(submittedAt);
    if (Number.isNaN(dt.getTime())) return "—";
    const diffDays = Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return "Today";
    if (diffDays === 1) return "1 day";
    return `${diffDays} days`;
}

function formatRec(recommendation, recommendedAmount) {
    const rec = String(recommendation || "").toUpperCase();
    if (rec === "RECOMMEND_APPROVAL") {
        return {
            label: "Approve",
            filterKey: "Approve",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        };
    }
    if (rec === "RECOMMEND_ADJUSTMENT") {
        const amtLabel =
            recommendedAmount != null
                ? ` (${Math.round(Number(recommendedAmount) / 1000).toLocaleString()}k)`
                : "";
        return {
            label: `Adjust${amtLabel}`,
            filterKey: "Adjust",
            className:
                "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
        };
    }
    if (rec === "RECOMMEND_DECLINE") {
        return {
            label: "Decline",
            filterKey: "Decline",
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }
    if (rec === "RETURN_FOR_INFORMATION") {
        return {
            label: "Return for Info",
            filterKey: "Return",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    return {
        label: "Pending",
        filterKey: "Pending",
        className:
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
}

function formatRisk(riskTier, defaultProbability, assessmentStatus) {
    const st = String(assessmentStatus || "").toUpperCase();
    if (st === "STALE") {
        return {
            label: "Assessment Stale",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (st === "FAILED" || st === "UNAVAILABLE") {
        return {
            label: "Assessment Failed",
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }

    const tier = String(riskTier || "").toUpperCase();
    const pd =
        defaultProbability != null
            ? ` · ${(Number(defaultProbability) * 100).toFixed(1)}%`
            : "";

    if (tier === "LOW") {
        return {
            label: `Low${pd}`,
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
        };
    }
    if (tier === "MEDIUM") {
        return {
            label: `Moderate${pd}`,
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
        };
    }
    if (tier === "HIGH") {
        return {
            label: `High${pd}`,
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300",
        };
    }
    return {
        label: defaultProbability != null ? `Unclassified${pd}` : "Not Run",
        className:
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    };
}

function formatStatus(status, assessmentStatus) {
    const val = String(status || "").toUpperCase();
    const riskSt = String(assessmentStatus || "").toUpperCase();

    if (["APPROVED", "ADJUSTED", "DECLINED"].includes(val)) {
        return {
            label: "Decision Recorded",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300",
            action: "View",
        };
    }
    if (val === "RETURNED_FOR_APPRAISAL") {
        return {
            label: "Returned for Clarification",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
            action: "Open",
        };
    }
    if (val === "AWAITING_COMMITTEE" && riskSt === "STALE") {
        return {
            label: "Assessment Stale",
            className:
                "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300",
            action: "Review",
        };
    }
    if (val === "AWAITING_COMMITTEE") {
        return {
            label: "Awaiting Review",
            className:
                "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300",
            action: "Review",
        };
    }
    return {
        label: val.replace(/_/g, " ") || "Pending",
        className:
            "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
        action: "Open",
    };
}

export default function CommitteeQueuePage({ mode = "ready" }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [cases, setCases] = useState([]);

    const [query, setQuery] = useState("");
    const [productFilter, setProductFilter] = useState("All");
    const [recFilter, setRecFilter] = useState("All");
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);

    const loadQueue = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest(
                `/api/committee/queue?mode=${encodeURIComponent(mode)}&limit=200`
            );
            setCases(Array.isArray(data?.items) ? data.items : []);
        } catch (err) {
            setError(err?.message || "Failed to load committee queue.");
        } finally {
            setLoading(false);
        }
    }, [mode]);

    useEffect(() => {
        loadQueue();
        setPage(1);
    }, [loadQueue]);

    const handleRefresh = async () => {
        await loadQueue();
        window.dispatchEvent(new Event("utimo:committee-counts-updated"));
    };

    const productOptions = useMemo(() => {
        const set = new Set();
        cases.forEach((c) => {
            if (c.product_name) set.add(c.product_name);
        });
        return Array.from(set).sort();
    }, [cases]);

    const filteredRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return cases.filter((c) => {
            if (
                q &&
                !String(c.application_number || "").toLowerCase().includes(q) &&
                !String(c.member_name || "").toLowerCase().includes(q) &&
                !String(c.member_number || "").toLowerCase().includes(q)
            ) {
                return false;
            }
            if (productFilter !== "All" && c.product_name !== productFilter) {
                return false;
            }
            if (recFilter !== "All") {
                const key = formatRec(c.recommendation, c.recommended_amount).filterKey;
                if (key !== recFilter) return false;
            }
            return true;
        });
    }, [cases, query, productFilter, recFilter]);

    useEffect(() => {
        setPage(1);
    }, [query, productFilter, recFilter, pageSize]);

    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const visibleRows = filteredRows.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
    );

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
                        mode === "returned"
                            ? "Returned for Clarification"
                            : "Awaiting Review",
                    path:
                        mode === "returned"
                            ? "/committee/queue/returned"
                            : "/committee/queue",
                },
            ]}
            headerActions={
                <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors disabled:opacity-60"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </button>
            }
            onSearch={setQuery}
        >
            <div className="space-y-4">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load committee queue"
                        message={error}
                        onRetry={handleRefresh}
                    />
                )}

                {/* Filters */}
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
                            value={productFilter}
                            onChange={(e) => setProductFilter(e.target.value)}
                            className="md:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">All Loan Products</option>
                            {productOptions.map((p) => (
                                <option key={p} value={p}>
                                    {p}
                                </option>
                            ))}
                        </select>

                        <select
                            value={recFilter}
                            onChange={(e) => setRecFilter(e.target.value)}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value="All">Officer Rec: All</option>
                            <option value="Approve">Approve</option>
                            <option value="Adjust">Adjust</option>
                            <option value="Decline">Decline</option>
                            <option value="Return">Return for Info</option>
                        </select>

                        <select
                            value={pageSize}
                            onChange={(e) => setPageSize(Number(e.target.value))}
                            className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                        >
                            <option value={5}>Show 5</option>
                            <option value={10}>Show 10</option>
                            <option value={25}>Show 25</option>
                            <option value={50}>Show 50</option>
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
                            Committee Cases ({filteredRows.length})
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            {mode === "returned"
                                ? "Showing applications returned for officer clarification"
                                : "Showing applications ready for committee review or follow-up"}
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
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                                        >
                                            Loading committee cases...
                                        </td>
                                    </tr>
                                ) : visibleRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={10}
                                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                                        >
                                            {mode === "returned"
                                                ? "No applications are currently returned for clarification."
                                                : "No applications match your filters."}
                                        </td>
                                    </tr>
                                ) : (
                                    visibleRows.map((row, idx) => {
                                        const recInfo = formatRec(
                                            row.recommendation,
                                            row.recommended_amount
                                        );
                                        const riskInfo = formatRisk(
                                            row.risk_tier,
                                            row.default_probability,
                                            row.assessment_status
                                        );
                                        const statusInfo = formatStatus(
                                            row.status,
                                            row.assessment_status
                                        );
                                        const isPrimary =
                                            mode === "ready" && currentPage === 1 && idx === 0;
                                        return (
                                            <tr
                                                key={row.application_number}
                                                className="hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                            >
                                                <td className="px-4 py-3 font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400 whitespace-nowrap">
                                                    <Link
                                                        to={`/committee/cases/${row.application_number}`}
                                                        className="hover:underline"
                                                    >
                                                        {row.application_number}
                                                    </Link>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <p className="font-medium text-[#0F294A] dark:text-white">
                                                        {row.member_name}
                                                    </p>
                                                    <p className="text-[11px] text-slate-500 tabular-nums">
                                                        {row.member_number}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                    {row.product_name}
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <p className="font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                        KSh {Number(row.requested_amount || 0).toLocaleString()}
                                                    </p>
                                                    <p className="text-[11px] text-slate-500">
                                                        {row.requested_term_months} Months
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${recInfo.className}`}
                                                    >
                                                        {recInfo.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${riskInfo.className}`}
                                                    >
                                                        {riskInfo.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                                                    {formatShortDate(row.appraisal_submitted_at || row.updated_at)}
                                                </td>
                                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                                    {formatWaiting(
                                                        row.appraisal_submitted_at || row.submitted_at,
                                                        row.status
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${statusInfo.className}`}
                                                    >
                                                        {statusInfo.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                                    <Link
                                                        to={`/committee/cases/${row.application_number}`}
                                                        className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                            isPrimary
                                                                ? "bg-[#1D5BB8] hover:bg-[#004395] text-white"
                                                                : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F294A] dark:text-white"
                                                        }`}
                                                    >
                                                        {statusInfo.action}
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {filteredRows.length > pageSize && (
                        <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                                Page {currentPage} of {totalPages}
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={currentPage <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                                >
                                    Prev
                                </button>
                                <button
                                    type="button"
                                    disabled={currentPage >= totalPages}
                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </CommitteeLayout>
    );
}