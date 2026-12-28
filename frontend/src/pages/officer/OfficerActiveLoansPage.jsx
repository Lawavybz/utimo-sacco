import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, Search, Wallet } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatDueDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatLoanStatus(status) {
    const val = String(status || "").toUpperCase();
    switch (val) {
        case "ACTIVE":
        case "CURRENT":
            return "Current";
        case "APPROVED":
            return "Approved";
        case "IN_ARREARS":
        case "ARREARS":
        case "OVERDUE":
            return "In Arrears";
        case "DEFAULT":
        case "DEFAULTED":
            return "Defaulted";
        case "PAID_OFF":
            return "Paid Off";
        case "WRITTEN_OFF":
            return "Written Off";
        case "CANCELLED":
            return "Cancelled";
        default:
            return status || "Current";
    }
}

function getStatusBadgeClass(rawStatus) {
    const val = String(rawStatus || "").toUpperCase();
    switch (val) {
        case "ACTIVE":
        case "CURRENT":
        case "PAID_OFF":
            return "bg-[#DCFCE7] text-[#006D30] dark:bg-green-950/60 dark:text-green-300";
        case "APPROVED":
            return "bg-[#E0F2FE] text-[#006399] dark:bg-sky-950/60 dark:text-sky-300";
        case "IN_ARREARS":
        case "ARREARS":
        case "OVERDUE":
            return "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300";
        case "DEFAULT":
        case "DEFAULTED":
        case "WRITTEN_OFF":
            return "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-950/60 dark:text-red-300";
        default:
            return "bg-[#F1F5F9] text-[#334155] dark:bg-slate-800 dark:text-slate-300";
    }
}

export default function OfficerActiveLoansPage() {
    const toast = useToast();
    const [loans, setLoans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [pageSize, setPageSize] = useState(5);
    const [currentPage, setCurrentPage] = useState(1);

    const fetchLoans = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/active-loans");
            const items = Array.isArray(data?.items)
                ? data.items
                : Array.isArray(data)
                    ? data
                    : [];
            setLoans(items);
        } catch (err) {
            const msg = err?.message || "Failed to load active loans.";
            setError(msg);
            toast.error("Load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchLoans();
    }, [fetchLoans]);

    const filteredRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return loans
            .map((l) => {
                const rawStatus = String(l.status || "").toUpperCase();
                return {
                    id: l.loan_number || String(l.loan_id ?? l.loan_account_id ?? l.id ?? "—"),
                    member: l.member_name || "—",
                    memberId: l.member_number || "—",
                    product: l.product_name || "Loan",
                    balance: Number(
                        l.outstanding_principal ?? l.outstanding_balance ?? l.balance ?? 0
                    ),
                    due: formatDueDate(
                        l.next_due_date || l.first_due_date || l.maturity_date || l.due
                    ),
                    rawStatus,
                    status: formatLoanStatus(l.status),
                };
            })
            .filter((l) => {
                if (statusFilter !== "ALL" && l.rawStatus !== statusFilter) {
                    return false;
                }
                if (
                    q &&
                    !l.id.toLowerCase().includes(q) &&
                    !l.member.toLowerCase().includes(q) &&
                    !l.memberId.toLowerCase().includes(q) &&
                    !l.product.toLowerCase().includes(q)
                ) {
                    return false;
                }
                return true;
            });
    }, [loans, query, statusFilter]);

    useEffect(() => {
        setCurrentPage(1);
    }, [query, statusFilter, pageSize]);

    const totalItems = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalItems);
    const paginatedRows = filteredRows.slice(startIndex, endIndex);

    const hasFilters = query.trim() !== "" || statusFilter !== "ALL";

    const resetFilters = () => {
        setQuery("");
        setStatusFilter("ALL");
    };

    return (
        <OfficerLayout
            title="Active Loans"
            icon={Wallet}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Active Loans", path: "/officer/active-loans" },
            ]}
            subtitle="Read-only lookup of active loans for exposure verification."
            onSearch={setQuery}
        >
            <div className="space-y-4">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load active loans"
                        message={error}
                        onRetry={fetchLoans}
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
                            placeholder="Search loan ID, member no, or name..."
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none focus:ring-2 focus:ring-[#1D5BB8]/20"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm text-[#0F294A] dark:text-white focus:border-[#1D5BB8] focus:outline-none"
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="ACTIVE">Active / Current</option>
                        <option value="APPROVED">Approved</option>
                        <option value="IN_ARREARS">In Arrears</option>
                        <option value="DEFAULTED">Defaulted</option>
                        <option value="PAID_OFF">Paid Off</option>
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
                        {loading ? "Loading..." : `${totalItems} loan(s)`}
                    </p>
                </div>

                {/* Loans Table */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Loan ID</th>
                                    <th className="px-4 py-3 font-semibold">Member</th>
                                    <th className="px-4 py-3 font-semibold">Product</th>
                                    <th className="px-4 py-3 font-semibold text-right">Balance</th>
                                    <th className="px-4 py-3 font-semibold">Next Due</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            Loading active loans...
                                        </td>
                                    </tr>
                                ) : paginatedRows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                        >
                                            {hasFilters
                                                ? "No loans match your current search or filter."
                                                : "No active loans found."}
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedRows.map((l) => (
                                        <tr
                                            key={l.id}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                        >
                                            <td className="px-4 py-3 font-bold tabular-nums text-[#0F294A] dark:text-white">
                                                {l.id}
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[#0F294A] dark:text-white">
                                                    {l.member}
                                                </p>
                                                <p className="text-[11px] text-slate-500 tabular-nums">
                                                    {l.memberId}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                                {l.product}
                                            </td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                KSh {l.balance.toLocaleString("en-KE")}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                                {l.due}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${getStatusBadgeClass(
                                                        l.rawStatus
                                                    )}`}
                                                >
                                                    {l.status}
                                                </span>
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
                                loan(s)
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