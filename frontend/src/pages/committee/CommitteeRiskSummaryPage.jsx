import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    ArrowLeft,
    ArrowRight,
    AlertTriangle,
    Info,
    TrendingUp,
    TrendingDown,
    Database,
    Clock,
    RefreshCw,
} from "lucide-react";
import PageHeader from "../../components/PageHeader";
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";
import CommitteeLayout from "../../components/CommitteeLayout";

const RISK_FACTORS = [
    {
        label: "Requested amount pushes Debt Service Ratio to 42%",
        impact: "+4.6%",
        direction: "increase",
        barWidth: "78%",
    },
    {
        label: "Extended 36-Month Repayment Horizon",
        impact: "+2.1%",
        direction: "increase",
        barWidth: "42%",
    },
    {
        label: "Prior Loan LN-2024-0118 Repaid With Zero Arrears",
        impact: "-2.4%",
        direction: "decrease",
        barWidth: "48%",
    },
    {
        label: "Strong Savings & Share Coverage (KSh 690,000)",
        impact: "-1.5%",
        direction: "decrease",
        barWidth: "30%",
    },
];

export default function CommitteeRiskSummaryPage() {
    const { id } = useParams();
    const displayId = id || "APP-2026-0852";
    const [previewStale, setPreviewStale] = useState(false);

    return (
        <CommitteeLayout title="Risk Assessment Summary">
            <div>
                <div className="mb-3">
                    <Link
                        to="/committee/queue"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BB8] hover:text-[#004395] dark:text-blue-400 dark:hover:text-blue-300"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back to Pending Queue
                    </Link>
                </div>

                <PageHeader
                    title={`Risk Assessment Summary · ${displayId}`}
                    subtitle="Peter Kamau Njoroge (UTM-00642) · Development Loan · Requested KSh 600,000"
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPreviewStale((prev) => !prev)}
                                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${previewStale
                                    ? "border-amber-400 bg-[#FEF3C7] text-[#9B4500] dark:border-amber-600 dark:bg-amber-900/40 dark:text-amber-300"
                                    : "border-slate-300 bg-white text-[#0F294A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                    }`}
                            >
                                <RefreshCw className="h-4 w-4" />
                                {previewStale ? "Exit Stale Preview" : "Preview Stale State"}
                            </button>
                            <Link
                                to={`/committee/cases/${displayId}/decision`}
                                className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#004395] transition-colors"
                            >
                                Record Decision
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    }
                />

                <CommitteeCaseTabs caseId={displayId} />

                {/* Decision Support Disclaimer Banner */}
                <div className="mb-4 flex items-start gap-3 rounded-xl border border-blue-200 bg-[#E6F0FA] px-4 py-3.5 text-sm text-[#002E6A] dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                    <div>
                        <p className="font-semibold">
                            Statistical Estimate for Decision Support Only
                        </p>
                        <p className="mt-0.5 text-xs opacity-90">
                            This machine learning default probability assists committee review
                            and does not automatically approve, adjust, or decline any loan
                            application. Final authority rests with the Credit Committee.
                        </p>
                    </div>
                </div>

                {/* Conditional Stale Warning Banner */}
                {previewStale && (
                    <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-[#FEF3C7] px-4 py-3.5 text-sm text-[#9B4500] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                        <div>
                            <p className="font-semibold">
                                Stale Assessment Warning — Member Records Updated
                            </p>
                            <p className="mt-0.5 text-xs">
                                New contribution postings or collateral changes were detected
                                after this model score ran on 23 Dec 2026, 17:10 EAT. Consider
                                returning the case to the Credit Officer to re-run the risk
                                assessment before finalizing.
                            </p>
                        </div>
                    </div>
                )}

                {/* Summary Metric Cards */}
                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Estimated Default Probability
                        </p>
                        <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-3xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                14.8%
                            </span>
                            <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300">
                                Moderate Risk Tier
                            </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            Baseline portfolio PD: <span className="tabular-nums font-medium">12.0%</span>
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Model Suggestion
                        </p>
                        <p className="mt-2 text-2xl font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                            KSh 520,000
                        </p>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            Brings projected DSR to 36%
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            SACCO Policy Cap (3x)
                        </p>
                        <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                            KSh 1,620,000
                        </p>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            Based on KSh 540,000 posted savings
                        </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Data Quality State
                        </p>
                        <div className="mt-2">
                            <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${previewStale
                                    ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                    : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                    }`}
                            >
                                {previewStale ? "Outdated (Preview)" : "Complete"}
                            </span>
                        </div>
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                            Version: Utimo-PD-v2.4.1
                        </p>
                    </div>
                </div>

                {/* Plain-Language SHAP Factors */}
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                Plain-Language Key Risk Drivers (SHAP Factors)
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                How individual application features shifted the predicted default
                                probability from the 12.0% portfolio baseline to 14.8%.
                            </p>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5" />
                                23 Dec 2026, 17:10 EAT
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Database className="h-3.5 w-3.5" />
                                Utimo-PD-v2.4.1
                            </span>
                        </div>
                    </div>

                    <div className="mt-5 space-y-4">
                        {RISK_FACTORS.map((factor) => {
                            const isIncrease = factor.direction === "increase";
                            return (
                                <div
                                    key={factor.label}
                                    className="rounded-lg border border-slate-100 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2">
                                            {isIncrease ? (
                                                <TrendingUp className="h-4 w-4 shrink-0 text-[#BF0715] dark:text-red-400" />
                                            ) : (
                                                <TrendingDown className="h-4 w-4 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                            )}
                                            <span className="text-sm font-medium text-[#0F294A] dark:text-slate-100">
                                                {factor.label}
                                            </span>
                                        </div>
                                        <span
                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${isIncrease
                                                ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                                : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                }`}
                                        >
                                            {factor.impact}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                        <div
                                            className={`h-full rounded-full ${isIncrease ? "bg-[#BF0715]" : "bg-[#006D30]"
                                                }`}
                                            style={{ width: factor.barWidth }}
                                        />
                                    </div>
                                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                        {isIncrease
                                            ? "Risk-increasing factor"
                                            : "Protective risk-reducing factor"}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </div>
        </CommitteeLayout>
    );
}