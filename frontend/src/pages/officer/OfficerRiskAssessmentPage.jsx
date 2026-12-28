import { useCallback, useEffect, useMemo, useState } from "react";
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
import AlertBanner from "../../components/alerts/AlertBanner";
import { apiRequest } from "../../api/client";
import { useToast } from "../../context/ToastContext";

function formatTimestamp(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return `${d.toLocaleString("en-KE", {
        timeZone: "Africa/Nairobi",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    })} EAT`;
}

function tierBadgeClass(tier) {
    const val = String(tier || "").toLowerCase();
    if (val.includes("high")) {
        return "bg-[#FEE2E2] dark:bg-red-950/60 text-[#BF0715] dark:text-red-300";
    }
    if (val.includes("low") && !val.includes("moderate")) {
        return "bg-[#DCFCE7] dark:bg-green-950/60 text-[#006D30] dark:text-green-300";
    }
    if (val.includes("moderate") || val.includes("medium")) {
        return "bg-[#FEF3C7] dark:bg-amber-950/60 text-[#9B4500] dark:text-amber-300";
    }
    return "bg-[#F1F5F9] dark:bg-slate-800 text-[#334155] dark:text-slate-300";
}

function normalizeFactors(rawFactors) {
    if (!Array.isArray(rawFactors) || rawFactors.length === 0) {
        return { increasing: [], protective: [] };
    }
    const normalized = rawFactors.map((f, idx) => {
        const rawDelta = Number(
            f.contribution_value ?? f.impact ?? f.shap_value ?? f.delta ?? 0
        );
        const absDelta = Math.abs(rawDelta);
        const dir = String(f.direction || "").toUpperCase();
        const signedDelta =
            dir === "REDUCES_RISK"
                ? -absDelta
                : dir === "INCREASES_RISK"
                    ? absDelta
                    : rawDelta;
        const pct = Math.abs(signedDelta) <= 1 ? signedDelta * 100 : signedDelta;
        return {
            label:
                f.display_label ||
                f.label ||
                f.feature_label ||
                f.feature ||
                f.name ||
                `Factor ${idx + 1}`,
            explanation: f.explanation_text || "",
            pct,
        };
    });
    const maxAbs = Math.max(...normalized.map((n) => Math.abs(n.pct)), 1);

    const toBar = (item) => ({
        label: item.label,
        explanation: item.explanation,
        delta: `${item.pct >= 0 ? "+" : "−"}${Math.abs(item.pct).toFixed(1)}%`,
        width: `${Math.min(100, Math.max(12, Math.round((Math.abs(item.pct) / maxAbs) * 100)))}%`,
    });

    return {
        increasing: normalized.filter((n) => n.pct > 0).map(toBar),
        protective: normalized.filter((n) => n.pct < 0).map(toBar),
    };
}

