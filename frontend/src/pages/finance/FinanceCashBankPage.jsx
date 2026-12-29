import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    CheckSquare,
    Loader2,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    RotateCcw,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";

function formatApiError(err, fallback = "Failed to load cash & bank accounts.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    const detail = err?.data?.detail ?? err?.detail ?? err?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
        const msgs = detail
            .map((d) => (typeof d === "string" ? d : d?.msg))
            .filter(Boolean);
        if (msgs.length) return msgs.join(" · ");
    }
    return fallback;
}

function formatKsh(value) {
    const num = Number(value || 0);
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatDate(raw) {
    if (!raw) return "—";
    const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatAsOfEat(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return (
        d.toLocaleString("en-KE", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Africa/Nairobi",
        }) + " EAT"
    );
}

function getAccountBadge(acct) {
    if (Number(acct.unmatched_count) > 0) {
        return {
            label: `${acct.unmatched_count} Unmatched`,
            tone: "amber",
        };
    }
    if (acct.account_type === "MPESA_PAYBILL" || acct.account_type === "MPESA_TILL") {
        return { label: "Live", tone: "green" };
    }
    if (acct.account_type === "CASH_DRAWER") {
        return { label: "Counted", tone: "blue" };
    }
    return { label: "Synced", tone: "green" };
}

function getAccountSubtitle(acct) {
    if (acct.account_type === "MPESA_PAYBILL" || acct.account_type === "MPESA_TILL") {
        return "Channel: M-Pesa Ledger Clearing";
    }
    if (acct.account_type === "CASH_DRAWER") {
        return "Channel: HQ Physical Cash Drawer";
    }
    return "Source: Posted General Ledger";
}

export default function FinanceCashBankPage({ view = "all" }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [data, setData] = useState({
        total_balance: 0,
        accounts: [],
        activity: [],
        as_of_eat: null,
    });

    const [accountFilter, setAccountFilter] = useState("All");
    const [directionFilter, setDirectionFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [pageSize, setPageSize] = useState(10);
    const [page, setPage] = useState(1);

    const hasInvalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
    const hasActiveFilters =
        accountFilter !== "All" ||
        directionFilter !== "All" ||
        Boolean(dateFrom) ||
        Boolean(dateTo);

    const pageTitle =
        view === "cash"
            ? "Cash Book"
            : view === "bank"
                ? "Bank Activity"
                : "Cash & Bank Accounts";

    const loadCashBank = useCallback(async () => {
        if (dateFrom && dateTo && dateFrom > dateTo) return;
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({ view });
            if (dateFrom) params.set("date_from", dateFrom);
            if (dateTo) params.set("date_to", dateTo);
            const res = await apiRequest(`/api/finance/cash-bank?${params.toString()}`);
            setData({
                total_balance: Number(res?.total_balance || 0),
                accounts: Array.isArray(res?.accounts) ? res.accounts : [],
                activity: Array.isArray(res?.activity) ? res.activity : [],
                as_of_eat: res?.as_of_eat || null,
            });
        } catch (err) {
            setError(formatApiError(err));
        } finally {
            setLoading(false);
        }
    }, [view, dateFrom, dateTo]);

    useEffect(() => {
        setAccountFilter("All");
        setDirectionFilter("All");
        setDateFrom("");
        setDateTo("");
        setPage(1);
    }, [view]);

    useEffect(() => {
        loadCashBank();
    }, [loadCashBank]);

    const handleResetFilters = () => {
        setAccountFilter("All");
        setDirectionFilter("All");
        setDateFrom("");
        setDateTo("");
        setPage(1);
    };

    const visibleAccounts = useMemo(() => {
        if (view === "cash") {
            return data.accounts.filter((a) => a.account_type === "CASH_DRAWER");
        }
        if (view === "bank") {
            return data.accounts.filter((a) => a.account_type !== "CASH_DRAWER");
        }
        return data.accounts;
    }, [data.accounts, view]);

    const filteredActivity = useMemo(() => {
        return data.activity.filter((item) => {
            const matchesAcct = accountFilter === "All" || item.account === accountFilter;
            const matchesDir = directionFilter === "All" || item.direction === directionFilter;
            return matchesAcct && matchesDir;
        });
    }, [data.activity, accountFilter, directionFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredActivity.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const pagedActivity = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return filteredActivity.slice(start, start + pageSize);
    }, [filteredActivity, currentPage, pageSize]);

    useEffect(() => {
        setPage(1);
    }, [accountFilter, directionFilter, dateFrom, dateTo, pageSize]);

    const totalDisplayBalance =
        view === "all"
            ? data.total_balance
            : visibleAccounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);

    return (
        <FinanceLayout title={pageTitle}>
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                        {view === "cash"
                            ? "Total Cash Drawer: "
                            : view === "bank"
                                ? "Total Bank & Mobile Money: "
                                : "Total Cash & Bank: "}
                        {formatKsh(totalDisplayBalance)}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                        Posted ledger balances across {visibleAccounts.length} active SACCO{" "}
                        {visibleAccounts.length === 1 ? "account" : "accounts"}
                        {data.as_of_eat ? ` · As of ${formatAsOfEat(data.as_of_eat)}` : ""}
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start">
                    <button
                        type="button"
                        onClick={loadCashBank}
                        disabled={loading || hasInvalidDateRange}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                        <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    <Link
                        to="/finance/reconciliation"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395]"
                    >
                        <CheckSquare className="h-4 w-4" />
                        Open Reconciliation
                    </Link>
                </div>
            </div>

            {error && (
                <AlertBanner
                    type="error"
                    title="Unable to Load Cash & Bank Data"
                    message={error}
                    actionLabel="Retry"
                    onAction={loadCashBank}
                    className="mb-6"
                />
            )}

            {/* Account Balance Cards */}
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {loading && data.accounts.length === 0 ? (
                    <div className="col-span-full flex items-center justify-center rounded-xl border border-slate-200 bg-white py-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                        Loading account balances...
                    </div>
                ) : visibleAccounts.length === 0 ? (
                    <div className="col-span-full rounded-xl border border-slate-200 bg-white py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        No active accounts configured for this view.
                    </div>
                ) : (
                    visibleAccounts.map((acct) => {
                        const badge = getAccountBadge(acct);
                        const badgeClass =
                            badge.tone === "green"
                                ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                : badge.tone === "amber"
                                    ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                    : "bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-900/40 dark:text-blue-300";
                        const isSelected = accountFilter === acct.name;
                        return (
                            <button
                                key={acct.bank_cash_account_id}
                                type="button"
                                onClick={() =>
                                    setAccountFilter((prev) =>
                                        prev === acct.name ? "All" : acct.name
                                    )
                                }
                                className={`text-left rounded-xl border bg-white p-5 shadow-sm transition cursor-pointer dark:bg-slate-900 ${isSelected
                                        ? "border-[#1D5BB8] ring-2 ring-[#1D5BB8]/20 dark:border-blue-500"
                                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                                    }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        {acct.category}
                                    </span>
                                    <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                                    >
                                        {badge.label}
                                    </span>
                                </div>
                                <h3 className="mt-2 text-sm font-semibold text-[#0F294A] dark:text-white">
                                    {acct.name}
                                </h3>
                                <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                    {acct.acct_no}
                                </p>
                                <p className="mt-3 text-xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                    {formatKsh(acct.balance)}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                    {getAccountSubtitle(acct)}
                                </p>
                            </button>
                        );
                    })
                )}
            </div>

            {/* Activity Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Cash Book &amp; Bank Activity
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Showing {filteredActivity.length} posted ledger{" "}
                                {filteredActivity.length === 1 ? "entry" : "entries"}
                                {dateFrom && dateTo && dateFrom === dateTo
                                    ? ` on ${formatDate(dateFrom)}`
                                    : dateFrom || dateTo
                                        ? ` (${dateFrom ? formatDate(dateFrom) : "start"} → ${dateTo ? formatDate(dateTo) : "latest"
                                        })`
                                        : " traceable to journal lines."}
                            </p>
                        </div>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reset Filters
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={accountFilter}
                            onChange={(e) => setAccountFilter(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option value="All">
                                All {visibleAccounts.length}{" "}
                                {visibleAccounts.length === 1 ? "Account" : "Accounts"}
                            </option>
                            {visibleAccounts.map((a) => (
                                <option key={a.bank_cash_account_id} value={a.name}>
                                    {a.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={directionFilter}
                            onChange={(e) => setDirectionFilter(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option value="All">All Directions</option>
                            <option value="Inflow">Inflow</option>
                            <option value="Outflow">Outflow</option>
                        </select>

                        <div className="flex items-center gap-1.5">
                            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                From
                            </label>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                        <div className="flex items-center gap-1.5">
                            <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                To
                            </label>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F294A] tabular-nums focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                        </div>
                    </div>

                    {hasInvalidDateRange && (
                        <AlertBanner
                            type="warning"
                            title="Invalid Date Range"
                            message="The 'From' date cannot be later than the 'To' date."
                        />
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                            <tr>
                                <th className="px-5 py-3">Date</th>
                                <th className="px-5 py-3">Reference</th>
                                <th className="px-5 py-3">Account</th>
                                <th className="px-5 py-3">Description</th>
                                <th className="px-5 py-3">Direction</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading && data.activity.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                        Loading cash &amp; bank activity...
                                    </td>
                                </tr>
                            ) : pagedActivity.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        No ledger activity matches the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                pagedActivity.map((row, idx) => {
                                    const statusNorm = String(row.status || "").toLowerCase();
                                    const statusClass =
                                        statusNorm === "posted"
                                            ? "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                            : statusNorm === "unmatched"
                                                ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                                : "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300";
                                    return (
                                        <tr
                                            key={`${row.ref}-${idx}`}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                        >
                                            <td className="px-5 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                                {formatDate(row.date)}
                                            </td>
                                            <td className="px-5 py-3.5 font-semibold text-[#1D5BB8] tabular-nums whitespace-nowrap dark:text-blue-400">
                                                {row.ref}
                                            </td>
                                            <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap dark:text-slate-300">
                                                {row.account}
                                            </td>
                                            <td className="px-5 py-3.5 text-[#0F294A] dark:text-slate-200">
                                                {row.desc}
                                            </td>
                                            <td
                                                className={`px-5 py-3.5 text-xs font-semibold ${row.direction === "Inflow"
                                                        ? "text-[#006D30] dark:text-emerald-400"
                                                        : "text-[#BF0715] dark:text-red-400"
                                                    }`}
                                            >
                                                {row.direction}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] whitespace-nowrap dark:text-white">
                                                {formatKsh(row.amount)}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusClass}`}
                                                >
                                                    {row.status}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Bar */}
                {filteredActivity.length > 0 && (
                    <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-3.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                            <span>Rows per page:</span>
                            <select
                                value={pageSize}
                                onChange={(e) => setPageSize(Number(e.target.value))}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                                {[5, 10, 20, 50].map((size) => (
                                    <option key={size} value={size}>
                                        {size}
                                    </option>
                                ))}
                            </select>
                            <span className="ml-2 tabular-nums">
                                Showing {(currentPage - 1) * pageSize + 1}–
                                {Math.min(currentPage * pageSize, filteredActivity.length)} of{" "}
                                {filteredActivity.length}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage <= 1}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                Prev
                            </button>
                            <span className="tabular-nums font-medium text-[#0F294A] dark:text-white">
                                Page {currentPage} of {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage >= totalPages}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Next
                                <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </section>
        </FinanceLayout>
    );
}