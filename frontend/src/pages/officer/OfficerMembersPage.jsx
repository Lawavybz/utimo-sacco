import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, RotateCcw, Search, Users } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatKSh(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

export default function OfficerMembersPage() {
    const toast = useToast();
    const [members, setMembers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [conditionFilter, setConditionFilter] = useState("ALL");
    const [pageSize, setPageSize] = useState(5);
    const [currentPage, setCurrentPage] = useState(1);

    const fetchMembers = useCallback(
        async (searchTerm = "") => {
            setLoading(true);
            setError("");
            try {
                const params = new URLSearchParams({ limit: "200" });
                if (searchTerm.trim()) params.set("q", searchTerm.trim());
                const data = await apiRequest(`/api/officer/members?${params.toString()}`);
                setMembers(Array.isArray(data?.items) ? data.items : []);
            } catch (err) {
                const msg = err?.message || "Failed to load member records.";
                setError(msg);
                toast.error("Load failed", msg);
            } finally {
                setLoading(false);
            }
        },
        [toast]
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchMembers(query);
        }, 250);
        return () => clearTimeout(timer);
    }, [query, fetchMembers]);

    // Filter by selected condition
    const filteredMembers = useMemo(() => {
        return members.filter((m) => {
            switch (conditionFilter) {
                case "WITH_APPLICATION":
                    return Boolean(m.latest_application_number);
                case "NO_APPLICATION":
                    return !m.latest_application_number;
                case "WITH_ACTIVE_LOAN":
                    return Number(m.active_loan_count || 0) > 0;
                case "IN_ARREARS":
                    return Number(m.arrears_amount || 0) > 0;
                case "ALL":
                default:
                    return true;
            }
        });
    }, [members, conditionFilter]);

    // Reset to page 1 when search, condition, or page size changes
    useEffect(() => {
        setCurrentPage(1);
    }, [query, conditionFilter, pageSize]);

    const totalItems = filteredMembers.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);
    const paginatedMembers = filteredMembers.slice(startIndex, endIndex);

    const hasFilters = query.trim() !== "" || conditionFilter !== "ALL";

    const resetFilters = () => {
        setQuery("");
        setConditionFilter("ALL");
    };

    return (
        <OfficerLayout
            title="Member Search"
            icon={Users}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Member Search", path: "/officer/members" },
            ]}
            subtitle="Search active SACCO members by member number, name, or matatu registration plate."
            onSearch={setQuery}
        >
            <div className="space-y-4">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load members"
                        message={error}
                        onRetry={() => fetchMembers(query)}
                    />
                )}

                {/* Search & Filters */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search member no, name, or vehicle plate..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                        />
                    </div>

                    <select
                        value={conditionFilter}
                        onChange={(e) => setConditionFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                    >
                        <option value="ALL">All Members</option>
                        <option value="WITH_APPLICATION">With Loan Application</option>
                        <option value="NO_APPLICATION">No Loan Application</option>
                        <option value="WITH_ACTIVE_LOAN">With Active Loan</option>
                        <option value="IN_ARREARS">In Arrears</option>
                    </select>

                    <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            Show
                        </span>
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
                        {loading ? "Loading..." : `${totalItems} member(s)`}
                    </p>
                </div>

                {/* Members Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Route & Vehicles</th>
                                    <th className="px-4 py-3 font-semibold text-right">Savings</th>
                                    <th className="px-4 py-3 font-semibold text-right">Shares</th>
                                    <th className="px-4 py-3 font-semibold">Active Loan</th>
                                    <th className="px-4 py-3 font-semibold text-right">Arrears</th>
                                    <th className="px-4 py-3 font-semibold text-right">Appraisal</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            Loading member records...
                                        </td>
                                    </tr>
                                ) : paginatedMembers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            {hasFilters
                                                ? "No members match your current search or filter."
                                                : "No active members found."}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedMembers.map((m) => (
                                        <tr
                                            key={m.member_number}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                        >
                                            <td className="px-4 py-3">
                                                <p className="font-semibold text-[#0F294A] dark:text-white">
                                                    {m.member_name}
                                                </p>
                                                <p className="text-[11px] text-slate-500 tabular-nums">
                                                    {m.member_number}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                <p>{m.route_name || m.branch_name || "No Route Assigned"}</p>
                                                <p className="text-[11px] text-slate-500 tabular-nums">
                                                    {m.vehicle_registration || "No vehicle linked"}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKSh(m.savings_balance)}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                                {formatKSh(m.share_capital)}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                                                {m.active_loan_summary}
                                            </td>
                                            <td
                                                className={`px-4 py-3 text-right font-semibold tabular-nums ${
                                                    Number(m.arrears_amount) > 0
                                                        ? "text-[#BF0715] dark:text-red-400"
                                                        : "text-[#006D30] dark:text-green-400"
                                                }`}
                                            >
                                                {formatKSh(m.arrears_amount)}
                                            </td>
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                {m.latest_application_number ? (
                                                    <Link
                                                        to={`/officer/applications/${m.latest_application_number}`}
                                                        className="font-semibold text-[#1D5BB8] dark:text-blue-400 hover:underline tabular-nums"
                                                    >
                                                        {m.latest_application_number}
                                                    </Link>
                                                ) : (
                                                    <span className="text-slate-400">No application</span>
                                                )}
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
                                member(s)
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