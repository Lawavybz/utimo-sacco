import { useState } from "react";
import { useParams } from "react-router-dom";
import {
    AlertTriangle,
    Info,
    RefreshCw,
    Shield,
    ShieldAlert,
    TrendingDown,
    TrendingUp,
} from "lucide-react";
import OfficerLayout from "../../components/OfficerLayout";
import OfficerAppTabs from "../../components/OfficerAppTabs";

const RISK_INCREASING = [
    { label: "Combined Debt-to-Income Ratio (38%)", delta: "+3.2%", width: "68%" },
    { label: "Concurrent Active Loan Balance (KSh 142,800)", delta: "+1.8%", width: "42%" },
];

const PROTECTIVE = [
    { label: "45-Month Membership & Zero Arrears History", delta: "−4.5%", width: "86%" },
    { label: "High Savings & Share Capital Coverage (KSh 605,200)", delta: "−2.9%", width: "58%" },
];

export default function OfficerRiskAssessmentPage() {
    const { id = "APP-2026-0891" } = useParams();
    const [errorMode, setErrorMode] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const handleRefresh = () => {
        setRefreshing(true);
        setErrorMode(false);
        setTimeout(() => setRefreshing(false), 900);
    };

    return (
        <OfficerLayout
            title="Risk Assessment"
            icon={ShieldAlert}
            breadcrumbs={[
                { label: "Credit Dashboard", path: "/officer" },
                { label: id, path: `/officer/applications/${id}` },
                { label: "Risk Assessment", path: `/officer/applications/${id}/risk` },
            ]}
            headerActions={
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setErrorMode((prev) => !prev)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#0F294A] dark:text-white transition-colors"
                    >
                        {errorMode ? "Show Result" : "Preview Error State"}
                    </button>
                    <button
                        type="button"
                        disabled={refreshing}
                        onClick={handleRefresh}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D5BB8] hover:bg-[#004395] disabled:opacity-70 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        {refreshing ? "Refreshing..." : "Refresh Assessment"}
                    </button>
                </div>
            }
        >
            <div className="space-y-5">
                <OfficerAppTabs appId={id} />

                {/* Decision Support Disclaimer */}
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1D5BB8]/30 bg-[#E6F0FA] dark:bg-blue-950/30 px-4 py-3 text-xs text-[#002E6A] dark:text-blue-200">
                    <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#1D5BB8] dark:text-blue-400" />
                    <div>
                        <p className="font-bold">Decision Support Estimate Only</p>
                        <p className="mt-0.5 leading-relaxed">
                            This statistical estimate supports your credit review and is separate from
                            SACCO policy checks and your recommendation. It does not determine eligibility
                            or replace Credit Committee judgment.
                        </p>
                    </div>
                </div>

                {errorMode ? (
                    <section className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-6 space-y-3">
                        <div className="flex items-center gap-2 text-[#BF0715] dark:text-red-400">
                            <AlertTriangle className="h-5 w-5" />
                            <h2 className="text-sm font-bold">
                                Risk Assessment Service Unavailable
                            </h2>
                        </div>
                        <p className="text-xs text-[#93000B] dark:text-red-200 leading-relaxed max-w-2xl">
                            The ML scoring service timed out while processing {id}. No prediction was
                            reused or defaulted to low risk. You may retry shortly or proceed with a
                            documented manual appraisal if SACCO policy permits.
                        </p>
                        <button
                            type="button"
                            onClick={handleRefresh}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#BF0715] hover:bg-[#93000B] px-4 py-2 text-xs font-semibold text-white transition-colors"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry Scoring Request
                        </button>
                    </section>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Left Score Summary */}
                        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Estimated Probability of Default
                                    </p>
                                    <p className="text-3xl font-bold tabular-nums text-[#0F294A] dark:text-white mt-1">
                                        11.4%
                                    </p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] dark:bg-amber-950/60 px-3 py-1 text-xs font-semibold text-[#9B4500] dark:text-amber-300">
                                    <Shield className="h-3.5 w-3.5" />
                                    Low-Moderate Risk
                                </span>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Suggested Policy Cap
                                    </p>
                                    <p className="text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        KSh 420,000
                                    </p>
                                </div>
                                <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                                    Requested: KSh 450,000
                                </span>
                            </div>

                            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                        Input Data Quality
                                    </p>
                                    <span className="rounded-full bg-[#FEF3C7] dark:bg-amber-900/50 px-2 py-0.5 text-[10px] font-semibold text-[#9B4500] dark:text-amber-300">
                                        Incomplete
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                    Missing field: <strong>Guarantor #2 Income Verification</strong>. Estimate
                                    may shift once verified.
                                </p>
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Assessment Timestamp
                                    </span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        26 Dec 2026, 08:14 EAT
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">Model Version</span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        Utimo-PD-v2.4.1
                                    </span>
                                </div>
                            </div>
                        </section>

                        {/* Right SHAP Contributing Factors */}
                        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-5">
                            <div>
                                <h2 className="text-sm font-bold text-[#0F294A] dark:text-white">
                                    Key Contributing Factors (SHAP Explanations)
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Estimated directional impact on default probability relative to SACCO
                                    baseline (12.0%).
                                </p>
                            </div>

                            {/* Risk Increasing */}
                            <div className="space-y-3">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#BF0715] dark:text-red-400">
                                    <TrendingUp className="h-3.5 w-3.5" />
                                    Factors Increasing Estimated Risk
                                </p>
                                {RISK_INCREASING.map((f) => (
                                    <div key={f.label} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs gap-2">
                                            <span className="text-slate-700 dark:text-slate-300">{f.label}</span>
                                            <span className="font-bold tabular-nums text-[#BF0715] dark:text-red-400">
                                                {f.delta}
                                            </span>
                                        </div>
                                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-[#BF0715]"
                                                style={{ width: f.width }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Protective */}
                            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#006D30] dark:text-green-400">
                                    <TrendingDown className="h-3.5 w-3.5" />
                                    Protective Factors
                                </p>
                                {PROTECTIVE.map((f) => (
                                    <div key={f.label} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs gap-2">
                                            <span className="text-slate-700 dark:text-slate-300">{f.label}</span>
                                            <span className="font-bold tabular-nums text-[#006D30] dark:text-green-400">
                                                {f.delta}
                                            </span>
                                        </div>
                                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-[#006D30]"
                                                style={{ width: f.width }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                )}
            </div>
        </OfficerLayout>
    );
}