import { useCallback, useEffect, useMemo, useState } from "react";
import {
    BarChart3,
    CheckCircle2,
    SlidersHorizontal,
    XCircle,
    Printer,
    RefreshCw,
} from "lucide-react";
import CommitteeLayout from "../../components/CommitteeLayout";
import { apiRequest } from "../../api/client";

const OUTCOME_LABELS = {
    APPROVED: "Approved",
    ADJUSTED: "Adjusted",
    DECLINED: "Declined",
    RETURNED_FOR_CLARIFICATION: "Returned for Clarification",
};

function formatCurrency(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "KSh 0";
    }
    return `KSh ${Math.round(Number(value)).toLocaleString("en-KE")}`;
}

function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
}

function formatDateTime(dateObj) {
    return dateObj.toLocaleString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
}

function formatMonthKey(iso) {
    if (!iso) return { key: "unknown", label: "Unknown Period" };
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { key: "unknown", label: "Unknown Period" };
    const parts = new Intl.DateTimeFormat("en-KE", {
        year: "numeric",
        month: "2-digit",
        timeZone: "Africa/Nairobi",
    }).formatToParts(d);
    const year = parts.find((p) => p.type === "year")?.value || "0000";
    const month = parts.find((p) => p.type === "month")?.value || "00";
    const label = d.toLocaleDateString("en-KE", {
        month: "long",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
    return { key: `${year}-${month}`, label };
}

function formatRiskTier(tier) {
    if (!tier) return "Unclassified";
    return String(tier)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function buildPrintableReportHtml({ report, sittingPacks, generatedAt }) {
    const outcomeRows = (report.decisions_by_outcome || [])
        .map(
            (row) => `
            <tr>
                <td>${escapeHtml(OUTCOME_LABELS[row.outcome] || row.outcome)}</td>
                <td class="num">${escapeHtml(row.count)}</td>
                <td class="num">${escapeHtml(formatCurrency(row.total_approved))}</td>
            </tr>`
        )
        .join("");

    const tierRows = (report.decisions_by_risk_tier || [])
        .map(
            (row) => `
            <tr>
                <td>${escapeHtml(formatRiskTier(row.risk_tier))}</td>
                <td class="num">${escapeHtml(row.count)}</td>
            </tr>`
        )
        .join("");

    const packRows = (sittingPacks || [])
        .map(
            (pack) => `
            <tr>
                <td>${escapeHtml(pack.title)}</td>
                <td>${escapeHtml(pack.lastDate)}</td>
                <td class="num">${escapeHtml(pack.casesCount)}</td>
                <td class="num">${escapeHtml(formatCurrency(pack.approvedVolume))}</td>
            </tr>`
        )
        .join("");

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Utimo SACCO — Credit Committee Summary Report</title>
<style>
    * { box-sizing: border-box; }
    body {
        margin: 0;
        padding: 32px;
        font-family: "Segoe UI", Arial, sans-serif;
        color: #0F294A;
        background: #FFFFFF;
    }
    .doc-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        border-bottom: 2px solid #0F294A;
        padding-bottom: 14px;
        margin-bottom: 22px;
    }
    .brand {
        font-size: 20px;
        font-weight: 700;
        color: #0F294A;
        margin: 0;
    }
    .subtitle {
        font-size: 12px;
        color: #475569;
        margin: 4px 0 0;
    }
    .meta {
        text-align: right;
        font-size: 11px;
        color: #475569;
        line-height: 1.5;
    }
    .kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
        margin-bottom: 14px;
    }
    .kpi-card {
        border: 1px solid #CBD5E1;
        border-radius: 8px;
        padding: 12px 14px;
        background: #F8FAFC;
    }
    .kpi-label {
        font-size: 11px;
        color: #475569;
        font-weight: 600;
    }
    .kpi-value {
        font-size: 22px;
        font-weight: 700;
        color: #0F294A;
        margin-top: 4px;
        font-variant-numeric: tabular-nums;
    }
    .summary-bar {
        display: flex;
        gap: 24px;
        padding: 10px 14px;
        border: 1px solid #CBD5E1;
        border-radius: 8px;
        margin-bottom: 22px;
        font-size: 12px;
        color: #334155;
        background: #FFFFFF;
    }
    .summary-bar strong { color: #0F294A; }
    .two-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 18px;
        margin-bottom: 22px;
    }
    h2 {
        font-size: 13px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #0F294A;
        margin: 0 0 8px;
    }
    table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
        border: 1px solid #CBD5E1;
    }
    th, td {
        padding: 8px 10px;
        border-bottom: 1px solid #E2E8F0;
        text-align: left;
    }
    th {
        background: #F1F5F9;
        color: #334155;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
    }
    .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
    }
    .empty {
        color: #64748B;
        font-style: italic;
        text-align: center;
    }
    .doc-footer {
        margin-top: 28px;
        padding-top: 10px;
        border-top: 1px solid #CBD5E1;
        display: flex;
        justify-content: space-between;
        font-size: 10px;
        color: #64748B;
    }
    @media print {
        body { padding: 16px; }
        @page { size: A4; margin: 14mm; }
    }
