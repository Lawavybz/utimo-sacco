import { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, Loader2, Printer } from "lucide-react";
import StaffLayout from "../../components/StaffLayout";
import { apiRequest } from "../../api/client";

const TABS = [
    { id: "members", label: "Member Reports" },
    { id: "savings", label: "Savings & Shares" },
    { id: "loans", label: "Loan Portfolio & Arrears" },
    { id: "financial", label: "Financial Reports" },
    { id: "risk", label: "Risk Reports" },
];

function getDefaultDates() {
    const today = new Date();
    const start = new Date(today);
    start.setDate(today.getDate() - 90);
    const fmt = (d) => d.toISOString().slice(0, 10);
    return { from: fmt(start), to: fmt(today) };
}

function escapeCsvCell(value) {
    const text = String(value ?? "");
    if (text.includes(",") || text.includes('"') || text.includes("\n")) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getErrorMessage(err) {
    if (!err) return "Failed to load report data.";
    if (typeof err === "string") return err;
    if (typeof err.detail === "string") return err.detail;
    if (typeof err.message === "string") return err.message;
    return "Failed to load report data.";
}

export default function ReportsPage({ initialTab = "loans" }) {
    const defaults = getDefaultDates();
    const [activeTab, setActiveTab] = useState(initialTab);
    const [dateFrom, setDateFrom] = useState(defaults.from);
    const [dateTo, setDateTo] = useState(defaults.to);
    const [productId, setProductId] = useState("");
    const [appliedFilters, setAppliedFilters] = useState({
        dateFrom: defaults.from,
        dateTo: defaults.to,
        productId: "",
    });

    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    const loadReport = useCallback(async (tab, filters) => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({
                tab,
                date_from: filters.dateFrom,
                date_to: filters.dateTo,
            });
            if (filters.productId) {
                params.set("product_id", filters.productId);
            }
            const data = await apiRequest(`/api/admin/reports?${params.toString()}`);
            setReport(data);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadReport(activeTab, appliedFilters);
    }, [activeTab, appliedFilters, loadReport]);

    const handleApplyFilters = () => {
        if (dateFrom && dateTo && dateFrom > dateTo) {
            setError("Date From cannot be after Date To.");
            return;
        }
        setAppliedFilters({ dateFrom, dateTo, productId });
    };

    const handlePrint = () => {
        if (!report || !report.columns?.length) return;

        const filterText = productFilterEnabled
            ? report.product_label || "All Loan Products"
            : "All Records";

        const headerCells = report.columns
            .map(
                (col, idx) =>
                    `<th class="${idx > 0 ? "num" : ""}">${escapeHtml(col)}</th>`
            )
            .join("");

        const bodyRows =
            report.rows?.length > 0
                ? report.rows
                    .map(
                        (row) => `
                            <tr>
                                ${row
                                .map(
                                    (cell, idx) =>
                                        `<td class="${idx === 0 ? "label" : "num"
                                        }">${escapeHtml(cell)}</td>`
                                )
                                .join("")}
                            </tr>`
                    )
                    .join("")
                : `<tr><td colspan="${report.columns.length}" class="empty">No records found for this period.</td></tr>`;

        const totalsRow = report.totals?.length
            ? `<tfoot>
                <tr>
                    ${report.totals
                .map(
                    (cell, idx) =>
                        `<td class="${idx === 0 ? "" : "num"}">${escapeHtml(
                            cell
                        )}</td>`
                )
                .join("")}
                </tr>
            </tfoot>`
            : "";

        const html = `<!doctype html>
