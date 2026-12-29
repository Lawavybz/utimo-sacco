import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Search,
    Printer,
    Download,
    RefreshCw,
    Loader2,
    X,
    ChevronLeft,
    ChevronRight,
    ArrowRight,
} from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

function formatKSh(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        maximumFractionDigits: 2,
    })}`;
}

function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

function getTodayEAT() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Nairobi",
    }).format(new Date());
}

function getMonthStartEAT() {
    const today = getTodayEAT();
    return `${today.slice(0, 7)}-01`;
}

function formatApiError(err, fallback) {
    const raw = err?.message || err?.detail;
    if (typeof raw === "string" && raw && raw !== "[object Object]") {
        return raw;
    }
    if (Array.isArray(raw) && raw.length > 0) {
        return raw
            .map((e) => e?.msg || e?.message || String(e))
            .join(" · ");
    }
    return fallback;
}

const STATUS_BADGE = {
    POSTED: "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
    PENDING: "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    REJECTED: "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
    REVERSED: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};

const STATUS_LABEL = {
    POSTED: "Posted",
    PENDING: "Pending",
    REJECTED: "Rejected",
    REVERSED: "Reversed",
};

function getActionLabel(tx) {
    if (
        tx.status === "PENDING" ||
        tx.raw_type === "REVERSAL" ||
        tx.raw_type === "ADJUSTMENT"
    ) {
        return "Review";
    }
    return "Details";
}

function printTransactions(rows, dateFrom, dateTo) {
    const bodyRows = rows
        .map(
            (tx) => `<tr>
                <td>${formatDateTime(tx.date)}</td>
                <td>${tx.ref}</td>
                <td>${tx.member}</td>
                <td>${tx.account}</td>
                <td>${tx.type}</td>
                <td class="num">${formatKSh(tx.amount)}</td>
                <td>${tx.channel}</td>
                <td>${STATUS_LABEL[tx.status] || tx.status}</td>
                <td>${tx.staff}</td>
            </tr>`
        )
        .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Transaction History — Utimo SACCO</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0F294A; padding: 24px; }
    h1 { font-size: 18px; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin: 4px 0 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { text-align: left; background: #F1F5F9; padding: 8px 6px; border-bottom: 2px solid #CBD5E1; }
    td { padding: 7px 6px; border-bottom: 1px solid #E2E8F0; }
    .num { text-align: right; font-weight: 600; }
  </style>
</head>
<body>
  <h1>Utimo Matatu SACCO Ltd — Transaction Ledger</h1>
  <p class="sub">Period: ${dateFrom || "All"} to ${dateTo || "All"} · ${rows.length} entries</p>
  <table>
    <thead>
      <tr>
        <th>Date &amp; Time</th>
        <th>Ref</th>
        <th>Member</th>
        <th>Account / Loan</th>
        <th>Type</th>
        <th class="num">Amount</th>
        <th>Channel</th>
        <th>Status</th>
        <th>Recorded By</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

    const win = window.open("", "_blank", "width=1024,height=720");
    if (!win) {
        window.print();
        return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
}

function printSingleTransaction(detail) {
    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Transaction ${detail.transaction_number} — Utimo SACCO</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0F294A; padding: 32px; max-width: 640px; margin: 0 auto; }
    .header { border-bottom: 2px solid #0F294A; padding-bottom: 12px; margin-bottom: 20px; }
    .brand { font-size: 18px; font-weight: 700; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin: 4px 0 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    td { padding: 9px 6px; border-bottom: 1px solid #E2E8F0; font-size: 13px; }
    td.label { color: #475569; width: 42%; }
    td.val { font-weight: 600; text-align: right; }
    .amount td.val { color: #1D5BB8; font-size: 16px; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748B; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <p class="brand">Utimo Matatu SACCO Ltd</p>
    <p class="sub">Transaction Voucher · Finance &amp; Accounts</p>
  </div>
  <table>
    <tr><td class="label">Transaction Reference</td><td class="val">${detail.transaction_number}</td></tr>
    <tr><td class="label">Type</td><td class="val">${detail.type_label}</td></tr>
    <tr><td class="label">Status</td><td class="val">${STATUS_LABEL[detail.status] || detail.status}</td></tr>
    <tr><td class="label">Member</td><td class="val">${detail.member_name}${detail.member_number ? ` (${detail.member_number})` : ""}</td></tr>
    <tr class="amount"><td class="label">Amount</td><td class="val">${formatKSh(detail.amount)}</td></tr>
    <tr><td class="label">Channel</td><td class="val">${detail.channel}</td></tr>
    <tr><td class="label">External Reference</td><td class="val">${detail.external_reference || "—"}</td></tr>
    <tr><td class="label">Date &amp; Time</td><td class="val">${formatDateTime(detail.transaction_date)}</td></tr>
    <tr><td class="label">Recorded By</td><td class="val">${detail.staff_name || "System"}</td></tr>
    <tr><td class="label">Description</td><td class="val">${detail.description || "—"}</td></tr>
  </table>
  <p class="footer">System-generated voucher · Immutable Ledger Record · Utimo SACCO</p>
</body>
</html>`;

    const win = window.open("", "_blank", "width=720,height=680");
    if (!win) {
        window.print();
        return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
}