</style>
</head>
<body>
    <div class="doc-header">
        <div>
            <p class="brand">Utimo SACCO — Credit Committee Summary</p>
            <p class="subtitle">Final Human Loan Decisions &amp; Risk Alignment Summary</p>
        </div>
        <div class="meta">
            <div>Generated: ${escapeHtml(generatedAt)}</div>
            <div>Prepared by: ${escapeHtml(report.generated_by || "Committee Member")}</div>
        </div>
    </div>

    <div class="kpi-grid">
        <div class="kpi-card">
            <div class="kpi-label">Total Decisions</div>
            <div class="kpi-value">${escapeHtml(report.total_decisions ?? 0)}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-label">Approved as Requested</div>
            <div class="kpi-value">${escapeHtml(report.approved_count ?? 0)}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-label">Adjusted Loan Terms</div>
            <div class="kpi-value">${escapeHtml(report.adjusted_count ?? 0)}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-label">Declined</div>
            <div class="kpi-value">${escapeHtml(report.declined_count ?? 0)}</div>
        </div>
    </div>

    <div class="summary-bar">
        <div>Total Approved Value: <strong>${escapeHtml(formatCurrency(report.total_approved_value))}</strong></div>
        <div>Awaiting Committee: <strong>${escapeHtml(report.awaiting_committee ?? 0)}</strong></div>
        <div>Returned for Clarification: <strong>${escapeHtml(report.returned_count ?? 0)}</strong></div>
    </div>

    <div class="two-col">
        <div>
            <h2>Decisions by Outcome</h2>
            <table>
                <thead>
                    <tr>
                        <th>Outcome</th>
                        <th class="num">Count</th>
                        <th class="num">Total Approved</th>
                    </tr>
                </thead>
                <tbody>
                    ${outcomeRows || '<tr><td colspan="3" class="empty">No decisions recorded yet.</td></tr>'}
                </tbody>
            </table>
        </div>
        <div>
            <h2>Decisions by Risk Tier</h2>
            <table>
                <thead>
                    <tr>
                        <th>Risk Tier</th>
                        <th class="num">Decisions</th>
                    </tr>
                </thead>
                <tbody>
                    ${tierRows || '<tr><td colspan="2" class="empty">No risk-tier records yet.</td></tr>'}
                </tbody>
            </table>
        </div>
    </div>

    <div>
        <h2>Monthly Sitting Summaries</h2>
        <table>
            <thead>
                <tr>
                    <th>Sitting Summary</th>
                    <th>Latest Decision</th>
                    <th class="num">Cases</th>
                    <th class="num">Approved Volume</th>
                </tr>
            </thead>
            <tbody>
                ${packRows || '<tr><td colspan="4" class="empty">No monthly sitting summaries yet.</td></tr>'}
            </tbody>
        </table>
    </div>

    <div class="doc-footer">
        <span>Utimo SACCO · Credit Committee Sitting Desk (Read-Only Summary)</span>
        <span>Decision Support Only — Final Decisions by Committee</span>
    </div>
