import { useCallback, useEffect, useState } from "react";
import { Printer, Download, Loader2 } from "lucide-react";
import FinanceLayout from "../../components/FinanceLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../api/client";

const CATEGORIES = [
    "Daily Contributions & Collections",
    "Savings & Shares",
    "Loan Repayments",
    "Cash & Bank",
    "Reconciliation",
    "Income & Expenses",
    "Risk Reports (Informational Only)",
];

const CHANNELS = [
    { value: "All", label: "All Channels" },
    { value: "M-Pesa Paybill", label: "M-Pesa Paybill" },
    { value: "Bank Transfer", label: "Bank Transfer (KCB / Co-op)" },
    { value: "Cash Drawer (HQ)", label: "Cash Drawer (HQ)" },
    { value: "Cheque", label: "Cheque" },
    { value: "Internal", label: "Internal" },
];

function formatApiError(err, fallback = "Unable to load finance report.") {
    if (!err) return fallback;
    if (typeof err === "string") return err;
    if (Array.isArray(err.detail)) {
        return err.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
    }
    return err.detail || err.message || fallback;
}

function getDefaultDates() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return {
        from: `${y}-${m}-01`,
        to: `${y}-${m}-${d}`,
    };
}

function formatKSh(value) {
    const num = Number(value || 0);
    return `KSh ${num.toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

function formatDisplayDate(isoDate) {
    if (!isoDate) return "—";
    const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatGeneratedAt(isoTimestamp) {
    if (!isoTimestamp) return "—";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return isoTimestamp;
    const datePart = parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
    const timePart = parsed.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
    return `${datePart}, ${timePart} EAT`;
}

function escapeCsvCell(value) {
    const str = String(value ?? "");
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function slugify(value) {
    return String(value || "report")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export default function FinanceReportsPage() {
    const toast = useToast();
    const defaults = getDefaultDates();

    const [category, setCategory] = useState(CATEGORIES[0]);
    const [dateFrom, setDateFrom] = useState(defaults.from);
    const [dateTo, setDateTo] = useState(defaults.to);
    const [channel, setChannel] = useState("All");
    const [includePending, setIncludePending] = useState(false);

    const [appliedFilters, setAppliedFilters] = useState({
        category: CATEGORIES[0],
        dateFrom: defaults.from,
        dateTo: defaults.to,
        channel: "All",
        includePending: false,
    });

    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchReport = useCallback(async (filters) => {
        if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
            setError("Start date cannot be later than end date.");
            return;
        }

        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({
                category: filters.category,
                date_from: filters.dateFrom,
                date_to: filters.dateTo,
                channel: filters.channel,
                include_pending: String(filters.includePending),
            });
            const data = await apiRequest(`/api/finance/reports?${params.toString()}`);
            setReport(data);
            setAppliedFilters(filters);
        } catch (err) {
            setError(formatApiError(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchReport({
            category: CATEGORIES[0],
            dateFrom: defaults.from,
            dateTo: defaults.to,
            channel: "All",
            includePending: false,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchReport]);

    const handleCategoryClick = (nextCategory) => {
        setCategory(nextCategory);
        fetchReport({
            category: nextCategory,
            dateFrom,
            dateTo,
            channel,
            includePending,
        });
    };

    const handleApplyFilters = () => {
        fetchReport({
            category,
            dateFrom,
            dateTo,
            channel,
            includePending,
        });
    };

    const rows = report?.rows || [];
    const summary = report?.summary || {
        posted_total: 0,
        entry_count: 0,
        pending_count: 0,
        pending_amount: 0,
    };

    const channelLabel =
        CHANNELS.find((c) => c.value === appliedFilters.channel)?.label ||
        appliedFilters.channel;
    const scopeLabel = appliedFilters.includePending
        ? "Posted & Pending"
        : "Posted Only";
    const periodLabel = `${formatDisplayDate(
        report?.date_from || appliedFilters.dateFrom
    )} – ${formatDisplayDate(report?.date_to || appliedFilters.dateTo)}`;
    const generatedLabel = formatGeneratedAt(report?.generated_at);
    const preparedBy = report?.prepared_by || "Finance Officer";

    const handleExportCsv = () => {
        if (!rows.length) {
            toast.warning(
                "Nothing to export",
                "No report rows matched the selected filters."
            );
            return;
        }

        const headers = [
            "Collection Date",
            "Channel",
            "Entries",
            "Savings (KSh)",
            "Share Capital (KSh)",
            "Total Posted (KSh)",
        ];
        const csvLines = [
            headers.map(escapeCsvCell).join(","),
            ...rows.map((row) =>
                [
                    row.date,
                    row.channel,
                    row.entries,
                    row.savings,
                    row.shares,
                    row.total,
                ]
                    .map(escapeCsvCell)
                    .join(",")
            ),
        ];

        const blob = new Blob([csvLines.join("\r\n")], {
            type: "text/csv;charset=utf-8;",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `utimo-report-${slugify(appliedFilters.category)}-${report?.date_from || appliedFilters.dateFrom
            }-to-${report?.date_to || appliedFilters.dateTo}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        toast.success(
            "Report exported",
            `Downloaded CSV for ${appliedFilters.category}.`
        );
    };

    const handlePrint = () => {
        const win = window.open("", "_blank", "width=1000,height=750");
        if (!win) {
            toast.error(
                "Popup blocked",
                "Allow popups in your browser to print this report."
            );
            return;
        }

        const tableRowsHtml = rows.length
            ? rows
                .map(
                    (row) => `
                <tr>
                    <td>${escapeHtml(formatDisplayDate(row.date))}</td>
                    <td>${escapeHtml(row.channel)}</td>
                    <td class="num">${escapeHtml(row.entries)}</td>
                    <td class="num">${escapeHtml(formatKSh(row.savings))}</td>
                    <td class="num">${escapeHtml(formatKSh(row.shares))}</td>
                    <td class="num total">${escapeHtml(formatKSh(row.total))}</td>
                </tr>`
                )
                .join("")
            : `<tr><td colspan="6" class="empty">No transactions found for the selected filters.</td></tr>`;

        const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(appliedFilters.category)} Report — Utimo SACCO</title>