function escapeCsvCell(value) {
    const str = String(value ?? "");
    if (/[",\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export default function FinanceTransactionHistoryPage() {
    const toast = useToast();

    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [channelFilter, setChannelFilter] = useState("All");
    const [staffFilter, setStaffFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState(getMonthStartEAT);
    const [dateTo, setDateTo] = useState(getTodayEAT);

    const [pageSize, setPageSize] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Modal state
    const [activeRef, setActiveRef] = useState(null);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");

    const fetchTransactions = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            if (search.trim()) params.set("search", search.trim());
            if (typeFilter !== "All") params.set("transaction_type", typeFilter);
            if (statusFilter !== "All") params.set("status", statusFilter);
            if (channelFilter !== "All") params.set("channel", channelFilter);
            if (staffFilter !== "All") params.set("staff", staffFilter);
            if (dateFrom) params.set("date_from", dateFrom);
            if (dateTo) params.set("date_to", dateTo);
            params.set("limit", "500");

            const res = await apiRequest(`/api/finance/transactions?${params.toString()}`);
            setItems(res?.items || []);
            setCurrentPage(1);
        } catch (err) {
            const msg = formatApiError(err, "Failed to load transaction history.");
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [search, typeFilter, statusFilter, channelFilter, staffFilter, dateFrom, dateTo]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchTransactions();
        }, 250);
        return () => clearTimeout(timer);
    }, [fetchTransactions]);

    const openDetailModal = useCallback(async (txRef) => {
        setActiveRef(txRef);
        setDetail(null);
        setDetailError("");
        setDetailLoading(true);
        try {
            const res = await apiRequest(
                `/api/finance/transactions/${encodeURIComponent(txRef)}`
            );
            setDetail(res);
        } catch (err) {
            const msg = formatApiError(err, "Could not load transaction details.");
            setDetailError(msg);
        } finally {
            setDetailLoading(false);
        }
    }, []);

    const closeDetailModal = useCallback(() => {
        setActiveRef(null);
        setDetail(null);
        setDetailError("");
    }, []);

    useEffect(() => {
        if (!activeRef) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape") closeDetailModal();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [activeRef, closeDetailModal]);

    const staffOptions = useMemo(() => {
        const unique = new Set(items.map((tx) => tx.staff).filter(Boolean));
        if (staffFilter !== "All") unique.add(staffFilter);
        return Array.from(unique).sort();
    }, [items, staffFilter]);

    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const paginatedItems = items.slice(startIndex, startIndex + pageSize);
    const showFrom = items.length === 0 ? 0 : startIndex + 1;
    const showTo = Math.min(startIndex + pageSize, items.length);

    const handleReset = () => {
        setSearch("");
        setTypeFilter("All");
        setStatusFilter("All");
        setChannelFilter("All");
        setStaffFilter("All");
        setDateFrom(getMonthStartEAT());
        setDateTo(getTodayEAT());
        setCurrentPage(1);
    };

    const handleExportCsv = () => {
        if (items.length === 0) {
            toast.warning("Nothing to Export", "There are no matching transactions to export.");
            return;
        }
        const headers = [
            "Date",
            "Reference",
            "External Reference",
            "Member",
            "Account / Loan",
            "Type",
            "Amount (KSh)",
            "Channel",
            "Status",
            "Recorded By",
        ];
        const rows = items.map((tx) => [
            formatDateTime(tx.date),
            tx.ref,
            tx.external_reference || "",
            tx.member,
            tx.account,
            tx.type,
            tx.amount,
            tx.channel,
            STATUS_LABEL[tx.status] || tx.status,
            tx.staff,
        ]);
        const csv = [headers, ...rows]
            .map((r) => r.map(escapeCsvCell).join(","))
            .join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `utimo-transactions-${dateFrom || "all"}-to-${dateTo || "all"}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        toast.success("CSV Exported", `Downloaded ${items.length} transaction rows.`);
    };

    return (
        <FinanceLayout title="Transaction History">
            {/* Action Bar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {loading
                        ? "Loading ledger entries..."
                        : `Showing ${showFrom}–${showTo} of ${items.length} transaction${items.length === 1 ? "" : "s"}`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        Rows:
                        <select
                            value={pageSize}
                            onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        >
                            <option value={5}>5</option>
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                        </select>
                    </label>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Reset
                    </button>
                    <button
                        type="button"
                        onClick={() => printTransactions(items, dateFrom, dateTo)}
                        disabled={items.length === 0}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 cursor-pointer disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-4 w-4" />
                        Print
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={items.length === 0}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] cursor-pointer disabled:opacity-60"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </div>
            </div>

            {error && (
                <AlertBanner
                    type="error"
                    title="Could not load transactions"
                    message={error}
                    actionLabel="Retry"
                    onAction={fetchTransactions}
                    className="mb-4"
                />
            )}

            {/* Filters */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3 dark:border-slate-800 dark:bg-slate-900">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search reference, member no., or staff user..."
                            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>
                    <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Type: All</option>
                        <option value="CONTRIBUTION">Savings Contribution</option>
                        <option value="SHARE_PURCHASE">Share Capital Purchase</option>
                        <option value="WITHDRAWAL">Permitted Withdrawal</option>
                        <option value="LOAN_REPAYMENT">Loan Repayment</option>
                        <option value="LOAN_DISBURSEMENT">Loan Disbursement</option>
                        <option value="REVERSAL">Reversal Request</option>
                        <option value="ADJUSTMENT">Adjustment Entry</option>
                    </select>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Status: All</option>
                        <option value="POSTED">Posted</option>
                        <option value="PENDING">Pending</option>
                        <option value="REJECTED">Rejected</option>
                        <option value="REVERSED">Reversed</option>
                    </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
                    <select
                        value={channelFilter}
                        onChange={(e) => setChannelFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Channel: All</option>
                        <option value="M-Pesa Paybill">M-Pesa Paybill</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Cash Drawer (HQ)">Cash Drawer (HQ)</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Internal">Internal</option>
                    </select>
                    <select
                        value={staffFilter}
                        onChange={(e) => setStaffFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                        <option value="All">Staff: All</option>
                        {staffOptions.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>
                    <input
                        type="date"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                        type="date"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                </div>
            </section>

            {/* Table */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-4 py-3">Date &amp; Time</th>
                                <th className="px-4 py-3">Ref</th>
                                <th className="px-4 py-3">Member</th>
                                <th className="px-4 py-3">Account / Loan</th>
                                <th className="px-4 py-3">Type</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3">Recorded By</th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan={10}
                                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Loading transactions...
                                        </span>
                                    </td>
                                </tr>
                            ) : paginatedItems.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={10}
                                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        No transactions match the selected filters.
                                    </td>
                                </tr>
                            ) : (
                                paginatedItems.map((tx) => (
                                    <tr
                                        key={tx.id}
                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                    >
                                        <td className="px-4 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                            {formatDateTime(tx.date)}
                                        </td>
                                        <td className="px-4 py-3.5 font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                            {tx.ref}
                                        </td>
                                        <td className="px-4 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                            {tx.member}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                                            {tx.account}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                                            {tx.type}
                                        </td>
                                        <td className="px-4 py-3.5 text-right font-semibold text-[#0F294A] tabular-nums whitespace-nowrap dark:text-white">
                                            {formatKSh(tx.amount)}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">
                                            {tx.channel}
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATUS_BADGE[tx.status] ||
                                                    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                    }`}
                                            >
                                                {STATUS_LABEL[tx.status] || tx.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap dark:text-slate-400">
                                            {tx.staff}
                                        </td>
                                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => openDetailModal(tx.ref)}
                                                className="font-semibold text-[#1D5BB8] hover:text-[#004395] cursor-pointer dark:text-blue-400"
                                            >
                                                {getActionLabel(tx)}
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                {!loading && items.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[#F8FAFC] px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                            Showing <strong>{showFrom}</strong>–<strong>{showTo}</strong> of{" "}
                            <strong>{items.length}</strong> entries · Page{" "}
                            <strong>{safePage}</strong> of <strong>{totalPages}</strong>
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                Previous
                            </button>
                            <button
                                type="button"
                                disabled={safePage >= totalPages}
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                Next
                                <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </section>

            {/* Transaction Detail Modal */}
            {activeRef && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="tx-detail-modal-title"
                    onClick={closeDetailModal}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                            <div>
                                <h3
                                    id="tx-detail-modal-title"
                                    className="text-base font-bold text-[#0F294A] tabular-nums dark:text-white"
                                >
                                    {activeRef}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Ledger Transaction Details
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeDetailModal}
                                aria-label="Close modal"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="max-h-[70vh] overflow-y-auto px-6 py-5 space-y-4">
                            {detailLoading ? (
                                <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    Loading transaction details...
                                </div>
                            ) : detailError ? (
                                <AlertBanner
                                    type="error"
                                    title="Could not load details"
                                    message={detailError}
                                    actionLabel="Retry"
                                    onAction={() => openDetailModal(activeRef)}
                                />
                            ) : detail ? (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] p-4 border border-slate-200 dark:bg-slate-800/60 dark:border-slate-700">
                                        <div>
                                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                {detail.type_label}
                                            </p>
                                            <p className="mt-0.5 text-2xl font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                                {formatKSh(detail.amount)}
                                            </p>
                                        </div>
                                        <span
                                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGE[detail.status] ||
                                                "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                                }`}
                                        >
                                            {STATUS_LABEL[detail.status] || detail.status}
                                        </span>
                                    </div>

                                    {detail.status === "PENDING" && (
                                        <AlertBanner
                                            type="pending"
                                            title="Awaiting Review / Approval"
                                            message={
                                                detail.transaction_type === "REVERSAL" ||
                                                    detail.transaction_type === "ADJUSTMENT"
                                                    ? "This correction entry requires supervisor review on the Reversals & Adjustments desk."
                                                    : "This transaction is pending approval and is excluded from posted balances."
                                            }
                                        />
                                    )}

                                    {detail.linked_correction && (
                                        <AlertBanner
                                            type="warning"
                                            title="Linked Correction Found"
                                            message={`${detail.linked_correction.transaction_number} (${STATUS_LABEL[detail.linked_correction.status] || detail.linked_correction.status}) for ${formatKSh(detail.linked_correction.amount)}.`}
                                        />
                                    )}

                                    <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                Member
                                            </dt>
                                            <dd className="font-semibold text-[#0F294A] text-right dark:text-white">
                                                {detail.member_name}
                                                {detail.member_number ? ` (${detail.member_number})` : ""}
                                            </dd>
                                        </div>
                                        {detail.member_number && (
                                            <div className="flex justify-between gap-4 py-2.5">
                                                <dt className="text-slate-500 dark:text-slate-400">
                                                    Member Savings Balance
                                                </dt>
                                                <dd className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {formatKSh(detail.member_savings_balance)}
                                                </dd>
                                            </div>
                                        )}
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                Date &amp; Time
                                            </dt>
                                            <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                                {formatDateTime(detail.transaction_date)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                Channel
                                            </dt>
                                            <dd className="font-medium text-[#0F294A] dark:text-white">
                                                {detail.channel}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                External Reference
                                            </dt>
                                            <dd className="font-medium tabular-nums text-[#0F294A] dark:text-white">
                                                {detail.external_reference || "—"}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                Recorded By
                                            </dt>
                                            <dd className="font-medium text-[#0F294A] dark:text-white">
                                                {detail.staff_name || "System"}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-slate-500 dark:text-slate-400">
                                                Description
                                            </dt>
                                            <dd className="max-w-xs text-right text-slate-700 dark:text-slate-300">
                                                {detail.description || "—"}
                                            </dd>
                                        </div>
                                    </dl>
                                </>
                            ) : null}
                        </div>

                        {/* Modal Footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-3.5 dark:border-slate-800">
                            <div>
                                {detail &&
                                    (detail.status === "POSTED" ||
                                        detail.transaction_type === "REVERSAL" ||
                                        detail.transaction_type === "ADJUSTMENT") && (
                                        <Link
                                            to="/finance/transactions/reversals"
                                            onClick={closeDetailModal}
                                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400"
                                        >
                                            {detail.status === "POSTED"
                                                ? "Request Reversal / Adjustment"
                                                : "Open in Reversals & Adjustments"}
                                            <ArrowRight className="h-3.5 w-3.5" />
                                        </Link>
                                    )}
                            </div>
                            <div className="flex items-center gap-2">
                                {detail && (
                                    <button
                                        type="button"
                                        onClick={() => printSingleTransaction(detail)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F294A] hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                                    >
                                        <Printer className="h-3.5 w-3.5" />
                                        Print Voucher
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={closeDetailModal}
                                    className="rounded-lg bg-[#1D5BB8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#004395] cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </FinanceLayout>
    );
}