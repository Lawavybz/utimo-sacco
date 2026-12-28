import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Printer, RefreshCw } from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatLabel(raw) {
    if (!raw) return "Unknown";
    return String(raw)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatKSh(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;
}

export default function OfficerReportsPage() {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reportData, setReportData] = useState(null);

    const fetchReports = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiRequest("/api/officer/reports");
            setReportData(data || null);
        } catch (err) {
            const msg = err?.message || "Failed to load officer reports.";
            setError(msg);
            toast.error("Reports load failed", msg);
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchReports();
    }, [fetchReports]);

    const cards = useMemo(() => {
        if (!reportData) {
            return [
                {
                    title: "Assigned Application Pipeline",
                    metric: "—",
                    detail: "Loading pipeline counts...",
                },
                {
                    title: "Completed Appraisals & Outcomes",
                    metric: "—",
                    detail: "Loading appraisal outcomes...",
                },
                {
                    title: "Risk Assessment Run Summary",
                    metric: "—",
                    detail: "Loading model assessment summary...",
                },
                {
                    title: "Portfolio Exposure Snapshot",
                    metric: "—",
                    detail: "Loading active portfolio exposure...",
                },
            ];
        }

        const pipeline = reportData.pipeline || {};
        const byStatus = pipeline.by_status || reportData.by_status || {};
        const totalApps =
            pipeline.total ??
            reportData.total_applications ??
            Object.values(byStatus).reduce((sum, v) => sum + Number(v || 0), 0);

        const awaitingReview =
            (Number(byStatus.SUBMITTED) || 0) +
            (Number(byStatus.PENDING_REVIEW) || 0) +
            (Number(byStatus.UNDER_REVIEW) || 0);
        const moreInfo = Number(byStatus.MORE_INFO_NEEDED) || 0;
        const drafts = Number(byStatus.APPRAISAL_DRAFT) || 0;
        const committee = Number(byStatus.AWAITING_COMMITTEE) || 0;

        const outcomes = reportData.outcomes || {};
        const approved = Number(outcomes.approved ?? byStatus.APPROVED ?? 0);
        const adjusted = Number(outcomes.adjusted ?? byStatus.ADJUSTED ?? 0);
        const declined = Number(outcomes.declined ?? byStatus.DECLINED ?? 0);
        const totalCompleted = outcomes.total ?? approved + adjusted + declined;

        const risk = reportData.risk_summary || {};
        const totalRuns = Number(risk.total_runs ?? 0);
        const modelVersion =
            risk.model_version || (totalRuns > 0 ? "Model Recorded" : "Not Run");
        const staleCount = Number(risk.stale_count ?? 0);
        const failedCount = Number(risk.failed_count ?? 0);

        const portfolio = reportData.portfolio || {};
        const exposure = Number(
            portfolio.active_exposure ??
                portfolio.total_disbursed ??
                reportData.active_exposure ??
                0
        );
        const arrearsCount = Number(
            portfolio.arrears_count ?? reportData.arrears_count ?? 0
        );

        return [
            {
                title: "Assigned Application Pipeline",
                metric: `${totalApps} ${totalApps === 1 ? "Application" : "Applications"}`,
                detail: `${awaitingReview} awaiting review · ${moreInfo} waiting for member info · ${drafts} drafts · ${committee} in committee.`,
            },
            {
                title: "Completed Appraisals & Outcomes",
                metric: `${totalCompleted} Total`,
                detail: `${approved} approved · ${adjusted} adjusted · ${declined} declined by Credit Committee.`,
            },
            {
                title: "Risk Assessment Run Summary",
                metric: modelVersion,
                detail: `${totalRuns} total run${totalRuns === 1 ? "" : "s"} · ${staleCount} stale input alert${staleCount === 1 ? "" : "s"} · ${failedCount} failed scoring run${failedCount === 1 ? "" : "s"}.`,
            },
            {
                title: "Portfolio Exposure Snapshot",
                metric: formatKSh(exposure),
                detail: `Active exposure across posted loans; ${arrearsCount} account${arrearsCount === 1 ? "" : "s"} flagged in arrears.`,
            },
        ];
    }, [reportData]);

    const statusRows = Array.isArray(reportData?.applications_by_status)
        ? reportData.applications_by_status
        : [];
    const tierRows = Array.isArray(reportData?.assessments_by_tier)
        ? reportData.assessments_by_tier
        : [];

    const handlePrintSummary = () => {
        if (!reportData) {
            toast.info("Wait a moment", "Reports are still loading.");
            return;
        }

        const printedAt = new Date().toLocaleString("en-KE", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Africa/Nairobi",
        });

        const cardsHtml = cards
            .map(
                (c) => `
                <div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;">
                    <div style="font-size:12px;font-weight:700;color:#0F294A;margin-bottom:6px;">${c.title}</div>
                    <div style="font-size:20px;font-weight:700;color:#1D5BB8;margin-bottom:6px;">${c.metric}</div>
                    <div style="font-size:11px;color:#475569;line-height:1.5;">${c.detail}</div>
                </div>`
            )
            .join("");

        const statusTableRows =
            statusRows.length > 0
                ? statusRows
                      .map(
                          (r) => `
                    <tr>
                        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${formatLabel(r.status)}</td>
                        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${r.count}</td>
                        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${formatKSh(r.total_amount)}</td>
                    </tr>`
                      )
                      .join("")
                : `<tr><td colspan="3" style="padding:10px;color:#64748b;">No submitted applications yet.</td></tr>`;

        const tierTableRows =
            tierRows.length > 0
                ? tierRows
                      .map(
                          (r) => `
                    <tr>
                        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${r.risk_tier || "UNCLASSIFIED"}</td>
                        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${r.count}</td>
                    </tr>`
                      )
                      .join("")
                : `<tr><td colspan="2" style="padding:10px;color:#64748b;">No risk assessments recorded yet.</td></tr>`;

        const printWindow = window.open("", "_blank", "width=900,height=700");
        if (!printWindow) {
            window.print();
            return;
        }

        printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Utimo SACCO — Credit Officer Reports Summary</title>
    <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; color: #0F294A; margin: 28px; }
        h1 { font-size: 20px; margin: 0 0 4px; }
        h2 { font-size: 13px; margin: 22px 0 8px; color: #0F294A; text-transform: uppercase; letter-spacing: 0.04em; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #f1f5f9; padding: 8px 10px; text-align: left; border-bottom: 1px solid #cbd5e1; }
    </style>
</head>
<body>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0F294A;padding-bottom:12px;margin-bottom:20px;">
        <div>
            <h1>Utimo SACCO — Credit Officer Reports Summary</h1>
            <div style="font-size:12px;color:#475569;">Prepared by: ${reportData.generated_by || "Credit Officer"}</div>
        </div>
        <div style="font-size:11px;color:#64748b;text-align:right;">
            Generated: ${printedAt} EAT
        </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        ${cardsHtml}
    </div>

    <h2>Applications by Status</h2>
    <table>
        <thead>
            <tr>
                <th>Status</th>
                <th style="text-align:right;">Count</th>
                <th style="text-align:right;">Requested Amount</th>
            </tr>
        </thead>
        <tbody>${statusTableRows}</tbody>
    </table>

    <h2>Risk Assessments by Tier</h2>
    <table>
        <thead>
            <tr>
                <th>Risk Tier</th>
                <th style="text-align:right;">Scoring Runs</th>
            </tr>
        </thead>
        <tbody>${tierTableRows}</tbody>
    </table>

    <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
        printWindow.document.close();
    };

    return (
        <OfficerLayout
            title="Reports"
            icon={BarChart3}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: "Reports", path: "/officer/reports" },
            ]}
            subtitle="Permitted lending pipeline and appraisal summary reports."
            headerActions={
                <div className="flex items-center gap-2 print:hidden">
                    <button
                        type="button"
                        onClick={fetchReports}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={handlePrintSummary}
                        disabled={loading || !reportData}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        Print Summary
                    </button>
                </div>
            }
        >
            <div className="space-y-5">
                {error && (
                    <AlertBanner
                        type="error"
                        title="Unable to load reports"
                        message={error}
                        onRetry={fetchReports}
                    />
                )}

                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {cards.map((r) => (
                        <section
                            key={r.title}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2"
                        >
                            <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                {r.title}
                            </h2>
                            <p className="text-xl font-bold tabular-nums text-[#1D5BB8] dark:text-blue-400">
                                {loading ? "—" : r.metric}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {r.detail}
                            </p>
                        </section>
                    ))}
                </div>

                {/* Live Breakdown Tables */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F294A] dark:text-white">
                                Applications by Status
                            </h3>
                        </div>
                        <table className="w-full text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-2.5 font-semibold">Status</th>
                                    <th className="px-4 py-2.5 font-semibold text-right">Count</th>
                                    <th className="px-4 py-2.5 font-semibold text-right">Total Requested</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                                            Loading breakdown...
                                        </td>
                                    </tr>
                                ) : statusRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                                            No submitted applications recorded yet.
                                        </td>
                                    </tr>
                                ) : (
                                    statusRows.map((row) => (
                                        <tr key={row.status}>
                                            <td className="px-4 py-2.5 font-medium text-[#0F294A] dark:text-white">
                                                {formatLabel(row.status)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                                {row.count}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {formatKSh(row.total_amount)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </section>

                    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
                        <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F294A] dark:text-white">
                                Risk Assessments by Tier
                            </h3>
                        </div>
                        <table className="w-full text-left text-xs">
                            <thead className="bg-[#F8FAFC] dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                <tr>
                                    <th className="px-4 py-2.5 font-semibold">Risk Tier</th>
                                    <th className="px-4 py-2.5 font-semibold text-right">Scoring Runs</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {loading ? (
                                    <tr>
                                        <td colSpan={2} className="px-4 py-6 text-center text-slate-500">
                                            Loading breakdown...
                                        </td>
                                    </tr>
                                ) : tierRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={2} className="px-4 py-6 text-center text-slate-500">
                                            No risk assessment runs recorded yet.
                                        </td>
                                    </tr>
                                ) : (
                                    tierRows.map((row) => (
                                        <tr key={row.risk_tier || "UNCLASSIFIED"}>
                                            <td className="px-4 py-2.5 font-medium text-[#0F294A] dark:text-white">
                                                {row.risk_tier || "UNCLASSIFIED"}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                                {row.count}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </section>
                </div>
            </div>
        </OfficerLayout>
    );
}