</body>
</html>`;
}

export default function CommitteeReportsPage() {
    const [report, setReport] = useState(null);
    const [decisions, setDecisions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadReports = useCallback(async ({ isRefresh = false } = {}) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        setError("");
        try {
            const [reportData, decisionsData] = await Promise.all([
                apiRequest("/api/committee/reports"),
                apiRequest("/api/committee/decisions?limit=200"),
            ]);
            setReport(reportData || null);
            setDecisions(Array.isArray(decisionsData?.items) ? decisionsData.items : []);
        } catch (err) {
            setError(err?.message || "Failed to load committee reports.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadReports();
    }, [loadReports]);

    const sittingPacks = useMemo(() => {
        const grouped = new Map();
        for (const item of decisions) {
            const { key, label } = formatMonthKey(item.recorded_at);
            if (!grouped.has(key)) {
                grouped.set(key, {
                    key,
                    label,
                    title: `${label} Credit Committee Sitting Summary`,
                    casesCount: 0,
                    approvedVolume: 0,
                    latestTimestamp: item.recorded_at || "",
                });
            }
            const bucket = grouped.get(key);
            bucket.casesCount += 1;
            if (
                (item.outcome === "APPROVED" || item.outcome === "ADJUSTED") &&
                item.approved_amount !== null &&
                item.approved_amount !== undefined
            ) {
                bucket.approvedVolume += Number(item.approved_amount) || 0;
            }
            if (item.recorded_at && item.recorded_at > bucket.latestTimestamp) {
                bucket.latestTimestamp = item.recorded_at;
            }
        }

        return Array.from(grouped.values())
            .sort((a, b) => (a.key < b.key ? 1 : -1))
            .map((bucket) => ({
                ...bucket,
                lastDate: formatDate(bucket.latestTimestamp),
            }));
    }, [decisions]);

    const summaryStats = useMemo(
        () => [
            {
                label: "Total Decisions",
                value: report ? String(report.total_decisions ?? 0) : "—",
                icon: BarChart3,
                tone: "text-[#1D5BB8] bg-[#E6F0FA] dark:bg-blue-900/40 dark:text-blue-300",
            },
            {
                label: "Approved as Requested",
                value: report ? String(report.approved_count ?? 0) : "—",
                icon: CheckCircle2,
                tone: "text-[#006D30] bg-[#DCFCE7] dark:bg-emerald-900/40 dark:text-emerald-300",
            },
            {
                label: "Adjusted Loan Terms",
                value: report ? String(report.adjusted_count ?? 0) : "—",
                icon: SlidersHorizontal,
                tone: "text-[#9B4500] bg-[#FEF3C7] dark:bg-amber-900/40 dark:text-amber-300",
            },
            {
                label: "Declined",
                value: report ? String(report.declined_count ?? 0) : "—",
                icon: XCircle,
                tone: "text-[#BF0715] bg-[#FEE2E2] dark:bg-red-900/40 dark:text-red-300",
            },
        ],
        [report]
    );

    const handlePrint = () => {
        if (!report) return;
        const html = buildPrintableReportHtml({
            report,
            sittingPacks,
            generatedAt: formatDateTime(new Date()),
        });

        const printWindow = window.open("", "_blank", "width=960,height=720");
        if (!printWindow) {
            window.print();
            return;
        }

        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
        }, 250);
    };

    const outcomes = report?.decisions_by_outcome || [];
    const tiers = report?.decisions_by_risk_tier || [];

    return (
        <CommitteeLayout
            title="Reports"
            subtitle="Read-only summaries of monthly loan approvals, adjustments, and declines."
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Reports" },
            ]}
            headerActions={
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => loadReports({ isRefresh: true })}
                        disabled={loading || refreshing}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <RefreshCw
                            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handlePrint}
                        disabled={loading || !report}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-[#0F294A] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                        <Printer className="h-4 w-4" />
                        Print Summary
                    </button>
                </div>
            }
        >
            <div>
                {error ? (
                    <div className="mb-4 rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-4 py-3 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                        {error}
                    </div>
                ) : null}

                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {summaryStats.map((stat) => {
                        const Icon = stat.icon;
                        return (
                            <div
                                key={stat.label}
                                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                        {stat.label}
                                    </span>
                                    <span
                                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${stat.tone}`}
                                    >
                                        <Icon className="h-4 w-4" />
                                    </span>
                                </div>
                                <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                    {loading ? "…" : stat.value}
                                </p>
                            </div>
                        );
                    })}
                </div>

                {/* Live Aggregate Strip */}
                {report && !loading ? (
                    <div className="mb-6 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Total Approved Value:{" "}
                            </span>
                            <span className="font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                {formatCurrency(report.total_approved_value)}
                            </span>
                        </div>
                        <div>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Awaiting Committee:{" "}
                            </span>
                            <span className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                {report.awaiting_committee ?? 0}
                            </span>
                        </div>
                        <div>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                Returned for Clarification:{" "}
                            </span>
                            <span className="font-semibold text-[#0F294A] tabular-nums dark:text-white">
                                {report.returned_count ?? 0}
                            </span>
                        </div>
                    </div>
                ) : null}

                {/* Breakdown Tables */}
                <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Decisions by Outcome
                            </h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-100 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-6 py-3">Outcome</th>
                                        <th className="px-6 py-3 text-right">Count</th>
                                        <th className="px-6 py-3 text-right">
                                            Total Approved
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={3}
                                                className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                Loading outcome breakdown...
                                            </td>
                                        </tr>
                                    ) : outcomes.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={3}
                                                className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                No committee decisions recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        outcomes.map((row) => (
                                            <tr key={row.outcome}>
                                                <td className="px-6 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                                    {OUTCOME_LABELS[row.outcome] || row.outcome}
                                                </td>
                                                <td className="px-6 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                                    {row.count}
                                                </td>
                                                <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {formatCurrency(row.total_approved)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Decisions by Risk Tier
                            </h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-100 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-400">
                                    <tr>
                                        <th className="px-6 py-3">Risk Tier</th>
                                        <th className="px-6 py-3 text-right">Decisions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={2}
                                                className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                Loading risk-tier breakdown...
                                            </td>
                                        </tr>
                                    ) : tiers.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={2}
                                                className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                                            >
                                                No risk-tier records yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        tiers.map((row) => (
                                            <tr key={row.risk_tier}>
                                                <td className="px-6 py-3.5 font-medium text-[#0F294A] dark:text-white">
                                                    {formatRiskTier(row.risk_tier)}
                                                </td>
                                                <td className="px-6 py-3.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                    {row.count}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>

                {/* Monthly Sitting Summaries (derived from live decisions) */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                        <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                            Archived Sitting Packs
                        </h2>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {loading ? (
                            <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                Loading sitting summaries...
                            </div>
                        ) : sittingPacks.length === 0 ? (
                            <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                No finalized sitting summaries yet. Summaries appear here
                                automatically once decisions are recorded.
                            </div>
                        ) : (
                            sittingPacks.map((pack) => (
                                <div
                                    key={pack.key}
                                    className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div>
                                        <p className="text-sm font-semibold text-[#0F294A] dark:text-white">
                                            {pack.title}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Latest decision {pack.lastDate} · {pack.casesCount}{" "}
                                            {pack.casesCount === 1 ? "case" : "cases"}
                                        </p>
                                    </div>
                                    <span className="text-sm font-semibold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                        {formatCurrency(pack.approvedVolume)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </section>
            </div>
        </CommitteeLayout>
    );
}