<style>
    * { box-sizing: border-box; }
    body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #0f294a;
        margin: 28px;
        background: #fff;
        font-size: 13px;
    }
    .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        padding-bottom: 16px;
        border-bottom: 2px solid #e2e8f0;
    }
    .brand { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 600; margin: 0; }
    h1 { font-size: 20px; margin: 4px 0; color: #0f294a; }
    .sub { font-size: 12px; color: #64748b; margin: 0; }
    .meta { text-align: right; font-size: 12px; color: #475569; line-height: 1.5; }
    .kpis {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
        margin: 20px 0;
    }
    .kpi {
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px 14px;
        background: #f8fafc;
    }
    .kpi-label { font-size: 11px; color: #64748b; margin: 0 0 4px; }
    .kpi-value { font-size: 17px; font-weight: 700; margin: 0; font-variant-numeric: tabular-nums; }
    .kpi-value.pending { color: #9b4500; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { padding: 9px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .total { font-weight: 700; color: #0f294a; }
    .empty { text-align: center; color: #64748b; padding: 24px; }
    .foot { margin-top: 16px; font-size: 11px; color: #64748b; }
    @media print {
        body { margin: 12px; }
    }
</style>
</head>
<body>
    <div class="header">
        <div>
            <p class="brand">Utimo Matatu SACCO Ltd · Finance &amp; Accounts</p>
            <h1>${escapeHtml(appliedFilters.category)} Report</h1>
            <p class="sub">Period: ${escapeHtml(periodLabel)} · Filters: ${escapeHtml(channelLabel)}, ${escapeHtml(scopeLabel)} · Currency: KSh</p>
        </div>
        <div class="meta">
            <div>Generated: <strong>${escapeHtml(generatedLabel)}</strong></div>
            <div>Prepared by: <strong>${escapeHtml(preparedBy)}</strong></div>
            <div>Page 1 of 1</div>
        </div>
    </div>

    <div class="kpis">
        <div class="kpi">
            <p class="kpi-label">${appliedFilters.includePending
                ? "Total (Posted & Pending)"
                : "Posted Total (Selected Period)"
            }</p>
            <p class="kpi-value">${escapeHtml(formatKSh(summary.posted_total))}</p>
        </div>
        <div class="kpi">
            <p class="kpi-label">${appliedFilters.includePending
                ? "Transaction Count"
                : "Posted Transaction Count"
            }</p>
            <p class="kpi-value">${escapeHtml(summary.entry_count)} Entries</p>
        </div>
        <div class="kpi">
            <p class="kpi-label">${appliedFilters.includePending
                ? "Pending Entries Included"
                : "Excluded Pending Entries"
            }</p>
            <p class="kpi-value pending">${escapeHtml(
                formatKSh(summary.pending_amount)
            )} (${escapeHtml(summary.pending_count)})</p>
        </div>
    </div>

    <table>
        <thead>
            <tr>
                <th>Collection Date</th>
                <th>Channel</th>
                <th class="num">Entries</th>
                <th class="num">Savings</th>
                <th class="num">Share Capital</th>
                <th class="num">Total Posted</th>
            </tr>
        </thead>
        <tbody>
            ${tableRowsHtml}
        </tbody>
    </table>

    <p class="foot">Risk reports, when selected, are informational only and exclude underwriting or committee controls.</p>
    <script>
        window.onload = function() {
            window.print();
        };
    </script>
</body>
</html>`;

        win.document.open();
        win.document.write(html);
        win.document.close();
    };

    return (
        <FinanceLayout title="Finance Reports">
            {error && (
                <div className="mb-4">
                    <AlertBanner
                        type="error"
                        title="Report Error"
                        message={error}
                        dismissible
                        onDismiss={() => setError("")}
                    />
                </div>
            )}

            {/* Category & Filter Card */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                        Select Report Category &amp; Filters
                    </h2>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        Currency:{" "}
                        <strong className="text-[#0F294A] dark:text-white">
                            KSh (Kenyan Shilling)
                        </strong>
                    </span>
                </div>

                <div className="mb-5 flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => handleCategoryClick(cat)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${category === cat
                                    ? "border-[#1D5BB8] bg-[#E6F0FA] text-[#1D5BB8] dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
                    <div>
                        <label
                            htmlFor="report-date-from"
                            className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                        >
                            From Date
                        </label>
                        <input
                            id="report-date-from"
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="report-date-to"
                            className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                        >
                            To Date
                        </label>
                        <input
                            id="report-date-to"
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                    </div>
                    <div>
                        <label
                            htmlFor="report-channel"
                            className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                        >
                            Channel / Account
                        </label>
                        <select
                            id="report-channel"
                            value={channel}
                            onChange={(e) => setChannel(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            {CHANNELS.map((c) => (
                                <option key={c.value} value={c.value}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label
                            htmlFor="report-scope"
                            className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                        >
                            Posting Scope
                        </label>
                        <select
                            id="report-scope"
                            value={includePending ? "all" : "posted"}
                            onChange={(e) =>
                                setIncludePending(e.target.value === "all")
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] focus:border-[#1D5BB8] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                            <option value="posted">Posted Transactions Only</option>
                            <option value="all">Include Pending Entries</option>
                        </select>
                    </div>
                    <button
                        type="button"
                        onClick={handleApplyFilters}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-60 cursor-pointer"
                    >
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {loading ? "Loading..." : "Apply Filters"}
                    </button>
                </div>
            </section>

            {/* Printable Report Preview */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Utimo Matatu SACCO Ltd · Finance &amp; Accounts
                        </p>
                        <h3 className="mt-1 text-lg font-bold text-[#0F294A] dark:text-white">
                            {appliedFilters.category} Report
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Period: {periodLabel} · Filters: {channelLabel},{" "}
                            {scopeLabel} · Currency: KSh
                        </p>
                    </div>
                    <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                        <p>
                            Generated:{" "}
                            <strong className="text-[#0F294A] dark:text-white">
                                {generatedLabel}
                            </strong>
                        </p>
                        <p>
                            Prepared by:{" "}
                            <strong className="text-[#0F294A] dark:text-white">
                                {preparedBy}
                            </strong>
                        </p>
                        <p>Page 1 of 1</p>
                    </div>
                </div>

                <div className="my-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {appliedFilters.includePending
                                ? "Total (Posted & Pending)"
                                : "Posted Total (Selected Period)"}
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#0F294A] tabular-nums dark:text-white">
                            {loading ? "—" : formatKSh(summary.posted_total)}
                        </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {appliedFilters.includePending
                                ? "Transaction Count"
                                : "Posted Transaction Count"}
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#0F294A] tabular-nums dark:text-white">
                            {loading ? "—" : `${summary.entry_count} Entries`}
                        </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {appliedFilters.includePending
                                ? "Pending Entries Included"
                                : "Excluded Pending Entries"}
                        </p>
                        <p className="mt-1 text-lg font-bold text-[#9B4500] tabular-nums dark:text-amber-300">
                            {loading
                                ? "—"
                                : `${formatKSh(summary.pending_amount)} (${summary.pending_count})`}
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-800">
                            <tr>
                                <th className="px-4 py-3">Collection Date</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3 text-right">Entries</th>
                                <th className="px-4 py-3 text-right">Savings</th>
                                <th className="px-4 py-3 text-right">
                                    Share Capital
                                </th>
                                <th className="px-4 py-3 text-right">
                                    Total Posted
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            Loading report data...
                                        </span>
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                                    >
                                        No transactions found for the selected
                                        date range and filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((row, idx) => (
                                    <tr
                                        key={`${row.date}-${row.channel}-${idx}`}
                                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                    >
                                        <td className="px-4 py-3 font-medium text-[#0F294A] tabular-nums dark:text-white">
                                            {formatDisplayDate(row.date)}
                                        </td>
                                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                            {row.channel}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                            {row.entries}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                            {formatKSh(row.savings)}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                            {formatKSh(row.shares)}
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold tabular-nums text-[#0F294A] dark:text-white">
                                            {formatKSh(row.total)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    Risk reports, when selected, are informational only and
                    exclude underwriting or committee controls.
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={handlePrint}
                        disabled={loading}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-4 w-4" />
                        Print Report
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={loading || rows.length === 0}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] disabled:opacity-60 cursor-pointer"
                    >
                        <Download className="h-4 w-4" />
                        Export Report
                    </button>
                </div>
            </section>
        </FinanceLayout>
    );
}