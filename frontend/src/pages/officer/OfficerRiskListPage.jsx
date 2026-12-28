import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, RotateCcw, Search, ShieldAlert } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatRiskStatus(item) {
    const val = String(item?.assessment_status || item?.status || "").toUpperCase();
    if (val === "STALE") return "Stale";
    if (val === "FAILED" || val === "ERROR" || val === "UNAVAILABLE") return "Failed";
    if (val === "INCOMPLETE") return "Incomplete";
    if (val === "COMPLETE" || val === "COMPLETED" || val === "SUCCESS" || val === "SUCCEEDED") {
        return "Complete";
    }
    if (item?.default_probability !== null && item?.default_probability !== undefined) {
        return "Complete";
    }
    return "Not Run";
}

function formatAssessedAt(iso) {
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

function statusBadgeClass(status) {
    switch (status) {
        case "Complete":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "Stale":
        case "Incomplete":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "Failed":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

export default function OfficerRiskListPage() {
    const toast = useToast();
    const [rawRuns, setRawRuns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [tierFilter, setTierFilter] = useState("ALL");
    const [viewMode, setViewMode] = useState("LATEST"); // LATEST | ALL
    const [pageSize, setPageSize] = useState(5);
    const [currentPage, setCurrentPage] = useState(1);

    const fetchRuns = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/risk-assessments");
            const raw = Array.isArray(data?.items)
                ? data.items
                : Array.isArray(data)
                    ? data
                    : [];
            setRawRuns(raw);
        } catch (err) {
            const msg = err?.message || "Failed to load risk assessments.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchRuns();
    }, [fetchRuns]);

    const mappedRuns = useMemo(() => {
        const list = rawRuns.map((r) => ({
            id: r.risk_assessment_id ?? `${r.application_number}-${r.assessed_at}`,
            ref: r.application_number || String(r.loan_application_id ?? r.ref ?? "—"),
            member: r.member_name || "—",
            memberId: r.member_number || "",
            pd:
                r.default_probability != null
                    ? `${(Number(r.default_probability) * 100).toFixed(1)}%`
                    : "—",
            tier: String(r.risk_tier || "—").toUpperCase(),
            model: r.model_version || r.model_name || "—",
            status: formatRiskStatus(r),
            assessedAt: formatAssessedAt(r.assessed_at),
        }));

        if (viewMode === "LATEST") {
            const seen = new Set();
            return list.filter((item) => {
                if (seen.has(item.ref)) return false;
                seen.add(item.ref);
                return true;
            });
        }
        return list;
    }, [rawRuns, viewMode]);

    const filteredRuns = useMemo(() => {
        const q = query.trim().toLowerCase();
        return mappedRuns.filter((r) => {
            if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
            if (tierFilter !== "ALL" && r.tier !== tierFilter) return false;
            if (
                q &&
                !r.ref.toLowerCase().includes(q) &&
                !r.member.toLowerCase().includes(q) &&
                !r.memberId.toLowerCase().includes(q) &&
                !r.model.toLowerCase().includes(q)
            ) {
                return false;
            }
            return true;
        });
    }, [mappedRuns, query, statusFilter, tierFilter]);

    useEffect(() => {
        setCurrentPage(1);
    }, [query, statusFilter, tierFilter, viewMode, pageSize]);

    const totalItems = filteredRuns.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);
    const paginatedRuns = filteredRuns.slice(startIndex, endIndex);

    const hasFilters =
        query.trim() !== "" ||
        statusFilter !== "ALL" ||
        tierFilter !== "ALL" ||
        viewMode !== "LATEST";

    const resetFilters = () => {
        setQuery("");
        setStatusFilter("ALL");
        setTierFilter("ALL");
        setViewMode("LATEST");
    };

    return (
        <OfficerLayout
            title="Risk Assessments"
            icon={ShieldAlert}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Risk Assessments", path: "/officer/risk-assessments" },
            ]}
            subtitle="Monitor ML scoring runs, stale inputs, and failed assessments."
            onSearch={setQuery}
        >
            <div className="space-y-4">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load risk assessments"
                        message={error}
                        onRetry={fetchRuns}
                    />
                )}

                {/* Search & Filters */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search application, member, or model..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                        />
                    </div>

                    <select
                        value={viewMode}
                        onChange={(e) => setViewMode(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                    >
                        <option value="LATEST">Latest per Application</option>
                        <option value="ALL">All Scoring Runs</option>
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="Complete">Complete</option>
                        <option value="Incomplete">Incomplete</option>
                        <option value="Stale">Stale</option>
                        <option value="Failed">Failed</option>
                        <option value="Not Run">Not Run</option>
                    </select>

                    <select
                        value={tierFilter}
                        onChange={(e) => setTierFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                    >
                        <option value="ALL">All Tiers</option>
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="MODERATE">MODERATE</option>
                        <option value="HIGH">HIGH</option>
                    </select>

                    <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400">Show</span>
                        <select
                            value={pageSize}
                            onChange={(e) => setPageSize(Number(e.target.value))}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none tabular-nums"
                        >
                            <option value={5}>5</option>
                            <option value={10}>10</option>
                            <option value={25}>25</option>
                            <option value={50}>50</option>
                        </select>
                    </div>

                    {hasFilters && (
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                        </button>
                    )}

                    <p className="ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {loading ? "Loading..." : `${totalItems} run(s)`}
                    </p>
                </div>

                {/* Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Application</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Estimated PD</th>
                                    <th className="px-4 py-3 font-semibold">Tier</th>
                                    <th className="px-4 py-3 font-semibold">Model</th>
                                    <th className="px-4 py-3 font-semibold">Assessed</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            Loading risk assessments...
                                        </td>
                                    </tr>
                                ) : paginatedRuns.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            {hasFilters
                                                ? "No risk assessments match your current filters."
                                                : "No risk assessment runs recorded yet."}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedRuns.map((r) => (
                                        <tr
                                            key={r.id}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                        >
                                            <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {r.ref}
                                            </td>
                                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                                {r.member}
                                            </td>
                                            <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {r.pd}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                {r.tier}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400">
                                                {r.model}
                                            </td>
                                            <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                {r.assessedAt}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusBadgeClass(
                                                        r.status
                                                    )}`}
                                                >
                                                    {r.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    to={`/officer/applications/${r.ref}/risk`}
                                                    className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline"
                                                >
                                                    Open
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination Footer */}
                    {!loading && totalItems > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            <p className="tabular-nums">
                                Showing{" "}
                                <span className="font-semibold text-[#0F294A] dark:text-white">
                                    {startIndex + 1}–{endIndex}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-[#0F294A] dark:text-white">
                                    {totalItems}
                                </span>{" "}
                                run(s)
                            </p>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={safePage <= 1}
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                    Prev
                                </button>
                                <span className="px-2 tabular-nums">
                                    Page{" "}
                                    <strong className="text-[#0F294A] dark:text-white">
                                        {safePage}
                                    </strong>{" "}
                                    of {totalPages}
                                </span>
                                <button
                                    type="button"
                                    disabled={safePage >= totalPages}
                                    onClick={() =>
                                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Next
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </OfficerLayout>
    );
}