<html>
<head>
    <meta charset="utf-8" />
    <title>${escapeHtml(report.title)}</title>
    <style>
        @page { size: A4 landscape; margin: 14mm; }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: "Segoe UI", Arial, sans-serif;
            color: #0F294A;
            background: #FFFFFF;
            font-size: 12px;
        }
        .sheet-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 16px;
            border-bottom: 2px solid #0F294A;
            padding-bottom: 12px;
            margin-bottom: 16px;
        }
        .eyebrow {
            margin: 0 0 4px;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: #1D5BB8;
        }
        h1 {
            margin: 0 0 4px;
            font-size: 18px;
            font-weight: 700;
            color: #0F294A;
        }
        .meta {
            margin: 0;
            font-size: 11px;
            color: #475569;
            font-variant-numeric: tabular-nums;
        }
        .meta-right {
            text-align: right;
            line-height: 1.5;
            white-space: nowrap;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        thead th {
            background: #F1F5F9;
            color: #334155;
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            text-align: left;
            padding: 9px 10px;
            border-top: 1px solid #CBD5E1;
            border-bottom: 1px solid #CBD5E1;
        }
        tbody td {
            padding: 9px 10px;
            border-bottom: 1px solid #E2E8F0;
            color: #334155;
            vertical-align: top;
        }
        tbody td.label {
            font-weight: 600;
            color: #0F294A;
        }
        tbody td.empty {
            text-align: center;
            color: #64748B;
            padding: 24px;
        }
        tfoot td {
            padding: 10px;
            background: #EFF4FF;
            border-top: 2px solid #94A3B8;
            border-bottom: 1px solid #94A3B8;
            font-weight: 700;
            color: #0F294A;
        }
        .num {
            text-align: right;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }
        tr { page-break-inside: avoid; }
        .footer {
            margin-top: 16px;
            font-size: 10px;
            color: #64748B;
            display: flex;
            justify-content: space-between;
        }
    </style>
</head>
<body>
    <div class="sheet-header">
        <div>
            <p class="eyebrow">Utimo SACCO Ltd &mdash; Official Report</p>
            <h1>${escapeHtml(report.title)}</h1>
            <p class="meta">Date Range: ${escapeHtml(report.date_from)} &ndash; ${escapeHtml(report.date_to)} &middot; Filter: ${escapeHtml(filterText)}</p>
        </div>
        <div class="meta meta-right">
            <div>Generated: ${escapeHtml(report.generated_at)}</div>
            <div>Prepared by: ${escapeHtml(report.prepared_by)}</div>
        </div>
    </div>

    <table>
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
        ${totalsRow}
    </table>

    <div class="footer">
        <span>Utimo SACCO Admin Console</span>
        <span>Confidential &mdash; Internal Use</span>
    </div>
</body>
</html>`;

        const iframe = document.createElement("iframe");
        iframe.style.position = "fixed";
        iframe.style.right = "0";
        iframe.style.bottom = "0";
        iframe.style.width = "0";
        iframe.style.height = "0";
        iframe.style.border = "0";
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();

        iframe.onload = () => {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
            setTimeout(() => {
                document.body.removeChild(iframe);
            }, 1000);
        };
    };

    const handleExportCsv = () => {
        if (!report || !report.columns?.length) return;

        const filterText = productFilterEnabled
            ? report.product_label || "All Loan Products"
            : "All Records";

        const metaLines = [
            ["Organization", "Utimo SACCO Ltd"],
            ["Report", report.title],
            ["Date Range", `${report.date_from} to ${report.date_to}`],
            ["Filter", filterText],
            ["Generated", report.generated_at],
            ["Prepared By", report.prepared_by],
        ].map((row) => row.map(escapeCsvCell).join(","));

        const tableLines = [
            report.columns.map(escapeCsvCell).join(","),
            ...(report.rows || []).map((row) => row.map(escapeCsvCell).join(",")),
        ];
        if (report.totals?.length) {
            tableLines.push(report.totals.map(escapeCsvCell).join(","));
        }

        const csvContent = "\uFEFF" + [...metaLines, "", ...tableLines].join("\r\n");
        const blob = new Blob([csvContent], {
            type: "text/csv;charset=utf-8;",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `utimo-sacco-${activeTab}-report-${report.date_from}-to-${report.date_to}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const currentTitle =
        report?.title || TABS.find((t) => t.id === activeTab)?.label || "Reports";
    const loanProducts = report?.loan_products || [];
    const productFilterEnabled = activeTab === "loans" || activeTab === "risk";

    return (
        <StaffLayout
            title="Operational & Regulatory Reports"
            icon={BarChart3}
            breadcrumbs={[
                { label: "Dashboard", path: "/admin/dashboard" },
                { label: "Reports", path: "/admin/reports/loans" },
                { label: currentTitle },
            ]}
            subtitle="Generate, preview, print, and export SACCO financial and risk reports"
            headerActions={
                <>
                   <button
                        type="button"
                        onClick={handlePrint}
                        disabled={loading || !report}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F294A] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm dark:border-white/15 dark:bg-[#183152] dark:text-white"
                    >
                        <Printer className="h-4 w-4 text-[#475569] dark:text-[#95ACD4]" />
                        Print Report
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={loading || !report}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                    >
                        <Download className="h-4 w-4" />
                        Export CSV
                    </button>
                </>
            }
        >
            <div className="space-y-5">
                {/* Report Category Tabs */}
                <div className="flex flex-wrap gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    {TABS.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-[13px] ${activeTab === tab.id
                                ? "bg-[#E6F0FA] text-[#002E6A] dark:bg-[#1D5BB8] dark:text-white"
                                : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F294A] dark:text-[#C8D6EE] dark:hover:bg-[#183152]"
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Date & Filter Card */}
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5 dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Date From
                            </span>
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Date To
                            </span>
                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                className="tabular-nums h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            />
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-[#0F294A] dark:text-[#EBF1FF]">
                                Product Filter
                            </span>
                            <select
                                value={productId}
                                onChange={(e) => setProductId(e.target.value)}
                                disabled={!productFilterEnabled}
                                className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F294A] outline-none focus:border-[#1D5BB8] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-[#183152] dark:text-white"
                            >
                                <option value="">All Loan Products</option>
                                {loanProducts.map((product) => (
                                    <option
                                        key={product.loan_product_id}
                                        value={String(product.loan_product_id)}
                                    >
                                        {product.product_name}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <button
                            type="button"
                            onClick={handleApplyFilters}
                            disabled={loading}
                            className="h-10 rounded-lg bg-[#1D5BB8] px-4 text-sm font-medium text-white shadow-xs hover:bg-[#004395] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading ? "Loading..." : "Apply Filters"}
                        </button>
                    </div>
                </section>

                {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                        {error}
                    </div>
                )}

                {/* Official Report Sheet */}
                <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs dark:border-[#1E3A5F] dark:bg-[#0F294A]">
                    <div className="flex flex-col justify-between gap-3 border-b border-[#E2E8F0] px-5 py-5 sm:flex-row sm:items-start dark:border-[#1E3A5F]">
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1D5BB8] dark:text-[#60A5FA]">
                                Utimo SACCO Ltd &mdash; Official Report
                            </p>
                            <h2 className="mt-0.5 text-lg font-bold text-[#0F294A] dark:text-white">
                                {currentTitle}
                            </h2>
                            <p className="tabular-nums mt-0.5 text-xs text-[#475569] dark:text-[#95ACD4]">
                                Date Range: {report?.date_from || appliedFilters.dateFrom}{" "}
                                &ndash; {report?.date_to || appliedFilters.dateTo} &middot;
                                Filter:{" "}
                                {productFilterEnabled
                                    ? report?.product_label || "All Loan Products"
                                    : "All Records"}
                            </p>
                        </div>
                        <div className="tabular-nums text-left text-xs text-[#475569] sm:text-right dark:text-[#95ACD4]">
                            <p>Generated: {report?.generated_at || "—"}</p>
                            <p>Prepared by: {report?.prepared_by || "Administrator"}</p>
                            <p className="font-semibold text-[#0F294A] dark:text-white">
                                Page 1 of 1
                            </p>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        {loading ? (
                            <div className="flex items-center justify-center gap-2 px-5 py-14 text-sm text-[#475569] dark:text-[#95ACD4]">
                                <Loader2 className="h-4 w-4 animate-spin text-[#1D5BB8]" />
                                Generating report...
                            </div>
                        ) : !report || report.columns?.length === 0 ? (
                            <div className="px-5 py-14 text-center text-sm text-[#475569] dark:text-[#95ACD4]">
                                No report data available for the selected filters.
                            </div>
                        ) : (
                            <table className="w-full min-w-[740px] border-collapse text-left text-xs sm:text-[13px]">
                                <thead>
                                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#475569] dark:border-[#1E3A5F] dark:bg-[#183152]/60 dark:text-[#95ACD4]">
                                        {report.columns.map((col, idx) => (
                                            <th
                                                key={col}
                                                className={`px-5 py-3.5 ${idx > 0 ? "text-right" : ""}`}
                                            >
                                                {col}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E3A5F]">
                                    {report.rows.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={report.columns.length}
                                                className="px-5 py-10 text-center text-[#475569] dark:text-[#95ACD4]"
                                            >
                                                No records found for this period.
                                            </td>
                                        </tr>
                                    ) : (
                                        report.rows.map((row, rowIdx) => (
                                            <tr
                                                key={`${row[0]}-${rowIdx}`}
                                                className="transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#183152]/40"
                                            >
                                                {row.map((cell, idx) => (
                                                    <td
                                                        key={`${row[0]}-${rowIdx}-${idx}`}
                                                        className={`whitespace-nowrap px-5 py-3.5 ${idx === 0
                                                            ? "font-semibold text-[#0F294A] dark:text-white"
                                                            : "tabular-nums text-right text-[#475569] dark:text-[#C8D6EE]"
                                                            }`}
                                                    >
                                                        {cell}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                {report.totals?.length > 0 && (
                                    <tfoot>
                                        <tr className="border-t-2 border-[#CBD5E1] bg-[#EFF4FF] font-bold text-[#0F294A] dark:border-white/20 dark:bg-[#183152] dark:text-white">
                                            {report.totals.map((cell, idx) => (
                                                <td
                                                    key={`total-${idx}`}
                                                    className={`whitespace-nowrap px-5 py-3.5 ${idx === 0 ? "" : "tabular-nums text-right"
                                                        }`}
                                                >
                                                    {cell}
                                                </td>
                                            ))}
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        )}
                    </div>
                </section>
            </div>
        </StaffLayout>
    );
}