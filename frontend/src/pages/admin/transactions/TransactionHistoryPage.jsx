import { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    ArrowDownLeft,
    ArrowUpRight,
    Download,
    History,
    Loader2,
    Scale,
    Search,
} from "lucide-react";
import StaffLayout from "../../../components/StaffLayout";
import { apiRequest } from "../../../api/client";

const STATUS_CLASS = {
    POSTED:
        "bg-[#DCFCE7] text-[#00210A] dark:bg-emerald-950/70 dark:text-emerald-300",
    PENDING:
        "bg-[#FEF3C7] text-[#331200] dark:bg-amber-950/70 dark:text-amber-300",
    REVERSED:
        "bg-[#FEE2E2] text-[#93000B] dark:bg-rose-950/70 dark:text-rose-300",
    REJECTED:
        "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

const formatKsh = (v) =>
    `KSh ${Number(v || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

function formatDateEAT(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleString("en-KE", {
            timeZone: "Africa/Nairobi",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return iso;
    }
}

function exportCsv(rows) {
    const headers = [
        "TXN Ref",
        "Date",
        "Type",
        "Member",
        "Channel",
        "External Ref",
        "Direction",
        "Amount (KES)",
        "Status",
        "Posted By",
    ];
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
        headers.join(","),
        ...rows.map((tx) =>
            [
                tx.ref,
                tx.date,
                tx.type,
                tx.member,
                tx.channel,
                tx.external_reference,
                tx.direction === "in" ? "INFLOW" : "OUTFLOW",
                tx.amount,
                tx.status,
                tx.staff,
            ]
                .map(escape)
                .join(",")
        ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `utimo-transaction-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

export default function TransactionHistoryPage() {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    const [items, setItems] = useState([]);
    const [summary, setSummary] = useState({
        total_count: 0,
        total_inflows: 0,
        total_outflows: 0,
        net_flow: 0,
        posted_count: 0,
        pending_count: 0,
        reversed_count: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchHistory = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (typeFilter !== "All") params.set("transaction_type", typeFilter);
            if (statusFilter !== "All") params.set("status", statusFilter);
            if (dateFrom) params.set("date_from", dateFrom);
            if (dateTo) params.set("date_to", dateTo);
            const qs = params.toString();
            const res = await apiRequest(
                `/api/admin/transactions/history${qs ? `?${qs}` : ""}`
            );
            setItems(res?.items || []);
            if (res?.summary) setSummary(res.summary);
        } catch (err) {
            setError(err?.message || "Failed to load transaction history.");
        } finally {
            setLoading(false);
        }
    }, [search, typeFilter, statusFilter, dateFrom, dateTo]);

    useEffect(() => {
        const timer = setTimeout(fetchHistory, 200);
        return () => clearTimeout(timer);
    }, [fetchHistory]);

    return (
        <StaffLayout
            title="Transaction History"
            icon={History}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Transactions", path: "/admin/transactions/history" },
                { label: "Transaction History" },
            ]}
            subtitle="Executive oversight ledger across deposits, withdrawals, repayments, shares, and reversals"
            headerActions={
                <button
                    type="button"
                    disabled={items.length === 0}
                    onClick={() => exportCsv(items)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:opacity-50 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                >
                    <Download className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                    Export Ledger
                </button>
            }
            onSearch={setSearch}
        >
            <div className="space-y-5">
                {/* Admin Summary KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#95ACD4]">
                                Posted Inflows
                            </p>
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-950/60 dark:text-emerald-300">
                                <ArrowDownLeft className="h-4 w-4" />
                            </span>
                        </div>
                        <p className="mt-2 tabular-nums text-xl font-bold text-[#0F294A] dark:text-white">
                            {formatKsh(summary.total_inflows)}
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-[#95ACD4]">
                            Contributions, repayments, shares &amp; fees
                        </p>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#95ACD4]">
                                Posted Outflows
                            </p>
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#BF0715] dark:bg-rose-950/60 dark:text-rose-300">
                                <ArrowUpRight className="h-4 w-4" />
                            </span>
                        </div>
                        <p className="mt-2 tabular-nums text-xl font-bold text-[#0F294A] dark:text-white">
                            {formatKsh(summary.total_outflows)}
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-[#95ACD4]">
                            Withdrawals, disbursements &amp; dividends
                        </p>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#95ACD4]">
                                Net Cash Flow
                            </p>
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F0FA] text-[#1D5BB8] dark:bg-blue-950/60 dark:text-blue-300">
                                <Scale className="h-4 w-4" />
                            </span>
                        </div>
                        <p
                            className={`mt-2 tabular-nums text-xl font-bold ${summary.net_flow >= 0
                                    ? "text-[#006D30] dark:text-emerald-400"
                                    : "text-[#BF0715] dark:text-rose-400"
                                }`}
                        >
                            {summary.net_flow >= 0 ? "+" : ""}
                            {formatKsh(summary.net_flow)}
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-[#95ACD4]">
                            {summary.posted_count} posted of {summary.total_count} records
                        </p>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] dark:text-[#95ACD4]">
                                Pending / Reversed
                            </p>
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-950/60 dark:text-amber-300">
                                <AlertTriangle className="h-4 w-4" />
                            </span>
                        </div>
                        <p className="mt-2 tabular-nums text-xl font-bold text-[#0F294A] dark:text-white">
                            {summary.pending_count}{" "}
                            <span className="text-sm font-medium text-[#64748B] dark:text-[#95ACD4]">
                                pending · {summary.reversed_count} reversed
                            </span>
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-[#95ACD4]">
                            Items requiring review or corrected
                        </p>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:w-72">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search ID, ref, member, or staff..."
                            className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white dark:placeholder-[#95ACD4]"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                        >
                            <option value="All">All Types</option>
                            <option value="CONTRIBUTION">Savings Contribution</option>
                            <option value="SHARE_PURCHASE">Share Purchase</option>
                            <option value="LOAN_REPAYMENT">Loan Repayment</option>
                            <option value="WITHDRAWAL">Withdrawal</option>
                            <option value="LOAN_DISBURSEMENT">Loan Disbursement</option>
                            <option value="DIVIDEND">Dividend</option>
                            <option value="REVERSAL">Reversal</option>
                            <option value="ADJUSTMENT">Adjustment</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                        >
                            <option value="All">All Statuses</option>
                            <option value="POSTED">Posted</option>
                            <option value="PENDING">Pending</option>
                            <option value="REVERSED">Reversed</option>
                            <option value="REJECTED">Rejected</option>
                        </select>

                        <input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                        />
                        <input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            className="h-10 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#0F294A] dark:text-white"
                        />
                    </div>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-200 bg-[#FEE2E2] px-4 py-3 text-sm text-[#93000B] dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
                        {error}
                    </div>
                )}

                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-[13px]">
                            <thead>
                                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                    <th className="px-5 py-3.5">TXN ID</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5">Type</th>
                                    <th className="px-5 py-3.5">Member</th>
                                    <th className="px-5 py-3.5">Channel</th>
                                    <th className="px-5 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1D5BB8]" />
                                            Loading transaction ledger...
                                        </td>
                                    </tr>
                                ) : items.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-5 py-10 text-center text-sm text-[#64748B] dark:text-[#95ACD4]"
                                        >
                                            No transactions match your current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((tx) => (
                                        <tr
                                            key={tx.id}
                                            className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                        >
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 font-semibold text-[#1D5BB8] dark:text-[#60A5FA]">
                                                {tx.ref}
                                                <p className="text-[11px] font-normal text-[#64748B] dark:text-[#95ACD4]">
                                                    {tx.external_reference}
                                                </p>
                                            </td>
                                            <td className="tabular-nums whitespace-nowrap px-5 py-4 text-[#475569] dark:text-[#95ACD4]">
                                                {formatDateEAT(tx.date)}
                                                <p className="text-[11px] text-[#64748B] dark:text-[#95ACD4]">
                                                    By {tx.staff}
                                                </p>
                                            </td>
                                            <td className="px-5 py-4 font-medium text-[#0F294A] dark:text-white">
                                                {tx.type}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {tx.member}
                                            </td>
                                            <td className="px-5 py-4 text-[#475569] dark:text-[#C8D6EE]">
                                                {tx.channel}
                                            </td>
                                            <td
                                                className={`tabular-nums whitespace-nowrap px-5 py-4 text-right font-semibold ${tx.direction === "in"
                                                        ? "text-[#006D30] dark:text-emerald-400"
                                                        : "text-[#BF0715] dark:text-rose-400"
                                                    }`}
                                            >
                                                {tx.direction === "in" ? "+" : "-"}{" "}
                                                {formatKsh(tx.amount)}
                                            </td>
                                            <td className="px-5 py-4">
                                                <span
                                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[tx.status] ||
                                                        "bg-slate-100 text-slate-600"
                                                        }`}
                                                >
                                                    {tx.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}