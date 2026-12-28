import { useCallback, useEffect, useMemo, useState } from "react";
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
import CommitteeCaseTabs from "../../components/CommitteeCaseTabs";
import CommitteeLayout from "../../components/CommitteeLayout";
import { apiRequest } from "../../api/client";

function formatCurrency(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    return `KSh ${Math.round(Number(value)).toLocaleString("en-KE")}`;
}

function formatPercent(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    return `${(Number(value) * 100).toFixed(1)}%`;
}

function formatSignedContribution(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) {
        return "—";
    }
    const num = Number(value);
    const pct = Math.abs(num) <= 1 ? num * 100 : num;
    const sign = pct > 0 ? "+" : "";
    return `${sign}${pct.toFixed(1)}%`;
}

function formatEatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const datePart = d.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
    });
    const timePart = d.toLocaleTimeString("en-KE", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Africa/Nairobi",
    });
    return `${datePart}, ${timePart} EAT`;
}

function formatEnumLabel(val) {
    if (!val) return "—";
    return String(val)
        .toLowerCase()
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getRiskTierBadge(tier) {
    const t = String(tier || "").toUpperCase();
    if (t === "LOW") {
        return {
            label: "Low Risk Tier",
            className:
                "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300",
        };
    }
    if (t === "HIGH" || t === "CRITICAL" || t === "ELEVATED") {
        return {
            label: `${formatEnumLabel(t)} Risk Tier`,
            className:
                "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300",
        };
    }
    return {
        label: t ? `${formatEnumLabel(t)} Risk Tier` : "Unclassified",
        className:
            "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300",
    };
}

function isRiskIncreasing(factor) {
    const dir = String(factor?.direction || "").toUpperCase();
    if (dir.includes("INCREAS") || dir === "RISK" || dir === "UP" || dir === "POSITIVE") {
        return true;
    }
    if (dir.includes("DECREAS") || dir === "PROTECT" || dir === "DOWN" || dir === "NEGATIVE") {
        return false;
    }
    return Number(factor?.contribution_value || 0) >= 0;
}

export default function CommitteeRiskSummaryPage() {
    const { id } = useParams();
    const [caseData, setCaseData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadCase = useCallback(
        async ({ isRefresh = false } = {}) => {
            if (!id) {
                setError("Missing application reference.");
                setLoading(false);
                return;
            }
            if (isRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }
            setError("");
            try {
                const data = await apiRequest(
                    `/api/committee/cases/${encodeURIComponent(id)}`
                );
                setCaseData(data || null);
            } catch (err) {
                setError(err?.message || "Failed to load risk assessment summary.");
                setCaseData(null);
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [id]
    );

    useEffect(() => {
        loadCase();
    }, [loadCase]);

    const app = caseData?.application || null;
    const member = caseData?.member || null;
    const risk = caseData?.latest_risk_assessment || null;
    const displayId = app?.application_number || id || "";

    const isStale =
        String(risk?.assessment_status || "").toUpperCase() === "STALE";
    const isFailed =
        String(risk?.assessment_status || "").toUpperCase() === "FAILED";
    const isIncomplete =
        String(risk?.data_quality || "").toUpperCase() === "INCOMPLETE" ||
        (Array.isArray(risk?.missing_fields) && risk.missing_fields.length > 0);

    const factors = useMemo(() => risk?.factors || [], [risk?.factors]);
    const maxAbsImpact = useMemo(() => {
        let maxVal = 0;
        for (const f of factors) {
            const abs = Math.abs(Number(f?.contribution_value || 0));
            if (abs > maxVal) maxVal = abs;
        }
        return maxVal > 0 ? maxVal : 1;
    }, [factors]);

    const tierBadge = getRiskTierBadge(risk?.risk_tier);
    const modelLabel =
        risk?.model_version || risk?.model_name || "Unknown model";

    return (
        <CommitteeLayout
            title="Risk Assessment Summary"
            breadcrumbs={[
                { label: "Committee Dashboard", path: "/committee" },
                { label: "Decision Queue", path: "/committee/queue" },
                { label: displayId || "Case", path: `/committee/cases/${displayId}` },
                { label: "Risk Summary" },
            ]}
        >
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

                {loading ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        Loading risk assessment summary...
                    </div>
                ) : error || !app || !member ? (
                    <div className="rounded-xl border border-red-200 bg-[#FEE2E2]/60 px-6 py-6 text-sm text-[#BF0715] dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                        {error || "Loan application case could not be loaded."}
                    </div>
                ) : (
                    <>
                        {/* Page Heading */}
                        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="text-xl font-bold text-[#0F294A] dark:text-white">
                                    Risk Assessment Summary · {displayId}
                                </h2>
                                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                    {member.full_name} ({member.member_number}) ·{" "}
                                    {app.product_name} · Requested{" "}
                                    {formatCurrency(app.requested_amount)}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => loadCase({ isRefresh: true })}
                                    disabled={refreshing}
                                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-[#0F294A] transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                    <RefreshCw
                                        className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                                    />
                                    Refresh
                                </button>
                                <Link
                                    to={`/committee/cases/${displayId}/decision`}
                                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D5BB8] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#004395]"
                                >
                                    Record Decision
                                    <ArrowRight className="h-4 w-4" />
                                </Link>
                            </div>
                        </div>

                        <CommitteeCaseTabs caseId={displayId} />

                        {/* Decision Support Disclaimer Banner */}
                        <div className="mb-4 flex items-start gap-3 rounded-xl border border-blue-200 bg-[#E6F0FA] px-4 py-3.5 text-sm text-[#002E6A] dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
                            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1D5BB8] dark:text-blue-400" />
                            <div>
                                <p className="font-semibold">
                                    Statistical Estimate for Decision Support Only
                                </p>
                                <p className="mt-0.5 text-xs opacity-90">
                                    This machine learning default probability assists committee
                                    review and does not automatically approve, adjust, or decline
                                    any loan application. Final authority rests with the Credit
                                    Committee.
                                </p>
                            </div>
                        </div>

                        {!risk ? (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                                No machine learning risk assessment has been run for this
                                application yet.
                            </div>
                        ) : (
                            <>
                                {/* Real Stale / Failed Warning Banner */}
                                {(isStale || isFailed) && (
                                    <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-[#FEF3C7] px-4 py-3.5 text-sm text-[#9B4500] dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                {isStale
                                                    ? "Stale Assessment Warning — Member Records Updated"
                                                    : "Risk Assessment Run Incomplete"}
                                            </p>
                                            <p className="mt-0.5 text-xs">
                                                {isStale
                                                    ? `New contribution postings or application updates were detected after this model score ran on ${formatEatDateTime(
                                                        risk.assessed_at
                                                    )}. Consider returning the case to the Credit Officer to re-run the risk assessment before finalizing.`
                                                    : "The latest scoring run did not complete successfully. Review case records manually or return to the Credit Officer to re-run scoring."}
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
                                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                                            <span className="text-3xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                                {formatPercent(risk.default_probability)}
                                            </span>
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tierBadge.className}`}
                                            >
                                                {tierBadge.label}
                                            </span>
                                        </div>
                                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                            Baseline portfolio PD:{" "}
                                            <span className="font-medium tabular-nums">
                                                {formatPercent(risk.baseline_probability)}
                                            </span>
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            Model Suggestion
                                        </p>
                                        <p className="mt-2 text-2xl font-bold text-[#1D5BB8] tabular-nums dark:text-blue-400">
                                            {formatCurrency(risk.suggested_amount)}
                                        </p>
                                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                            Requested: {formatCurrency(app.requested_amount)}
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            SACCO Policy Cap (
                                            {app.maximum_savings_multiplier || 0}x)
                                        </p>
                                        <p className="mt-2 text-2xl font-bold text-[#0F294A] tabular-nums dark:text-white">
                                            {formatCurrency(risk.policy_cap_amount)}
                                        </p>
                                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                            Based on {formatCurrency(member.normal_savings)} posted
                                            savings
                                        </p>
                                    </div>

                                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            Data Quality State
                                        </p>
                                        <div className="mt-2">
                                            <span
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${isStale || isFailed || isIncomplete
                                                        ? "bg-[#FEF3C7] text-[#9B4500] dark:bg-amber-900/40 dark:text-amber-300"
                                                        : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                    }`}
                                            >
                                                {isStale
                                                    ? "Stale"
                                                    : isFailed
                                                        ? "Failed"
                                                        : risk.data_quality
                                                            ? formatEnumLabel(risk.data_quality)
                                                            : formatEnumLabel(risk.assessment_status)}
                                            </span>
                                        </div>
                                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                                            Version: {modelLabel}
                                        </p>
                                    </div>
                                </div>

                                {/* Missing Fields Warning if returned by model */}
                                {Array.isArray(risk.missing_fields) &&
                                    risk.missing_fields.length > 0 ? (
                                    <div className="mb-6 rounded-xl border border-amber-200 bg-[#FEF3C7]/60 px-4 py-3 text-xs text-[#9B4500] dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                                        <span className="font-semibold">
                                            Missing input fields during scoring:{" "}
                                        </span>
                                        {risk.missing_fields.join(", ")}
                                    </div>
                                ) : null}

                                {/* Plain-Language SHAP Factors */}
                                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                                        <div>
                                            <h2 className="text-base font-semibold text-[#0F294A] dark:text-white">
                                                Plain-Language Key Risk Drivers (SHAP Factors)
                                            </h2>
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                How individual application features shifted the
                                                predicted default probability from{" "}
                                                {formatPercent(risk.baseline_probability)} baseline
                                                to {formatPercent(risk.default_probability)}.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                                            <span className="inline-flex items-center gap-1.5">
                                                <Clock className="h-3.5 w-3.5" />
                                                {formatEatDateTime(risk.assessed_at)}
                                            </span>
                                            <span className="inline-flex items-center gap-1.5">
                                                <Database className="h-3.5 w-3.5" />
                                                {modelLabel}
                                            </span>
                                        </div>
                                    </div>

                                    {factors.length === 0 ? (
                                        <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                            No individual risk driver factors were stored for this
                                            assessment run.
                                        </div>
                                    ) : (
                                        <div className="mt-5 space-y-4">
                                            {factors.map((factor, idx) => {
                                                const isIncrease = isRiskIncreasing(factor);
                                                const widthPct = Math.max(
                                                    8,
                                                    Math.round(
                                                        (Math.abs(
                                                            Number(factor.contribution_value || 0)
                                                        ) /
                                                            maxAbsImpact) *
                                                        100
                                                    )
                                                );
                                                return (
                                                    <div
                                                        key={factor.factor_code || idx}
                                                        className="rounded-lg border border-slate-100 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50"
                                                    >
                                                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                            <div className="flex items-center gap-2">
                                                                {isIncrease ? (
                                                                    <TrendingUp className="h-4 w-4 shrink-0 text-[#BF0715] dark:text-red-400" />
                                                                ) : (
                                                                    <TrendingDown className="h-4 w-4 shrink-0 text-[#006D30] dark:text-emerald-400" />
                                                                )}
                                                                <span className="text-sm font-medium text-[#0F294A] dark:text-slate-100">
                                                                    {factor.display_label ||
                                                                        formatEnumLabel(
                                                                            factor.factor_code
                                                                        )}
                                                                </span>
                                                            </div>
                                                            <span
                                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${isIncrease
                                                                    ? "bg-[#FEE2E2] text-[#BF0715] dark:bg-red-900/40 dark:text-red-300"
                                                                    : "bg-[#DCFCE7] text-[#006D30] dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                    }`}
                                                            >
                                                                {formatSignedContribution(
                                                                    factor.contribution_value
                                                                )}
                                                            </span>
                                                        </div>
                                                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                                            <div
                                                                className={`h-full rounded-full ${isIncrease
                                                                    ? "bg-[#BF0715]"
                                                                    : "bg-[#006D30]"
                                                                    }`}
                                                                style={{ width: `${widthPct}%` }}
                                                            />
                                                        </div>
                                                        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                                            {factor.explanation_text ||
                                                                (isIncrease
                                                                    ? "Risk-increasing factor"
                                                                    : "Protective risk-reducing factor")}
                                                        </p>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>
                            </>
                        )}
                    </>
                )}
            </div>
        </CommitteeLayout>
    );
}