export default function OfficerRiskAssessmentPage() {
    const { id = "" } = useParams();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [errorMode, setErrorMode] = useState(false);
    const [error, setError] = useState("");
    const [riskData, setRiskData] = useState(null);

    const fetchRisk = useCallback(
        async (isManualRefresh = false) => {
            if (!id) return;
            if (isManualRefresh) setRefreshing(true);
            else setLoading(true);
            setError("");
            setErrorMode(false);
            try {
                const path = isManualRefresh
                    ? `/api/officer/applications/${encodeURIComponent(id)}/risk/refresh`
                    : `/api/officer/applications/${encodeURIComponent(id)}/risk`;
                const data = await apiRequest(
                    path,
                    isManualRefresh ? { method: "POST" } : undefined
                );
                setRiskData(data || null);
                if (isManualRefresh) {
                    toast.success("Assessment refreshed", `Scored and saved risk data for ${id}.`);
                }
            } catch (err) {
                const msg = err?.message || "Failed to load risk assessment.";
                setError(msg);
                setErrorMode(true);
                if (isManualRefresh) {
                    toast.error("Refresh failed", msg);
                }
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [id, toast]
    );

    useEffect(() => {
        fetchRisk(false);
    }, [fetchRisk]);

    const handleRefresh = () => fetchRisk(true);

    const assessment = riskData?.latest_assessment || riskData?.assessment || riskData || {};
    const statusRaw = String(assessment?.assessment_status || assessment?.status || "").toUpperCase();
    const hasFailed =
        statusRaw === "FAILED" ||
        statusRaw === "ERROR" ||
        statusRaw === "UNAVAILABLE";

    const hasScore = assessment?.default_probability != null;
    const pdDisplay = hasScore
        ? `${(Number(assessment.default_probability) * 100).toFixed(1)}%`
        : "Not Run";
    const tierDisplay = assessment?.risk_tier || (hasScore ? "Scored" : "Not Run");
    const rawCap =
        assessment?.recommended_amount ??
        assessment?.suggested_amount ??
        assessment?.policy_cap_amount ??
        null;
    const suggestedCap =
        rawCap != null ? `KSh ${Number(rawCap).toLocaleString()}` : "—";
    const requestedAmount =
        riskData?.requested_amount ?? assessment?.requested_amount ?? null;
    const requestedDisplay =
        requestedAmount != null ? `KSh ${Number(requestedAmount).toLocaleString()}` : "—";

    const dataQuality = assessment?.data_quality || (hasScore ? "Complete" : "Pending");
    const missingFields = Array.isArray(assessment?.missing_fields)
        ? assessment.missing_fields.join(", ")
        : assessment?.missing_fields || "";
    const baselinePct =
        assessment?.baseline_probability != null
            ? `${(Number(assessment.baseline_probability) * 100).toFixed(1)}%`
            : "—";

    const factors = useMemo(
        () =>
            normalizeFactors(
                assessment?.shap_factors ||
                assessment?.factors ||
                assessment?.explanations ||
                riskData?.factors ||
                []
            ),
        [assessment, riskData]
    );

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
                        disabled={refreshing || loading}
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

                {error && !errorMode && (
                    <AlertBanner
                        type="error"
                        title="Unable to load assessment"
                        message={error}
                        onRetry={handleRefresh}
                    />
                )}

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

                {errorMode || hasFailed ? (
                    <section className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-6 space-y-3">
                        <div className="flex items-center gap-2 text-[#BF0715] dark:text-red-400">
                            <AlertTriangle className="h-5 w-5" />
                            <h2 className="text-sm font-bold">
                                Risk Assessment Service Unavailable
                            </h2>
                        </div>
                        <p className="text-xs text-[#93000B] dark:text-red-200 leading-relaxed max-w-2xl">
                            {error ||
                                `The ML scoring service timed out while processing ${id}. No prediction was reused or defaulted to low risk. You may retry shortly or proceed with a documented manual appraisal if SACCO policy permits.`}
                        </p>
                        <button
                            type="button"
                            disabled={refreshing}
                            onClick={handleRefresh}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#BF0715] hover:bg-[#93000B] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-70"
                        >
                            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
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
                                        {loading ? "—" : pdDisplay}
                                    </p>
                                </div>
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tierBadgeClass(
                                        tierDisplay
                                    )}`}
                                >
                                    <Shield className="h-3.5 w-3.5" />
                                    {loading ? "—" : tierDisplay}
                                </span>
                            </div>

                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 p-3.5 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Suggested Policy Cap
                                    </p>
                                    <p className="text-base font-bold tabular-nums text-[#0F294A] dark:text-white">
                                        {loading ? "—" : suggestedCap}
                                    </p>
                                </div>
                                <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                                    Requested: {loading ? "—" : requestedDisplay}
                                </span>
                            </div>

                            <div
                                className={`rounded-xl border p-3.5 space-y-1 ${dataQuality === "Complete"
                                        ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25"
                                        : "border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25"
                                    }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-[#0F294A] dark:text-white">
                                        Input Data Quality
                                    </p>
                                    <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${dataQuality === "Complete"
                                                ? "bg-[#DCFCE7] dark:bg-emerald-900/50 text-[#006D30] dark:text-emerald-300"
                                                : "bg-[#FEF3C7] dark:bg-amber-900/50 text-[#9B4500] dark:text-amber-300"
                                            }`}
                                    >
                                        {loading ? "—" : dataQuality}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                    {missingFields ? (
                                        <>
                                            Missing field(s): <strong>{missingFields}</strong>. Estimate
                                            may shift once verified.
                                        </>
                                    ) : hasScore ? (
                                        "All required inputs were available for this scoring run."
                                    ) : (
                                        "No scoring run has been executed yet for this application."
                                    )}
                                </p>
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Assessment Timestamp
                                    </span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {loading
                                            ? "—"
                                            : formatTimestamp(
                                                assessment?.assessed_at || assessment?.created_at
                                            )}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-500 dark:text-slate-400">
                                        Model Version
                                    </span>
                                    <span className="font-semibold tabular-nums text-[#0F294A] dark:text-white">
                                        {loading ? "—" : assessment?.model_version || "Not Run"}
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
                                    baseline ({baselinePct}).
                                </p>
                            </div>

                            {loading ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Loading factor explanations...
                                </p>
                            ) : factors.increasing.length === 0 && factors.protective.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    Factor explanations will appear once the ML scoring service produces
                                    an assessment for {id}.
                                </p>
                            ) : (
                                <>
                                    {/* Risk Increasing */}
                                    <div className="space-y-3">
                                        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#BF0715] dark:text-red-400">
                                            <TrendingUp className="h-3.5 w-3.5" />
                                            Factors Increasing Estimated Risk
                                        </p>
                                        {factors.increasing.length === 0 ? (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                No risk-increasing factors reported.
                                            </p>
                                        ) : (
                                            factors.increasing.map((f) => (
                                                <div key={f.label} className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs gap-2">
                                                        <span className="text-slate-700 dark:text-slate-300">
                                                            {f.label}
                                                        </span>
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
                                                    {f.explanation && (
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            {f.explanation}
                                                        </p>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>

                                    {/* Protective */}
                                    <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <p className="flex items-center gap-1.5 text-xs font-semibold text-[#006D30] dark:text-green-400">
                                            <TrendingDown className="h-3.5 w-3.5" />
                                            Protective Factors
                                        </p>
                                        {factors.protective.length === 0 ? (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                No protective factors reported.
                                            </p>
                                        ) : (
                                            factors.protective.map((f) => (
                                                <div key={f.label} className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs gap-2">
                                                        <span className="text-slate-700 dark:text-slate-300">
                                                            {f.label}
                                                        </span>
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
                                                    {f.explanation && (
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                                            {f.explanation}
                                                        </p>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </>
                            )}
                        </section>
                    </div>
                )}
            </div>
        </OfficerLayout>
    );
}